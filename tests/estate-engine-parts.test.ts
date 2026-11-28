import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DoubleSide, FrontSide, ShaderLib, type InstancedBufferGeometry, type InstancedMesh, type Mesh, type ShaderMaterial, type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ESTATE_SITE_IDS } from '../lib/estate/ids';
import { FADE_DETAIL, FADE_DOWN, FADE_NONE, FADE_UP, LOD_DETAIL, LOD_FACADE, LOD_MASSING } from '../lib/estate/lod';
import { parsePack, type EstatePack, type PackBuilding } from '../lib/estate/schema';
import { TREE_LOBES_MAX, treeVariant } from '../lib/estate/treeVariant';
import { createGlbLoader, parseGlb, readPayload } from '../components/workbench/estate/engine/loaders';
import {
  DRAW_ORDER, FADE_DITHER, FADE_OFF, FLAT_NORMAL_GUARDED, SIDES_FADE, SIDES_PLAN, createMaterialKit, createStoreyUniforms, fadeDither, fadeKeeps,
  setFade, setFadeSides, setPlanSides, setSides,
} from '../components/workbench/estate/engine/materials';
import { INK_TRIS_PER_SEGMENT } from '../components/workbench/estate/engine/levels';
import { INK_OUTLINE_SLOT, INK_WOBBLE_MAX_PX } from '../components/workbench/estate/engine/ink';
import { createPalette } from '../components/workbench/estate/engine/palette';
import {
  detailParts, facadeParts, gpuBytes, massingParts, siteParts, type DecodedParts,
} from '../components/workbench/estate/engine/parts';
import { EstateScene } from '../components/workbench/estate/engine/scene';
import { fileIndex } from '../components/workbench/estate/engine/streaming';

// The engine's view of real pack files, decoded in node through the same
// loader the browser uses (GLTFLoader + MeshoptDecoder on the main thread):
// every s0, f and d file splits into the parts the scheduler uploads one at a
// time, and the scene shows exactly the level it is told. Runs on the pack
// under public/estate/v1.3 (the committed v1.2 release pack, or a local copy)
// and skips without one.

const root = fileURLToPath(new URL('..', import.meta.url));
const packDir = join(root, 'public', 'estate', 'v1.3');
const packFile = existsSync(packDir) ? readdirSync(packDir).find((f) => /^pack\.[0-9a-f]{8}\.json$/.test(f)) : undefined;
const hasGeometry = packFile !== undefined && existsSync(join(packDir, 's0'));

const COLOURS = new Proxy({}, { get: () => 'rgb(140, 150, 160)' }) as Record<string, string>;

describe('the estate shader patch', () => {
  it('guards the flat-shading normal against a zero screen derivative, which would draw a face black', () => {
    // normalize( cross( dFdx, dFdy ) ) of a zero vector is NaN; SwiftShader produced
    // one at axis-aligned walking poses (17 % of the frame black at Blk 509 stair 5).
    const kit = createMaterialKit(createPalette(COLOURS));
    for (const material of [kit.opaque(createStoreyUniforms()), kit.glass(createStoreyUniforms())]) {
      const shader = {
        uniforms: {},
        vertexShader: ShaderLib.lambert.vertexShader,
        fragmentShader: ShaderLib.lambert.fragmentShader,
      } as unknown as WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, undefined as unknown as WebGLRenderer);
      expect(shader.fragmentShader).not.toContain('#include <normal_fragment_begin>');
      expect(shader.fragmentShader).toContain(FLAT_NORMAL_GUARDED);
      expect(shader.fragmentShader).not.toContain('normalize( cross( fdx, fdy ) )');
    }
    kit.dispose();
  });

  it('adds toon shading as one uniform every material shares: Lambert only, before the lit colour is written, no new program', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const patch = (material: ReturnType<typeof kit.opaque>, source: { vertexShader: string; fragmentShader: string }) => {
      const shader = { uniforms: {} as Record<string, unknown>, ...source } as unknown as WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, undefined as unknown as WebGLRenderer);
      return shader;
    };
    const opaque = kit.opaque(createStoreyUniforms());
    const glass = kit.glass(createStoreyUniforms());
    const ink = kit.ink(createStoreyUniforms());
    const lit = patch(opaque, ShaderLib.lambert);
    const toon = lit.fragmentShader.indexOf('uToon > 0.5 && estateColour.a > 0.99');
    expect(toon).toBeGreaterThan(0);
    // Inside #ifdef LAMBERT, after the lit colour exists and before it is written.
    expect(lit.fragmentShader.lastIndexOf('#ifdef LAMBERT', toon)).toBeGreaterThan(lit.fragmentShader.indexOf('vec3 outgoingLight'));
    expect(toon).toBeLessThan(lit.fragmentShader.indexOf('#include <opaque_fragment>'));
    expect(lit.fragmentShader).not.toMatch(/uToon[^;]*discard/);
    // The line work turns to ink with it: the massing's storey lines and the
    // façade ink read the cut slot (accent-900) while toon is on…
    expect(lit.fragmentShader).toContain('float estateInk = uToon > 0.5 ? 31.0 : 30.0;');
    expect(ink.fragmentShader).toContain('abs( vInkSlot - 30.0 ) < 0.5 ? ( uToon > 0.5 ? 31.0 : 30.0 ) : vInkSlot');
    // …while a lit surface in the edge slot (Plan's room marker) keeps its colour.
    // (Its own slot, unless the illustration style swaps a roof: estate-illustration.test.ts.)
    expect(lit.fragmentShader).toContain('float estateSlot = estateAccent ? uRoofSlot : vEstateSlot;');
    expect(lit.fragmentShader).toContain('vec4 estateColour = estatePalette( estateSlot );');
    expect(ShaderLib.lambert.fragmentShader).toContain('#define LAMBERT');
    // One uniform object for the whole kit: a single write flips every material.
    const uniformsOf = (m: { userData: Record<string, unknown> }) => m.userData.estate as { uToon: { value: number }; uToonCuts: unknown };
    expect(uniformsOf(opaque).uToon).toBe(kit.toon.uToon);
    expect(uniformsOf(glass).uToon).toBe(kit.toon.uToon);
    expect(ink.uniforms.uToon).toBe(kit.toon.uToon);
    expect(patch(glass, ShaderLib.lambert).uniforms.uToon).toBe(kit.toon.uToon);
    expect(kit.setToon(true)).toBe(true);
    expect(kit.toon.uToon.value).toBe(1);
    expect(kit.setToon(true)).toBe(false);
    // The program key is the shared onBeforeCompile's source, whatever the uniform says.
    expect(opaque.customProgramCacheKey()).toBe(glass.customProgramCacheKey());
    const keyOn = opaque.customProgramCacheKey();
    kit.setToon(false);
    expect(opaque.customProgramCacheKey()).toBe(keyOn);
    expect(patch(opaque, ShaderLib.lambert).fragmentShader).toBe(lit.fragmentShader);
    // The bands: the top one the token itself, two lower ones between 0 and 1.
    const cuts = kit.toon.uToonCuts.value;
    const levels = kit.toon.uToonLevels.value;
    expect(cuts.x).toBeGreaterThan(cuts.y);
    expect(levels.x).toBeLessThan(1);
    expect(levels.y).toBeGreaterThan(0);
    expect(levels.x).toBeGreaterThan(levels.y);
    kit.dispose();
  });

  it('cross-fades levels by a complementary dither read only in the two-sided programs (P6)', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const material = kit.opaque(createStoreyUniforms());
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, undefined as unknown as WebGLRenderer);
    const f = shader.fragmentShader;
    expect(f).toContain('uniform vec2 uFade;');
    // Inside the DOUBLE_SIDED block that holds the cut's discard, after it: the
    // front-face opaque programs carry no discard (early depth testing).
    const fade = f.indexOf('if ( abs( uFade.y ) > 0.5 ) {');
    expect(fade).toBeGreaterThan(f.indexOf('if ( vEstateY > uPlanCut ) discard;'));
    expect(f.lastIndexOf('#ifdef DOUBLE_SIDED', fade)).toBeGreaterThan(f.lastIndexOf('#endif', fade));
    expect(f).toContain(`fract( ${FADE_DITHER.c} * fract( dot( gl_FragCoord.xy, vec2( ${FADE_DITHER.x}, ${FADE_DITHER.y} ) ) ) )`);
    expect(f).toContain('if ( uFade.y > 0.0 ? estateDither >= uFade.x : estateDither < uFade.x ) discard;');
    // Back faces go while fading (an open shell's lit inside), but not under
    // Plan's cut, whose poché fill is those back faces.
    expect(f).toContain('if ( uPlanCut > 1e8 && ! gl_FrontFacing ) discard;');
    // The material's uniforms carry it, off until a fade sets it.
    const u = material.userData.estate as { uFade: { value: { x: number; y: number } } };
    expect([u.uFade.value.x, u.uFade.value.y]).toEqual([FADE_OFF.amount, FADE_OFF.sign]);
    expect(shader.uniforms.uFade).toBe(u.uFade);
    // Complementary: over a block of pixels the incoming side keeps a share t,
    // the outgoing side exactly the others, and never both.
    for (const t of [0, 0.1, 0.37, 0.5, 0.9, 1]) {
      let kept = 0;
      for (let y = 0; y < 64; y += 1) {
        for (let x = 0; x < 64; x += 1) {
          const n = fadeDither(x + 0.5, y + 0.5);
          expect(n).toBeGreaterThanOrEqual(0);
          expect(n).toBeLessThan(1);
          const incoming = fadeKeeps(n, t, 1);
          expect(incoming).not.toBe(fadeKeeps(n, t, -1));
          if (incoming) kept += 1;
        }
      }
      expect(kept / 4096).toBeCloseTo(t, 1);
      expect(fadeKeeps(0.5, t, 0)).toBe(true);
    }
    kit.dispose();
  });

  it('gives one owner the sides: a fading material takes glass’s configuration bar depth writes, and Plan and the fade never undo each other', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const glass = kit.glass(createStoreyUniforms());
    const m = kit.opaque(createStoreyUniforms());
    const config = (x: typeof m) => ({ side: x.side, transparent: x.transparent, forceSinglePass: x.forceSinglePass, flatShading: x.flatShading, fog: x.fog, blending: x.blending });
    expect(m.side).toBe(FrontSide);
    expect(setFadeSides(m, true)).toBe(true);
    // Glass's program key (three keys on side and on transparency), so no seventh program.
    expect(config(m)).toEqual(config(glass));
    expect(m.depthWrite).toBe(true);
    expect(setFadeSides(m, true)).toBe(false);
    // Plan comes and goes while the fade runs: still two-sided.
    expect(setPlanSides(m, true)).toBe(false);
    expect(setPlanSides(m, false)).toBe(false);
    expect(m.side).toBe(DoubleSide);
    // The fade ends while Plan holds it: still two-sided, until Plan lets go.
    setPlanSides(m, true);
    expect(setFadeSides(m, false)).toBe(false);
    expect(m.side).toBe(DoubleSide);
    expect(setPlanSides(m, false)).toBe(true);
    expect([m.side, m.transparent, m.forceSinglePass]).toEqual([FrontSide, false, false]);
    expect(setSides(m, SIDES_PLAN | SIDES_FADE, true)).toBe(true);
    expect(setSides(m, SIDES_PLAN | SIDES_FADE, false)).toBe(true);
    // setFade writes the shared uniform and says whether it changed.
    const storey = createStoreyUniforms();
    expect(setFade(storey, 0.25, 1)).toBe(true);
    expect(setFade(storey, 0.25, 1)).toBe(false);
    expect(storey.uFade.value.toArray()).toEqual([0.25, 1]);
    kit.dispose();
  });

  it('draws the ground grid after every opaque surface, so early depth testing rejects the ground it lies under', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    expect(DRAW_ORDER.surface).toBeLessThan(DRAW_ORDER.grid);
    expect(kit.gridMesh.renderOrder).toBe(DRAW_ORDER.grid);
    kit.dispose();
  });

  it('draws the façade ink blended, without depth writes, after Plan’s interior and before the glass in the transparent list', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const storey = createStoreyUniforms();
    const ink = kit.ink(storey);
    expect(ink.transparent).toBe(true);
    expect(ink.depthWrite).toBe(false);
    expect(ink.fog).toBe(true);
    // Both faces in one pass: one program, not a back pass and a front pass.
    expect(ink.forceSinglePass).toBe(true);
    // After Plan's two-sided interior (0, depth-writing: drawn after the ink it
    // painted over the half of a line overhanging a face), before the interior
    // glass (1, scene.ts) and Plan's marker (2, 3).
    expect(DRAW_ORDER.ink).toBeGreaterThan(0);
    expect(DRAW_ORDER.ink).toBeLessThan(1);
    // The building's own storey uniforms (Walk's façade mask, Plan) and the kit's shared ones.
    expect(ink.uniforms.uStoreyMask).toBe(storey.uStoreyMask);
    expect(ink.uniforms.uBand).toBe(storey.uBand);
    // Its building's cross-fade (P6): the lines arrive and leave with F's faces.
    expect(ink.uniforms.uFade).toBe(storey.uFade);
    expect(ink.fragmentShader).toContain('float level = uFade.y > 0.5 ? uFade.x : ( uFade.y < -0.5 ? 1.0 - uFade.x : 1.0 );');
    expect(ink.fragmentShader).toContain('ink.a * cover * fade * level');
    expect(ink.uniforms.uInkReach).toBe(kit.inkUniforms.uInkReach);
    kit.setInk(2.5, 1280, 720, 140, 0.5);
    expect(kit.inkUniforms.uInkWidth.value).toBe(2.5);
    expect(kit.inkUniforms.uInkViewport.value.toArray()).toEqual([1280, 720]);
    expect(kit.inkUniforms.uInkReach.value).toBe(140);
    // Segments clip just beyond the camera's own near plane.
    expect(kit.inkUniforms.uInkNear.value).toBeCloseTo(0.5005, 6);
    expect(kit.inkUniforms.uInkWobble.value).toBe(0);
    expect(kit.setInkWobble(0.4)).toBe(true);
    expect(kit.setInkWobble(0.4)).toBe(false);
    // Clamped to what P3 may set, and never negative.
    expect(kit.setInkWobble(5)).toBe(true);
    expect(kit.inkUniforms.uInkWobble.value).toBe(INK_WOBBLE_MAX_PX);
    kit.setInkWobble(-1);
    expect(kit.inkUniforms.uInkWobble.value).toBe(0);
    // One program source for every building's ink.
    const other = kit.ink(createStoreyUniforms());
    expect(other.vertexShader).toBe(ink.vertexShader);
    expect(other.fragmentShader).toBe(ink.fragmentShader);
    // Warm-up holds one object per program: two Lambert × two, the ink, the grid.
    expect(kit.warmup).toHaveLength(6);
    const inkWarmup = kit.warmup.filter((o) => (o as unknown as { material: { name?: string } }).material?.name === 'estate-ink');
    expect(inkWarmup).toHaveLength(1);
    kit.dispose();
  });
});

describe.skipIf(!hasGeometry)('the engine on the pack in public/estate/v1.3', () => {
  let pack: EstatePack;
  const decoded = new Map<string, DecodedParts>();
  const loader = createGlbLoader();

  const decode = async (path: string, kind: 'massing' | 'site' | 'f' | 'd', footprint?: PackBuilding['footprint']): Promise<DecodedParts> => {
    const payload = await readPayload(new Uint8Array(readFileSync(join(packDir, path))), path);
    expect(payload.kind).toBe('gltf');
    const gltf = await parseGlb(loader, payload.bytes);
    // F as streaming.ts decodes it: with the building's footprint, so its outline goes first.
    const parts = kind === 'massing' ? massingParts(gltf.scene)
      : kind === 'site' ? siteParts(gltf.scene)
        : kind === 'f' ? facadeParts(gltf.scene, footprint) : detailParts(gltf.scene);
    decoded.set(path, parts);
    return parts;
  };

  beforeAll(async () => {
    pack = parsePack(JSON.parse(readFileSync(join(packDir, packFile as string), 'utf8')));
    await decode(pack.massing!.path, 'massing');
    await decode(pack.site!.file.path, 'site');
    for (const site of pack.sites) {
      if (site.facade) await decode(site.facade.path, 'f', site.footprint);
      if (site.detail) await decode(site.detail.path, 'd');
    }
  }, 60_000);

  it('indexes every streamable file with its class, site and size', () => {
    const files = fileIndex(pack);
    expect(files.get(pack.massing!.path)).toMatchObject({ klass: 's0', site: null, stage: 'massing' });
    expect(files.get(pack.site!.file.path)).toMatchObject({ klass: 's0', site: null, stage: 'site' });
    const blk509 = pack.sites[ESTATE_SITE_IDS.indexOf('BLK_509')];
    expect(files.get(blk509.facade!.path)).toMatchObject({ klass: 'f', site: 'BLK_509', siteIndex: 8, bytes: blk509.facade!.bytes, label: 'STREAMING BLK 509 FAÇADE' });
  });

  it('splits the massing into one node per site and the site into ground, crowns and full trees', () => {
    const massing = decoded.get(pack.massing!.path);
    expect(massing?.kind).toBe('massing');
    if (massing?.kind !== 'massing') return;
    expect([...massing.bySite.keys()].sort()).toEqual([...ESTATE_SITE_IDS].sort());
    expect(massing.parts).toHaveLength(pack.massing!.prims);
    // Each mesh's feature edges' ink (ink.ts inkFromEdges): its child, uploaded with its part (bytes counted there).
    for (const node of massing.bySite.values()) {
      expect(node.ink).toHaveLength(node.parts.length);
      expect(node.inkSegments).toBeGreaterThan(0);
      node.parts.forEach((p, i) => {
        expect(node.ink[i].parent).toBe(p.object);
        expect(p.children).toEqual([node.ink[i]]);
        expect(p.bytes).toBe(gpuBytes(p.object) + gpuBytes(node.ink[i]));
      });
    }
    const site = decoded.get(pack.site!.file.path);
    if (site?.kind !== 'site') throw new Error('site file did not decode as the site');
    expect(site.quadrants).toHaveLength(pack.site!.quadrants.length);
    expect(site.species.map((s) => s.name).sort()).toEqual(pack.site!.trees.map((t) => t.species).sort());
    for (const s of site.species) {
      expect(s.full?.role).toBe('trees');
      expect(s.crown?.role).toBe('site');
    }
    // Ground and crowns upload before any full tree.
    const roles = site.parts.map((p) => p.role);
    expect(roles.lastIndexOf('site')).toBeLessThan(roles.indexOf('trees'));
    expect(site.parts).toHaveLength(pack.site!.file.prims);
  });

  // Aerial ink: each façade's outline (lib/estate/outline.ts, decoded with its footprint), the corner
  // pieces its triangles add (ink.ts cornerPieces) and each massing's feature edges (ink.ts
  // inkFromEdges), on the committed v1.3 pack. A REGRESSION SNAPSHOT of the classifier's output, not a
  // proof of what is a corner (tests/estate-outline.test.ts holds the rules on synthetic buildings):
  // a re-pack or a rule change moves it, and detail selection books it (levels.ts) and the caps
  // proof counts it. The slab blocks (509–511) take most of the pieces, a storey each at every
  // footprint vertex, since their LINES draw the corners only at the void deck and the parapet; the
  // car park's and the hawker centre's footprints are their sites' boxes, so the hall's outline is its
  // eaves and the car park's its box's corners and its tops. v1.3 (2026-11-28): the car park's massing
  // edges 460 → 442, its roof garden's trees re-shaped upstream; nothing else moved.
  const OUTLINES: Record<string, [outline: number, massingEdges: number, cornerPieces: number]> = {
    BLK_501: [334, 78, 31], BLK_502: [332, 78, 31], BLK_503: [410, 84, 57], BLK_504: [407, 84, 57], BLK_505: [455, 84, 63],
    BLK_506: [400, 78, 36], BLK_507: [674, 194, 165], BLK_508: [675, 194, 165], BLK_509: [1056, 252, 901], BLK_510: [908, 212, 776],
    BLK_511: [991, 230, 862], BLK_512: [502, 160, 134], MSCP_513: [198, 442, 28], NC_514: [142, 12, 3],
  };

  it('pins each façade’s outline and corner pieces and each massing’s feature edges, the outline a small share of F’s ink', () => {
    const massing = decoded.get(pack.massing!.path);
    if (massing?.kind !== 'massing') throw new Error('massing');
    const got: Record<string, [number, number, number]> = {};
    for (const s of pack.sites) {
      const f = decoded.get(s.facade!.path);
      if (f?.kind !== 'facade') throw new Error(`${s.id} façade`);
      got[s.id] = [f.outline, massing.bySite.get(s.id)!.inkSegments, f.segments - s.facade!.edges];
      // The pieces are all outline: the line work is the pack's, every segment of it.
      expect(f.segments - s.facade!.edges).toBeLessThanOrEqual(f.outline);
      // Each record says whether it is outline (its slot plus INK_OUTLINE_SLOT): the first `outline` are.
      const slot = f.edges[0].object.geometry.getAttribute('inkSlot');
      for (let i = 0; i < f.segments; i += 1) expect(slot.getX(i) >= INK_OUTLINE_SLOT).toBe(i < f.outline);
    }
    expect(got).toEqual(OUTLINES);
    const outline = Object.values(got).reduce((n, [o]) => n + o, 0);
    const all = pack.sites.reduce((n, s) => n + s.facade!.edges, 0);
    expect(outline).toBe(7_484);
    expect(outline / all).toBeLessThan(0.11);
    // The massing's quantisation scale is uniform (the feature-edge angle is measured in its stored frame).
    for (const node of massing.bySite.values()) {
      for (const p of node.parts) {
        p.object.updateWorldMatrix(true, false);
        const e = p.object.matrixWorld.elements;
        const sx = Math.hypot(e[0], e[1], e[2]);
        expect(Math.hypot(e[4], e[5], e[6])).toBeCloseTo(sx, 6);
        expect(Math.hypot(e[8], e[9], e[10])).toBeCloseTo(sx, 6);
      }
    }
  });

  it('gives each façade its node, triangle meshes and one edge part, and each detail file one part per batch', () => {
    for (const s of pack.sites) {
      const f = decoded.get(s.facade!.path);
      if (f?.kind !== 'facade') throw new Error(`${s.id} façade`);
      expect(f.node.name).toBe('facade');
      expect(f.meshes.length + f.edges.length).toBe(s.facade!.prims);
      expect(f.edges).toHaveLength(s.facade!.edges > 0 ? 1 : 0);
      // The LINES primitive became the ink: one quad instance per segment, under the facade node.
      for (const p of f.edges) {
        const g = p.object.geometry as InstancedBufferGeometry;
        expect(g.isInstancedBufferGeometry).toBe(true);
        // Every LINES segment, and the corner pieces its triangles add (the aerial ink's outline).
        expect(g.instanceCount).toBe(f.segments);
        expect(f.segments).toBeGreaterThanOrEqual(s.facade!.edges);
        expect(g.index!.count).toBe(3 * INK_TRIS_PER_SEGMENT);
        expect(p.object.parent).toBe(f.node);
        // 16 bytes a segment (the pack's 16-bit ends, storey, slot) plus the quad.
        expect(p.bytes).toBe(16 * f.segments + 4 * 3 * 4 + 6 * 2);
        expect(g.boundingSphere!.radius).toBeGreaterThan(0);
      }
      expect(f.node.getObjectsByProperty('isLineSegments', true)).toHaveLength(0);
      const d = decoded.get(s.detail!.path);
      if (d?.kind !== 'detail') throw new Error(`${s.id} detail`);
      expect(d.parts).toHaveLength(s.detail!.draws);
      for (const p of d.parts) {
        expect((p.object as InstancedMesh).isInstancedMesh).toBe(true);
        expect(p.object.geometry.getAttribute('_STOREY')).toBeTruthy();
        expect(p.bytes).toBeGreaterThan(0);
      }
      // The drawn D triangles add up to pack.json's (every instance counted).
      const drawn = d.parts.reduce((n, p) => {
        const mesh = p.object as InstancedMesh;
        const tris = (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3;
        return n + tris * mesh.count;
      }, 0);
      expect(drawn).toBe(s.detail!.tris);
    }
  });

  it('cross-fades a building between levels: both drawn, each fading material two-sided with its share, then whole again (P6)', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const scene = new EstateScene(pack, kit);
    const files = fileIndex(pack);
    for (const [path, parts] of decoded) {
      const info = files.get(path)!;
      scene.attach(path, parts, info.siteIndex >= 0 ? info.siteIndex : null);
      for (const p of parts.parts) p.uploaded = true;
    }
    const blk = scene.buildings[ESTATE_SITE_IDS.indexOf('BLK_509')];
    for (const b of scene.buildings) b.inView = true;
    const near = new Float64Array(14).fill(10);
    const at = (level: number) => ESTATE_SITE_IDS.map((_, i) => (i === blk.index ? level : LOD_MASSING));
    const kind = new Uint8Array(14);
    const amount = new Float32Array(14).fill(1);
    const fades = { kind, amount };
    const shown = (parts: readonly { object: { visible: boolean } }[]) => parts.length > 0 && parts.every((p) => p.object.visible);
    const hidden = (parts: readonly { object: { visible: boolean } }[]) => parts.every((p) => !p.object.visible);
    const fadeOf = (u: { uFade: { value: { x: number; y: number } } }) => [u.uFade.value.x, u.uFade.value.y];
    // D's uniforms share F's mask, band, cut and roof, with a uFade of their own.
    expect(blk.detailUniforms.uStoreyMask).toBe(blk.storey.uStoreyMask);
    expect(blk.detailUniforms.uPlanCut).toBe(blk.storey.uPlanCut);
    expect(blk.detailUniforms.uFade).not.toBe(blk.storey.uFade);
    expect((blk.materials.ink as unknown as { uniforms: Record<string, unknown> }).uniforms.uFade).toBe(blk.storey.uFade);

    scene.applyLevels(at(LOD_MASSING), true, near, 100, true, 100, fades);
    // Massing → D: the box goes out as F, its ink and D come in.
    kind[blk.index] = FADE_UP;
    amount[blk.index] = 0.4;
    scene.applyLevels(at(LOD_DETAIL), true, near, 100, true, 100, fades);
    expect(shown(blk.massing!.parts)).toBe(true);
    expect(shown(blk.facade!.meshes)).toBe(true);
    expect(shown(blk.facade!.edges)).toBe(true);
    expect(shown(blk.detail!.parts)).toBe(true);
    expect(fadeOf(blk.massingUniforms)).toEqual([Math.fround(0.4), -1]);
    expect(fadeOf(blk.storey)).toEqual([Math.fround(0.4), 1]);
    expect(fadeOf(blk.detailUniforms)).toEqual([Math.fround(0.4), 1]);
    for (const m of [blk.materials.massing, blk.materials.facade, blk.materials.detail]) {
      expect([m.side, m.transparent, m.forceSinglePass, m.depthWrite]).toEqual([DoubleSide, true, true, true]);
    }
    // Its other buildings were not touched.
    expect(scene.buildings[0].materials.massing.side).toBe(FrontSide);
    // Done: whole at D, every material back to the front-face opaque program.
    kind[blk.index] = FADE_NONE;
    amount[blk.index] = 1;
    scene.applyLevels(at(LOD_DETAIL), true, near, 100, true, 100, fades);
    expect(hidden(blk.massing!.parts)).toBe(true);
    for (const m of [blk.materials.massing, blk.materials.facade, blk.materials.detail]) expect([m.side, m.transparent]).toEqual([FrontSide, false]);
    expect(fadeOf(blk.storey)).toEqual([FADE_OFF.amount, FADE_OFF.sign]);

    // D → massing: F goes out (D at once), the box comes in; F stays seen until the fade ends.
    kind[blk.index] = FADE_DOWN;
    amount[blk.index] = 0.7;
    scene.applyLevels(at(LOD_MASSING), true, near, 100, true, 100, fades);
    expect(shown(blk.massing!.parts)).toBe(true);
    expect(shown(blk.facade!.meshes)).toBe(true);
    expect(hidden(blk.detail!.parts)).toBe(true);
    expect(fadeOf(blk.massingUniforms)).toEqual([Math.fround(0.7), 1]);
    expect(fadeOf(blk.storey)).toEqual([Math.fround(0.7), -1]);
    expect(fadeOf(blk.detailUniforms)).toEqual([FADE_OFF.amount, FADE_OFF.sign]);
    expect(blk.materials.detail.side).toBe(FrontSide);
    const seen: string[] = [];
    scene.markSeen({ seen: (id: string) => { seen.push(id); } } as unknown as Parameters<EstateScene['markSeen']>[0], 0);
    expect(seen).toContain(blk.facadeId);
    expect(seen).not.toContain(blk.detailId);

    // F → D: D alone comes in over a whole F.
    kind[blk.index] = FADE_DETAIL;
    amount[blk.index] = 0.2;
    scene.applyLevels(at(LOD_DETAIL), true, near, 100, true, 100, fades);
    expect(hidden(blk.massing!.parts)).toBe(true);
    expect(blk.materials.facade.side).toBe(FrontSide);
    expect(fadeOf(blk.storey)).toEqual([FADE_OFF.amount, FADE_OFF.sign]);
    expect(fadeOf(blk.detailUniforms)).toEqual([Math.fround(0.2), 1]);
    expect(blk.materials.detail.side).toBe(DoubleSide);
    // No fades at all (the old call): everything whole.
    scene.applyLevels(at(LOD_DETAIL), true, near, 100);
    expect(blk.materials.detail.side).toBe(FrontSide);
    expect(fadeOf(blk.detailUniforms)).toEqual([FADE_OFF.amount, FADE_OFF.sign]);
    kit.dispose();
  });

  it('places parts in the scene and shows exactly the level it is given', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const scene = new EstateScene(pack, kit);
    const files = fileIndex(pack);
    for (const [path, parts] of decoded) {
      const info = files.get(path)!;
      scene.attach(path, parts, info.siteIndex >= 0 ? info.siteIndex : null);
      for (const p of parts.parts) p.uploaded = true;
    }
    const blk = scene.buildings[ESTATE_SITE_IDS.indexOf('BLK_509')];
    expect(blk.group.position.toArray()).toEqual([blk.site.at[0], 0, -blk.site.at[1]]);
    // Every estate material shares one onBeforeCompile (one program per kind).
    expect(blk.materials.facade.onBeforeCompile).toBe(blk.materials.massing.onBeforeCompile);
    expect(blk.materials.ink.type).toBe('ShaderMaterial');

    const levels = ESTATE_SITE_IDS.map((_, i) => (i === blk.index ? LOD_DETAIL : i === 0 ? LOD_FACADE : LOD_MASSING));
    for (const b of scene.buildings) b.inView = true;
    for (const q of scene.quadrants) q.inView = true;
    const near = new Float64Array(14).fill(10);
    expect(scene.applyLevels(levels, true, near, 100)).toBe(14);
    const visible = (o: { visible: boolean }) => o.visible;
    expect(blk.massing!.parts.every((p) => !visible(p.object))).toBe(true);
    expect(blk.facade!.meshes.every((p) => visible(p.object))).toBe(true);
    expect(blk.facade!.edges.every((p) => visible(p.object))).toBe(true);
    // The ink leads the transparent list; the surfaces keep the opaque list's order.
    expect(blk.facade!.edges.every((p) => p.object.renderOrder === DRAW_ORDER.ink)).toBe(true);
    expect(blk.facade!.edges.every((p) => p.object.material === blk.materials.ink)).toBe(true);
    expect(blk.facade!.meshes.every((p) => p.object.renderOrder === DRAW_ORDER.surface)).toBe(true);
    expect(blk.detail!.parts.every((p) => visible(p.object))).toBe(true);
    expect(blk.materials.facade.polygonOffset).toBe(true);
    const first = scene.buildings[0];
    expect(first.detail!.parts.some((p) => visible(p.object))).toBe(false);
    const third = scene.buildings[2];
    expect(third.massing!.parts.every((p) => visible(p.object))).toBe(true);
    expect(third.facade!.meshes.some((p) => visible(p.object))).toBe(false);
    const massingLines = (b: typeof blk) => (b.materials.massing.userData.estate as { uMassingLines: { value: number } }).uMassingLines.value;
    expect(massingLines(third)).toBe(1);
    // Out of edge reach: no lines, no polygon offset, no massing storey lines.
    scene.applyLevels(levels, true, new Float64Array(14).fill(500), 100);
    expect(blk.facade!.edges.some((p) => visible(p.object))).toBe(false);
    expect(blk.materials.facade.polygonOffset).toBe(false);
    expect(massingLines(third)).toBe(0);
    // A tier without edges keeps the massing lines near (they are not edge lines).
    scene.applyLevels(levels, false, near, 100);
    expect(blk.facade!.edges.some((p) => visible(p.object))).toBe(false);
    expect(massingLines(third)).toBe(1);
    // The viewer's Edge lines off drops them too.
    scene.applyLevels(levels, false, near, 100, false);
    expect(massingLines(third)).toBe(0);
    scene.applyLevels(levels, false, near, 100);
    expect(massingLines(third)).toBe(1);
    // A notch's retreat: the ink's own reach shrinks while the storey lines keep theirs.
    scene.applyLevels(levels, true, near, 100, true, 5);
    expect(blk.facade!.edges.some((p) => visible(p.object))).toBe(false);
    expect(blk.materials.facade.polygonOffset).toBe(false);
    expect(massingLines(third)).toBe(1);
    // Same levels again: no swaps.
    expect(scene.applyLevels(levels, true, near, 100)).toBe(0);
    expect(blk.facade!.edges.every((p) => visible(p.object))).toBe(true);
    const inkCount = () => (blk.facade!.edges[0].object.geometry as InstancedBufferGeometry).instanceCount;
    expect(inkCount()).toBe(blk.facade!.segments);

    // Aerial ink: beyond the detail reach, within the outlines' (the fog's end), F draws its outline
    // alone — the same mesh, its instance count cut to the outline run at the buffer's head — and the
    // massing its feature edges.
    const far = new Float64Array(14).fill(500);
    scene.applyLevels(levels, true, far, 100, true, 100, null, 1000);
    expect(blk.facade!.outline).toBeGreaterThan(0);
    expect(blk.facade!.edges.every((p) => visible(p.object))).toBe(true);
    expect(inkCount()).toBe(blk.facade!.outline);
    expect(blk.materials.facade.polygonOffset).toBe(true);
    expect(third.massing!.ink.every(visible)).toBe(true);
    expect(third.massing!.ink.every((o) => o.material === third.materials.massingInk && o.renderOrder === DRAW_ORDER.ink)).toBe(true);
    // Every massing edge is an outline, by its record's slot.
    const massingSlot = third.massing!.ink[0].geometry.getAttribute('inkSlot');
    expect(massingSlot.getX(0)).toBeGreaterThanOrEqual(INK_OUTLINE_SLOT);
    // The massing ink reads the massing's own uFade (it fades with the box), F's ink F's.
    expect((third.materials.massingInk as ShaderMaterial).uniforms.uFade).toBe(third.massingUniforms.uFade);
    expect((third.materials.ink as ShaderMaterial).uniforms.uFade).toBe(third.storey.uFade);
    // Past the outlines' reach too: no ink at all.
    scene.applyLevels(levels, true, far, 100, true, 100, null, 400);
    expect(blk.facade!.edges.some((p) => visible(p.object))).toBe(false);
    expect(third.massing!.ink.some(visible)).toBe(false);
    // Edges off: none either, wherever the reaches stand.
    scene.applyLevels(levels, false, far, 100, true, 100, null, 1000);
    expect(blk.facade!.edges.some((p) => visible(p.object))).toBe(false);
    expect(third.massing!.ink.some(visible)).toBe(false);
    // Back within the detail reach: every segment again.
    scene.applyLevels(levels, true, near, 100, true, 100, null, 1000);
    expect(inkCount()).toBe(blk.facade!.segments);
    // A detail reach of 0 (a tier without line work) draws the outline alone, even where the box holds the eye.
    scene.applyLevels(levels, true, new Float64Array(14), 100, true, 0, null, 1000);
    expect(inkCount()).toBe(blk.facade!.outline);
    scene.applyLevels(levels, true, near, 100, true, 100, null, 1000);

    // Trees: within 80 m of the estate centre full, the rest crowns.
    scene.invalidateTrees();
    expect(scene.updateTrees(200, -200, 80)).toBe(true);
    const total = pack.site!.trees.reduce((n, t) => n + t.instances, 0);
    const counted = scene.species.reduce((n, s) => n + s.partition.nearCount + s.partition.farCount, 0);
    expect(counted).toBe(total);
    const nearTrees = scene.species.reduce((n, s) => n + s.partition.nearCount, 0);
    expect(nearTrees).toBeGreaterThan(0);
    expect(nearTrees).toBeLessThan(total);
    // P5's variation: each draw holds its trees, then their lobes (lib/estate/treeVariant.ts, by species order),
    // the far crowns theirs too, so a tree keeps its outline across the swap.
    let lobed = 0;
    scene.species.forEach((s, speciesIndex) => {
      const full = s.full!.object as InstancedMesh;
      const crown = s.crown!.object as InstancedMesh;
      const near = Array.from(s.partition.near.subarray(0, s.partition.nearCount));
      const lobes = near.reduce((n, i) => n + treeVariant(s.centres[2 * i], s.centres[2 * i + 1], speciesIndex).lobes, 0);
      expect(s.nearLobes).toBe(lobes);
      lobed += lobes;
      const far = Array.from(s.partition.far.subarray(0, s.partition.farCount));
      const farLobes = far.reduce((n, i) => n + treeVariant(s.centres[2 * i], s.centres[2 * i + 1], speciesIndex).lobes, 0);
      expect(s.farLobes).toBe(farLobes);
      expect(full.count).toBe(s.partition.nearCount + lobes);
      expect(crown.count).toBe(s.partition.farCount + farLobes);
      // Room for every lobe was made at decode, and booked in the part's bytes.
      expect(full.instanceMatrix.count).toBe(s.count * (1 + TREE_LOBES_MAX));
      expect(crown.instanceMatrix.count).toBe(s.count * (1 + TREE_LOBES_MAX));
      expect(s.full!.bytes).toBeGreaterThanOrEqual(s.count * (1 + TREE_LOBES_MAX) * (64 + 4));
      // The full tree and its far crown take the same varied matrix (the LOD swap changes only the mesh),
      // the foot stays where the pack put it, and the partition still reads the pack's translation.
      const fullM = full.instanceMatrix.array as Float32Array;
      const bytes = full.geometry.getAttribute('_STOREY').array as Uint8Array;
      for (let k = 0; k < near.length; k += 1) {
        const i = near[k];
        const v = treeVariant(s.centres[2 * i], s.centres[2 * i + 1], speciesIndex);
        for (let e = 0; e < 16; e += 1) expect(s.crownSource![16 * i + e]).toBeCloseTo(s.fullSource![16 * i + e], 5);
        // The near set carries the rim flag (_STOREY.w).
        expect(Array.from(bytes.subarray(4 * k, 4 * k + 4))).toEqual([0, v.tone + 1, 0, 1]);
        const m = fullM.subarray(16 * k, 16 * k + 16);
        expect(Array.from(m)).toEqual(Array.from(s.fullSource!.subarray(16 * i, 16 * i + 16)));
        // The foot (the bounding box's bottom centre, (0, −1, 0) in the quantised frame) stands on the pack's spot.
        expect(m[12] - m[4]).toBeCloseTo(s.centres[2 * i], 3);
        expect(m[14] - m[6]).toBeCloseTo(s.centres[2 * i + 1], 3);
        // Height against width is the variant's aspect.
        expect(Math.hypot(m[4], m[5], m[6]) / Math.hypot(m[0], m[1], m[2])).toBeCloseTo(v.aspect, 4);
      }
      for (let k = near.length; k < full.count; k += 1) expect(Array.from(bytes.subarray(4 * k + 2, 4 * k + 4))).toEqual([1, 1]);
      const crownBytes = crown.geometry.getAttribute('_STOREY').array as Uint8Array;
      for (let k = 0; k < crown.count; k += 1) {
        expect(crownBytes[4 * k + 2]).toBe(k < far.length ? 0 : 1);
        expect(crownBytes[4 * k + 3]).toBe(0);
      }
      // Only what is drawn goes up on a re-partition.
      if (full.count > 0) expect(full.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 * full.count }]);
      if (crown.count > 0) expect(crown.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 * crown.count }]);
    });
    expect(lobed).toBeGreaterThan(0);
    // A rewritten instanced set drops its sphere (three's sort depth), measured afresh at the next projection.
    for (const s of scene.species) (s.full!.object as InstancedMesh).computeBoundingSphere();
    scene.invalidateTrees();
    expect(scene.updateTrees(60, -60, 80)).toBe(true);
    const moved = scene.species.filter((s) => s.partition.nearCount > 0 || s.partition.farCount > 0);
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((s) => (s.full!.object as InstancedMesh).boundingSphere === null)).toBe(true);
    scene.invalidateTrees();
    expect(scene.updateTrees(200, -200, 80)).toBe(true);
    const reserve = scene.reserve({ tris: 0, draws: 0 });
    const quadTris = scene.quadrants.reduce((n, q) => n + q.tris, 0);
    const treeTris = scene.species.reduce((n, s) => n + (s.partition.nearCount + s.nearLobes) * s.fullTris + (s.partition.farCount + s.farLobes) * s.crownTris, 0);
    expect(reserve.tris).toBe(2 + quadTris + treeTris);
    expect(reserve.draws).toBe(1 + scene.quadrants.length + scene.species.filter((s) => s.partition.nearCount > 0).length + scene.species.filter((s) => s.partition.farCount > 0).length);
    // The quadrants' triangles are pack.json's.
    expect(quadTris).toBe(pack.site!.quadrants.reduce((n, q) => n + q.tris, 0));

    // A lost context: nothing on the GPU, nothing shown.
    scene.markAllNotUploaded([...decoded.values()].map((d) => d.parts));
    scene.applyLevels(levels, true, near, 100);
    expect(blk.facade!.meshes.some((p) => visible(p.object))).toBe(false);
    expect((scene.quadrants[0].part.object as Mesh).visible).toBe(false);
    kit.dispose();
  });
});
