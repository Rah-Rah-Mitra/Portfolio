import { describe, expect, it } from 'vitest';
import { BoxGeometry } from 'three';
import { OUTLINE_FEATURE_DEG, OUTLINE_NEAR_M, OUTLINE_STEP_M, outlineMask, verticalFeatureEdges, type PlanPoint } from '../lib/estate/outline';

// The façade ink's outline subset (lib/estate/outline.ts): which of an F
// file's edge segments are the building's corners, roof line and base, drawn
// at any distance (engine/ink.ts), against the window and storey line work,
// drawn only within the detail reach. Synthetic buildings here; the counts on
// the real pack are pinned in tests/estate-engine-parts.test.ts.

/** Segments as outlineMask reads them: block-local three axes (x east, y up, z = −north). */
const segs = (list: Array<[number, number, number, number, number, number]>) => ({ ends: list.flat(), count: list.length });
/** A segment from estate plan points (x, north) at heights: three's z is −north. */
const seg = (ax: number, an: number, ay: number, bx: number, bn: number, by: number): [number, number, number, number, number, number] =>
  [ax, ay, -an, bx, by, -bn];

// A 10 × 10 m box, 3 storeys of 3 m, footprint −5…5.
const square: PlanPoint[] = [[-5, -5], [5, -5], [5, 5], [-5, 5]];

/** The box's line work: corner runs (one segment a storey), storey lines on each face, a window on the south face each storey. */
const box = () => {
  const list: Array<[number, number, number, number, number, number]> = [];
  const kinds: string[] = [];
  for (const [x, n] of square) {
    for (let s = 0; s < 3; s += 1) { list.push(seg(x, n, 3 * s, x, n, 3 * s + 3)); kinds.push('corner'); }
  }
  for (let level = 0; level <= 3; level += 1) {
    const y = 3 * level;
    for (let i = 0; i < 4; i += 1) {
      const [ax, an] = square[i];
      const [bx, bn] = square[(i + 1) % 4];
      list.push(seg(ax, an, y, bx, bn, y));
      kinds.push(level === 0 ? 'base' : level === 3 ? 'roof' : 'storey');
    }
  }
  for (let s = 0; s < 3; s += 1) {
    // A window 2 m wide on the south face, in its reveal 0.15 m in: sill, head and both jambs.
    const sill = 3 * s + 1;
    const head = 3 * s + 2.2;
    list.push(seg(-1, -4.85, sill, 1, -4.85, sill)); kinds.push('window');
    list.push(seg(-1, -4.85, head, 1, -4.85, head)); kinds.push('window');
    list.push(seg(-1, -4.85, sill, -1, -4.85, head)); kinds.push('window');
    list.push(seg(1, -4.85, sill, 1, -4.85, head)); kinds.push('window');
  }
  return { ...segs(list), kinds };
};

const flagged = (mask: Uint8Array, kinds: string[]) => {
  const out: Record<string, [number, number]> = {};
  kinds.forEach((k, i) => {
    out[k] ??= [0, 0];
    out[k][mask[i] ? 0 : 1] += 1;
  });
  return out;
};

describe('the façade outline subset', () => {
  it('keeps the corners, the roof line and the base; drops the storey lines and the windows', () => {
    const b = box();
    const mask = outlineMask(b.ends, b.count, square);
    expect(flagged(mask, b.kinds)).toEqual({
      corner: [12, 0],
      base: [4, 0],
      roof: [4, 0],
      storey: [0, 8],
      window: [0, 12],
    });
  });

  it('takes one run per corner: the longest within reach of the footprint vertex', () => {
    // A second, shorter run 0.2 m off one corner (a ledge's edge over two storeys), and one out of reach.
    const b = box();
    const extra = [seg(-4.8, -5.2, 0, -4.8, -5.2, 3), seg(-4.8, -5.2, 3, -4.8, -5.2, 6), seg(-5 - OUTLINE_NEAR_M - 0.1, -5, 0, -5 - OUTLINE_NEAR_M - 0.1, -5, 9)];
    const all = [...b.ends, ...extra.flat()];
    const mask = outlineMask(all, b.count + 3, square);
    expect([...mask.slice(b.count)]).toEqual([0, 0, 0]);
    expect(mask.slice(0, 12).every((f) => f === 1)).toBe(true);
  });

  it('follows the roof where it steps, and never takes a line alone on its wall', () => {
    // A lower wing to the east (roof at 6 m on the face x = 5 from n −5…0), and a lone line (a parking bay's marking).
    const b = box();
    const extra = [
      seg(5, -5, 6, 5, 0, 6), // its own roof's edge on that face, below the main roof where they overlap: not the top
      seg(20, 0, 0, 25, 0, 0), // alone
    ];
    const mask = outlineMask([...b.ends, ...extra.flat()], b.count + 2, square);
    expect([...mask.slice(b.count)]).toEqual([0, 0]);
    // A step taller than OUTLINE_STEP_M on a stretch nothing overlaps keeps both tops: one 3 m roof beyond the box, on its east face's line.
    const wing = [seg(5, 5.5, 0, 5, 9, 0), seg(5, 5.5, 3, 5, 9, 3)];
    const ring: PlanPoint[] = [[-5, -5], [5, -5], [5, 9], [-5, 9]];
    const m2 = outlineMask([...b.ends, ...wing.flat()], b.count + 2, ring);
    expect([...m2.slice(b.count)]).toEqual([1, 1]);
    expect(OUTLINE_STEP_M).toBeLessThan(3);
  });

  it('keeps a roof’s eaves wherever they stand, but a base only along the footprint ring', () => {
    // An open hall (the hawker centre's) in the middle of its site box: eaves at 9.3 m over the fascia's
    // lines at 8.0 and 8.2 m, nothing but columns below them; and a void-deck wall inside the ring, with its
    // base at 0 under a head at 3 m.
    const site: PlanPoint[] = [[-60, -24], [60, -24], [60, 24], [-60, 24]];
    const list = [
      seg(0, 8, 9.3, 50, 8, 9.3), seg(0, 8, 8.2, 50, 8, 8.2), seg(0, 8, 8.0, 50, 8, 8.0),
      seg(-20, 0, 0, -10, 0, 0), seg(-20, 0, 3, -10, 0, 3),
    ];
    const mask = outlineMask(list.flat(), list.length, site);
    expect([...mask]).toEqual([1, 0, 0, 0, 1]);
  });

  it('keeps one line of a parapet’s outer and inner edge: the higher, then the one nearer the ring', () => {
    const b = box();
    const parapet = [
      seg(-5, -4.8, 9, 5, -4.8, 9), // the inner edge, 0.2 m in, as high as the roof line: the outer one stays
      seg(-5, 4.8, 9.2, 5, 4.8, 9.2), // 0.2 m higher than the north roof line: it stays, that one goes
      seg(-2, -5.2, 9.1, -1, -5.2, 9.1), // a short bump beyond the ring: covers too little of the roof line to take it
    ];
    const mask = outlineMask([...b.ends, ...parapet.flat()], b.count + 3, square);
    const roof = b.kinds.flatMap((k, i) => (k === 'roof' ? [i] : []));
    // The square's ring runs S, E, N, W: the south roof line stays, the north one gives way.
    expect(roof.map((i) => mask[i])).toEqual([1, 1, 0, 1]);
    expect([...mask.slice(b.count)]).toEqual([0, 1, 1]);
  });

  it('adds the caller’s corner pieces where the LINES do not draw the corner, and never one twice', () => {
    // The box with no corner segments in its LINES but at its base storey, plus triangle corner pieces a storey each.
    const b = box();
    const lines = b.kinds.map((k, i) => (k === 'corner' && i % 3 !== 0 ? -1 : i)).filter((i) => i >= 0);
    const ends = lines.flatMap((i) => b.ends.slice(6 * i, 6 * i + 6));
    const pieces: number[] = [];
    for (const [x, n] of square) for (let st = 0; st < 3; st += 1) pieces.push(...seg(x, n, 3 * st, x, n, 3 * st + 3));
    // One piece away from every footprint vertex: never a corner.
    pieces.push(...seg(0, -5, 0, 0, -5, 9));
    const mask = outlineMask(ends, lines.length, square, pieces, 13);
    // The base storey's corner is in the LINES, so its piece is not drawn; the two above are.
    expect([...mask.slice(lines.length)]).toEqual([0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0]);
    // The LINES' own base-storey corner segments stay outline.
    expect(lines.filter((i, k) => b.kinds[i] === 'corner' && mask[k] === 1)).toHaveLength(4);
  });

  it('finds the vertical feature edges of a triangle set at the footprint’s vertices, joined by storey', () => {
    // A 10 × 10 m box 6 m tall, as two storeys of 3 m (each tagged with its storey), two-sided like F's
    // panels (every face doubled, reversed): its 4 corners, each in its two storey pieces.
    const storey = (y: number) => {
      const g = new BoxGeometry(10, 3, 10).translate(0, y + 1.5, 0).toNonIndexed();
      return [...(g.getAttribute('position').array as Float32Array)];
    };
    const one = [...storey(0), ...storey(3)];
    const back: number[] = [];
    for (let t = 0; t < one.length; t += 9) back.push(...one.slice(t, t + 3), ...one.slice(t + 6, t + 9), ...one.slice(t + 3, t + 6));
    const positions = [...one, ...back];
    const half = one.length / 3;
    const tag = (v: number) => ((v % half) < half / 2 ? 1 : 2);
    const pairs = verticalFeatureEdges(positions, null, square, tag);
    expect(pairs.length / 2).toBe(8);
    for (let k = 0; k < pairs.length; k += 2) {
      const [a, b] = [pairs[k], pairs[k + 1]];
      expect(Math.abs(Math.abs(positions[3 * a]) - 5)).toBeLessThan(1e-6);
      expect(positions[3 * b + 1] - positions[3 * a + 1]).toBeCloseTo(3);
    }
    // One storey's tag for both: each corner joins into one piece, 6 m tall.
    const joined = verticalFeatureEdges(positions, null, square);
    expect(joined.length / 2).toBe(4);
    expect(positions[3 * joined[1] + 1] - positions[3 * joined[0] + 1]).toBeCloseTo(6);
    // A footprint elsewhere: none. A flat wall (two coplanar faces meeting at a vertical edge): none.
    expect(verticalFeatureEdges(positions, null, [[40, 40], [50, 40], [50, 50]])).toHaveLength(0);
    const wall = [-5, 0, 5, 0, 0, 5, 0, 3, 5, 0, 0, 5, 5, 0, 5, 5, 3, 5, -5, 0, 5, 0, 3, 5, -5, 3, 5, 0, 0, 5, 5, 3, 5, 0, 3, 5];
    expect(verticalFeatureEdges(wall, null, [[0, -5]])).toHaveLength(0);
    expect(OUTLINE_FEATURE_DEG).toBe(30);
  });

  it('handles an empty set and a building whose lines are all at one height', () => {
    expect(outlineMask([], 0, square)).toHaveLength(0);
    const flat = segs([seg(-5, -5, 0, 5, -5, 0), seg(5, -5, 0, 5, 5, 0)]);
    expect([...outlineMask(flat.ends, flat.count, square)]).toEqual([0, 0]);
  });
});
