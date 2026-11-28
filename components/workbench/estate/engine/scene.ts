import {
  BufferAttribute, Frustum, Group, Scene, Sphere, Vector3, type BufferGeometry, type InstancedBufferAttribute, type InstancedBufferGeometry,
  type InstancedMesh, type Material, type Matrix4, type Mesh, type Object3D,
} from 'three';
import { ESTATE_STOREY_FFL } from '../../../../lib/estate/ids';
import { FOLIAGE_SLOT, ROOF_SLOT_OFF, accentRoofs, crownNormalBytes } from '../../../../lib/estate/illustration';
import { FADE_DETAIL, FADE_DOWN, FADE_NONE, FADE_UP, LOD_DETAIL, LOD_FACADE, LOD_MASSING } from '../../../../lib/estate/lod';
import type { EstateScheduler, Eviction } from '../../../../lib/estate/scheduler';
import type { EstatePack, PackBuilding } from '../../../../lib/estate/schema';
import { treeLobe, treeVariant } from '../../../../lib/estate/treeVariant';
import {
  DRAW_ORDER, FADE_OFF, createRoofUniform, createStoreyUniforms, setFade, setFadeSides, setMassingLines, setPlanSides, setStoreyMask,
  type MaterialKit, type StoreyUniforms,
} from './materials';
import {
  isGlass, STOREY_ATTRIBUTE, type DecodedParts, type DetailParts, type FacadeParts, type InteriorParts, type MassingNode, type Part, type SiteParts,
  type SiteSpecies,
} from './parts';
import {
  countLobes, createTreePartition, gatherNearTrees, gatherTreeBytes, lobeMatrix, partitionTrees, TREE_REPARTITION_M,
  varyAboutFoot, type TreeLobes, type TreePartition,
} from './trees';

// The scene graph (plan §7.2). Every object has matrixAutoUpdate = false and
// the scene matrixWorldAutoUpdate = false: nothing moves after it is placed, so
// world matrices are computed once, when a file is attached.
//
//   scene ─ groundGrid (1 quad)                                         1 draw
//         ─ site: 4 quadrant Meshes · per species near (full trees, then their
//           lobes, one draw) + far (crowns, then their lobes) InstancedMesh
//         └ building ×14: Group at (at.x, 0, −at.y), turned by rot about +Y
//             ├ massing  Mesh › its feature edges' ink Mesh (stage 0)
//             ├ facade   node (dequant TRS) › Mesh + ink Mesh (ink.ts quads)
//             ├ detail   InstancedMesh per kit (_STOREY)
//             └ interior Group (P5: shown only while resident and active,
//                 interior.ts): T InstancedMesh ×2 · R · specials · furniture
//
// Culling is the engine's own, by bounding spheres from pack.json (§7.2), so
// three's per-object frustum test is off everywhere. three still computes each
// object's bounding sphere once, lazily, as its sort depth (the opaque list
// draws nearest first, renderer.ts nearestFirst); an instanced set whose
// instances are rewritten (trees here, T and furniture in interior.ts) drops
// its sphere so the next projection measures it afresh. One material instance per building per class
// carries that building's uniforms; they share programs (materials.ts). A
// material never serves both a Mesh and an InstancedMesh: three keys its
// program on `instancing`, so one shared by both re-resolves its program and
// re-uploads every uniform twice a frame (measured: the site's quadrants and
// trees did). The site gets one of each over one uniforms object; P5's
// interior (T instanced beside R) keeps the same rule. Per-frame loops below
// are indexed, not for…of (§7.8: no allocation per frame).

const LEVEL_NONE = -1;

/** What applyLevels reads of the running cross-fades (lib/estate/lod.ts LodFades), by building index. */
export interface LevelFades {
  readonly kind: ArrayLike<number>;
  readonly amount: ArrayLike<number>;
}

export interface BuildingNode {
  readonly index: number;
  readonly site: PackBuilding;
  readonly group: Group;
  /** Bounding sphere, three world: the centre of pack bounds, pack radius. */
  readonly sphere: Sphere;
  /** Shared by the building's F and ink materials, and (all but uFade) its D. */
  readonly storey: StoreyUniforms;
  /** The massing's own uniforms (its roof uniform is the building's; its uFade fades the box). */
  readonly massingUniforms: StoreyUniforms;
  /**
   * D's uniforms: the storey object's mask, band, cut and roof uniforms, but
   * its own uFade, since D fades in over an F that does not fade (P6).
   */
  readonly detailUniforms: StoreyUniforms;
  /** `massingInk` draws the massing's feature edges over the massing's uniforms (its uFade fades them with the box). */
  readonly materials: { massing: Material; facade: Material; detail: Material; ink: Material; massingInk: Material };
  /** The interior's objects (P5): hidden unless interior.ts says it is resident and active. */
  readonly interior: Group;
  /**
   * The interior's own uniforms: uStoreyMask stays MASK_OFF (the interior is
   * never masked) and uBand is the band, so R's other storeys collapse and T's
   * and furniture's instances read their own storeys.
   */
  readonly interiorUniforms: StoreyUniforms;
  /** Its interior file's objects, once decoded and attached (interior.ts draws them). */
  interiorParts: InteriorParts | null;
  /** The interior's two opaque materials (plain, instanced): Plan turns them two-sided (materials.ts setPlanSides). */
  interiorOpaque: Material[];
  interiorId: string | null;
  massing: MassingNode | null;
  facade: FacadeParts | null;
  detail: DetailParts | null;
  facadeId: string | null;
  detailId: string | null;
  /** F's ink: every segment, and the outline segments first in its buffer (FacadeParts); 0 until F attaches. */
  facadeSegments: number;
  facadeOutline: number;
  /** The massing's feature-edge ink segments (MassingNode); 0 until the massing attaches. */
  massingInk: number;
  /** The level drawn last frame (lod.ts numbers; −1 nothing). */
  shown: number;
  /** The cross-fade drawn last frame (lod.ts FADE_*): FADE_DOWN keeps F's files seen until it ends. */
  fade: number;
  /** The building passed the frustum test this frame. */
  inView: boolean;
}

interface Species {
  name: string;
  full: Part | null;
  crown: Part | null;
  /** Each tree's varied matrix (lib/estate/treeVariant.ts, trees.ts varyAboutFoot), full and far crown alike. */
  fullSource: Float32Array | null;
  crownSource: Float32Array | null;
  /** The pack's translations (x, z): the partition and the variation's hash read these, never the varied matrices. */
  centres: Float32Array;
  count: number;
  /** Each tree's foliage tone (0…3), written per instance as _STOREY.y = tone + 1. */
  tones: Uint8Array;
  /** The full trees' and the far crowns' lobes, the same trees and counts in each (null without that mesh, foliage in it, or a tree with lobes). */
  lobes: TreeLobes | null;
  crownLobes: TreeLobes | null;
  /** The near and far draws' _STOREY instance bytes (parts.ts prepareTreeInstances made them). */
  fullBytes: InstancedBufferAttribute | null;
  crownBytes: InstancedBufferAttribute | null;
  partition: TreePartition;
  /** Lobes the near and far sets carry, drawn after their trees in the same draw. */
  nearLobes: number;
  farLobes: number;
  fullTris: number;
  crownTris: number;
}

interface Quadrant { part: Part; sphere: Sphere; tris: number; inView: boolean }

const trianglesOf = (object: Mesh | InstancedMesh): number => {
  const g = object.geometry;
  const n = g.index ? g.index.count : g.attributes.position.count;
  return Math.floor(n / 3);
};

const freeze = (object: Object3D) => {
  object.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
  });
};

// The loader's materials are placeholders (MeshStandardMaterial by name); every
// object draws with the kit's. They were never compiled, so disposing is free.
const replaceMaterial = (object: Mesh | InstancedMesh, material: Material) => {
  const old = object.material;
  if (Array.isArray(old)) old.forEach((m) => m.dispose());
  else if (old !== material) old.dispose();
  object.material = material;
};

/**
 * Writes a tree geometry's crown normals into _meta.y and _meta.w (the
 * illustration style's smooth crown lighting and ink rim, materials.ts header:
 * crowns; lib/estate/illustration.ts crownNormalBytes). The pack's _meta
 * accessor may be shared by geometries with other positions (gltf-transform
 * dedups identical accessors), so the attribute is replaced by a copy, never
 * written in place. Same bytes per vertex, so the upload is the same size; at
 * attach, before any upload. Returns whether the geometry has foliage.
 */
export const prepareCrownNormals = (geometry: BufferGeometry): boolean => {
  if (geometry.userData.estateCrownNormals !== undefined) return geometry.userData.estateCrownNormals as boolean;
  const position = geometry.getAttribute('position');
  const meta = geometry.getAttribute('_meta');
  let found = false;
  if (position && meta && meta.itemSize === 4 && position.count === meta.count) {
    const count = position.count;
    const positions = new Float32Array(3 * count);
    const slots = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[3 * i] = position.getX(i);
      positions[3 * i + 1] = position.getY(i);
      positions[3 * i + 2] = position.getZ(i);
      slots[i] = meta.getX(i);
    }
    const bytes = crownNormalBytes(positions, slots, count);
    if (bytes) {
      const copy = new Uint8Array(4 * count);
      for (let i = 0; i < count; i += 1) {
        copy[4 * i] = meta.getX(i);
        copy[4 * i + 1] = bytes[2 * i];
        copy[4 * i + 2] = meta.getZ(i);
        copy[4 * i + 3] = bytes[2 * i + 1];
      }
      geometry.setAttribute('_meta', new BufferAttribute(copy, 4, meta.normalized));
      found = true;
    }
  }
  geometry.userData.estateCrownNormals = found;
  return found;
};

/**
 * A tree geometry's crown in its own (quantised) frame: the centre and half
 * extents of its foliage vertices (the pack's Foliage slot), which lobes are
 * scaled about and set out from. Null without foliage.
 */
interface FoliageFrame { cx: number; cy: number; cz: number; hx: number; hy: number; hz: number }

const foliageFrame = (geometry: BufferGeometry): FoliageFrame | null => {
  const position = geometry.getAttribute('position');
  const meta = geometry.getAttribute('_meta');
  if (!position || !meta) return null;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.count; i += 1) {
    if (meta.getX(i) !== FOLIAGE_SLOT) continue;
    const v = [position.getX(i), position.getY(i), position.getZ(i)];
    for (let a = 0; a < 3; a += 1) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); }
  }
  if (!(hi[0] >= lo[0])) return null;
  return {
    cx: (lo[0] + hi[0]) / 2, cy: (lo[1] + hi[1]) / 2, cz: (lo[2] + hi[2]) / 2,
    hx: (hi[0] - lo[0]) / 2, hy: (hi[1] - lo[1]) / 2, hz: (hi[2] - lo[2]) / 2,
  };
};

/** Shows uploaded parts when `on`, hides the rest. Indexed: called per building per frame. */
const showParts = (parts: readonly Part[], on: boolean) => {
  for (let i = 0; i < parts.length; i += 1) parts[i].object.visible = on && parts[i].uploaded;
};

/**
 * A re-partitioned tree draw's instances go up as far as `mesh.count` only:
 * the buffers are sized for every tree and lobe of the species (parts.ts
 * prepareTreeInstances), and a re-partition comes every TREE_REPARTITION_M of
 * travel. Nothing drawn, nothing sent (the next draw sends its own range).
 */
const uploadInstances = (mesh: InstancedMesh, bytes: InstancedBufferAttribute | null) => {
  mesh.boundingSphere = null;
  if (mesh.count === 0) return;
  for (const [attribute, size] of [[mesh.instanceMatrix, 16], [bytes, 4]] as const) {
    if (!attribute) continue;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, size * mesh.count);
    attribute.needsUpdate = true;
  }
};

/** The building's storey floors above L1, block-local Z: the massing storey lines. */

const massingFloors = (site: PackBuilding): number[] => ESTATE_STOREY_FFL[site.id].slice(1);

export class EstateScene {
  /**
   * The last applyLevels moved a material between its one-sided and two-sided
   * programs (a cross-fade starting or ending): three re-resolves them that
   * frame, so the governor does not judge it or the next (core.ts `excluded`).
   */
  sidesChanged = false;
  readonly root = new Scene();
  readonly buildings: BuildingNode[];
  readonly quadrants: Quadrant[] = [];
  readonly species: Species[] = [];
  readonly siteGroup = new Group();
  private readonly kit: MaterialKit;
  private readonly frustum = new Frustum();
  private readonly treeCamera = new Vector3(Number.NaN, 0, Number.NaN);
  private treeRadius = -1;
  private siteFiles: string[] = [];

  constructor(pack: EstatePack, kit: MaterialKit) {
    this.kit = kit;
    const root = this.root;
    root.matrixWorldAutoUpdate = false;
    root.matrixAutoUpdate = false;
    root.background = kit.palette.scene.background.clone();
    root.fog = kit.fog;
    root.add(kit.gridMesh, kit.hemisphere, kit.sun, this.siteGroup);
    this.siteGroup.name = 'site';
    // The illustration style's accent roofs (lib/estate/illustration.ts): one
    // uniform per building, held by its massing, F/D/ink and interior uniforms,
    // so its roof reads the same at every level of detail and from inside.
    const accents = accentRoofs(pack.sites);
    this.buildings = pack.sites.map((site, index) => {
      const group = new Group();
      group.name = site.id;
      group.position.set(site.at[0], 0, -site.at[1]);
      group.rotation.y = 0;
      group.updateMatrix();
      group.matrixAutoUpdate = false;
      root.add(group);
      const [lo, hi] = site.bounds;
      const sphere = new Sphere(
        new Vector3((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2, -(lo[1] + hi[1]) / 2),
        site.radius,
      );
      const roof = createRoofUniform(accents.get(site.id) ?? ROOF_SLOT_OFF);
      const storey = createStoreyUniforms(roof);
      const detailStorey: StoreyUniforms = { ...storey, uFade: createStoreyUniforms().uFade };
      const massingStorey = createStoreyUniforms(roof);
      const interiorUniforms = createStoreyUniforms(roof);
      const interior = new Group();
      interior.name = 'interior';
      interior.visible = false;
      interior.matrixAutoUpdate = false;
      group.add(interior);
      return {
        index,
        site,
        group,
        sphere,
        storey,
        massingUniforms: massingStorey,
        detailUniforms: detailStorey,
        interior,
        interiorUniforms,
        interiorParts: null,
        interiorOpaque: [],
        interiorId: site.interior?.path ?? null,
        materials: {
          massing: kit.opaque(massingStorey, massingFloors(site)),
          facade: kit.opaque(storey),
          detail: kit.opaque(detailStorey),
          ink: kit.ink(storey),
          massingInk: kit.ink(massingStorey),
        },
        massing: null,
        facade: null,
        detail: null,
        facadeId: site.facade?.path ?? null,
        detailId: site.detail?.path ?? null,
        facadeSegments: 0,
        facadeOutline: 0,
        massingInk: 0,
        shown: LEVEL_NONE,
        fade: FADE_NONE,
        inView: false,
      };
    });
    this.siteGroup.matrixAutoUpdate = false;
    root.updateMatrixWorld(true);
  }

  /** Where a decoded file's objects go. They stay hidden until uploaded and chosen. */
  attach(id: string, decoded: DecodedParts, siteIndex: number | null): void {
    switch (decoded.kind) {
      case 'massing': {
        for (const building of this.buildings) {
          const entry = decoded.bySite.get(building.site.id);
          if (!entry) continue;
          for (const p of entry.parts) {
            replaceMaterial(p.object, building.materials.massing);
            p.object.visible = false;
          }
          for (const ink of entry.ink) {
            replaceMaterial(ink, building.materials.massingInk);
            ink.renderOrder = DRAW_ORDER.ink;
            ink.visible = false;
          }
          // Every segment of the massing's edges is an outline (ink.ts inkFromEdges).
          building.massingInk = entry.inkSegments;
          entry.node.removeFromParent();
          building.group.add(entry.node);
          freeze(entry.node);
          building.group.updateMatrixWorld(true);
          building.massing = entry;
        }
        this.siteFiles.push(id);
        return;
      }
      case 'site':
        this.attachSite(decoded);
        this.siteFiles.push(id);
        return;
      case 'facade': {
        const building = siteIndex === null ? null : this.buildings[siteIndex];
        if (!building) return;
        for (const p of decoded.meshes) replaceMaterial(p.object, building.materials.facade);
        for (const p of decoded.edges) {
          replaceMaterial(p.object, building.materials.ink);
          p.object.renderOrder = DRAW_ORDER.ink;
        }
        for (const p of decoded.parts) p.object.visible = false;
        building.facadeSegments = decoded.segments;
        building.facadeOutline = decoded.outline;
        decoded.node.removeFromParent();
        building.group.add(decoded.node);
        freeze(decoded.node);
        building.group.updateMatrixWorld(true);
        building.facade = decoded;
        return;
      }
      case 'detail': {
        const building = siteIndex === null ? null : this.buildings[siteIndex];
        if (!building) return;
        for (const p of decoded.parts) {
          replaceMaterial(p.object, building.materials.detail);
          p.object.visible = false;
          p.object.removeFromParent();
          building.group.add(p.object);
          freeze(p.object);
        }
        building.group.updateMatrixWorld(true);
        building.detail = decoded;
        return;
      }
      case 'interior': {
        const building = siteIndex === null ? null : this.buildings[siteIndex];
        if (building) this.attachInterior(building, decoded);
        return;
      }
      default:
        // Walk grids, nav files and the ground are CPU data: interior.ts keeps them.
    }
  }

  /**
   * An interior file's objects go under the building's interior group, hidden.
   * Four materials over the interior's uniforms, one per program (a material
   * never serves both a Mesh and an InstancedMesh): opaque and glass, plain and
   * instanced. Nodes keep their TRS (the dequantisation); T's InstancedMeshes
   * sit at identity, their instances carrying T(0, FFL, 0) · base.
   */
  private attachInterior(building: BuildingNode, decoded: InteriorParts) {
    if (building.interiorParts) return;
    const u = building.interiorUniforms;
    const opaque = this.kit.opaque(u);
    const opaqueInstanced = this.kit.opaque(u);
    const glass = this.kit.glass(u);
    const glassInstanced = this.kit.glass(u);
    const group = building.interior;
    for (const p of decoded.parts) {
      const object = p.object as Mesh | InstancedMesh;
      const instanced = (object as InstancedMesh).isInstancedMesh === true;
      const clear = isGlass(object);
      replaceMaterial(object, clear ? (instanced ? glassInstanced : glass) : (instanced ? opaqueInstanced : opaque));
      // Glass sorts after everything else transparent: in Plan the interior's
      // opaque parts are transparent-sorted too (materials.ts), and glass drawn
      // first would be overwritten by an opaque part behind it.
      if (clear) object.renderOrder = 1;
      object.visible = false;
    }
    building.interiorOpaque = [opaque, opaqueInstanced];
    // T and furniture are added as they are; R and the specials by their node (its TRS).
    const add = (object: Object3D) => {
      object.removeFromParent();
      group.add(object);
      freeze(object);
    };
    for (const p of decoded.typical?.meshes ?? []) add(p.object);
    if (decoded.residual) add(decoded.residual.node);
    for (const special of decoded.specials) add(special.node);
    for (const f of decoded.furniture) {
      if (f.full) add(f.full.object);
      if (f.proxy) add(f.proxy.object);
    }
    group.visible = false;
    building.group.updateMatrixWorld(true);
    building.interiorParts = decoded;
  }

  private attachSite(decoded: SiteParts) {
    const uniforms = createStoreyUniforms();
    const siteMaterial = this.kit.opaque(uniforms);
    const treeMaterial = this.kit.opaque(uniforms);
    for (const p of decoded.quadrants) {
      replaceMaterial(p.object, siteMaterial);
      p.object.visible = false;
      p.object.removeFromParent();
      this.siteGroup.add(p.object);
      freeze(p.object);
      const g = p.object.geometry;
      g.computeBoundingSphere();
      const sphere = (g.boundingSphere as Sphere).clone();
      this.quadrants.push({ part: p, sphere, tris: trianglesOf(p.object as Mesh), inView: false });
    }
    decoded.species.forEach((s, index) => this.species.push(this.attachSpecies(s, treeMaterial, index)));
    this.siteGroup.updateMatrixWorld(true);
    for (const q of this.quadrants) q.sphere.applyMatrix4(q.part.object.matrixWorld);
  }

  /**
   * One species' near and far sets (render-quality plan P5): every tree varied
   * about its foot by lib/estate/treeVariant.ts (scale, aspect, heading), the
   * same world transform for the full tree and its far crown; its tone kept
   * for the shader; and its lobes (small copies of the tree, trunk dropped by
   * the shader, scaled about the crown's centre and set out on it) built once
   * for both meshes, each drawn after its trees in the same draw, so a tree
   * keeps its outline when it crosses the tree radius.
   */
  private attachSpecies(s: SiteSpecies, material: Material, speciesIndex: number): Species {
    const full = s.full;
    const crown = s.crown;
    for (const p of [full, crown]) {
      if (!p) continue;
      replaceMaterial(p.object, material);
      prepareCrownNormals(p.object.geometry);
      p.object.visible = false;
      p.object.removeFromParent();
      this.siteGroup.add(p.object);
      freeze(p.object);
    }
    const fullMesh = full?.object as InstancedMesh | undefined;
    const crownMesh = crown?.object as InstancedMesh | undefined;
    const count = fullMesh?.count ?? crownMesh?.count ?? 0;
    // The pack's own matrices (the buffers are longer: prepareTreeInstances).
    const original = (mesh: InstancedMesh | undefined) => (mesh ? (mesh.instanceMatrix.array as Float32Array).slice(0, 16 * count) : null);
    const fullPack = original(fullMesh);
    const crownPack = original(crownMesh);
    const reference = fullMesh ?? crownMesh;
    const pack = fullPack ?? crownPack;
    const centres = new Float32Array(2 * count);
    if (pack) {
      for (let i = 0; i < count; i += 1) {
        centres[2 * i] = pack[16 * i + 12];
        centres[2 * i + 1] = pack[16 * i + 14];
      }
    }
    // The foot: the reference mesh's bounding-box bottom centre, in its quantised frame.
    let footX = 0;
    let footY = 0;
    let footZ = 0;
    if (reference) {
      reference.geometry.computeBoundingBox();
      const box = reference.geometry.boundingBox;
      if (box) {
        footX = (box.min.x + box.max.x) / 2;
        footY = box.min.y;
        footZ = (box.min.z + box.max.z) / 2;
      }
    }
    const frame = fullMesh && fullPack ? foliageFrame(fullMesh.geometry) : null;
    const crownFrame = crownMesh && crownPack ? foliageFrame(crownMesh.geometry) : null;
    const fullSource = fullPack ? new Float32Array(16 * count) : null;
    const crownSource = crownPack ? new Float32Array(16 * count) : null;
    const tones = new Uint8Array(count);
    const variants: ReturnType<typeof treeVariant>[] = [];
    const start = new Uint32Array(count + 1);
    for (let i = 0; i < count; i += 1) {
      const v = treeVariant(centres[2 * i], centres[2 * i + 1], speciesIndex);
      variants.push(v);
      tones[i] = v.tone;
      start[i + 1] = start[i] + (frame || crownFrame ? v.lobes : 0);
    }
    const lobesFor = (f: FoliageFrame | null): TreeLobes | null =>
      (f && start[count] > 0 ? { start, matrices: new Float32Array(16 * start[count]) } : null);
    const lobes = lobesFor(frame);
    const crownLobes = lobesFor(crownFrame);
    const setLobes = (out: TreeLobes | null, f: FoliageFrame | null, source: Float32Array | null, i: number) => {
      if (!out || !f || !source) return;
      for (let l = start[i]; l < start[i + 1]; l += 1) {
        const lobe = treeLobe(centres[2 * i], centres[2 * i + 1], speciesIndex, l - start[i]);
        lobeMatrix(
          source, 16 * i, f.cx, f.cy, f.cz,
          Math.cos(lobe.angle) * lobe.radial * f.hx, lobe.lift * f.hy, Math.sin(lobe.angle) * lobe.radial * f.hz,
          lobe.scale, out.matrices, 16 * l,
        );
      }
    };
    if (pack) {
      for (let i = 0; i < count; i += 1) {
        const o = 16 * i;
        // p = M · (foot, 1), through the reference mesh's own matrix (it carries the dequantisation).
        const px = pack[o] * footX + pack[o + 4] * footY + pack[o + 8] * footZ + pack[o + 12];
        const py = pack[o + 1] * footX + pack[o + 5] * footY + pack[o + 9] * footZ + pack[o + 13];
        const pz = pack[o + 2] * footX + pack[o + 6] * footY + pack[o + 10] * footZ + pack[o + 14];
        if (fullPack && fullSource) varyAboutFoot(fullPack, o, px, py, pz, variants[i], fullSource, o);
        if (crownPack && crownSource) varyAboutFoot(crownPack, o, px, py, pz, variants[i], crownSource, o);
        setLobes(lobes, frame, fullSource, i);
        setLobes(crownLobes, crownFrame, crownSource, i);
      }
    }
    const bytesOf = (mesh: InstancedMesh | undefined) => (mesh?.geometry.getAttribute(STOREY_ATTRIBUTE) as InstancedBufferAttribute | undefined) ?? null;
    return {
      name: s.name, full, crown, fullSource, crownSource, centres, count, tones, lobes, crownLobes,
      fullBytes: bytesOf(fullMesh),
      crownBytes: bytesOf(crownMesh),
      nearLobes: 0,
      farLobes: 0,
      partition: createTreePartition(count),
      fullTris: fullMesh ? trianglesOf(fullMesh) : 0,
      crownTris: crownMesh ? trianglesOf(crownMesh) : 0,
    };
  }

  // ---- per frame ------------------------------------------------------------------

  /** Frustum tests for every building and quadrant (bounding spheres). Writes `visible[i]`. */
  cull(projScreen: Matrix4, reversedDepth: boolean, visible: boolean[]): void {
    const frustum = this.frustum;
    frustum.setFromProjectionMatrix(projScreen, undefined, reversedDepth);
    const buildings = this.buildings;
    for (let i = 0; i < buildings.length; i += 1) {
      const b = buildings[i];
      b.inView = frustum.intersectsSphere(b.sphere);
      visible[b.index] = b.inView;
    }
    const quadrants = this.quadrants;
    for (let i = 0; i < quadrants.length; i += 1) quadrants[i].inView = frustum.intersectsSphere(quadrants[i].sphere);
  }

  /** Near/far trees about the camera (three x, z). Re-partitions after TREE_REPARTITION_M of travel or a radius change. */
  updateTrees(cx: number, cz: number, radius: number): boolean {
    const moved = Math.hypot(cx - this.treeCamera.x, cz - this.treeCamera.z);
    if (radius === this.treeRadius && moved < TREE_REPARTITION_M) return false;
    this.treeCamera.set(cx, 0, cz);
    this.treeRadius = radius;
    let changed = false;
    for (let k = 0; k < this.species.length; k += 1) {
      const s = this.species[k];
      const fullReady = s.full !== null && s.full.uploaded && s.fullSource !== null;
      const r = fullReady ? radius : 0;
      if (!partitionTrees(s.centres, s.count, cx, cz, r, s.partition)) continue;
      changed = true;
      const p = s.partition;
      s.nearLobes = s.full && s.fullSource ? countLobes(s.lobes, p.near, p.nearCount) : 0;
      s.farLobes = s.crown && s.crownSource ? countLobes(s.crownLobes, p.far, p.farCount) : 0;
      if (s.full && s.fullSource) {
        const mesh = s.full.object as InstancedMesh;
        mesh.count = gatherNearTrees(s.fullSource, s.lobes, p.near, p.nearCount, mesh.instanceMatrix.array as Float32Array);
        if (s.fullBytes) gatherTreeBytes(s.tones, s.lobes, p.near, p.nearCount, s.fullBytes.array as Uint8Array, true);
        uploadInstances(mesh, s.fullBytes);
      }
      if (s.crown && s.crownSource) {
        const mesh = s.crown.object as InstancedMesh;
        mesh.count = gatherNearTrees(s.crownSource, s.crownLobes, p.far, p.farCount, mesh.instanceMatrix.array as Float32Array);
        if (s.crownBytes) gatherTreeBytes(s.tones, s.crownLobes, p.far, p.farCount, s.crownBytes.array as Uint8Array, false);
        uploadInstances(mesh, s.crownBytes);
      }
    }
    return changed;
  }

  /** Forces the next updateTrees() to re-partition (full trees arrived or left the GPU). */
  invalidateTrees(): void {
    this.treeRadius = -1;
  }

  /**
   * Shows each building at its level and the site as culled. `levels[i]` is
   * lod.ts' shown level. The façade ink draws where `edges` allows it: every
   * segment on a building within `inkReach` metres (`distances[i]`, eye to its
   * box; the line work's own fade is gone there, ink.ts), its outline segments
   * alone (geometry.instanceCount, the outline first in the buffer) beyond it
   * within `outlineReach` (the fog's end, core.ts), and the massing's
   * feature-edge ink with the massing within `outlineReach` too. The massing storey lines within
   * `edgeReach`: beyond it storeys are a few pixels apart and lines only alias
   * into a dark mass. The two are the same reach but while core.ts moves the
   * ink's toward a new one (to 0 over a tier notch, back out, or by a third when
   * toon or the lens changes the edge reach) so it travels rather than popping.
   * `lines` false (the viewer's Edge lines switch off) drops the
   * storey lines too. `fades` (lod.ts LodFades) draws a building's outgoing
   * level beside its incoming one while they cross-fade: massing out and F (and
   * D) in (FADE_UP), F out and massing in (FADE_DOWN; D goes at once), or D in
   * over a whole F (FADE_DETAIL); each fading material is made two-sided
   * (materials.ts setFadeSides) and given its share through its uniforms' uFade,
   * which F's ink reads too. Returns the number of buildings whose level
   * changed (a geometry swap: two settle frames, §7.8).
   */
  applyLevels(
    levels: ArrayLike<number>, edges: boolean, distances: ArrayLike<number>, edgeReach: number, lines = true, inkReach = edgeReach,
    fades: LevelFades | null = null, outlineReach = inkReach,
  ): number {
    let swaps = 0;
    this.sidesChanged = false;
    const buildings = this.buildings;
    for (let k = 0; k < buildings.length; k += 1) {
      const b = buildings[k];
      const level = levels[b.index];
      const near = distances[b.index] <= edgeReach;
      // A detail reach of 0 (the tier draws no line work) draws none, even on a building whose box holds the eye.
      const detailed = edges && inkReach > 0 && distances[b.index] <= inkReach;
      const outlined = edges && distances[b.index] <= outlineReach;
      if (level !== b.shown) swaps += 1;
      b.shown = level;
      b.group.visible = b.inView && level !== LEVEL_NONE;
      const fade = fades && level !== LEVEL_NONE ? fades.kind[b.index] : FADE_NONE;
      const amount = fade === FADE_NONE ? FADE_OFF.amount : (fades as LevelFades).amount[b.index];
      b.fade = fade;
      const massing = level === LOD_MASSING || fade === FADE_UP;
      const facade = level === LOD_FACADE || level === LOD_DETAIL || fade === FADE_DOWN;
      const detail = level === LOD_DETAIL;
      this.fadeMaterial(b.materials.massing, b.massingUniforms, amount, fade === FADE_UP ? -1 : fade === FADE_DOWN ? 1 : 0);
      this.fadeMaterial(b.materials.facade, b.storey, amount, fade === FADE_UP ? 1 : fade === FADE_DOWN ? -1 : 0);
      this.fadeMaterial(b.materials.detail, b.detailUniforms, amount, detail && (fade === FADE_UP || fade === FADE_DETAIL) ? 1 : 0);
      const massingInked = massing && outlined && b.massingInk > 0;
      if (b.massing) {
        showParts(b.massing.parts, massing);
        // A child of its mesh: drawn only while the mesh is (shown and uploaded).
        for (let n = 0; n < b.massing.ink.length; n += 1) b.massing.ink[n].visible = massingInked;
      }
      // F's ink: every segment within the detail reach, the outline first in its buffer beyond it.
      const facadeInk = detailed ? b.facadeSegments : outlined ? b.facadeOutline : 0;
      if (b.facade) {
        showParts(b.facade.meshes, facade);
        showParts(b.facade.edges, facade && facadeInk > 0);
        for (let e = 0; e < b.facade.edges.length; e += 1) {
          const g = b.facade.edges[e].object.geometry as InstancedBufferGeometry;
          const all = (g.userData.inkSegments as number | undefined) ?? g.instanceCount;
          g.instanceCount = detailed ? all : Math.min(all, (g.userData.inkOutline as number | undefined) ?? 0);
        }
        // polygonOffset(1, 1) on F and massing whenever their ink draws (§7.2).
        this.setOffset(b.materials.facade, facadeInk > 0);
      }
      this.setOffset(b.materials.massing, facadeInk > 0 || massingInked);
      setMassingLines(b.materials.massing, near && lines);
      if (b.detail) showParts(b.detail.parts, detail);
    }
    const quadrants = this.quadrants;
    for (let i = 0; i < quadrants.length; i += 1) quadrants[i].part.object.visible = quadrants[i].inView && quadrants[i].part.uploaded;
    for (let i = 0; i < this.species.length; i += 1) {
      const s = this.species[i];
      if (s.full) s.full.object.visible = s.full.uploaded && s.partition.nearCount > 0;
      if (s.crown) s.crown.object.visible = s.crown.uploaded && s.partition.farCount > 0;
    }
    return swaps;
  }

  /** One material's share of a cross-fade (sign +1 in, −1 out, 0 whole) and the sides it needs for it. */
  private fadeMaterial(material: Material, uniforms: StoreyUniforms, amount: number, sign: number) {
    setFade(uniforms, sign === 0 ? FADE_OFF.amount : amount, sign);
    if (setFadeSides(material, sign !== 0)) this.sidesChanged = true;
  }

  private setOffset(material: Material, on: boolean) {
    if (material.polygonOffset === on) return;
    material.polygonOffset = on;
    material.polygonOffsetFactor = 1;
    material.polygonOffsetUnits = 1;
  }

  /**
   * What the site and grid will draw (lod.ts' reserve): quadrants in view,
   * trees (with their lobes) by partition, the grid. A lobe is booked at its
   * mesh's whole triangle count: the renderer counts the trunk the shader
   * collapses (instances × index count), and the caps are checked on that.
   */
  reserve(out: { tris: number; draws: number }): { tris: number; draws: number } {
    let tris = 2;
    let draws = 1;
    for (let i = 0; i < this.quadrants.length; i += 1) {
      const q = this.quadrants[i];
      if (!q.inView || !q.part.uploaded) continue;
      tris += q.tris;
      draws += 1;
    }
    for (let i = 0; i < this.species.length; i += 1) {
      const s = this.species[i];
      if (s.full?.uploaded && s.partition.nearCount > 0) { tris += (s.partition.nearCount + s.nearLobes) * s.fullTris; draws += 1; }
      if (s.crown?.uploaded && s.partition.farCount > 0) { tris += (s.partition.farCount + s.farLobes) * s.crownTris; draws += 1; }
    }
    out.tris = tris;
    out.draws = draws;
    return out;
  }

  /**
   * The façade mask (§7.5, P5): building `index`'s F, D and edges hide storeys
   * lo…hi (storey indices). MASK_OFF (0, −1) hides nothing. Only once the
   * interior is resident and active; returns whether anything changed (a band
   * change owes two settle frames).
   */
  setFacadeMask(index: number, lo: number, hi: number): boolean {
    const building = this.buildings[index];
    return building ? setStoreyMask(building.storey, lo, hi) : false;
  }

  /**
   * Plan's sides on building `index`'s interior (P6, materials.ts setPlanSides):
   * two-sided and transparent-sorted while its storey is cut, so the cut solids
   * show their filled insides; back to front faces only after. Returns whether
   * anything changed.
   */
  setPlanSides(index: number, on: boolean): boolean {
    const building = this.buildings[index];
    if (!building) return false;
    let changed = false;
    for (const material of building.interiorOpaque) if (setPlanSides(material, on)) changed = true;
    return changed;
  }

  /** Hides building `index`'s massing box (Plan, when detail selection fell back to it: it would hide the cut storey). */
  hideMassing(index: number): void {
    const massing = this.buildings[index]?.massing;
    if (massing) showParts(massing.parts, false);
  }

  /**
   * Tells the scheduler which files drew this frame (eviction's "not seen for"
   * clocks): a building's F while F fades out (FADE_DOWN) too, until the fade ends.
   */
  markSeen(scheduler: EstateScheduler, now: number): void {
    for (let i = 0; i < this.siteFiles.length; i += 1) scheduler.seen(this.siteFiles[i], now);
    for (let i = 0; i < this.buildings.length; i += 1) {
      const b = this.buildings[i];
      if (!b.group.visible) continue;
      if ((b.shown >= LOD_FACADE || b.fade === FADE_DOWN) && b.facadeId) scheduler.seen(b.facadeId, now);
      if (b.shown >= LOD_DETAIL && b.detailId) scheduler.seen(b.detailId, now);
    }
  }

  /** The scheduler freed these (§7.7): their GPU buffers go, the CPU copies stay for a re-upload. */
  evict(evictions: readonly Eviction[], partsOf: (id: string) => readonly Part[] | null, release?: (object: Part['object']) => void): boolean {
    let trees = false;
    for (let i = 0; i < evictions.length; i += 1) {
      const e = evictions[i];
      const parts = partsOf(e.id);
      if (!parts) continue;
      for (let j = 0; j < parts.length; j += 1) {
        const p = parts[j];

        if (p.role !== e.role || !p.uploaded) continue;
        p.uploaded = false;
        p.object.visible = false;
        p.object.geometry.dispose();
        if (p.children) for (let c = 0; c < p.children.length; c += 1) p.children[c].geometry.dispose();
        if ((p.object as InstancedMesh).isInstancedMesh) (p.object as InstancedMesh).dispose();
        // Uploaded by a stand-in and never drawn here: the stand-in holds three's dispose hook (upload.ts).
        release?.(p.object);
        if (p.role === 'trees') trees = true;
      }
    }
    if (trees) this.invalidateTrees();
    return evictions.length > 0;
  }

  /** The context was lost: nothing is on the GPU any more. */
  markAllNotUploaded(all: Iterable<readonly Part[]>): void {
    for (const parts of all) for (const p of parts) { p.uploaded = false; p.object.visible = false; }
    for (const b of this.buildings) {
      b.shown = LEVEL_NONE;
      b.fade = FADE_NONE;
      b.interior.visible = false;
    }
    this.invalidateTrees();
  }
}
