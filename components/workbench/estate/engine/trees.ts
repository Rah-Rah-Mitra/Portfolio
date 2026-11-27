// Near and far trees (plan §7.2: per species a full-detail InstancedMesh near
// the camera and a 12-triangle far tree, a crown on a trunk stub, beyond (the
// pack's crown_<species>; §6.2 step 6e); §7.4's tree radius
// per tier). Pure: the scene hands in each species' instance centres and the
// camera, and copies the partition into its two instance buffers. Nothing here
// allocates per call.

/** Re-partition once the camera has moved this far in plan since the last one, m. */
export const TREE_REPARTITION_M = 2;

export interface TreePartition {
  /** Instance indices drawn full, then those drawn as crowns. */
  readonly near: Uint32Array;
  readonly far: Uint32Array;
  nearCount: number;
  farCount: number;
}

export const createTreePartition = (count: number): TreePartition => ({
  near: new Uint32Array(count),
  far: new Uint32Array(count),
  nearCount: 0,
  farCount: 0,
});

/**
 * Splits instances by plan distance from (cx, cz) (three world x and z; trees
 * stand on the ground, so height does not choose detail). `centres` holds x, z
 * pairs. A radius of 0 (the min tier, or full trees not resident) puts every
 * tree in the far set. Order within each set is the instance order, so the
 * buffers change only when the membership does. Returns whether it changed.
 */
export const partitionTrees = (
  centres: Float32Array, count: number, cx: number, cz: number, radius: number, out: TreePartition,
): boolean => {
  const r2 = radius > 0 ? radius * radius : -1;
  let near = 0;
  let far = 0;
  let changed = false;
  for (let i = 0; i < count; i += 1) {
    const dx = centres[2 * i] - cx;
    const dz = centres[2 * i + 1] - cz;
    if (dx * dx + dz * dz <= r2) {
      if (out.near[near] !== i || near >= out.nearCount) changed = true;
      out.near[near] = i;
      near += 1;
    } else {
      if (out.far[far] !== i || far >= out.farCount) changed = true;
      out.far[far] = i;
      far += 1;
    }
  }
  if (near !== out.nearCount || far !== out.farCount) changed = true;
  out.nearCount = near;
  out.farCount = far;
  return changed;
};

/**
 * Copies the chosen 16-float instance matrices from `source` into the front of
 * `target`, in `indices` order. Returns the number written.
 */
export const gatherMatrices = (source: Float32Array, indices: Uint32Array, count: number, target: Float32Array): number => {
  for (let k = 0; k < count; k += 1) {
    const from = indices[k] * 16;
    const to = k * 16;
    for (let e = 0; e < 16; e += 1) target[to + e] = source[from + e];
  }
  return count;
};

// ---- per-tree variation (render-quality plan P5; lib/estate/treeVariant.ts) ----------------
//
// Every matrix here is three's column-major 4×4, 16 floats at an offset. A
// tree's pack matrix carries KHR_mesh_quantization's dequantisation (the mesh
// is in −1…1), so the variation is applied in world space about the tree's
// foot (its geometry's bounding-box bottom centre taken through that matrix),
// never inside the matrix: W = T(p)·Ry(yaw)·S(s, s·aspect, s)·T(−p), then W·M.
// The far crown gets the same W, so the swap between the two changes nothing
// but the mesh. A lobe is the species' full tree in its own local frame,
// scaled about the crown's centre and moved out from it, under the varied
// matrix: M′·T(c + off)·S(k)·T(−c); the shader drops its trunk (materials.ts,
// _STOREY.z).

/** The per-instance byte the shader reads as a lobe (materials.ts: _STOREY.z drops a lobe's trunk). */
export const LOBE_FLAG = 1;
/** The per-instance byte that marks the near set (materials.ts: _STOREY.w, crown rims only there). */
export const NEAR_FLAG = 1;

export interface TreeVariation { readonly scale: number; readonly aspect: number; readonly yaw: number }

/** out[oi…] = T(p)·Ry(yaw)·S(s, s·aspect, s)·T(−p) · m[mi…]. `out` may not alias `m`. */
export const varyAboutFoot = (
  m: ArrayLike<number>, mi: number, px: number, py: number, pz: number, v: TreeVariation, out: Float32Array, oi: number,
): void => {
  const c = Math.cos(v.yaw);
  const s = Math.sin(v.yaw);
  const sx = v.scale;
  const sy = v.scale * v.aspect;
  // W's linear part, rows: [c·sx, 0, s·sx] [0, sy, 0] [−s·sx, 0, c·sx].
  const w00 = c * sx; const w02 = s * sx;
  const w20 = -s * sx; const w22 = c * sx;
  const tx = px - (w00 * px + w02 * pz);
  const ty = py - sy * py;
  const tz = pz - (w20 * px + w22 * pz);
  for (let col = 0; col < 4; col += 1) {
    const x = m[mi + 4 * col];
    const y = m[mi + 4 * col + 1];
    const z = m[mi + 4 * col + 2];
    const w = m[mi + 4 * col + 3];
    out[oi + 4 * col] = w00 * x + w02 * z + tx * w;
    out[oi + 4 * col + 1] = sy * y + ty * w;
    out[oi + 4 * col + 2] = w20 * x + w22 * z + tz * w;
    out[oi + 4 * col + 3] = w;
  }
};

/** out[oi…] = m[mi…] · T(c + off)·S(k)·T(−c), all in the mesh's own (quantised) frame. */
export const lobeMatrix = (
  m: ArrayLike<number>, mi: number, cx: number, cy: number, cz: number, ox: number, oy: number, oz: number, k: number,
  out: Float32Array, oi: number,
): void => {
  const lx = cx * (1 - k) + ox;
  const ly = cy * (1 - k) + oy;
  const lz = cz * (1 - k) + oz;
  for (let r = 0; r < 4; r += 1) {
    const a = m[mi + r];
    const b = m[mi + 4 + r];
    const d = m[mi + 8 + r];
    out[oi + r] = a * k;
    out[oi + 4 + r] = b * k;
    out[oi + 8 + r] = d * k;
    out[oi + 12 + r] = a * lx + b * ly + d * lz + m[mi + 12 + r];
  }
};

/** A species' lobes: tree i's are matrices start[i]…start[i + 1] − 1 (16 floats each). */
export interface TreeLobes {
  readonly start: Uint32Array;
  readonly matrices: Float32Array;
}

/** Lobes the chosen trees carry. */
export const countLobes = (lobes: TreeLobes | null, indices: Uint32Array, count: number): number => {
  if (!lobes) return 0;
  let n = 0;
  for (let k = 0; k < count; k += 1) n += lobes.start[indices[k] + 1] - lobes.start[indices[k]];
  return n;
};

/**
 * A draw's instances (near or far): the chosen trees' matrices from `source`,
 * then every lobe of those trees, in the same order, into the front of
 * `target` (sized for count + every lobe of the species). Returns the
 * instances written.
 */
export const gatherNearTrees = (
  source: Float32Array, lobes: TreeLobes | null, indices: Uint32Array, count: number, target: Float32Array,
): number => {
  let n = gatherMatrices(source, indices, count, target);
  if (!lobes) return n;
  for (let k = 0; k < count; k += 1) {
    const i = indices[k];
    for (let l = lobes.start[i]; l < lobes.start[i + 1]; l += 1) {
      const from = l * 16;
      const to = n * 16;
      for (let e = 0; e < 16; e += 1) target[to + e] = lobes.matrices[from + e];
      n += 1;
    }
  }
  return n;
};

/**
 * The instances' _STOREY bytes (u8 × 4), in gatherNearTrees' order: x = 0 (the
 * site's storey: never masked), y = tone + 1 (0 means none, materials.ts), z
 * = LOBE_FLAG on a lobe, w = NEAR_FLAG on the near set (`near`). `lobes` null
 * writes the trees alone. Returns the instances written.
 */
export const gatherTreeBytes = (
  tones: Uint8Array, lobes: TreeLobes | null, indices: Uint32Array, count: number, target: Uint8Array, near: boolean,
): number => {
  const w = near ? NEAR_FLAG : 0;
  let n = 0;
  for (let k = 0; k < count; k += 1, n += 1) {
    target[4 * n] = 0;
    target[4 * n + 1] = tones[indices[k]] + 1;
    target[4 * n + 2] = 0;
    target[4 * n + 3] = w;
  }
  if (!lobes) return n;
  for (let k = 0; k < count; k += 1) {
    const i = indices[k];
    for (let l = lobes.start[i]; l < lobes.start[i + 1]; l += 1, n += 1) {
      target[4 * n] = 0;
      target[4 * n + 1] = tones[i] + 1;
      target[4 * n + 2] = LOBE_FLAG;
      target[4 * n + 3] = w;
    }
  }
  return n;
};
