import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  FOLIAGE_RAMP_BASE, FOLIAGE_RAMP_LIGHT, FOLIAGE_RAMP_SHADE, FOLIAGE_TONE_SHIFT, foliageRampSlot,
} from '../lib/estate/illustration';
import { extraSlot } from '../lib/estate/palette';
import {
  LOBE_LIFT_MAX, LOBE_LIFT_MIN, LOBE_RADIAL_MAX, LOBE_RADIAL_MIN, LOBE_REACH_MAX, LOBE_REACH_MIN, LOBE_SCALE_MAX, LOBE_SCALE_MIN, TREE_ASPECT_MAX,
  TREE_ASPECT_MIN, TREE_LOBES_MAX, TREE_SCALE_MAX, TREE_SCALE_MIN, TREE_TONES, TREE_VARIANT_QUANTUM_M, hash32, treeLobe,
  treeVariant,
} from '../lib/estate/treeVariant';
import {
  LOBE_FLAG, NEAR_FLAG, countLobes, createTreePartition, gatherNearTrees, gatherTreeBytes, lobeMatrix, partitionTrees, varyAboutFoot,
  type TreeLobes,
} from '../components/workbench/estate/engine/trees';

// Per-tree variation (render-quality plan P5): a pure function of where a tree
// stands, and the engine's matrix helpers that apply it about the tree's foot
// and gather the near set's lobes and per-instance bytes.

/** A grid of plausible tree positions over the estate (three world x, z). */
const positions = (): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let x = -40; x < 440; x += 3.7) for (let z = -440; z < 40; z += 4.3) out.push([x, z]);
  return out;
};

describe('treeVariant', () => {
  it('is deterministic, and blind to float noise below the quantum', () => {
    for (const [x, z] of positions().slice(0, 500)) {
      for (let s = 0; s < 5; s += 1) {
        expect(treeVariant(x, z, s)).toEqual(treeVariant(x, z, s));
        expect(treeVariant(x + TREE_VARIANT_QUANTUM_M * 0.01, z - TREE_VARIANT_QUANTUM_M * 0.01, s)).toEqual(treeVariant(x, z, s));
        expect(treeLobe(x, z, s, 1)).toEqual(treeLobe(x, z, s, 1));
      }
    }
  });

  it('stays in bounds', () => {
    for (const [x, z] of positions()) {
      const v = treeVariant(x, z, 2);
      expect(v.scale).toBeGreaterThanOrEqual(TREE_SCALE_MIN);
      expect(v.scale).toBeLessThan(TREE_SCALE_MAX);
      expect(v.aspect).toBeGreaterThanOrEqual(TREE_ASPECT_MIN);
      expect(v.aspect).toBeLessThan(TREE_ASPECT_MAX);
      expect(v.yaw).toBeGreaterThanOrEqual(0);
      expect(v.yaw).toBeLessThan(2 * Math.PI);
      expect(Number.isInteger(v.tone) && v.tone >= 0 && v.tone < TREE_TONES).toBe(true);
      expect(Number.isInteger(v.lobes) && v.lobes >= 0 && v.lobes <= TREE_LOBES_MAX).toBe(true);
      for (let l = 0; l < v.lobes; l += 1) {
        const lobe = treeLobe(x, z, 2, l);
        expect(lobe.scale).toBeGreaterThanOrEqual(LOBE_SCALE_MIN);
        expect(lobe.scale).toBeLessThan(LOBE_SCALE_MAX);
        expect(lobe.radial).toBeGreaterThanOrEqual(LOBE_RADIAL_MIN);
        expect(lobe.radial).toBeLessThan(LOBE_RADIAL_MAX);
        expect(lobe.lift).toBeGreaterThanOrEqual(LOBE_LIFT_MIN);
        expect(lobe.lift).toBeLessThan(LOBE_LIFT_MAX);
        // A scallop on the outline (reach past the crown's edge), never far past it.
        expect(lobe.radial + lobe.scale).toBeGreaterThanOrEqual(LOBE_REACH_MIN);
        expect(lobe.radial + lobe.scale).toBeLessThan(LOBE_REACH_MAX);
      }
    }
  });

  it('spreads roughly uniformly over every field, and differs by species', () => {
    const all = positions();
    const n = all.length;
    expect(n).toBeGreaterThan(10_000);
    const tones = new Array(TREE_TONES).fill(0);
    const lobes = new Array(TREE_LOBES_MAX + 1).fill(0);
    const scale = new Array(10).fill(0);
    const yaw = new Array(8).fill(0);
    let sameAcrossSpecies = 0;
    for (const [x, z] of all) {
      const v = treeVariant(x, z, 0);
      tones[v.tone] += 1;
      lobes[v.lobes] += 1;
      scale[Math.floor(((v.scale - TREE_SCALE_MIN) / (TREE_SCALE_MAX - TREE_SCALE_MIN)) * 10)] += 1;
      yaw[Math.floor((v.yaw / (2 * Math.PI)) * 8)] += 1;
      if (treeVariant(x, z, 1).tone === v.tone) sameAcrossSpecies += 1;
    }
    const near = (counts: number[]) => counts.every((c) => Math.abs(c / n - 1 / counts.length) < 0.25 / counts.length);
    expect(near(tones)).toBe(true);
    expect(near(lobes)).toBe(true);
    expect(near(scale)).toBe(true);
    expect(near(yaw)).toBe(true);
    // Another species at the same spot is an independent draw (1 in 4 agree by chance).
    expect(Math.abs(sameAcrossSpecies / n - 1 / TREE_TONES)).toBeLessThan(0.03);
  });

  it('sets a pair of lobes roughly opposite, so they never merge into one bump', () => {
    for (const [x, z] of positions().slice(0, 2000)) {
      const a = treeLobe(x, z, 3, 0).angle;
      const b = treeLobe(x, z, 3, 1).angle;
      const apart = Math.abs(((b - a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
      expect(apart).toBeLessThanOrEqual(Math.PI / 6 + 1e-9);
    }
  });

  it('mixes integers with avalanche (hash32)', () => {
    let flips = 0;
    for (let i = 0; i < 1000; i += 1) flips += (hash32(i) ^ hash32(i ^ 1)).toString(2).split('1').length - 1;
    expect(flips / 1000).toBeGreaterThan(12);
    expect(flips / 1000).toBeLessThan(20);
    expect(hash32(-5)).toBeGreaterThanOrEqual(0);
  });
});

describe('the foliage tone ramp', () => {
  it('shifts the ramp per tone, inside the four foliage tokens, three bands apart', () => {
    expect([FOLIAGE_RAMP_LIGHT, FOLIAGE_RAMP_SHADE]).toEqual([extraSlot('foliage-300'), extraSlot('foliage-600')]);
    expect(FOLIAGE_TONE_SHIFT).toHaveLength(TREE_TONES);
    // Linear in the tone: the shader restates it as tone · step + first.
    for (let t = 1; t < TREE_TONES; t += 1) expect(FOLIAGE_TONE_SHIFT[t] - FOLIAGE_TONE_SHIFT[t - 1]).toBe(FOLIAGE_TONE_SHIFT[1] - FOLIAGE_TONE_SHIFT[0]);
    // No tone is today's ramp: 400 / 500 / 600.
    expect([0, 1, 2].map((b) => foliageRampSlot(b, null))).toEqual([FOLIAGE_RAMP_BASE, FOLIAGE_RAMP_BASE + 1, FOLIAGE_RAMP_BASE + 2]);
    expect([0, 1, 2].map((b) => foliageRampSlot(b, 0))).toEqual([extraSlot('foliage-300'), extraSlot('foliage-400'), extraSlot('foliage-500')]);
    for (let t = 0; t < TREE_TONES; t += 1) {
      const ramp = [0, 1, 2].map((b) => foliageRampSlot(b, t));
      expect(ramp[0]).toBeLessThan(ramp[1]);
      expect(ramp[1]).toBeLessThan(ramp[2]);
      for (const slot of ramp) {
        expect(slot).toBeGreaterThanOrEqual(FOLIAGE_RAMP_LIGHT);
        expect(slot).toBeLessThanOrEqual(FOLIAGE_RAMP_SHADE);
      }
    }
  });
});

describe('the variation’s matrices (engine/trees.ts)', () => {
  // A pack-like instance matrix: KHR_mesh_quantization's dequantisation (the
  // mesh in −1…1, scaled 4.52) then the tree's place, its centre 4.47 m up.
  const pack = new Matrix4().makeTranslation(27, 4.47, -31).multiply(new Matrix4().makeScale(4.52, 4.52, 4.52));
  const foot = new Vector3(0, -1, 0); // the geometry's bounding-box bottom centre
  const v = { scale: 1.1, aspect: 1.15, yaw: 0.7 };

  it('turns and scales a tree about its foot, which stays where it stood', () => {
    const p = foot.clone().applyMatrix4(pack);
    const out = new Float32Array(16);
    varyAboutFoot(pack.elements, 0, p.x, p.y, p.z, v, out, 0);
    const varied = new Matrix4().fromArray(out);
    expect(foot.clone().applyMatrix4(varied).distanceTo(p)).toBeLessThan(1e-4);
    // The crown's top rises by scale · aspect of the tree's height; its width by scale.
    const top = new Vector3(0, 1, 0);
    expect(top.clone().applyMatrix4(varied).y - p.y).toBeCloseTo(2 * 4.52 * v.scale * v.aspect, 3);
    const side = new Vector3(1, -1, 0).applyMatrix4(varied).sub(p);
    expect(Math.hypot(side.x, side.z)).toBeCloseTo(4.52 * v.scale, 3);
    expect(Math.atan2(-side.z, side.x)).toBeCloseTo(v.yaw, 5);
    // Columns stay orthogonal (the shader's normal transform relies on it).
    const e = varied.elements;
    expect(e[0] * e[4] + e[1] * e[5] + e[2] * e[6]).toBeCloseTo(0, 5);
    expect(e[0] * e[8] + e[1] * e[9] + e[2] * e[10]).toBeCloseTo(0, 5);
    expect(e[4] * e[8] + e[5] * e[9] + e[6] * e[10]).toBeCloseTo(0, 5);
  });

  it('scales a lobe about the crown centre and sets it out, in the mesh frame', () => {
    const m = new Float32Array(pack.elements);
    const out = new Float32Array(16);
    const c = [0, 0.3, 0];
    lobeMatrix(m, 0, c[0], c[1], c[2], 0.4, 0.1, 0, 0.5, out, 0);
    const lobe = new Matrix4().fromArray(out);
    // The crown centre lands at the centre plus the offset, through the tree's matrix.
    const want = new Vector3(c[0] + 0.4, c[1] + 0.1, c[2]).applyMatrix4(pack);
    expect(new Vector3(...c).applyMatrix4(lobe).distanceTo(want)).toBeLessThan(1e-4);
    // A point a crown radius out lands half as far from it.
    const edge = new Vector3(c[0] + 0.7, c[1], c[2]).applyMatrix4(lobe);
    expect(edge.distanceTo(want)).toBeCloseTo(0.35 * 4.52, 4);
  });

  it('keeps every lobe a scallop: at least the crown’s edge, at most 0.15 of a radius past it', () => {
    expect(LOBE_REACH_MIN).toBeGreaterThanOrEqual(1);
    expect(LOBE_REACH_MAX).toBeLessThanOrEqual(1.15 + 1e-9);
  });

  it('gathers a set’s trees, then their lobes, with tone, lobe and near flag bytes', () => {
    const count = 4;
    const source = new Float32Array(16 * count);
    for (let i = 0; i < count; i += 1) source[16 * i] = i + 1;
    // Tree 1 has two lobes, tree 3 one.
    const lobes: TreeLobes = { start: new Uint32Array([0, 0, 2, 2, 3]), matrices: new Float32Array(16 * 3) };
    for (let l = 0; l < 3; l += 1) lobes.matrices[16 * l] = 100 + l;
    const tones = new Uint8Array([3, 0, 2, 1]);
    const centres = new Float32Array([0, 0, 50, 0, 200, 0, 5, 5]);
    const p = createTreePartition(count);
    partitionTrees(centres, count, 0, 0, 80, p);
    expect(Array.from(p.near.subarray(0, p.nearCount))).toEqual([0, 1, 3]);
    expect(countLobes(lobes, p.near, p.nearCount)).toBe(3);
    expect(countLobes(null, p.near, p.nearCount)).toBe(0);
    const target = new Float32Array(16 * count * 3);
    const n = gatherNearTrees(source, lobes, p.near, p.nearCount, target);
    expect(n).toBe(6);
    expect([0, 1, 2, 3, 4, 5].map((k) => target[16 * k])).toEqual([1, 2, 4, 100, 101, 102]);
    const bytes = new Uint8Array(4 * count * 3);
    expect(gatherTreeBytes(tones, lobes, p.near, p.nearCount, bytes, true)).toBe(6);
    expect(Array.from(bytes.subarray(0, 24))).toEqual([
      0, 4, 0, NEAR_FLAG, 0, 1, 0, NEAR_FLAG, 0, 2, 0, NEAR_FLAG,
      0, 1, LOBE_FLAG, NEAR_FLAG, 0, 1, LOBE_FLAG, NEAR_FLAG, 0, 2, LOBE_FLAG, NEAR_FLAG,
    ]);
    // The far crowns: their own lobes too (none on tree 2 here), and no near flag.
    const far = new Uint8Array(4 * count * 3);
    expect(gatherTreeBytes(tones, lobes, p.far, p.farCount, far, false)).toBe(1);
    expect(Array.from(far.subarray(0, 4))).toEqual([0, 3, 0, 0]);
    expect(gatherTreeBytes(tones, null, p.near, p.nearCount, far, false)).toBe(3);
    expect(Array.from(far.subarray(0, 12))).toEqual([0, 4, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0]);
  });
});
