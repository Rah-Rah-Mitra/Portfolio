import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { ESTATE_SITE_IDS } from '../lib/estate/ids';
import { ACCENT_ROOF_KEYS, ROOF_SLOT, ROOF_UP_MIN, ROOF_SLOT_OFF, accentRoofs, type AccentSite } from '../lib/estate/illustration';
import { extraSlot, paletteSlot } from '../lib/estate/palette';
import { parsePack } from '../lib/estate/schema';
import { createMaterialKit, createRoofUniform, createStoreyUniforms } from '../components/workbench/estate/engine/materials';
import { createPalette } from '../components/workbench/estate/engine/palette';
import { EstateScene } from '../components/workbench/estate/engine/scene';

// The illustration style's accent roofs (plan P4): three of the fourteen
// buildings draw their roof faces in an Estate-only token while uStyle is on.
// The choice is pure and deterministic; the swap is a uniform, so it costs no
// program and no re-pack.

const root = fileURLToPath(new URL('..', import.meta.url));
const packDir = join(root, 'public', 'estate', 'v1.3');
const packFile = existsSync(packDir) ? readdirSync(packDir).find((f) => /^pack\.[0-9a-f]{8}\.json$/.test(f)) : undefined;

// Sample Town N5's sites, plan frame metres (the v1.2 pack's `at`).
const SITES: AccentSite[] = [
  { id: 'BLK_501', at: [255, 345] }, { id: 'BLK_502', at: [330, 345] }, { id: 'BLK_503', at: [255, 290] },
  { id: 'BLK_504', at: [330, 290] }, { id: 'BLK_505', at: [255, 235] }, { id: 'BLK_506', at: [330, 235] },
  { id: 'BLK_507', at: [105, 150] }, { id: 'BLK_508', at: [105, 100] }, { id: 'BLK_509', at: [105, 50] },
  { id: 'BLK_510', at: [215, 192] }, { id: 'BLK_511', at: [370, 192] }, { id: 'BLK_512', at: [292, 50] },
  { id: 'MSCP_513', at: [162, 264] }, { id: 'NC_514', at: [92, 342] },
];

const COLOURS = new Proxy({}, { get: () => 'rgb(140, 150, 160)' }) as Record<string, string>;

type Kit = ReturnType<typeof createMaterialKit>;
type EstateUniformsView = { uStyle: unknown; uRoofSlot: { value: number } };
const estateOf = (m: { userData: Record<string, unknown> }) => m.userData.estate as EstateUniformsView;

const patch = (material: ReturnType<Kit['opaque']>) => {
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as unknown as WebGLRenderer);
  return shader;
};

describe('accentRoofs', () => {
  it('targets the pack roof material', () => {
    expect(ROOF_SLOT).toBe(paletteSlot('Roof waterproofing'));
    expect(ROOF_SLOT).toBe(5);
    expect(ROOF_SLOT_OFF).toBe(-1);
  });

  it('picks the civic building, then the blocks farthest from what is chosen: NW, S and E of the site', () => {
    const picks = accentRoofs(SITES);
    expect([...picks]).toEqual([
      ['NC_514', extraSlot('roof-a')],
      ['BLK_512', extraSlot('roof-b')],
      ['BLK_504', extraSlot('roof-c')],
    ]);
    expect(ACCENT_ROOF_KEYS.map(extraSlot)).toEqual([...picks.values()]);
  });

  it('is stable by id, whatever order the sites come in', () => {
    const want = [...accentRoofs(SITES)];
    expect([...accentRoofs([...SITES].reverse())]).toEqual(want);
    const shuffled = [...SITES].sort((a, b) => ((a.at[0] * 7 + a.at[1]) % 13) - ((b.at[0] * 7 + b.at[1]) % 13));
    expect([...accentRoofs(shuffled)]).toEqual(want);
  });

  it('never gives the car park one, and caps at the accent tokens', () => {
    for (const n of [0, 1, 2, 3, 4, 20]) {
      const picks = accentRoofs(SITES, n);
      expect(picks.size).toBe(Math.min(n, ACCENT_ROOF_KEYS.length));
      expect(picks.has('MSCP_513')).toBe(false);
    }
    expect(accentRoofs([])).toEqual(new Map());
    // No civic building: the lowest block id seeds it.
    expect([...accentRoofs(SITES.filter((s) => !s.id.startsWith('NC_'))).keys()][0]).toBe('BLK_501');
  });
});

describe('the accent roof in the shader', () => {
  it('swaps only the roof slot, only on a face that looks up, only under uStyle, and only for a building that has an accent', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const shader = patch(kit.opaque(createStoreyUniforms()));
    expect(shader.fragmentShader).toContain('uniform float uStyle;');
    expect(shader.fragmentShader).toContain('uniform float uRoofSlot;');
    // The face normal's derivatives are taken under the two uniforms alone (uniform control flow).
    expect(shader.fragmentShader).toContain(`if ( uStyle > 0.5 && uRoofSlot >= 0.0 ) {
  vec3 estateFace = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
  estateAccent = abs( vEstateSlot - ${ROOF_SLOT.toFixed(1)} ) < 0.5 && dot( estateFace, viewMatrix[ 1 ].xyz ) > ${ROOF_UP_MIN} * length( estateFace );
}`);
    expect(ROOF_UP_MIN).toBeGreaterThan(0.5);
    expect(shader.fragmentShader).toContain('float estateSlot = estateAccent ? uRoofSlot : vEstateSlot;');
    // The palette lookup divides by the 64-slot table.
    expect(shader.fragmentShader).toContain('/ 64.0, 0.5 )');
    kit.dispose();
  });

  it('is one style uniform for the kit and one roof uniform per building: no program changes', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    expect(kit.toon.uStyle.value).toBe(0);
    const roof = createRoofUniform(extraSlot('roof-b'));
    const a = kit.opaque(createStoreyUniforms(roof), [3, 6]);
    const b = kit.opaque(createStoreyUniforms(roof));
    const plain = kit.opaque(createStoreyUniforms());
    expect(estateOf(a).uRoofSlot).toBe(roof);
    expect(estateOf(b).uRoofSlot).toBe(roof);
    expect(estateOf(plain).uRoofSlot.value).toBe(ROOF_SLOT_OFF);
    expect(estateOf(a).uStyle).toBe(kit.toon.uStyle);
    expect(patch(a).uniforms.uRoofSlot).toBe(roof);
    const key = a.customProgramCacheKey();
    const source = patch(a).fragmentShader;
    expect(kit.setStyle(true)).toBe(true);
    expect(kit.setStyle(true)).toBe(false);
    expect(kit.toon.uStyle.value).toBe(1);
    roof.value = extraSlot('roof-c');
    expect(a.customProgramCacheKey()).toBe(key);
    expect(plain.customProgramCacheKey()).toBe(key);
    expect(patch(a).fragmentShader).toBe(source);
    expect(kit.setStyle(false)).toBe(true);
    kit.dispose();
  });

  it.skipIf(!packFile)('reaches a building’s massing, F, D and interior through one write', () => {
    const pack = parsePack(JSON.parse(readFileSync(join(packDir, packFile as string), 'utf8')));
    const kit = createMaterialKit(createPalette(COLOURS));
    const scene = new EstateScene(pack, kit);
    const picks = accentRoofs(pack.sites);
    expect(picks.size).toBe(3);
    for (const building of scene.buildings) {
      const roof = building.storey.uRoofSlot;
      expect(estateOf(building.materials.massing).uRoofSlot).toBe(roof);
      expect(estateOf(building.materials.facade).uRoofSlot).toBe(roof);
      expect(estateOf(building.materials.detail).uRoofSlot).toBe(roof);
      expect(building.interiorUniforms.uRoofSlot).toBe(roof);
      expect(roof.value).toBe(picks.get(building.site.id) ?? ROOF_SLOT_OFF);
    }
    expect(scene.buildings.filter((b) => b.storey.uRoofSlot.value >= 0).map((b) => b.site.id).sort())
      .toEqual(['BLK_504', 'BLK_512', 'NC_514']);
    expect(new Set(scene.buildings.map((b) => b.site.id))).toEqual(new Set(ESTATE_SITE_IDS));
    kit.dispose();
  });
});
