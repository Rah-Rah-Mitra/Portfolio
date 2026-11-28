import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { InstancedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { FOLIAGE_SLOT } from '../lib/estate/illustration';
import { parsePack, type EstatePack } from '../lib/estate/schema';
import { createGlbLoader, parseGlb, readPayload } from '../components/workbench/estate/engine/loaders';
import { createMaterialKit } from '../components/workbench/estate/engine/materials';
import { createPalette } from '../components/workbench/estate/engine/palette';
import { siteParts, type SiteParts } from '../components/workbench/estate/engine/parts';
import { EstateScene } from '../components/workbench/estate/engine/scene';

// Tree variation (render-quality plan P5) grows a tree by up to 15 % and sets
// lobes on its crown, about 1.3 times the pack's crown at most. Bonsai-Estate
// placed the trees, not this engine, so the varied crowns must not reach into
// a building any further than the pack's own crowns already do. Measured on
// the committed pack: every foliage vertex of every tree (full mesh, its far
// crown and their lobes, through the matrices the scene draws) against every
// building's footprint (estate frame: `at` + the block-local ring; three
// z = −y). Skips without the pack.

const root = fileURLToPath(new URL('..', import.meta.url));
const packDir = join(root, 'public', 'estate', 'v1.3');
const packFile = existsSync(packDir) ? readdirSync(packDir).find((f) => /^pack\.[0-9a-f]{8}\.json$/.test(f)) : undefined;
const hasGeometry = packFile !== undefined && existsSync(join(packDir, 's0'));
const COLOURS = new Proxy({}, { get: () => 'rgb(140, 150, 160)' }) as Record<string, string>;

/** How far (m) point (x, y) lies inside the ring: negative outside (the gap to it). */
const depthInside = (x: number, y: number, ring: ReadonlyArray<readonly [number, number]>): number => {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, ay] = ring[j];
    const [bx, by] = ring[i];
    if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    nearest = Math.min(nearest, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return inside ? nearest : -nearest;
};

describe.skipIf(!hasGeometry)('varied trees against the buildings, on the pack in public/estate/v1.3', () => {
  let pack: EstatePack;
  let fresh: SiteParts;
  let scene: EstateScene;

  const decodeSite = async (): Promise<SiteParts> => {
    const path = pack.site!.file.path;
    const payload = await readPayload(new Uint8Array(readFileSync(join(packDir, path))), path);
    const parts = siteParts((await parseGlb(createGlbLoader(), payload.bytes)).scene);
    if (parts.kind !== 'site') throw new Error('the site file did not decode as the site');
    return parts;
  };

  beforeAll(async () => {
    pack = parsePack(JSON.parse(readFileSync(join(packDir, packFile as string), 'utf8')));
    fresh = await decodeSite();
    scene = new EstateScene(pack, createMaterialKit(createPalette(COLOURS)));
    scene.attach(pack.site!.file.path, await decodeSite(), null);
  }, 60_000);

  it('never pushes a crown further into a building than the pack’s own crown', () => {
    const rings = pack.sites.map((b) => b.footprint.map(([x, y]) => [x + b.at[0], y + b.at[1]] as [number, number]));
    // The frame is right: every building's footprint holds a point of its own (its first edge's midpoint, nudged in either way).
    for (const ring of rings) {
      const [[ax, ay], [bx, by]] = ring;
      const [mx, my, nx, ny] = [(ax + bx) / 2, (ay + by) / 2, -(by - ay) * 0.01, (bx - ax) * 0.01];
      expect(Math.max(depthInside(mx + nx, my + ny, ring), depthInside(mx - nx, my - ny, ring))).toBeGreaterThan(0);
    }
    /** The deepest any foliage vertex of `mesh` reaches into a footprint under the matrix at `m[o]` (negative: the closest gap). */
    const reach = (mesh: InstancedMesh, m: ArrayLike<number>, o: number): number => {
      const position = mesh.geometry.getAttribute('position');
      const meta = mesh.geometry.getAttribute('_meta');
      let deepest = -Infinity;
      for (let v = 0; v < position.count; v += 1) {
        if (meta.getX(v) !== FOLIAGE_SLOT) continue;
        const px = position.getX(v);
        const py = position.getY(v);
        const pz = position.getZ(v);
        const x = m[o] * px + m[o + 4] * py + m[o + 8] * pz + m[o + 12];
        const z = m[o + 2] * px + m[o + 6] * py + m[o + 10] * pz + m[o + 14];
        for (const ring of rings) deepest = Math.max(deepest, depthInside(x, -z, ring));
      }
      return deepest;
    };
    let trees = 0;
    let worst = -Infinity;
    let closest = -Infinity;
    const offenders: string[] = [];
    scene.species.forEach((s, index) => {
      const own = fresh.species[index];
      for (const [kind, part, source, lobes, packMesh] of [
        ['full', s.full, s.fullSource, s.lobes, own.full],
        ['crown', s.crown, s.crownSource, s.crownLobes, own.crown],
      ] as const) {
        if (!part || !source || !packMesh) continue;
        const mesh = part.object as InstancedMesh;
        const packM = (packMesh.object as InstancedMesh).instanceMatrix.array as Float32Array;
        for (let i = 0; i < s.count; i += 1) {
          trees += 1;
          const before = reach(packMesh.object as InstancedMesh, packM, 16 * i);
          let after = reach(mesh, source, 16 * i);
          if (lobes) for (let l = lobes.start[i]; l < lobes.start[i + 1]; l += 1) after = Math.max(after, reach(mesh, lobes.matrices, 16 * l));
          closest = Math.max(closest, before);
          const grown = after - Math.max(before, 0);
          worst = Math.max(worst, after);
          if (grown > 0.05) offenders.push(`${s.name} ${kind} #${i}: ${before.toFixed(2)} → ${after.toFixed(2)} m`);
        }
      }
    });
    expect(trees).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
    // On v1.3 no crown, the pack's or varied, touches a footprint: the nearest
    // leaves are 3.8 m off a wall as packed and 3.5 m varied, so the test bites well before
    // a variation could reach one.
    expect(closest).toBeLessThan(0);
    expect(worst).toBeLessThan(0);
  });
});
