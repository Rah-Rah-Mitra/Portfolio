// Per-tree variation (render-quality plan P5). The pack places every tree of a
// species as the same mesh, translated only (Bonsai-Estate exports no rotation
// or scale: those are presentation), so a street of rain trees is one tree
// stamped in a row. The engine varies each one from a hash of where it stands:
// its size, its height against its width, its heading, the green of its crown
// and how many small crowns ("lobes") cluster on its own, which turns one round
// crown into the scalloped clusters a hand-drawn aerial draws.
//
// Deterministic and stateless: the same position and species always give the
// same tree, on every visit, at every level of detail (the far crown takes the
// same transform as the full tree, engine/scene.ts), and after a re-partition.
// Positions are quantised to TREE_VARIANT_QUANTUM_M first, so float noise in a
// decoded instance matrix cannot flip a tree. Pure, no imports; pinned by
// tests/estate-tree-variant.test.ts.

/** Positions are snapped to this grid (metres) before hashing. */
export const TREE_VARIANT_QUANTUM_M = 0.1;

/** A tree's uniform scale about its foot. */
export const TREE_SCALE_MIN = 0.85;
export const TREE_SCALE_MAX = 1.15;
/** Its vertical stretch on top of that (height over width). */
export const TREE_ASPECT_MIN = 0.85;
export const TREE_ASPECT_MAX = 1.2;
/** Foliage tones: an index into the four --color-estate-foliage-* tokens (lib/estate/illustration.ts FOLIAGE_TONE_SHIFT). */
export const TREE_TONES = 4;
/**
 * At most this many lobes cluster on one tree (0, 1 or 2 each, so a third of
 * trees keep a single round crown: variety, and half the instances 1–3 would
 * cost). Near and far alike, so a tree keeps its outline across the swap.
 */
export const TREE_LOBES_MAX = 2;

/**
 * A lobe: a small copy of the species' crown, scaled about the crown's centre
 * by `scale`, moved out from it by `radial` of the crown's half-width at
 * `angle` (radians about +Y, in the tree's own frame) and up by `lift` of its
 * half-height. Its reach, radial + scale, stays within LOBE_REACH_MIN…MAX of
 * the half-width: a scallop up to 0.15 of a radius proud of the main crown,
 * not a second tree, so a varied tree (TREE_SCALE_MAX) spreads at most
 * 1.15 × 1.15 ≈ 1.32 times the pack's crown, and never into a building
 * further than the pack's own crown already did (pinned against the pack's
 * footprints in tests/estate-tree-clearance.test.ts).
 */
export const LOBE_SCALE_MIN = 0.48;
export const LOBE_SCALE_MAX = 0.53;
export const LOBE_RADIAL_MIN = 0.52;
export const LOBE_RADIAL_MAX = 0.62;
export const LOBE_REACH_MIN = LOBE_SCALE_MIN + LOBE_RADIAL_MIN;
export const LOBE_REACH_MAX = LOBE_SCALE_MAX + LOBE_RADIAL_MAX;
export const LOBE_LIFT_MIN = -0.15;
export const LOBE_LIFT_MAX = 0.25;

export interface TreeVariant {
  /** Uniform scale about the foot, TREE_SCALE_MIN…TREE_SCALE_MAX. */
  readonly scale: number;
  /** Extra vertical scale, TREE_ASPECT_MIN…TREE_ASPECT_MAX. */
  readonly aspect: number;
  /** Heading about +Y, radians, 0…2π. */
  readonly yaw: number;
  /** Foliage tone, 0 (lightest) … TREE_TONES − 1. */
  readonly tone: number;
  /** Lobes clustered on the crown when drawn full, 0…TREE_LOBES_MAX. */
  readonly lobes: number;
}

export interface TreeLobe {
  readonly angle: number;
  readonly radial: number;
  readonly lift: number;
  readonly scale: number;
}

/** A 32-bit integer mix (Chris Wellons' lowbias32): every input bit moves about half the output bits. */
export const hash32 = (value: number): number => {
  let h = value | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
};

const quantise = (metres: number) => Math.round(metres / TREE_VARIANT_QUANTUM_M) | 0;

/** The tree's seed: its quantised plan position and species, mixed. */
export const treeSeed = (x: number, z: number, speciesIndex: number): number =>
  hash32(hash32(hash32(quantise(x)) ^ quantise(z)) ^ Math.imul((speciesIndex | 0) + 1, 0x9e3779b9));

/** The k-th independent value 0 ≤ u < 1 drawn from a seed. */
const draw = (seed: number, k: number): number => hash32(seed ^ Math.imul(k + 1, 0x85ebca6b)) / 4294967296;

const lerp = (lo: number, hi: number, u: number) => lo + (hi - lo) * u;

/**
 * The variation of the tree of species `speciesIndex` standing at plan
 * position (x, z) (three world x and z, metres; the instance's translation).
 */
export const treeVariant = (x: number, z: number, speciesIndex: number): TreeVariant => {
  const seed = treeSeed(x, z, speciesIndex);
  return {
    scale: lerp(TREE_SCALE_MIN, TREE_SCALE_MAX, draw(seed, 0)),
    aspect: lerp(TREE_ASPECT_MIN, TREE_ASPECT_MAX, draw(seed, 1)),
    yaw: draw(seed, 2) * 2 * Math.PI,
    tone: Math.floor(draw(seed, 3) * TREE_TONES),
    lobes: Math.floor(draw(seed, 4) * (TREE_LOBES_MAX + 1)),
  };
};

/**
 * Lobe `index` (0 ≤ index < the tree's lobes) of the tree at (x, z). Two lobes
 * sit roughly opposite (half a turn apart, ± a sixth), so a pair never merges
 * into one bump.
 */
export const treeLobe = (x: number, z: number, speciesIndex: number, index: number): TreeLobe => {
  const seed = treeSeed(x, z, speciesIndex);
  const base = draw(seed, 5) * 2 * Math.PI;
  const k = 6 + 4 * index;
  const jitter = (draw(seed, k) - 0.5) * (Math.PI / 3);
  return {
    angle: base + index * Math.PI + (index > 0 ? jitter : 0),
    radial: lerp(LOBE_RADIAL_MIN, LOBE_RADIAL_MAX, draw(seed, k + 1)),
    lift: lerp(LOBE_LIFT_MIN, LOBE_LIFT_MAX, draw(seed, k + 2)),
    scale: lerp(LOBE_SCALE_MIN, LOBE_SCALE_MAX, draw(seed, k + 3)),
  };
};
