import {
  BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, Fog, FrontSide, HemisphereLight, InstancedBufferAttribute,
  InstancedMesh, Mesh, MeshLambertMaterial, PlaneGeometry, ShaderChunk, ShaderMaterial, Vector2,
  type IUniform, type Material, type Object3D, type WebGLProgramParametersWithUniforms,
} from 'three';
import { PALETTE_SIZE, extraSlot } from '../../../../lib/estate/palette';
import { MASK_OFF } from '../../../../lib/estate/storeys';
import {
  BAND_INNER_PX, BAND_OUTER_PX, GRID_FADE_END, GRID_FADE_START, INK_FULL_RATIO, TYPICAL_STOREY_M, glslFloat,
} from '../../../../lib/estate/inkFade';
import { ESTATE_LIGHT, toonBands } from '../../../../lib/estate/toon';
import { INK_WOBBLE_MAX_PX, createInkMaterial, createInkUniforms, inkGeometry, type InkUniforms } from './ink';
import type { EnginePalette } from './palette';

// Materials and lights from the design tokens (plan §7.3, decision C8). Every
// estate surface is MeshLambertMaterial({ flatShading }) extended by one shared
// onBeforeCompile: the colour is a lookup of the vertex's palette slot (_META.x)
// in the 32×1 token texture, and the switches are uniforms, not defines:
//   uStoreyMask  vec2   storeys [lo, hi] collapse (the façade mask, §7.5; P5
//                       drives it, MASK_OFF = (0, −1) hides nothing);
//   uBand        vec2   only storeys in [lo, hi] draw (interior furniture and
//                       residuals, P5; (0, 255) draws everything);
//   uPlanCut     float  the Plan cut height, world Y (P6; PLAN_CUT_OFF while
//                       off). Only the two-sided programs carry its discard
//                       and fill (#ifdef DOUBLE_SIDED): interior glass, and
//                       the planned building's interior while in Plan, which
//                       setPlanSides turns two-sided and transparent-sorted so
//                       it shares glass's programs. The front-face-only
//                       opaque programs every other draw uses carry no
//                       discard, so early depth testing is lost only there;
//   uMassingLines float antialiased ink at the storey floors, massing only;
//                       each pixel weighs it by the storey pitch it sees
//                       (lib/estate/inkFade.ts): none at uInkPx, whole at
//                       1.5 × uInkPx, so it fades in with distance;
//   uInkPx       float  the reach's storey height in device pixels (shared,
//                       with the toon uniforms);
//   uToon        float  toon shading on (1) or off (0), one uniform object every
//                       estate material shares, so one write flips the estate.
//                       With it on, a Lambert surface's lit colour is snapped
//                       to three flat bands of its token (uToonCuts and
//                       uToonLevels, from lib/estate/toon.ts toonBands over the
//                       scene's own light colours): the top band is the token
//                       itself. Glass (palette alpha below 1) keeps its light,
//                       the façade ink (its own unlit program, ink.ts) is not
//                       lit at all, and the Plan cut's poché fill still wins
//                       after it. The line work turns to ink with it: the
//                       façade ink and the massing's storey lines take the
//                       palette's cut slot (--color-accent-900) instead of the
//                       edge slot; a lit surface drawn in the edge slot (Plan's
//                       room marker) keeps it.
// A vertex's storey is _META.z on a Mesh and _STOREY.x on an InstancedMesh
// (D and furniture carry it per instance; P5 gives T its own).
//
// Because the switches are uniforms and every material shares one
// onBeforeCompile (three keys programs by its source), the whole estate draws
// with six programs: Lambert {Mesh, InstancedMesh} × {opaque, glass}, the
// façade ink (ink.ts: one ShaderMaterial source, antialiased screen-space
// quads) and the ground grid. Opaque draws front faces only, nearest first
// (renderer.ts nearestFirst; DRAW_ORDER puts the grid after the surfaces);
// glass (interior, P5) is two-sided in one pass, alpha from the palette, no
// depth write, and so sorted after every opaque draw and after the ink
// (DRAW_ORDER). Façade glass is an opaque slot.
//
// Plan's cut (P6, §7.3): above the cut every pixel of the planned building's
// interior is discarded, and where the cut opens a closed solid (a wall, a
// slab edge, a cabinet) the view looks into it and meets its back faces,
// which are filled flat with the palette's cut slot (--color-accent-900): the
// drawing's poché. Back faces only draw when the material is two-sided, and an
// opaque two-sided material would be a seventh and eighth program (three keys
// programs on side and on transparency), so in Plan the building's interior
// opaque materials become exactly glass's configuration bar depthWrite —
// two-sided, single pass, transparent-sorted, alpha 1 from the palette — and
// draw with glass's programs. Glass itself is never filled (its slot's alpha
// is below 1) and is drawn after them (renderOrder 1, scene.ts).

/**
 * renderOrder. In the opaque list, which draws nearest first (renderer.ts
 * nearestFirst): every surface, then the ground grid, last, so early depth
 * testing rejects the 4 km quad wherever the site or a building already covers
 * it. The façade ink (ink.ts) is blended, so it is in the transparent list,
 * which draws after every opaque draw whatever its renderOrder; `ink` puts it
 * after Plan's two-sided interior (renderOrder 0, which writes depth: drawn
 * after the ink, it painted over the half of a line that overhangs a face) and
 * before the interior glass (1) and Plan's marker (2 and 3), so the ink is
 * depth-tested against every surface that writes depth and glass blends over
 * the ink behind it. The faces it outlines are pushed back by polygonOffset
 * while it draws (scene.ts).
 */
export const DRAW_ORDER = Object.freeze({ ink: 0.5, surface: 0, grid: 1 });

/** A huge cut height: nothing is above it, so Plan's cut is off. */
export const PLAN_CUT_OFF = 1e9;
/** uBand when every storey draws. Storey bytes are 0–255 (T's 255 is masked per instance, P5). */
export const BAND_ALL = Object.freeze({ lo: 0, hi: 255 });
/** uMassingLines holds at most this many storey floors. */
export const MASSING_LINES_MAX = 32;

/** The per-building uniforms its F, D, ink (and P5 interior) materials share. */
export interface StoreyUniforms {
  uStoreyMask: IUniform<Vector2>;
  uBand: IUniform<Vector2>;
  uPlanCut: IUniform<number>;
}

export const createStoreyUniforms = (): StoreyUniforms => ({
  uStoreyMask: { value: new Vector2(MASK_OFF.lo, MASK_OFF.hi) },
  uBand: { value: new Vector2(BAND_ALL.lo, BAND_ALL.hi) },
  uPlanCut: { value: PLAN_CUT_OFF },
});

/** Toon shading's switch and bands, one object shared by every material of a kit. */
export interface ToonUniforms {
  uToon: IUniform<number>;
  uToonCuts: IUniform<Vector2>;
  uToonLevels: IUniform<Vector2>;
  /** Device pixels a storey spans at the ink reach: ink fades in from here (lib/estate/inkFade.ts). */
  uInkPx: IUniform<number>;
}

interface EstateUniforms extends StoreyUniforms, ToonUniforms {
  uPalette: IUniform;
  uMassingLines: IUniform<number>;
  uFfl: IUniform<Float32Array>;
  uFflCount: IUniform<number>;
}

const EDGE_SLOT = extraSlot('edge').toFixed(1);
const CUT_SLOT = extraSlot('cut').toFixed(1);
const SLOTS = PALETTE_SIZE.toFixed(1);

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute vec4 _meta;
#ifdef USE_INSTANCING
attribute vec4 _STOREY;
#endif
uniform vec2 uStoreyMask;
uniform vec2 uBand;
flat varying float vEstateSlot;
varying float vEstateY;`;

const VERTEX_BODY = /* glsl */ `#include <project_vertex>
vEstateSlot = _meta.x;
float estateStorey = _meta.z;
vec4 estateWorld = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
estateStorey = _STOREY.x;
estateWorld = instanceMatrix * estateWorld;
#endif
estateWorld = modelMatrix * estateWorld;
vEstateY = estateWorld.y;
if ( ( estateStorey >= uStoreyMask.x && estateStorey <= uStoreyMask.y ) || estateStorey < uBand.x || estateStorey > uBand.y ) {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
uniform sampler2D uPalette;
uniform float uMassingLines;
uniform float uFfl[ ${MASSING_LINES_MAX} ];
uniform int uFflCount;
uniform float uPlanCut;
uniform float uToon;
uniform vec2 uToonCuts;
uniform vec2 uToonLevels;
uniform float uInkPx;
flat varying float vEstateSlot;
varying float vEstateY;
vec4 estatePalette( float slot ) {
  return texture2D( uPalette, vec2( ( slot + 0.5 ) / ${SLOTS}, 0.5 ) );
}`;

const FRAGMENT_COLOUR = /* glsl */ `float estateInk = uToon > 0.5 ? ${CUT_SLOT} : ${EDGE_SLOT};
vec4 estateColour = estatePalette( vEstateSlot );
vec4 diffuseColor = vec4( estateColour.rgb, opacity * estateColour.a );
float estateSlope = fwidth( vEstateY );
if ( uMassingLines > 0.5 && estateSlope > 1e-4 ) {
  float estateFade = smoothstep( uInkPx, uInkPx * ${glslFloat(INK_FULL_RATIO)}, ${glslFloat(TYPICAL_STOREY_M)} / estateSlope );
  float estateHit = 0.0;
  for ( int i = 0; i < ${MASSING_LINES_MAX}; i ++ ) {
    if ( i >= uFflCount ) break;
    estateHit = max( estateHit, 1.0 - smoothstep( ${glslFloat(BAND_INNER_PX)}, ${glslFloat(BAND_OUTER_PX)}, abs( vEstateY - uFfl[ i ] ) / estateSlope ) );
  }
  diffuseColor.rgb = mix( diffuseColor.rgb, estatePalette( estateInk ).rgb, estateHit * estateFade );
}
#ifdef DOUBLE_SIDED
if ( vEstateY > uPlanCut ) discard;
#endif`;

// Toon shading, just before the lit colour is written (Lambert only; every
// estate material this patch serves is Lambert, the guard documents it): the light's ratio to the token (constant per face under
// flat shading and these two lights) snapped to one of three bands. No discard,
// so early depth testing stays; the branch is the same for every pixel of a draw.
const FRAGMENT_TOON = /* glsl */ `#ifdef LAMBERT
if ( uToon > 0.5 && estateColour.a > 0.99 ) {
  float estateLit = dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 );
  outgoingLight = diffuseColor.rgb * ( estateLit >= uToonCuts.x ? 1.0 : ( estateLit >= uToonCuts.y ? uToonLevels.x : uToonLevels.y ) );
}
#endif
`;

// After the lit colour is written: a back face of an opaque slot seen while the
// cut is on (uPlanCut below PLAN_CUT_OFF's 1e9) is the inside of a cut solid,
// filled flat (no light, so it reads as a section, not a surface).
const FRAGMENT_CUT_FILL = /* glsl */ `${FRAGMENT_TOON}#include <opaque_fragment>
#ifdef DOUBLE_SIDED
if ( uPlanCut < 1e8 && ! gl_FrontFacing && estateColour.a > 0.99 ) gl_FragColor.rgb = estatePalette( ${CUT_SLOT} ).rgb;
#endif`;

const DIFFUSE_LINE = 'vec4 diffuseColor = vec4( diffuse, opacity );';

// three's flat-shading normal is normalize( cross( dFdx( p ), dFdy( p ) ) ) of the
// view position. Where one screen derivative comes out exactly zero (seen on
// SwiftShader, the WebGL a GPU-blocklisted or VM visitor gets: an axis-aligned
// wall at eye-level pitch and a heading on a multiple of 90°), that is
// normalize( 0 ), NaN, and the face draws black — 17 % of the frame at Blk 509's
// stair 5 on the release pack. A zero cross product falls back to a normal
// facing the eye. The chunk is inlined with that one line swapped because
// onBeforeCompile sees `#include <normal_fragment_begin>`, not its text;
// FLAT_NORMAL_GUARDED being absent from the result means three changed the line
// (pinned in tests/estate-engine-parts.test.ts).
const FLAT_NORMAL_LINE = 'vec3 normal = normalize( cross( fdx, fdy ) );';
export const FLAT_NORMAL_GUARDED = 'vec3 estateFlat = cross( fdx, fdy ); vec3 normal = dot( estateFlat, estateFlat ) > 0.0 ? normalize( estateFlat ) : vec3( 0.0, 0.0, 1.0 );';
const NORMAL_BEGIN = ShaderChunk.normal_fragment_begin.replace(FLAT_NORMAL_LINE, FLAT_NORMAL_GUARDED);

// One function object for every estate material: three's program cache key
// includes customProgramCacheKey(), which defaults to this function's source,
// so materials that differ only in uniform values share their programs.
function estateOnBeforeCompile(this: Material, shader: WebGLProgramParametersWithUniforms) {
  const uniforms = (this.userData as { estate?: EstateUniforms }).estate;
  if (!uniforms) return;
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', VERTEX_HEAD)
    .replace('#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', FRAGMENT_HEAD)
    .replace(DIFFUSE_LINE, FRAGMENT_COLOUR)
    .replace('#include <normal_fragment_begin>', NORMAL_BEGIN)
    .replace('#include <opaque_fragment>', FRAGMENT_CUT_FILL);
}

// ---- the ground grid (§7.2: one quad, 10 m and 50 m lines) ------------------------------

const GRID_VERTEX = /* glsl */ `varying vec2 vGrid;
varying float vDepth;
void main() {
  vec4 world = modelMatrix * vec4( position, 1.0 );
  vGrid = world.xz;
  vec4 mv = viewMatrix * world;
  vDepth = - mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const GRID_FRAGMENT = /* glsl */ `uniform vec3 uBase;
uniform vec3 uMinor;
uniform vec3 uMajor;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vGrid;
varying float vDepth;
float gridLine( vec2 p, float pitch ) {
  vec2 q = p / pitch;
  vec2 w = max( fwidth( q ), vec2( 1e-6 ) );
  vec2 d = abs( fract( q - 0.5 ) - 0.5 ) / w;
  float fade = 1.0 - smoothstep( ${glslFloat(GRID_FADE_START)}, ${glslFloat(GRID_FADE_END)}, max( w.x, w.y ) );
  return ( 1.0 - min( min( d.x, d.y ), 1.0 ) ) * fade;
}
void main() {
  vec3 colour = mix( uBase, uMinor, gridLine( vGrid, 10.0 ) );
  colour = mix( colour, uMajor, gridLine( vGrid, 50.0 ) );
  float fogAmount = smoothstep( uFogNear, uFogFar, vDepth );
  gl_FragColor = vec4( mix( colour, uFogColor, fogAmount ), 1.0 );
  #include <colorspace_fragment>
}`;

/** The grid quad's size and where it sits: under the whole estate, a little below its lowest ground. */
export const GRID_SIZE_M = 4000;
export const GRID_Y = -0.5;

// ---- lights (§7.3) --------------------------------------------------------------------------

// three r155+ lights are physical: a Lambert face lit with irradiance E shows
// albedo · E / π. The two lights are scaled so an up-facing face reads at about
// its token's own value and walls fall off by orientation, never past the
// token's ramp neighbours.
// The rig's numbers live in lib/estate/toon.ts, which derives toon's bands from them.
export const HEMI_INTENSITY = ESTATE_LIGHT.hemisphere * Math.PI;
export const SUN_INTENSITY = ESTATE_LIGHT.sun * Math.PI;
/** The directional light comes from here (three world, normalised at use). */
export const SUN_DIRECTION = ESTATE_LIGHT.sunDirection;

export interface MaterialKit {
  palette: EnginePalette;
  /** Opaque Lambert for one building or the site. `ffl` turns on the massing storey lines. */
  opaque(storey: StoreyUniforms, ffl?: readonly number[]): MeshLambertMaterial;
  /** Interior glass (P5): two-sided in one pass, alpha from the palette, no depth write. */
  glass(storey: StoreyUniforms): MeshLambertMaterial;
  /** The façade ink for one building (ink.ts): its storey uniforms, the kit's shared ink uniforms. */
  ink(storey: StoreyUniforms): ShaderMaterial;
  grid: ShaderMaterial;
  gridMesh: Mesh;
  hemisphere: HemisphereLight;
  sun: DirectionalLight;
  fog: Fog;
  /** One object per program (§7.3 warm-up), with geometry carrying the attributes the shaders read. */
  warmup: Object3D[];
  /** Sets the fog range (§7.3) on the scene fog and the grid together. */
  setFog(near: number, far: number): void;
  /** Toon shading on or off for every material of the kit; returns whether it changed. */
  setToon(on: boolean): boolean;
  /** The storey height in device pixels at the ink reach (core.ts, per frame); returns whether it changed. */
  setInkPx(px: number): boolean;
  /**
   * The façade ink's per-frame state (core.ts): width (device px), the drawing
   * buffer, the reach in metres where it is gone (moved over a notch), and the
   * camera's near distance (segments are clipped just beyond it).
   */
  setInk(widthPx: number, viewportWidth: number, viewportHeight: number, reachM: number, nearM: number): void;
  /** The ink's static wobble, device pixels (0 straight; P3), clamped to 0…INK_WOBBLE_MAX_PX. Returns whether it changed. */
  setInkWobble(px: number): boolean;
  /** The shared toon uniforms (tests read them). */
  readonly toon: ToonUniforms;
  /** The shared ink uniforms (tests read them). */
  readonly inkUniforms: InkUniforms;
  dispose(): void;
}

const estateUniforms = (palette: EnginePalette, toon: ToonUniforms, storey: StoreyUniforms, ffl?: readonly number[]): EstateUniforms => {
  const table = new Float32Array(MASSING_LINES_MAX);
  const count = ffl ? Math.min(ffl.length, MASSING_LINES_MAX) : 0;
  for (let i = 0; i < count; i += 1) table[i] = (ffl as readonly number[])[i];
  return {
    ...storey,
    ...toon,
    uPalette: { value: palette.texture },
    uMassingLines: { value: count > 0 ? 1 : 0 },
    uFfl: { value: table },
    uFflCount: { value: count },
  };
};

const tag = <M extends Material>(material: M, uniforms: EstateUniforms): M => {
  material.userData.estate = uniforms;
  material.onBeforeCompile = estateOnBeforeCompile;
  return material;
};

// A one-triangle geometry with every attribute the estate shaders read.
const warmupGeometry = (instanced: boolean): BufferGeometry => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
  geometry.setAttribute('_meta', new BufferAttribute(new Uint8Array(12), 4));
  if (instanced) geometry.setAttribute('_STOREY', new InstancedBufferAttribute(new Uint8Array(4), 4));
  return geometry;
};

export const createMaterialKit = (palette: EnginePalette): MaterialKit => {
  const created: Material[] = [];
  const geometries: BufferGeometry[] = [];
  const keep = <M extends Material>(m: M): M => { created.push(m); return m; };
  const s = palette.scene;
  const bands = toonBands([s.skyLight.r, s.skyLight.g, s.skyLight.b], [s.groundLight.r, s.groundLight.g, s.groundLight.b]);
  const toon: ToonUniforms = {
    uToon: { value: 0 },
    uToonCuts: { value: new Vector2(bands.cuts[0], bands.cuts[1]) },
    uToonLevels: { value: new Vector2(bands.levels[0], bands.levels[1]) },
    uInkPx: { value: 8 },
  };

  const opaque = (storey: StoreyUniforms, ffl?: readonly number[]) => keep(tag(new MeshLambertMaterial({
    flatShading: true,
    fog: true,
    side: FrontSide,
  }), estateUniforms(palette, toon, storey, ffl)));

  const glass = (storey: StoreyUniforms) => keep(tag(new MeshLambertMaterial({
    flatShading: true,
    fog: true,
    side: DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
  }), estateUniforms(palette, toon, storey)));

  const inkUniforms = createInkUniforms();
  const ink = (storey: StoreyUniforms) => keep(createInkMaterial(palette.texture, toon, inkUniforms, storey));

  const fog = new Fog(s.fog.clone(), 150, 800);
  const grid = keep(new ShaderMaterial({
    vertexShader: GRID_VERTEX,
    fragmentShader: GRID_FRAGMENT,
    uniforms: {
      uBase: { value: s.background.clone() },
      uMinor: { value: s.gridMinor.clone() },
      uMajor: { value: s.gridMajor.clone() },
      uFogColor: { value: s.fog.clone() },
      uFogNear: { value: fog.near },
      uFogFar: { value: fog.far },
    },
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 4,
  }));
  const gridGeometry = new PlaneGeometry(GRID_SIZE_M, GRID_SIZE_M, 1, 1);
  gridGeometry.rotateX(-Math.PI / 2);
  geometries.push(gridGeometry);
  const gridMesh = new Mesh(gridGeometry, grid);
  gridMesh.name = 'groundGrid';
  gridMesh.frustumCulled = false;
  gridMesh.renderOrder = DRAW_ORDER.grid;
  gridMesh.position.set(200, GRID_Y, -200);
  gridMesh.updateMatrix();
  gridMesh.matrixAutoUpdate = false;

  const hemisphere = new HemisphereLight(s.skyLight.clone(), s.groundLight.clone(), HEMI_INTENSITY);
  const sun = new DirectionalLight(s.skyLight.clone(), SUN_INTENSITY);
  sun.position.set(SUN_DIRECTION[0], SUN_DIRECTION[1], SUN_DIRECTION[2]).normalize().multiplyScalar(1000);
  for (const light of [hemisphere, sun]) {
    light.updateMatrix();
    light.matrixAutoUpdate = false;
  }

  // Warm-up: one object per program. Their materials stay alive with the kit,
  // so the programs they compile are never released before the scene uses them.
  const dummyStorey = createStoreyUniforms();
  const meshGeometry = warmupGeometry(false);
  const instancedGeometry = warmupGeometry(true);
  geometries.push(meshGeometry, instancedGeometry);
  const instanced = (material: Material) => {
    const mesh = new InstancedMesh(instancedGeometry, material, 1);
    mesh.frustumCulled = false;
    return mesh;
  };
  const plain = (material: Material) => {
    const mesh = new Mesh(meshGeometry, material);
    mesh.frustumCulled = false;
    return mesh;
  };
  // The ink's own geometry kind (one segment), with the material config every building's ink has.
  const inkWarmupGeometry = inkGeometry({ array: new Float32Array([0, 0, 0, 0, 1, 0, 0, 30]), normalized: false, count: 1 });
  geometries.push(inkWarmupGeometry);
  const inkLines = new Mesh(inkWarmupGeometry, ink(dummyStorey));
  inkLines.frustumCulled = false;
  const warmupGrid = new Mesh(gridGeometry, grid);
  warmupGrid.frustumCulled = false;
  const warmup: Object3D[] = [
    plain(opaque(dummyStorey)),
    instanced(opaque(dummyStorey)),
    plain(glass(dummyStorey)),
    instanced(glass(dummyStorey)),
    inkLines,
    warmupGrid,
  ];
  for (const object of warmup) object.updateMatrixWorld(true);

  return {
    palette,
    opaque,
    glass,
    ink,
    grid,
    gridMesh,
    hemisphere,
    sun,
    fog,
    warmup,
    setFog(near: number, far: number) {
      fog.near = near;
      fog.far = far;
      grid.uniforms.uFogNear.value = near;
      grid.uniforms.uFogFar.value = far;
    },
    toon,
    inkUniforms,
    setInk(widthPx: number, viewportWidth: number, viewportHeight: number, reachM: number, nearM: number) {
      inkUniforms.uInkWidth.value = widthPx;
      inkUniforms.uInkViewport.value.set(viewportWidth, viewportHeight);
      inkUniforms.uInkReach.value = reachM;
      // A hair beyond the near plane, so a clipped end is never clipped again by the GPU.
      inkUniforms.uInkNear.value = nearM * 1.001;
    },
    setInkWobble(px: number) {
      const value = Math.min(Math.max(px, 0), INK_WOBBLE_MAX_PX);
      if (inkUniforms.uInkWobble.value === value) return false;
      inkUniforms.uInkWobble.value = value;
      return true;
    },
    setInkPx(px: number) {
      if (toon.uInkPx.value === px) return false;
      toon.uInkPx.value = px;
      return true;
    },
    setToon(on: boolean) {
      const value = on ? 1 : 0;
      if (toon.uToon.value === value) return false;
      toon.uToon.value = value;
      return true;
    },
    dispose() {
      for (const material of created) material.dispose();
      for (const geometry of geometries) geometry.dispose();
      palette.texture.dispose();
    },
  };
};

/**
 * The massing storey lines on or off (they only read while storeys are several
 * pixels apart; farther out 1 px lines merge into a dark box). A material made
 * without storey floors stays off. Returns whether it changed.
 */
export const setMassingLines = (material: Material, on: boolean): boolean => {
  const uniforms = (material.userData as { estate?: EstateUniforms }).estate;
  if (!uniforms) return false;
  const value = on && uniforms.uFflCount.value > 0 ? 1 : 0;
  if (uniforms.uMassingLines.value === value) return false;
  uniforms.uMassingLines.value = value;
  return true;
};

/**
 * Plan's sides (P6, header): `on` makes an opaque estate material two-sided,
 * single-pass and transparent-sorted (alpha stays 1, depth still written), so
 * it draws with glass's program and its back faces show the cut; off puts it
 * back. Returns whether it changed (three re-resolves the program once, from
 * its cache: nothing compiles).
 */
export const setPlanSides = (material: Material, on: boolean): boolean => {
  if ((material.side === DoubleSide) === on) return false;
  material.side = on ? DoubleSide : FrontSide;
  material.transparent = on;
  material.forceSinglePass = on;
  material.needsUpdate = true;
  return true;
};

/** Sets a uniforms object's Plan cut (world Y); PLAN_CUT_OFF turns it off. */
export const setPlanCut = (uniforms: StoreyUniforms, y: number): boolean => {
  if (uniforms.uPlanCut.value === y) return false;
  uniforms.uPlanCut.value = y;
  return true;
};

/** Sets a building's façade mask (P5): storeys lo…hi hidden; MASK_OFF hides none. */
export const setStoreyMask = (uniforms: StoreyUniforms, lo: number, hi: number): boolean => {
  const v = uniforms.uStoreyMask.value;
  if (v.x === lo && v.y === hi) return false;
  v.set(lo, hi);
  return true;
};
