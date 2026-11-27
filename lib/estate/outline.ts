// The façade ink's outline subset (aerial ink): which of an F file's edge
// segments are the building's silhouette — its corners, its roof line and its
// base — rather than the window and storey line work. Beyond the detail reach
// (where that line work has faded out, engine/ink.ts) the engine draws only
// these, out to the fog's end, so every building keeps a thin outline at any
// distance, as the illustration does.
//
// F's edges are axis-aligned segments (vertical, or level along a wall). A
// segment is an outline when it is
//  - level, and the highest (or lowest) on its plan line where it runs: level
//    segments in one direction whose plan lines lie within OUTLINE_NEAR_M of
//    each other are one wall's line work (its face and its window reveals), and
//    where two overlap along it by more than OVERLAP_M, the one more than
//    OUTLINE_STEP_M below (above) the other is not the top (base). What is left
//    is the parapet's top, the roof structures' tops and eaves and the base
//    line, wherever the height steps — never a storey line or a window head,
//    which always have the parapet above them on their wall. A top may stand
//    anywhere (the hawker hall's eaves stand tens of metres inside its site
//    box, the footprint the pack gives it, over open sides with only columns
//    below them); a base must run along the footprint ring (OUTLINE_EDGE_M), so
//    the void deck's inner walls do not draw theirs. Of a wall's tops (bases)
//    within OUTLINE_STEP_M of each other — a parapet's outer and inner edge,
//    0.2 m apart — one is kept where it covers most of the other: the highest
//    (lowest), then the one nearer the ring;
//  - vertical, at a corner: of the vertical runs (every vertical segment at
//    one plan point, within OUTLINE_RUN_SNAP_M) within OUTLINE_NEAR_M of a
//    vertex of the pack's footprint ring, the longest (one run a corner: a
//    point block's corner carries two to four parallel runs, its wall face,
//    finish and ledge, a few centimetres apart, that read as one line far off).
//    The slab blocks' F LINES carry vertical edges only at the void deck and
//    the parapet (their typical storeys hold none), so the caller adds
//    candidates of its own (`extra`): the vertical feature edges of F's own
//    triangles at the footprint's vertices (verticalFeatureEdges), where its
//    wall faces meet. An extra piece is kept when its run is the corner's and
//    the LINES do not already draw most of it there.
// Everything else (diagonals, window jambs) is detail. The car park's and the
// hawker centre's footprints are their sites' boxes, so their corners are those
// boxes' (the car park's own; the hawker hall has none there, only its eaves):
// nothing is drawn F does not hold.
// Pure: no GL, no DOM; the engine feeds it F's dequantised segments.

/** Plan distance within which level lines are one wall's, and a corner run belongs to a footprint vertex, metres. */
export const OUTLINE_NEAR_M = 0.6;
/** A base line runs within this plan distance of the footprint ring (both ends), metres. */
export const OUTLINE_EDGE_M = 1.0;
/** Vertical segments within this plan distance are one run, metres. */
export const OUTLINE_RUN_SNAP_M = 0.05;
/** A level line this far above (below) another on its wall, where they overlap, keeps that one off the roof (base) line, metres. */
export const OUTLINE_STEP_M = 0.35;
/** Two faces meeting at more than this many degrees make a feature edge (verticalFeatureEdges; the massing's ink uses the same rule). */
export const OUTLINE_FEATURE_DEG = 30;
/** Segments shorter than this in plan count as vertical (and rises under it as level), metres. */
const AXIS_EPS_M = 0.02;
/** Two lines must overlap along their wall by this much for one to hide the other, metres. */
const OVERLAP_M = 0.05;
/** A top (base) gives way to another only where that one covers this share of it; an extra corner piece is drawn where the LINES cover less than this share of it. */
const COVER_SHARE = 0.8;
/** Level lines whose directions differ by less than this many degrees share a wall direction. */
const DIRECTION_BUCKET_DEG = 1;

/** Plan point (x east, y north) of the footprint ring, block-local. */
export type PlanPoint = readonly [number, number];

/**
 * Which segments are outline. `ends` holds 6 numbers a segment, block-local in
 * three's axes (x east, y up, z south: z = −north), A then B; `extra` (the
 * same layout, `extraCount` segments) are the caller's candidate corner
 * verticals (F's triangle feature edges, verticalFeatureEdges), which take part
 * in the corner pass only. Returns one flag a segment (1 outline): the `count`
 * segments', then the extras'. Runs once per F file, at decode.
 */
export const outlineMask = (
  ends: ArrayLike<number>, count: number, footprint: readonly PlanPoint[], extra: ArrayLike<number> = [], extraCount = 0,
): Uint8Array => {
  const out = new Uint8Array(count + extraCount);
  if (count + extraCount === 0) return out;
  // Plan distance from (x, z) (three axes) to the footprint ring.
  const ringDistance = (x: number, z: number): number => {
    let best = Infinity;
    const n = footprint.length;
    for (let k = 0; k < n; k += 1) {
      const [x1, y1] = footprint[k];
      const [x2, y2] = footprint[(k + 1) % n];
      const ex = x2 - x1;
      const ey = y2 - y1;
      const ee = ex * ex + ey * ey;
      const t = ee > 0 ? Math.min(1, Math.max(0, ((x - x1) * ex + (-z - y1) * ey) / ee)) : 0;
      best = Math.min(best, Math.hypot(x - x1 - t * ex, -z - y1 - t * ey));
    }
    return best;
  };
  const onBoundary = (s: number): boolean => {
    const o = 6 * s;
    return ringDistance(ends[o], ends[o + 2]) <= OUTLINE_EDGE_M && ringDistance(ends[o + 3], ends[o + 5]) <= OUTLINE_EDGE_M;
  };
  const midRing = (s: number): number => {
    const o = 6 * s;
    return ringDistance((ends[o] + ends[o + 3]) / 2, (ends[o + 2] + ends[o + 5]) / 2);
  };

  // Level lines, grouped by direction; within a direction sorted by offset across it.
  // Per line: segment, offset, t0, t1 (along the direction), y.
  const byDirection = new Map<number, number[]>();
  for (let s = 0; s < count; s += 1) {
    const o = 6 * s;
    if (Math.abs(ends[o + 1] - ends[o + 4]) >= AXIS_EPS_M) continue;
    const dx = ends[o + 3] - ends[o];
    const dz = ends[o + 5] - ends[o + 2];
    const len = Math.hypot(dx, dz);
    if (len < AXIS_EPS_M) continue;
    let angle = (Math.atan2(dz, dx) * 180) / Math.PI;
    if (angle < 0) angle += 180;
    const bucket = Math.round(angle / DIRECTION_BUCKET_DEG) % Math.round(180 / DIRECTION_BUCKET_DEG);
    const theta = (bucket * DIRECTION_BUCKET_DEG * Math.PI) / 180;
    const ux = Math.cos(theta);
    const uz = Math.sin(theta);
    const ta = ends[o] * ux + ends[o + 2] * uz;
    const tb = ends[o + 3] * ux + ends[o + 5] * uz;
    const offset = -ends[o] * uz + ends[o + 2] * ux;
    let list = byDirection.get(bucket);
    if (!list) { list = []; byDirection.set(bucket, list); }
    list.push(s, offset, Math.min(ta, tb), Math.max(ta, tb), ends[o + 1]);
  }
  for (const flat of byDirection.values()) {
    const m = flat.length / 5;
    const order = Array.from({ length: m }, (_, i) => i).sort((a, b) => flat[5 * a + 1] - flat[5 * b + 1]);
    // Per sorted position: 1 a top, −1 a base, 0 neither.
    const role = new Int8Array(m);
    let lo = 0;
    for (let p = 0; p < m; p += 1) {
      const i = 5 * order[p];
      const offset = flat[i + 1];
      const t0 = flat[i + 2];
      const t1 = flat[i + 3];
      const y = flat[i + 4];
      while (flat[5 * order[lo] + 1] < offset - OUTLINE_NEAR_M) lo += 1;
      let above = false;
      let below = false;
      for (let q = lo; q < m && !(above && below); q += 1) {
        const j = 5 * order[q];
        if (flat[j + 1] > offset + OUTLINE_NEAR_M) break;
        if (j === i || Math.min(t1, flat[j + 3]) - Math.max(t0, flat[j + 2]) <= OVERLAP_M) continue;
        if (flat[j + 4] > y + OUTLINE_STEP_M) above = true;
        if (flat[j + 4] < y - OUTLINE_STEP_M) below = true;
      }
      // The top of a wall has line work below it and none above; its base the reverse. A line alone
      // on its wall (a parking bay's marking, a stall's counter) is neither.
      if (below && !above) role[p] = 1;
      else if (above && !below && onBoundary(flat[i])) role[p] = -1;
    }
    // One of a wall's tops (bases) where several lie within OUTLINE_STEP_M of each other: a candidate
    // gives way to another of its role that covers most of it and stands higher (lower), or as high and
    // nearer the ring, or as near and first.
    lo = 0;
    for (let p = 0; p < m; p += 1) {
      const i = 5 * order[p];
      const offset = flat[i + 1];
      while (flat[5 * order[lo] + 1] < offset - OUTLINE_NEAR_M) lo += 1;
      const sign = role[p];
      if (sign === 0) continue;
      const t0 = flat[i + 2];
      const t1 = flat[i + 3];
      const y = flat[i + 4];
      let yields = false;
      for (let q = lo; q < m && !yields; q += 1) {
        const j = 5 * order[q];
        if (flat[j + 1] > offset + OUTLINE_NEAR_M) break;
        if (q === p || role[q] !== sign) continue;
        if (Math.min(t1, flat[j + 3]) - Math.max(t0, flat[j + 2]) < COVER_SHARE * (t1 - t0)) continue;
        const dy = sign * (flat[j + 4] - y);
        if (dy > AXIS_EPS_M) yields = true;
        else if (dy >= -AXIS_EPS_M) {
          const ri = midRing(flat[i]);
          const rj = midRing(flat[j]);
          yields = rj < ri - 1e-3 || (Math.abs(rj - ri) <= 1e-3 && flat[j] < flat[i]);
        }
      }
      if (!yields) out[flat[i]] = 1;
    }
  }

  // Vertical runs, keyed by their snapped plan point: total length and a representative point. Extras
  // count toward their run's length like any segment.
  const at = (s: number, c: number): number => (s < count ? ends[6 * s + c] : extra[6 * (s - count) + c]);
  const runKey = (x: number, z: number) => `${Math.round(x / OUTLINE_RUN_SNAP_M)}|${Math.round(z / OUTLINE_RUN_SNAP_M)}`;
  const runs = new Map<string, { x: number; z: number; length: number }>();
  const vertical = (s: number) =>
    Math.hypot(at(s, 0) - at(s, 3), at(s, 2) - at(s, 5)) < AXIS_EPS_M && Math.abs(at(s, 1) - at(s, 4)) >= AXIS_EPS_M;
  const total = count + extraCount;
  for (let s = 0; s < total; s += 1) {
    if (!vertical(s)) continue;
    const key = runKey(at(s, 0), at(s, 2));
    let run = runs.get(key);
    if (!run) { run = { x: at(s, 0), z: at(s, 2), length: 0 }; runs.set(key, run); }
    run.length += Math.abs(at(s, 1) - at(s, 4));
  }
  // One run per footprint vertex: the longest within reach of it (ties: the nearer).
  const corners = new Set<string>();
  for (const [vx, vy] of footprint) {
    let best: string | null = null;
    let bestLength = 0;
    let bestDistance = Infinity;
    for (const [key, run] of runs) {
      const d = Math.hypot(run.x - vx, run.z + vy);
      if (d > OUTLINE_NEAR_M) continue;
      if (run.length > bestLength + 1e-6 || (Math.abs(run.length - bestLength) <= 1e-6 && d < bestDistance)) {
        best = key;
        bestLength = run.length;
        bestDistance = d;
      }
    }
    if (best) corners.add(best);
  }
  // The LINES' spans in each corner run, so an extra piece over them is not drawn twice.
  const spans = new Map<string, number[]>();
  for (let s = 0; s < count; s += 1) {
    if (!vertical(s)) continue;
    const key = runKey(at(s, 0), at(s, 2));
    if (!corners.has(key)) continue;
    out[s] = 1;
    let list = spans.get(key);
    if (!list) { list = []; spans.set(key, list); }
    list.push(Math.min(at(s, 1), at(s, 4)), Math.max(at(s, 1), at(s, 4)));
  }
  for (let s = count; s < total; s += 1) {
    if (!vertical(s)) continue;
    const key = runKey(at(s, 0), at(s, 2));
    if (!corners.has(key)) continue;
    const y0 = Math.min(at(s, 1), at(s, 4));
    const y1 = Math.max(at(s, 1), at(s, 4));
    let covered = 0;
    const list = spans.get(key);
    if (list) for (let k = 0; k < list.length; k += 2) covered += Math.max(0, Math.min(y1, list[k + 1]) - Math.max(y0, list[k]));
    if (covered < COVER_SHARE * (y1 - y0)) out[s] = 1;
  }
  return out;
};

/**
 * The vertical feature edges of a triangle set at the footprint's vertices:
 * outlineMask's candidate corners. `positions` are block-local (three's axes,
 * 3 numbers a vertex), `index` 3 a triangle (null: consecutive). An edge
 * counts when it is vertical (under AXIS_EPS_M in plan), within OUTLINE_NEAR_M
 * of a footprint vertex in plan, and two of the faces sharing it meet at more
 * than OUTLINE_FEATURE_DEG — never a two-sided panel's front and back alone,
 * whose normals are opposite: the meeting of two walls. Pieces of one corner
 * that touch end to end and share a `tag` (the storey: the façade mask hides
 * by it) are joined. Returns vertex-index pairs, the lower end first.
 */
export const verticalFeatureEdges = (
  positions: ArrayLike<number>, index: ArrayLike<number> | null, footprint: readonly PlanPoint[], tag: (vertex: number) => number = () => 0,
): Uint32Array => {
  const triangles = Math.floor((index ? index.length : positions.length / 3) / 3);
  const vertexAt = (t: number, k: number) => (index ? index[3 * t + k] : 3 * t + k);
  // Footprint vertices by plan cell (OUTLINE_NEAR_M square), so a vertex's test reads one cell.
  const cell = (x: number, z: number) => Math.floor(x / OUTLINE_NEAR_M) * 1_000_003 + Math.floor(z / OUTLINE_NEAR_M);
  const cells = new Map<number, number[]>();
  for (const [vx, vy] of footprint) {
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        const key = cell(vx + i * OUTLINE_NEAR_M, -vy + j * OUTLINE_NEAR_M);
        let list = cells.get(key);
        if (!list) { list = []; cells.set(key, list); }
        list.push(vx, -vy);
      }
    }
  }
  const nearSq = OUTLINE_NEAR_M * OUTLINE_NEAR_M;
  const near = (x: number, z: number) => {
    const list = cells.get(cell(x, z));
    if (list) for (let k = 0; k < list.length; k += 2) if ((x - list[k]) ** 2 + (z - list[k + 1]) ** 2 <= nearSq) return true;
    return false;
  };
  const axisSq = AXIS_EPS_M * AXIS_EPS_M;
  const snap = (v: number) => Math.round(v / OUTLINE_RUN_SNAP_M);
  const point = (v: number) => `${snap(positions[3 * v])}|${Math.round(positions[3 * v + 1] / AXIS_EPS_M)}|${snap(positions[3 * v + 2])}`;
  // Edge key → its lower and upper vertex, and the unit normals of the faces that share it.
  const edges = new Map<string, { a: number; b: number; normals: number[] }>();
  for (let t = 0; t < triangles; t += 1) {
    const v0 = vertexAt(t, 0);
    const v1 = vertexAt(t, 1);
    const v2 = vertexAt(t, 2);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let normal = false;
    for (let k = 0; k < 3; k += 1) {
      const p = k === 0 ? v0 : k === 1 ? v1 : v2;
      const q = k === 0 ? v1 : k === 1 ? v2 : v0;
      const px = positions[3 * p];
      const pz = positions[3 * p + 2];
      if ((px - positions[3 * q]) ** 2 + (pz - positions[3 * q + 2]) ** 2 >= axisSq) continue;
      if (Math.abs(positions[3 * p + 1] - positions[3 * q + 1]) < AXIS_EPS_M || !near(px, pz)) continue;
      if (!normal) {
        const ax = positions[3 * v1] - positions[3 * v0];
        const ay = positions[3 * v1 + 1] - positions[3 * v0 + 1];
        const az = positions[3 * v1 + 2] - positions[3 * v0 + 2];
        const bx = positions[3 * v2] - positions[3 * v0];
        const by = positions[3 * v2 + 1] - positions[3 * v0 + 1];
        const bz = positions[3 * v2 + 2] - positions[3 * v0 + 2];
        nx = ay * bz - az * by;
        ny = az * bx - ax * bz;
        nz = ax * by - ay * bx;
        const len = Math.hypot(nx, ny, nz);
        if (len === 0) break;
        nx /= len;
        ny /= len;
        nz /= len;
        normal = true;
      }
      const lower = positions[3 * p + 1] < positions[3 * q + 1] ? p : q;
      const upper = lower === p ? q : p;
      const key = `${point(lower)}>${point(upper)}`;
      let edge = edges.get(key);
      if (!edge) { edge = { a: lower, b: upper, normals: [] }; edges.set(key, edge); }
      edge.normals.push(nx, ny, nz);
    }
  }
  const cos = Math.cos((OUTLINE_FEATURE_DEG * Math.PI) / 180);
  // Feature edges by plan point and tag, to join their pieces end to end.
  const kept = new Map<string, Array<[number, number]>>();
  for (const edge of edges.values()) {
    const n = edge.normals;
    let feature = false;
    for (let i = 0; i < n.length && !feature; i += 3) {
      for (let j = i + 3; j < n.length; j += 3) {
        if (Math.abs(n[i] * n[j] + n[i + 1] * n[j + 1] + n[i + 2] * n[j + 2]) < cos) { feature = true; break; }
      }
    }
    if (!feature) continue;
    const key = `${snap(positions[3 * edge.a])}|${snap(positions[3 * edge.a + 2])}|${tag(edge.a)}`;
    let list = kept.get(key);
    if (!list) { list = []; kept.set(key, list); }
    list.push([edge.a, edge.b]);
  }
  const out: number[] = [];
  for (const list of kept.values()) {
    list.sort((p, q) => positions[3 * p[0] + 1] - positions[3 * q[0] + 1]);
    let [a, b] = list[0];
    for (let k = 1; k < list.length; k += 1) {
      const [c, d] = list[k];
      if (positions[3 * c + 1] <= positions[3 * b + 1] + AXIS_EPS_M) {
        if (positions[3 * d + 1] > positions[3 * b + 1]) b = d;
      } else {
        out.push(a, b);
        a = c;
        b = d;
      }
    }
    out.push(a, b);
  }
  return Uint32Array.from(out);
};
