import {
  BufferAttribute, DoubleSide, EdgesGeometry, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, Matrix4, Mesh, ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector2, Vector3,
  type BufferGeometry, type DataTexture, type IUniform, type LineSegments, type Material,
} from 'three';
import { INK_FULL_RATIO, OUTLINE_FULL_RATIO, glslFloat } from '../../../../lib/estate/inkFade';
import { outlineMask, verticalFeatureEdges, type PlanPoint } from '../../../../lib/estate/outline';
import { PALETTE_SIZE, extraSlot } from '../../../../lib/estate/palette';
import type { StoreyUniforms, ToonUniforms } from './materials';

// The façade's ink (plan P2): each segment of an F file's LINES primitive drawn
// as a screen-space quad of constant pixel width, antialiased analytically in
// the fragment shader, in place of the 1 px aliased GL line. One ShaderMaterial
// source for every building, so all ink is one program — the one the
// LineBasicMaterial used to be (still six programs).
//
// Geometry: an InstancedBufferGeometry on a plain Mesh (never an InstancedMesh,
// whose `instancing` key would be a different program). The base is one quad,
// four corners (t along 0…1, side ±1) and six indices; each instance is a
// segment, its two ends and its storey and slot interleaved in one buffer of
// the source's own component type (the pack's 16-bit normalised positions stay
// 16-bit: 16 bytes a segment), under the node whose TRS dequantises them, as
// the LineSegments was. The storey (the source vertex's _meta.z, the same for
// both ends of every segment in the pack) keeps the building's uStoreyMask and
// uBand working: Walk's façade mask and Plan's both hide exactly the band's
// lines, as they hid the band's GL lines.
//
// The vertex shader pulls both ends toward the eye (below), clips the segment
// at the camera's near plane (uInkNear, so an end beside the walker never
// projects through the eye), projects them, widens the quad across the
// segment's screen direction by half the width plus a 1 px margin for the
// coverage ramp, and runs it 1 px past either end for the ramp there. The
// pixel distances across and along reach the fragment shader screen-linear
// (each multiplied by the clip w, and w passed beside them). Coverage is the
// pixel's overlap with the line: across, a 1 px ramp at either edge
// (inkFade.ts inkCoverage); along, butt ends (inkAlongCoverage), so two
// segments meeting end to end share the joint's pixel rather than both
// covering it (square caps blended every joint twice and beaded a fading
// line). Times the reach fade (inkReachFade): none at uInkReach metres, where
// scene.ts stops drawing the building's ink, whole from uInkReach / 1.5 in.
// The fade is by distance from the eye, the very measure the CPU's reach test
// uses (eye to the building's nearest point), so nothing the CPU hides was
// still showing.
//
// uInkWobble (device px, 0 by default; P3 turns it on under toon, clamped to
// INK_WOBBLE_MAX_PX) moves each end on screen by a hash of that end's stored
// position: a 2-D offset, not one across the segment, so every segment meeting
// at a vertex moves it the same way whichever way each was stored, and a run
// stays joined. Static (no time term) and sin-free (a sine of a large argument
// is unreliable on mobile GPUs).
//
// Depth: ink writes none and is drawn in the transparent list after Plan's
// two-sided interior and before the interior glass (materials.ts
// DRAW_ORDER.ink): after every opaque surface, the ground grid and Plan's
// depth-writing interior, so it is tested against them all, and glass blends
// over the ink seen through it. To sit on the faces it outlines, each end is
// pulled toward the eye by the depth that half the line's width plus
// INK_DEPTH_MARGIN_PX spans on screen at its distance (a view-space scale, so
// the quad lands on the same pixels whatever the depth buffer's direction; a
// few pixels' footprint, not a share of the distance, so ink a metre behind a
// parapet at 300 m does not show through it), and the building's F and
// massing keep polygonOffset while their ink draws (scene.ts setOffset).

// Aerial ink (2026-11-28): the instance buffer holds the building's OUTLINE
// segments first (lib/estate/outline.ts: its corners, roof line and base, with
// the corner pieces F's LINES lack taken from its triangles' feature edges) and
// the window and storey line work after them; `outline` counts the first run.
// Within the detail reach (uInkReach) every segment draws; beyond it scene.ts
// sets geometry.instanceCount to the outline count (same mesh, same draw, same
// program). Each record says which it is: an outline's slot is stored plus
// INK_OUTLINE_SLOT (the palette's size), which the vertex shader takes off
// again, so the flag lives with the segment, whatever mesh holds it. The
// outlines fade by their own reach (uInkOutlineReach: the fog's end, core.ts)
// over OUTLINE_FULL_RATIO, so every building keeps a thin outline at any
// distance, and by uInkOutlineFade (the Edge lines switch, eased); the line
// work keeps its fade, gone by uInkReach, so the switch between all and
// outlines only happens where it already shows nothing. The massing's feature
// edges (inkFromEdges) are drawn the same way, every segment an outline.

/** Added to an outline segment's stored slot (the palette's size: no slot reaches it); the vertex shader takes it off. */
export const INK_OUTLINE_SLOT = PALETTE_SIZE;

/** Ink width in CSS pixels; the engine scales it by the pixel ratio. */
export const INK_WIDTH_CSS_PX = 1.25;
/** The largest wobble P3 may set, device pixels. */
export const INK_WOBBLE_MAX_PX = 0.6;
/**
 * Each end is drawn nearer the eye by the depth that half the line's width plus
 * this many device pixels spans on screen at its distance (a depth bias the
 * quad's width needs; at 45° and 1080 px tall, ~0.12 % of the distance).
 */
export const INK_DEPTH_MARGIN_PX = 1;
/** …never more than this share of the distance (a tiny stage before its first size). */
export const INK_DEPTH_PULL_MAX = 0.01;
/** Floats in one segment's interleaved record: A.xyz, storey, B.xyz, slot. */
export const INK_STRIDE = 8;

/** A segment set, as it goes to the GPU. */
export interface InkData {
  /** INK_STRIDE components per segment: ax, ay, az, storey, bx, by, bz, slot. */
  array: Int16Array | Float32Array;
  /** Positions are normalised integers (the source's KHR_mesh_quantization). */
  normalized: boolean;
  count: number;
  /** Segments [0, outline) are the outline (drawn at any distance), the rest line work. Default 0. */
  outline?: number;
}

/** What the conversion reads from a LINES primitive: raw position components, _meta and the index. */
export interface LineSource {
  /** Vertex count. */
  vertices: number;
  /** Raw (stored) position component c of vertex i. */
  position(i: number, c: number): number;
  /** _meta component c of vertex i (x slot, z storey). */
  meta(i: number, c: number): number;
  index: ArrayLike<number> | null;
  /** The stored positions' type: Int16Array keeps them 16-bit; anything else goes to float. */
  type: 'int16' | 'float';
  normalized: boolean;
}

/**
 * Pairs of a LINES primitive's vertices (indexed or not) as one record per
 * segment, ends and storey and slot from the source. With `outline` (one flag
 * a segment), the flagged segments come first, each run in source order, their
 * slots stored plus INK_OUTLINE_SLOT, and `outline` on the result counts them.
 * `extra` records (INK_STRIDE numbers each, in the source's frame and type,
 * slot unflagged) are outline segments of the caller's, written after the
 * flagged ones (F's corner pieces, inkFromLines). Pure: no GL.
 */
export const inkData = (source: LineSource, outline?: ArrayLike<number>, extra: ArrayLike<number> = []): InkData => {
  const lineCount = Math.floor((source.index ? source.index.length : source.vertices) / 2);
  const extraCount = Math.floor(extra.length / INK_STRIDE);
  const count = lineCount + extraCount;
  const array = source.type === 'int16' ? new Int16Array(INK_STRIDE * count) : new Float32Array(INK_STRIDE * count);
  const index = source.index;
  let outlined = 0;
  if (outline) for (let s = 0; s < lineCount; s += 1) if (outline[s]) outlined += 1;
  let nextOutline = 0;
  let nextDetail = outlined + extraCount;
  for (let s = 0; s < lineCount; s += 1) {
    const a = index ? index[2 * s] : 2 * s;
    const b = index ? index[2 * s + 1] : 2 * s + 1;
    const flagged = outline?.[s] ? 1 : 0;
    const o = INK_STRIDE * (flagged ? nextOutline++ : nextDetail++);
    for (let c = 0; c < 3; c += 1) {
      array[o + c] = source.position(a, c);
      array[o + 4 + c] = source.position(b, c);
    }
    array[o + 3] = source.meta(a, 2);
    array[o + 7] = source.meta(a, 0) + flagged * INK_OUTLINE_SLOT;
  }
  for (let e = 0; e < extraCount; e += 1) {
    const o = INK_STRIDE * (outlined + e);
    for (let c = 0; c < INK_STRIDE; c += 1) array[o + c] = extra[INK_STRIDE * e + c];
    array[o + 7] += INK_OUTLINE_SLOT;
  }
  return { array, normalized: source.type === 'int16' && source.normalized, count, outline: outlined + extraCount };
};

type RawAttribute = (BufferAttribute | InterleavedBufferAttribute) & { isInterleavedBufferAttribute?: boolean };

/** Reads an attribute's stored components (not denormalised), interleaved or not. */
const rawReader = (attribute: RawAttribute): ((i: number, c: number) => number) => {
  if (attribute.isInterleavedBufferAttribute) {
    const ia = attribute as InterleavedBufferAttribute;
    const array = ia.data.array as ArrayLike<number>;
    const stride = ia.data.stride;
    const offset = ia.offset;
    return (i, c) => array[i * stride + offset + c];
  }
  const array = attribute.array as ArrayLike<number>;
  const size = attribute.itemSize;
  return (i, c) => array[i * size + c];
};

/** A LINES geometry's source for inkData. */
export const lineSource = (geometry: BufferGeometry): LineSource => {
  const position = geometry.getAttribute('position') as RawAttribute;
  const meta = geometry.getAttribute('_meta') as RawAttribute | undefined;
  const stored = (position.isInterleavedBufferAttribute
    ? (position as InterleavedBufferAttribute).data.array
    : position.array) as unknown;
  const int16 = stored instanceof Int16Array;
  const raw = rawReader(position);
  const denormalised = (i: number, c: number) => (c === 0 ? position.getX(i) : c === 1 ? position.getY(i) : position.getZ(i));
  const metaRaw = meta ? rawReader(meta) : () => 0;
  return {
    vertices: position.count,
    position: int16 ? raw : denormalised,
    meta: metaRaw,
    index: geometry.index ? (geometry.index.array as ArrayLike<number>) : null,
    type: int16 ? 'int16' : 'float',
    normalized: position.normalized,
  };
};

/**
 * A LINES object's segments as block-local ends (6 numbers a segment, three's
 * axes), for outline.ts: dequantised through the object's world matrix in its
 * decoded file, whose root is block-local (the building's group places it).
 */
export const lineEnds = (lines: LineSegments): { ends: Float64Array; count: number } => {
  const geometry = lines.geometry;
  const position = geometry.getAttribute('position');
  const index = geometry.index ? (geometry.index.array as ArrayLike<number>) : null;
  const count = Math.floor((index ? index.length : position.count) / 2);
  lines.updateWorldMatrix(true, false);
  const ends = new Float64Array(6 * count);
  const v = new Vector3();
  for (let s = 0; s < count; s += 1) {
    for (let e = 0; e < 2; e += 1) {
      v.fromBufferAttribute(position, index ? index[2 * s + e] : 2 * s + e).applyMatrix4(lines.matrixWorld);
      ends[6 * s + 3 * e] = v.x;
      ends[6 * s + 3 * e + 1] = v.y;
      ends[6 * s + 3 * e + 2] = v.z;
    }
  }
  return { ends, count };
};

/**
 * F's corner pieces its LINES lack (outline.ts verticalFeatureEdges over its
 * triangle `meshes`, block-local through their world matrices): candidate
 * ends for outlineMask's `extra`, and ink records in `lines`' own frame and
 * stored type (dequantised through the mesh, requantised through the line:
 * one lattice in every v1.2 F file, so the copy is exact), the storey the
 * triangle's _meta, `slot` the line work's.
 */
export const cornerPieces = (
  lines: LineSegments, meshes: readonly Mesh[], footprint: readonly PlanPoint[], slot: number,
): { ends: Float64Array; records: Float64Array; count: number } => {
  const stored = lines.geometry.getAttribute('position') as RawAttribute;
  const storedArray = (stored.isInterleavedBufferAttribute ? (stored as InterleavedBufferAttribute).data.array : stored.array) as unknown;
  const int16 = storedArray instanceof Int16Array;
  const scale = int16 && stored.normalized ? 32767 : 1;
  const quantise = (x: number) => (int16 ? Math.max(-32767, Math.min(32767, Math.round(x * scale))) : x);
  lines.updateWorldMatrix(true, false);
  const toLine = new Matrix4().copy(lines.matrixWorld).invert();
  const ends: number[] = [];
  const records: number[] = [];
  const v = new Vector3();
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    const position = geometry.getAttribute('position');
    if (!position) continue;
    const meta = geometry.getAttribute('_meta') as RawAttribute | undefined;
    const metaRaw = meta ? rawReader(meta) : () => 0;
    mesh.updateWorldMatrix(true, false);
    const local = new Float64Array(3 * position.count);
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      local[3 * i] = v.x;
      local[3 * i + 1] = v.y;
      local[3 * i + 2] = v.z;
    }
    const index = geometry.index ? (geometry.index.array as ArrayLike<number>) : null;
    const pairs = verticalFeatureEdges(local, index, footprint, (i) => metaRaw(i, 2));
    for (let k = 0; k < pairs.length; k += 2) {
      const a = pairs[k];
      const b = pairs[k + 1];
      ends.push(local[3 * a], local[3 * a + 1], local[3 * a + 2], local[3 * b], local[3 * b + 1], local[3 * b + 2]);
      v.set(local[3 * a], local[3 * a + 1], local[3 * a + 2]).applyMatrix4(toLine);
      records.push(quantise(v.x), quantise(v.y), quantise(v.z), metaRaw(a, 2));
      v.set(local[3 * b], local[3 * b + 1], local[3 * b + 2]).applyMatrix4(toLine);
      records.push(quantise(v.x), quantise(v.y), quantise(v.z), slot);
    }
  }
  return { ends: Float64Array.from(ends), records: Float64Array.from(records), count: ends.length / 6 };
};

/** The ink geometry for a segment set: the base quad and one instance per segment. */
export const inkGeometry = (data: InkData): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();
  // Corners: x = t (0 at A, 1 at B), y = side. Counter-clockwise for any segment direction.
  geometry.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
  geometry.setIndex(new BufferAttribute(new Uint16Array([0, 2, 1, 1, 2, 3]), 1));
  const buffer = new InstancedInterleavedBuffer(data.array, INK_STRIDE, 1);
  geometry.setAttribute('inkA', new InterleavedBufferAttribute(buffer, 3, 0, data.normalized));
  geometry.setAttribute('inkStorey', new InterleavedBufferAttribute(buffer, 1, 3, false));
  geometry.setAttribute('inkB', new InterleavedBufferAttribute(buffer, 3, 4, data.normalized));
  geometry.setAttribute('inkSlot', new InterleavedBufferAttribute(buffer, 1, 7, false));
  geometry.instanceCount = data.count;
  geometry.userData.inkSegments = data.count;
  geometry.userData.inkOutline = data.outline ?? 0;
  return geometry;
};

/** An ink geometry's segment and outline counts (inkGeometry wrote them). */
export const inkCounts = (geometry: BufferGeometry): { segments: number; outline: number } => ({
  segments: (geometry.userData.inkSegments as number | undefined) ?? 0,
  outline: (geometry.userData.inkOutline as number | undefined) ?? 0,
});

/**
 * An F file's LineSegments as ink: a Mesh in its place under the same parent,
 * with its name and transform (the dequantisation is the parent's), and the
 * line's own bounding sphere as three's sort depth. With the building's
 * `footprint`, its outline segments (outline.ts) go first in the buffer, the
 * corner pieces of F's triangle `meshes` among them (cornerPieces). The line's
 * geometry and placeholder material were never on the GPU; both are disposed.
 */
export const inkFromLines = (lines: LineSegments, footprint?: readonly PlanPoint[], meshes: readonly Mesh[] = []): Mesh => {
  const source = lines.geometry;
  if (!source.boundingSphere) source.computeBoundingSphere();
  const lineData = lineSource(source);
  let mask: Uint8Array | undefined;
  const extra: number[] = [];
  if (footprint) {
    const { ends, count } = lineEnds(lines);
    const slot = lineData.vertices > 0 ? lineData.meta(0, 0) : extraSlot('edge');
    const corners = cornerPieces(lines, meshes, footprint, slot);
    mask = outlineMask(ends, count, footprint, corners.ends, corners.count);
    for (let e = 0; e < corners.count; e += 1) {
      if (mask[count + e]) for (let c = 0; c < INK_STRIDE; c += 1) extra.push(corners.records[INK_STRIDE * e + c]);
    }
  }
  const geometry = inkGeometry(inkData(lineData, mask, extra));
  geometry.boundingSphere = (source.boundingSphere as Sphere).clone();
  const mesh = new Mesh(geometry, lines.material as Material);
  mesh.name = lines.name;
  mesh.position.copy(lines.position);
  mesh.quaternion.copy(lines.quaternion);
  mesh.scale.copy(lines.scale);
  mesh.updateMatrix();
  const parent = lines.parent;
  if (parent) {
    const at = parent.children.indexOf(lines);
    parent.remove(lines);
    parent.add(mesh);
    // Keep document order (the part order the scheduler uploads in).
    parent.children.splice(parent.children.indexOf(mesh), 1);
    parent.children.splice(at, 0, mesh);
  }
  source.dispose();
  return mesh;
};

/** The dihedral angle above which a massing edge is a feature edge (drawn as ink), degrees. */
export const MASSING_INK_ANGLE_DEG = 30;

/**
 * A massing Mesh's feature edges (faces meeting at more than
 * MASSING_INK_ANGLE_DEG: its corners, roof line and base, three's
 * EdgesGeometry rule) as ink, every segment an outline: a child of the mesh,
 * so it moves with it and is hidden with it. Positions stay in the mesh's
 * stored frame (float: EdgesGeometry denormalises them), the mesh's TRS
 * dequantising both; storey 0 (the massing's uniforms are never masked), the
 * edge slot. Its material is the mesh's placeholder until the scene gives it
 * the building's massing ink.
 */
export const inkFromEdges = (mesh: Mesh, slot: number): Mesh => {
  const edges = new EdgesGeometry(mesh.geometry, MASSING_INK_ANGLE_DEG);
  const position = edges.getAttribute('position');
  const data = inkData({
    vertices: position.count,
    position: (i, c) => position.getComponent(i, c),
    meta: (_i, c) => (c === 0 ? slot : 0),
    index: null,
    type: 'float',
    normalized: false,
  }, new Uint8Array(Math.floor(position.count / 2)).fill(1));
  const geometry = inkGeometry(data);
  edges.dispose();
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  geometry.boundingSphere = (mesh.geometry.boundingSphere as Sphere).clone();
  const ink = new Mesh(geometry, mesh.material as Material);
  ink.name = `${mesh.name}_ink`;
  mesh.add(ink);
  return ink;
};

// ---- the material ----------------------------------------------------------------

/** The ink uniforms every ink material of a kit shares (core.ts sets them per frame). */
export interface InkUniforms {
  /** Line width, device pixels. */
  uInkWidth: IUniform<number>;
  /** End offset across the segment, device pixels (0: straight). */
  uInkWobble: IUniform<number>;
  /** Metres from the eye where ink is gone (scaled to 0 and back over a tier notch). */
  uInkReach: IUniform<number>;
  /** The drawing buffer, device pixels. */
  uInkViewport: IUniform<Vector2>;
  /** The camera's near distance, metres: segments are clipped there. */
  uInkNear: IUniform<number>;
  /** Metres from the eye where the outlines are gone: the fog's end (core.ts). */
  uInkOutlineReach: IUniform<number>;
  /** The outlines' weight, 0…1: the Edge lines switch, eased over INK_RETREAT_MS (core.ts). */
  uInkOutlineFade: IUniform<number>;
}

export const createInkUniforms = (): InkUniforms => ({
  uInkWidth: { value: INK_WIDTH_CSS_PX },
  uInkWobble: { value: 0 },
  uInkReach: { value: 0 },
  uInkViewport: { value: new Vector2(1, 1) },
  uInkNear: { value: 0.01 },
  uInkOutlineReach: { value: 0 },
  uInkOutlineFade: { value: 1 },
});

const EDGE_SLOT = extraSlot('edge').toFixed(1);
const CUT_SLOT = extraSlot('cut').toFixed(1);
const SLOTS = PALETTE_SIZE.toFixed(1);
/** Stored slots above this are outlines (INK_OUTLINE_SLOT added). */
const OUTLINE_SLOT_EDGE = (INK_OUTLINE_SLOT - 0.5).toFixed(1);

export const INK_VERTEX = /* glsl */ `attribute vec3 inkA;
attribute vec3 inkB;
attribute float inkStorey;
attribute float inkSlot;
uniform vec2 uStoreyMask;
uniform vec2 uBand;
uniform vec2 uInkViewport;
uniform float uInkWidth;
uniform float uInkWobble;
uniform float uInkNear;
flat varying float vInkSlot;
flat varying float vInkOutline;
flat varying float vInkLength;
varying vec3 vInk;
varying float vInkDistance;
#include <fog_pars_vertex>
vec2 inkHash( vec3 p ) {
  vec3 q = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.xx + q.yz ) * q.zy ) * 2.0 - 1.0;
}
void main() {
  vInkOutline = inkSlot > ${OUTLINE_SLOT_EDGE} ? 1.0 : 0.0;
  vInkSlot = inkSlot - vInkOutline * ${SLOTS};
  vec2 halfView = 0.5 * uInkViewport;
  float hw = 0.5 * uInkWidth;
  float pull = 1.0 - min( ( hw + ${glslFloat(INK_DEPTH_MARGIN_PX)} ) / ( projectionMatrix[ 1 ][ 1 ] * halfView.y ), ${glslFloat(INK_DEPTH_PULL_MAX)} );
  vec4 va = modelViewMatrix * vec4( inkA, 1.0 );
  vec4 vb = modelViewMatrix * vec4( inkB, 1.0 );
  va.xyz *= pull;
  vb.xyz *= pull;
  float zNear = - uInkNear;
  bool aBehind = va.z > zNear;
  bool bBehind = vb.z > zNear;
  if ( aBehind && ! bBehind ) va = mix( vb, va, ( zNear - vb.z ) / ( va.z - vb.z ) );
  if ( bBehind && ! aBehind ) vb = mix( va, vb, ( zNear - va.z ) / ( vb.z - va.z ) );
  vec4 ca = projectionMatrix * va;
  vec4 cb = projectionMatrix * vb;
  float wobble = uInkWobble * ${glslFloat(Math.SQRT1_2)};
  vec2 sa = ca.xy / ca.w * halfView + inkHash( inkA * 4096.0 ) * wobble;
  vec2 sb = cb.xy / cb.w * halfView + inkHash( inkB * 4096.0 ) * wobble;
  vec2 d = sb - sa;
  float len = length( d );
  vec2 dir = len > 1e-4 ? d / len : vec2( 1.0, 0.0 );
  vec2 across = vec2( - dir.y, dir.x );
  float wide = hw + 1.0;
  bool atA = position.x < 0.5;
  vec4 c = atA ? ca : cb;
  vec2 s = ( atA ? sa : sb ) + across * ( position.y * wide ) + dir * ( atA ? - 1.0 : 1.0 );
  c.xy = s / halfView * c.w;
  gl_Position = c;
  vInkLength = len;
  vInk = vec3( position.y * wide * c.w, ( atA ? - 1.0 : len + 1.0 ) * c.w, c.w );
  vec4 mvPosition = atA ? va : vb;
  vInkDistance = length( mvPosition.xyz );
  if ( ( aBehind && bBehind ) || ( inkStorey >= uStoreyMask.x && inkStorey <= uStoreyMask.y ) || inkStorey < uBand.x || inkStorey > uBand.y ) {
    gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  }
  #include <fog_vertex>
}`;

export const INK_FRAGMENT = /* glsl */ `uniform sampler2D uPalette;
uniform float uToon;
uniform float uInkWidth;
uniform float uInkReach;
uniform float uInkOutlineReach;
uniform float uInkOutlineFade;
uniform vec2 uFade;
flat varying float vInkSlot;
flat varying float vInkOutline;
flat varying float vInkLength;
varying vec3 vInk;
varying float vInkDistance;
#include <fog_pars_fragment>
void main() {
  float hw = 0.5 * uInkWidth;
  float across = abs( vInk.x / vInk.z );
  float along = vInk.y / vInk.z;
  float cover = clamp( hw + 0.5 - across, 0.0, 1.0 ) * clamp( min( along + 0.5, vInkLength ) - max( along - 0.5, 0.0 ), 0.0, 1.0 );
  float d = max( vInkDistance, 1e-3 );
  float fade = vInkOutline > 0.5
    ? smoothstep( 1.0, ${glslFloat(OUTLINE_FULL_RATIO)}, uInkOutlineReach / d ) * uInkOutlineFade
    : smoothstep( 1.0, ${glslFloat(INK_FULL_RATIO)}, uInkReach / d );
  float inkSlot = abs( vInkSlot - ${EDGE_SLOT} ) < 0.5 ? ( uToon > 0.5 ? ${CUT_SLOT} : ${EDGE_SLOT} ) : vInkSlot;
  vec4 ink = texture2D( uPalette, vec2( ( inkSlot + 0.5 ) / ${SLOTS}, 0.5 ) );
  float level = uFade.y > 0.5 ? uFade.x : ( uFade.y < -0.5 ? 1.0 - uFade.x : 1.0 );
  gl_FragColor = vec4( ink.rgb, ink.a * cover * fade * level );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * One building's ink material: its storey uniforms, the kit's palette, toon
 * switch and ink uniforms (shared objects, so one write reaches every
 * building), and fog. Blended, no depth write, both faces (the quad's winding
 * is fixed, but a degenerate projection must not cull it) in one pass:
 * `forceSinglePass` is ShaderMaterial's default, stated so that a transparent
 * two-sided ink never becomes a back pass and a front pass (two programs,
 * seven in all). Its building's uFade (P6) scales the alpha by F's share of the
 * pixels while F cross-fades, so the lines arrive and leave with the faces
 * rather than in one frame. Which segments are outlines is in the records
 * (INK_OUTLINE_SLOT): nothing of it is per material.
 */
export const createInkMaterial = (palette: DataTexture, toon: ToonUniforms, ink: InkUniforms, storey: StoreyUniforms): ShaderMaterial =>
  new ShaderMaterial({
    name: 'estate-ink',
    vertexShader: INK_VERTEX,
    fragmentShader: INK_FRAGMENT,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uStoreyMask: storey.uStoreyMask,
      uBand: storey.uBand,
      uFade: storey.uFade,
      uPalette: { value: palette },
      uToon: toon.uToon,
      ...ink,
    },
    fog: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
