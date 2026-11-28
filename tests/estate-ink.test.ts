import {
  BoxGeometry, BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, type InstancedBufferGeometry, type InterleavedBufferAttribute as IBA,
} from 'three';
import { describe, expect, it } from 'vitest';
import {
  INK_DEPTH_MARGIN_PX, INK_DEPTH_PULL_MAX, INK_FRAGMENT, INK_OUTLINE_SLOT, INK_STRIDE, INK_VERTEX, INK_WOBBLE_MAX_PX, MASSING_INK_ANGLE_DEG,
  cornerPieces, inkCounts, inkData, inkFromEdges, inkFromLines, inkGeometry, lineEnds, lineSource,
} from '../components/workbench/estate/engine/ink';
import { INK_RETREAT_MS, INK_TRIS_PER_SEGMENT, levelCosts } from '../components/workbench/estate/engine/levels';
import { gpuBytes } from '../components/workbench/estate/engine/parts';
import {
  INK_FULL_RATIO, OUTLINE_FULL_RATIO, inkAlongCoverage, inkCoverage, inkReachFade, outlineReachFade, stepInkReach,
} from '../lib/estate/inkFade';
import { PALETTE_SIZE } from '../lib/estate/palette';
import type { PackBuilding } from '../lib/estate/schema';

// The façade ink (engine/ink.ts, plan P2): an F file's LINES primitive turned
// into one screen-space quad per segment. These pin the pure parts: the
// segment records (ends, storey, slot), the instanced geometry, the
// replacement in the scene graph, the reference curves the shaders restate,
// and what detail selection books for it.

/** A LINES geometry like the pack's: interleaved 16-bit normalised positions (stride 4), u8 × 4 _meta, an index. */
const packLike = (positions: number[][], meta: number[][], index: number[]): BufferGeometry => {
  const stride = 4;
  const raw = new Int16Array(stride * positions.length);
  positions.forEach((p, i) => raw.set(p, stride * i));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new InterleavedBufferAttribute(new InterleavedBuffer(raw, stride), 3, 0, true));
  geometry.setAttribute('_meta', new BufferAttribute(new Uint8Array(meta.flat()), 4));
  geometry.setIndex(index);
  return geometry;
};

describe('the façade ink', () => {
  const positions = [[0, 0, 0], [100, 0, 0], [100, 200, 0], [-300, 32767, -32767]];
  const meta = [[30, 0, 2, 0], [30, 0, 2, 0], [30, 0, 5, 0], [29, 0, 5, 0]];

  it('turns each index pair into one segment record: both ends as stored, the storey and slot of its first end', () => {
    const data = inkData(lineSource(packLike(positions, meta, [0, 1, 1, 2, 2, 3])));
    expect(data.count).toBe(3);
    expect(data.array).toBeInstanceOf(Int16Array);
    expect(data.normalized).toBe(true);
    expect(data.array).toHaveLength(INK_STRIDE * 3);
    expect([...data.array.subarray(0, 8)]).toEqual([0, 0, 0, 2, 100, 0, 0, 30]);
    expect([...data.array.subarray(8, 16)]).toEqual([100, 0, 0, 2, 100, 200, 0, 30]);
    // The raw 16-bit values carry over untouched (the node's TRS dequantises them, as it did the line).
    expect([...data.array.subarray(16, 24)]).toEqual([100, 200, 0, 5, -300, 32767, -32767, 30]);
  });

  it('puts the outline segments first when given a mask, each run in source order, and counts them', () => {
    // Segments: 0 (0→1), 1 (1→2), 2 (2→3); 1 and 2 are outline.
    const data = inkData(lineSource(packLike(positions, meta, [0, 1, 1, 2, 2, 3])), [0, 1, 1]);
    expect(data.outline).toBe(2);
    // Outline records carry their flag in the slot: stored plus INK_OUTLINE_SLOT (the palette's size).
    expect(INK_OUTLINE_SLOT).toBe(PALETTE_SIZE);
    expect([...data.array.subarray(0, 8)]).toEqual([100, 0, 0, 2, 100, 200, 0, 30 + INK_OUTLINE_SLOT]);
    expect([...data.array.subarray(8, 16)]).toEqual([100, 200, 0, 5, -300, 32767, -32767, 30 + INK_OUTLINE_SLOT]);
    expect([...data.array.subarray(16, 24)]).toEqual([0, 0, 0, 2, 100, 0, 0, 30]);
    const geometry = inkGeometry(data);
    expect(inkCounts(geometry)).toEqual({ segments: 3, outline: 2 });
    // Without a mask, nothing is outline and the order is the source's.
    expect(inkData(lineSource(packLike(positions, meta, [0, 1, 1, 2]))).outline).toBe(0);
    // Extra records (F's corner pieces) join the outline run after the flagged segments, flagged too.
    const withExtra = inkData(lineSource(packLike(positions, meta, [0, 1, 1, 2, 2, 3])), [0, 1, 0], [7, 8, 9, 3, 7, 18, 9, 30]);
    expect(withExtra.count).toBe(4);
    expect(withExtra.outline).toBe(2);
    expect([...withExtra.array.subarray(0, 8)]).toEqual([100, 0, 0, 2, 100, 200, 0, 30 + INK_OUTLINE_SLOT]);
    expect([...withExtra.array.subarray(8, 16)]).toEqual([7, 8, 9, 3, 7, 18, 9, 30 + INK_OUTLINE_SLOT]);
    expect([...withExtra.array.subarray(16, 24)]).toEqual([0, 0, 0, 2, 100, 0, 0, 30]);
  });

  it('adds F’s triangle corners its LINES lack, in the line’s own frame and type, and draws none twice', () => {
    // A 2 × 2 m box of triangles, 6 m tall, quantised like F (int16 normalised under a node scaled 10):
    // its four vertical corners are feature edges; one LINES segment already draws the corner at (−1, −1) to 3 m.
    const node = new Group();
    node.scale.set(10, 10, 10);
    const box = new BoxGeometry(0.2, 0.6, 0.2).translate(0, 0.3, 0).toNonIndexed();
    const q = box.getAttribute('position');
    const stored = new Int16Array(q.count * 3);
    for (let i = 0; i < q.count * 3; i += 1) stored[i] = Math.round((q.array as Float32Array)[i] * 32767);
    const quantised = new BufferGeometry();
    quantised.setAttribute('position', new BufferAttribute(stored, 3, true));
    quantised.setAttribute('_meta', new BufferAttribute(new Uint8Array(q.count * 4).map((_, i) => (i % 4 === 2 ? 4 : 0)), 4));
    const mesh = new Mesh(quantised, new MeshBasicMaterial());
    const lineGeometry = new BufferGeometry();
    const c = Math.round(0.1 * 32767);
    lineGeometry.setAttribute('position', new BufferAttribute(new Int16Array([-c, 0, c, -c, Math.round(0.3 * 32767), c]), 3, true));
    lineGeometry.setAttribute('_meta', new BufferAttribute(new Uint8Array([30, 0, 1, 0, 30, 0, 1, 0]), 4));
    const lines = new LineSegments(lineGeometry, new LineBasicMaterial());
    node.add(mesh, lines);
    const footprint: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const pieces = cornerPieces(lines, [mesh], footprint, 30);
    expect(pieces.count).toBe(4);
    // Records in the line's stored frame: the corner's quantised ends, the triangle's storey, the line's slot.
    const corners = Array.from({ length: 4 }, (_, e) => [...pieces.records.subarray(8 * e, 8 * e + 8)]);
    expect(corners).toContainEqual([-c, 0, c, 4, -c, Math.round(0.6 * 32767), c, 30]);
    const ink = inkFromLines(lines, footprint, [mesh]);
    // The LINES segment covers half of its corner's run, so that corner's piece is drawn too (it covers less than 80 %);
    // all four corners plus the LINES segment itself are outline.
    expect(inkCounts(ink.geometry)).toEqual({ segments: 5, outline: 5 });
  });

  it('reads a LINES object’s ends block-local, through its world matrix', () => {
    const node = new Group();
    node.position.set(10, 0, 0);
    node.scale.set(2, 2, 2);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 2, 0]), 3));
    const lines = new LineSegments(geometry, new LineBasicMaterial());
    node.add(lines);
    const { ends, count } = lineEnds(lines);
    expect(count).toBe(2);
    expect([...ends]).toEqual([10, 0, 0, 12, 0, 0, 10, 2, 0, 10, 4, 0]);
  });

  it('draws a massing’s feature edges as ink, every segment an outline, a child of the mesh', () => {
    const mesh = new Mesh(new BoxGeometry(2, 4, 2), new MeshBasicMaterial());
    mesh.name = 'BLK_501_massing';
    const ink = inkFromEdges(mesh, 30);
    expect(ink.parent).toBe(mesh);
    expect(ink.name).toBe('BLK_501_massing_ink');
    // A box's 12 edges (its faces' diagonals are coplanar, under MASSING_INK_ANGLE_DEG).
    expect(MASSING_INK_ANGLE_DEG).toBe(30);
    expect(inkCounts(ink.geometry)).toEqual({ segments: 12, outline: 12 });
    const slot = ink.geometry.getAttribute('inkSlot') as IBA;
    expect(slot.getX(0)).toBe(30 + INK_OUTLINE_SLOT);
    expect((ink.geometry.getAttribute('inkStorey') as IBA).getX(0)).toBe(0);
    expect(ink.geometry.boundingSphere!.radius).toBeCloseTo(Math.hypot(1, 2, 1));
  });

  it('fades the outline by its own reach (the fog’s end) and the switch’s weight, and tells it from the line work by its slot', () => {
    expect(outlineReachFade(800, 800)).toBe(0);
    expect(outlineReachFade(800, 800 / OUTLINE_FULL_RATIO)).toBe(1);
    expect(outlineReachFade(800, 400)).toBe(1);
    expect(outlineReachFade(0, 10)).toBe(0);
    expect(OUTLINE_FULL_RATIO).toBeLessThan(INK_FULL_RATIO);
    expect(INK_VERTEX).toContain(`vInkOutline = inkSlot > ${(PALETTE_SIZE - 0.5).toFixed(1)} ? 1.0 : 0.0;`);
    expect(INK_VERTEX).toContain(`vInkSlot = inkSlot - vInkOutline * ${PALETTE_SIZE.toFixed(1)};`);
    expect(INK_VERTEX).not.toContain('gl_InstanceID');
    expect(INK_FRAGMENT).toContain(`smoothstep( 1.0, ${OUTLINE_FULL_RATIO}, uInkOutlineReach / d ) * uInkOutlineFade`);
  });

  it('reads an unindexed primitive as consecutive pairs, and float positions as floats', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 3));
    geometry.setAttribute('_meta', new BufferAttribute(new Uint8Array([30, 0, 7, 0, 30, 0, 7, 0, 30, 0, 9, 0, 30, 0, 9, 0]), 4));
    const data = inkData(lineSource(geometry));
    expect(data.count).toBe(2);
    expect(data.array).toBeInstanceOf(Float32Array);
    expect(data.normalized).toBe(false);
    expect([...data.array]).toEqual([0, 0, 0, 7, 1, 2, 3, 30, 4, 5, 6, 9, 7, 8, 9, 30]);
  });

  it('builds one quad (two triangles) instanced once per segment, its attributes over one interleaved buffer', () => {
    const data = inkData(lineSource(packLike(positions, meta, [0, 1, 2, 3])));
    const geometry = inkGeometry(data);
    expect(geometry.instanceCount).toBe(2);
    expect(geometry.index!.count / 3).toBe(INK_TRIS_PER_SEGMENT);
    expect(geometry.getAttribute('position').count).toBe(4);
    const a = geometry.getAttribute('inkA') as IBA;
    const b = geometry.getAttribute('inkB') as IBA;
    const storey = geometry.getAttribute('inkStorey') as IBA;
    const slot = geometry.getAttribute('inkSlot') as IBA;
    expect(a.data).toBe(b.data);
    expect(a.data).toBe(storey.data);
    expect(a.data.stride).toBe(INK_STRIDE);
    expect((a.data as unknown as { meshPerAttribute: number }).meshPerAttribute).toBe(1);
    expect(a.normalized).toBe(true);
    expect(storey.normalized).toBe(false);
    expect([storey.getX(0), storey.getX(1)]).toEqual([2, 5]);
    expect([slot.getX(0), slot.getX(1)]).toEqual([30, 30]);
    // GPU bytes: 16 a segment (16-bit), the quad's corners and indices once.
    expect(gpuBytes({ geometry })).toBe(16 * 2 + 4 * 3 * 4 + 6 * 2);
  });

  it('replaces the LineSegments in place: same parent, slot, name and transform; its geometry is let go', () => {
    const node = new Group();
    const before = new Group();
    const after = new Group();
    const source = packLike(positions, meta, [0, 1, 1, 2]);
    const lines = new LineSegments(source, new LineBasicMaterial());
    lines.name = 'facade_edges';
    lines.position.set(1, 2, 3);
    lines.scale.set(0.5, 0.5, 0.5);
    node.add(before, lines, after);
    let disposed = false;
    source.addEventListener('dispose', () => { disposed = true; });
    const ink = inkFromLines(lines);
    expect(node.children).toEqual([before, ink, after]);
    expect(lines.parent).toBeNull();
    expect(ink.name).toBe('facade_edges');
    expect(ink.position.toArray()).toEqual([1, 2, 3]);
    expect(ink.scale.toArray()).toEqual([0.5, 0.5, 0.5]);
    expect((ink.geometry as InstancedBufferGeometry).instanceCount).toBe(2);
    // The line's own bounds are three's sort depth, not the unit quad's.
    expect(ink.geometry.boundingSphere!.radius).toBeCloseTo(source.boundingSphere!.radius);
    expect(disposed).toBe(true);
  });

  it('fades by distance to nothing at the reach and whole from reach / 1.5 in, so the CPU gate there changes nothing', () => {
    expect(inkReachFade(100, 100)).toBe(0);
    expect(inkReachFade(100, 140)).toBe(0);
    expect(inkReachFade(100, 100 / INK_FULL_RATIO)).toBe(1);
    expect(inkReachFade(100, 10)).toBe(1);
    const mid = inkReachFade(100, 80);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    // A reach of 0 (the notch's retreat finished) draws nothing anywhere.
    expect(inkReachFade(0, 0.5)).toBe(0);
    expect(INK_FRAGMENT).toContain(`smoothstep( 1.0, ${INK_FULL_RATIO}, uInkReach / d )`);
    expect(INK_FRAGMENT).toContain('float d = max( vInkDistance, 1e-3 );');
  });

  it('covers a pixel by its overlap with the line: the coverage across a line integrates to its width', () => {
    for (const width of [1.25, 2.5]) {
      let sum = 0;
      for (let x = -4; x <= 4; x += 0.001) sum += inkCoverage(x, width) * 0.001;
      expect(sum).toBeCloseTo(width, 2);
      expect(inkCoverage(0, width)).toBe(1);
      expect(inkCoverage(width / 2 + 0.5, width)).toBe(0);
    }
    expect(INK_FRAGMENT).toContain('clamp( hw + 0.5 - across, 0.0, 1.0 )');
  });

  it('ends each segment butt-square, so segments meeting end to end cover the joint once between them, never twice', () => {
    // Inside the segment, whole; half a pixel past either end, none.
    expect(inkAlongCoverage(5, 10)).toBe(1);
    expect(inkAlongCoverage(-0.5, 10)).toBe(0);
    expect(inkAlongCoverage(10.5, 10)).toBe(0);
    expect(inkAlongCoverage(0, 10)).toBe(0.5);
    // Two collinear segments, [0, 7.3] and [7.3, 15]: every pixel centre along the run is covered exactly once.
    for (let px = 0.5; px < 14.5; px += 0.25) {
      expect(inkAlongCoverage(px, 7.3) + inkAlongCoverage(px - 7.3, 7.7)).toBeCloseTo(1, 9);
    }
    // A segment shorter than a pixel covers its length, not a whole pixel.
    expect(inkAlongCoverage(0.2, 0.4)).toBeCloseTo(0.4, 9);
    // The shader restates it, and runs its quad only 1 px past either end (the ramp's room).
    expect(INK_FRAGMENT).toContain('clamp( min( along + 0.5, vInkLength ) - max( along - 0.5, 0.0 ), 0.0, 1.0 )');
    expect(INK_VERTEX).toContain('dir * ( atA ? - 1.0 : 1.0 )');
  });

  it('moves its reach rather than setting it: over INK_RETREAT_MS, landing exactly, a cut when halted or on the first frame', () => {
    const reach = 300;
    // First frame (NaN) and motion halted: the target at once.
    expect(stepInkReach(Number.NaN, reach, reach, 0.016, INK_RETREAT_MS, false)).toBe(reach);
    expect(stepInkReach(reach, 0, reach, 0.016, INK_RETREAT_MS, true)).toBe(0);
    // A frame after rest (dt 0) does not move it.
    expect(stepInkReach(reach, 0, reach, 0, INK_RETREAT_MS, false)).toBe(reach);
    // A notch: off over INK_RETREAT_MS at 60 Hz, landing on exactly 0, so the core's `!==` stops the frames.
    let r = reach;
    let frames = 0;
    while (r !== 0 && frames < 100) { r = stepInkReach(r, 0, reach, 1 / 60, INK_RETREAT_MS, false); frames += 1; }
    expect(r).toBe(0);
    // 18 frames of 1/60 s, or 19 when the sum of float steps falls a hair short.
    expect(frames).toBeGreaterThanOrEqual(18);
    expect(frames).toBeLessThanOrEqual(19);
    // And back out.
    frames = 0;
    while (r !== reach && frames < 100) { r = stepInkReach(r, reach, reach, 1 / 60, INK_RETREAT_MS, false); frames += 1; }
    expect(r).toBe(reach);
    expect(frames).toBeGreaterThanOrEqual(18);
    expect(frames).toBeLessThanOrEqual(19);
    // Toon's 8 px → 6 px reach (a third farther) moves in a third of the time, never in one frame.
    const toon = (reach * 8) / 6;
    const next = stepInkReach(reach, toon, toon, 1 / 60, INK_RETREAT_MS, false);
    expect(next).toBeGreaterThan(reach);
    expect(next).toBeLessThan(toon);
  });

  it('masks by storey as the façade does, pulls toward the eye by a pixel footprint, clips at the near plane, and wobbles only by a static hash', () => {
    expect(INK_VERTEX).toContain('( inkStorey >= uStoreyMask.x && inkStorey <= uStoreyMask.y ) || inkStorey < uBand.x || inkStorey > uBand.y');
    // The pull: half the width plus a margin, as metres at that distance (P[1][1] · half the buffer height px per unit of depth), capped.
    expect(INK_VERTEX).toContain(`( hw + ${INK_DEPTH_MARGIN_PX}.0 ) / ( projectionMatrix[ 1 ][ 1 ] * halfView.y ), ${INK_DEPTH_PULL_MAX} )`);
    expect(INK_VERTEX).toContain('va.xyz *= pull;');
    // At 45° and 1080 px tall, a 1.25 px line pulls ~0.12 % of its distance: under half the old flat 0.3 %.
    const p11 = 1 / Math.tan((22.5 * Math.PI) / 180);
    expect((0.625 + INK_DEPTH_MARGIN_PX) / (p11 * 540)).toBeLessThan(0.0013);
    // Clipped at the camera's near plane (a uniform), after the pull, so a clipped end stays in front of it.
    expect(INK_VERTEX).toContain('float zNear = - uInkNear;');
    expect(INK_VERTEX.indexOf('va.xyz *= pull;')).toBeLessThan(INK_VERTEX.indexOf('bool aBehind'));
    // The wobble: a 2-D screen offset per end from a sin-free hash of the stored position, the same for every segment sharing it.
    expect(INK_VERTEX).toContain('inkHash( inkA * 4096.0 )');
    expect(INK_VERTEX).toContain('inkHash( inkB * 4096.0 )');
    expect(INK_VERTEX).not.toContain('sin(');
    expect(INK_VERTEX).toContain('uInkWobble');
    expect(INK_VERTEX).not.toMatch(/uTime|time/i);
    expect(INK_WOBBLE_MAX_PX).toBeLessThanOrEqual(0.6);
    // No discard: early depth testing everywhere but the two-sided programs (CLAUDE.md).
    expect(INK_FRAGMENT).not.toContain('discard');
  });

  it('books two triangles a segment on F while the ink draws, and nothing while it does not', () => {
    const site = {
      massing: { tris: 12 },
      facade: { tris: 1000, draws: 2, edges: 300 },
      detail: { tris: 500, draws: 3 },
    } as unknown as PackBuilding;
    const on = levelCosts(site, true);
    const off = levelCosts(site, false);
    expect(on.tris[1] - off.tris[1]).toBe(INK_TRIS_PER_SEGMENT * 300);
    expect(on.draws[1] - off.draws[1]).toBe(1);
    expect(on.tris[2] - off.tris[2]).toBe(INK_TRIS_PER_SEGMENT * 300);
    expect(on.tris[0]).toBe(off.tris[0]);
  });
});
