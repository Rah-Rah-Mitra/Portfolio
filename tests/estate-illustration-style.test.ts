import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BufferAttribute, BufferGeometry, IcosahedronGeometry, ShaderLib, type InstancedMesh,
  type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import {
  CROWN_RADIUS_M, CROWN_RIM_FACET, CROWN_RIM_FULL_PX, CROWN_RIM_INNER, CROWN_RIM_MAX_PX, CROWN_RIM_MIN_PX, CROWN_RIM_OUTER, FOLIAGE_RAMP_BASE, FOLIAGE_SLOT, STYLE_ATTRIBUTE, STYLE_ATTRIBUTE_VALUE,
  GRASS_SLOT, GRASS_STYLE_SLOT, STYLE_INK_WOBBLE_PX, crownNormalBytes, crownScreenRadius, decodeOctahedral, encodeOctahedral,
} from '../lib/estate/illustration';
import { ESTATE_PALETTE, PACK_SLOTS, extraSlot, paletteSlot } from '../lib/estate/palette';
import { parsePack } from '../lib/estate/schema';
import {
  ILLUSTRATION, illustratedColour, luma, shadeTint, styledLevels, toonBand, toonBands, type Rgb,
} from '../lib/estate/toon';
import { EstateCore } from '../components/workbench/estate/engine/core';
import { INK_WOBBLE_MAX_PX } from '../components/workbench/estate/engine/ink';
import { createGlbLoader, parseGlb, readPayload } from '../components/workbench/estate/engine/loaders';
import {
  CROWN_NORMAL, FLAT_NORMAL_GUARDED, createMaterialKit, createStoreyUniforms,
} from '../components/workbench/estate/engine/materials';
import { createPalette } from '../components/workbench/estate/engine/palette';
import { siteParts } from '../components/workbench/estate/engine/parts';
import { prepareCrownNormals } from '../components/workbench/estate/engine/scene';
import { READOUT_ATTRIBUTES, clearReadouts } from '../components/workbench/estate/engine/stats';

// The illustration style (plan P3): the Toon setting also turns on a redrawn
// ramp (lit faces washed to paper, shade a cool blue-grey), a two-tone foliage
// ramp, ink rims on tree crowns lit by smooth normals, the ink's static wobble
// and a CSS paper wash. Uniforms, palette slots and one stage attribute: still
// six programs, no colour outside the tokens, nothing animated.

const root = fileURLToPath(new URL('..', import.meta.url));
const packDir = join(root, 'public', 'estate', 'v1.3');
const packFile = existsSync(packDir) ? readdirSync(packDir).find((f) => /^pack\.[0-9a-f]{8}\.json$/.test(f)) : undefined;
const hasGeometry = packFile !== undefined && existsSync(join(packDir, 's0'));

const COLOURS = new Proxy({}, { get: () => 'rgb(140, 150, 160)' }) as Record<string, string>;
type Kit = ReturnType<typeof createMaterialKit>;

const patch = (material: ReturnType<Kit['opaque']>) => {
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as unknown as WebGLRenderer);
  return shader;
};

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: readonly number[]) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

describe('the style ramp (lib/estate/toon.ts)', () => {
  const SKY: Rgb = [0.86, 0.9, 0.95];
  const GROUND: Rgb = [0.55, 0.55, 0.56];
  const bands = toonBands(SKY, GROUND);
  const PAPER: Rgb = [0.91, 0.91, 0.94];
  const SHADE: Rgb = [0.46, 0.69, 0.98];

  it('lifts the mid and shade levels toward 1, keeping their order', () => {
    const [mid, shade] = styledLevels(bands);
    expect(mid).toBeGreaterThan(bands.levels[0]);
    expect(shade).toBeGreaterThan(bands.levels[1]);
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(shade);
    expect(styledLevels(bands, 0)).toEqual([...bands.levels]);
    expect(styledLevels(bands, 1)).toEqual([1, 1]);
  });

  it('keeps toon’s three bands and their cuts', () => {
    expect(toonBand(bands.cuts[0], bands)).toBe(0);
    expect(toonBand((bands.cuts[0] + bands.cuts[1]) / 2, bands)).toBe(1);
    expect(toonBand(bands.cuts[1] - 1e-6, bands)).toBe(2);
  });

  it('washes a lit face toward paper: a mid-grey roof lands near-white', () => {
    const roof: Rgb = [0.47, 0.47, 0.49];
    const lit = illustratedColour(roof, 0, bands, PAPER, SHADE);
    expect(luma(lit)).toBeGreaterThan(luma(roof));
    expect(luma(lit)).toBeCloseTo(luma(roof) + (luma(PAPER) - luma(roof)) * ILLUSTRATION.litWash, 6);
    // The Estate-only accents keep their colour when lit.
    const accent: Rgb = [0.16, 0.33, 0.29];
    expect(illustratedColour(accent, 0, bands, PAPER, SHADE, false)).toEqual(accent);
  });

  it('shades a white wall a cool blue-grey, darker band by band, paler than toon’s own', () => {
    const wall: Rgb = [0.91, 0.91, 0.94];
    const [lit, mid, shade] = ([0, 1, 2] as const).map((b) => illustratedColour(wall, b, bands, PAPER, SHADE));
    expect(luma(lit)).toBeGreaterThan(luma(mid));
    expect(luma(mid)).toBeGreaterThan(luma(shade));
    // Cool: the shaded wall leans blue, more than the lit one does.
    expect(shade[2] - shade[0]).toBeGreaterThan(lit[2] - lit[0]);
    expect(shade[2]).toBeGreaterThan(shade[0]);
    // Pale fills: lighter than toon's plain shade band of the same wall.
    expect(luma(shade)).toBeGreaterThan(luma(wall) * bands.levels[1]);
    // The mid band is only faintly cool: half the shade band's tint.
    expect(mid[2] - mid[0]).toBeLessThan(shade[2] - shade[0]);
    expect(mid[2] - mid[0]).toBeGreaterThan(lit[2] - lit[0]);
  });

  it('tints by hue only: the tint has luminance 1 at full strength and is 1 at none', () => {
    expect(luma(shadeTint(SHADE, 1))).toBeCloseTo(1, 6);
    expect(shadeTint(SHADE, 0)).toEqual([1, 1, 1]);
  });
});

describe('the style’s palette slots', () => {
  it('reads paper and shade from site tokens, past the pack’s slots', () => {
    const extra = (key: string) => ESTATE_PALETTE.extras.find((e) => e.key === key);
    expect(extra('paper')).toMatchObject({ token: '--color-neutral-100', alpha: 1 });
    expect(extra('shade')).toMatchObject({ token: '--color-accent-300', alpha: 1 });
    expect(extraSlot('paper')).toBeGreaterThanOrEqual(PACK_SLOTS);
    expect(extraSlot('shade')).toBeGreaterThanOrEqual(PACK_SLOTS);
  });

  it('ramps foliage over three foliage tokens, one step left lighter for a tree’s own tone', () => {
    expect(FOLIAGE_SLOT).toBe(paletteSlot('Foliage'));
    expect(FOLIAGE_RAMP_BASE).toBe(extraSlot('foliage-400'));
    expect([FOLIAGE_RAMP_BASE + 1, FOLIAGE_RAMP_BASE + 2]).toEqual([extraSlot('foliage-500'), extraSlot('foliage-600')]);
    expect(FOLIAGE_RAMP_BASE - 1).toBe(extraSlot('foliage-300'));
    expect(GRASS_SLOT).toBe(paletteSlot('Grass'));
    expect(GRASS_STYLE_SLOT).toBe(extraSlot('foliage-300'));
  });
});

describe('the crown rim’s size fade', () => {
  it('reads a crown’s radius in pixels from its distance and the ray’s derivative', () => {
    // 1080 px tall at 45°: a pixel spans 2·tan(22.5°)/1080 rad; fwidth reads √2 of it.
    const pixel = (2 * Math.tan(Math.PI / 8)) / 1080;
    const at = (d: number) => crownScreenRadius(d, pixel * Math.SQRT2);
    expect(at(100)).toBeCloseTo(CROWN_RADIUS_M / (100 * pixel), 6);
    // The whole estate (~500 m) on a 400 px stage: crowns ~2 px across, no rim…
    expect(crownScreenRadius(500, ((2 * Math.tan(Math.PI / 8)) / 400) * Math.SQRT2)).toBeLessThan(CROWN_RIM_MIN_PX);
    // …and at 1080 px, 13 px crowns, outlined.
    expect(at(500)).toBeGreaterThan(CROWN_RIM_MIN_PX);
    // Walking past one: a whole rim.
    expect(at(30)).toBeGreaterThan(CROWN_RIM_FULL_PX);
    expect(CROWN_RIM_MIN_PX).toBeLessThan(CROWN_RIM_FULL_PX);
  });
});

describe('crown normals', () => {
  it('round-trips octahedral bytes within a degree, never writing the 0 that means none', () => {
    for (let i = 0; i < 400; i += 1) {
      const z = -1 + (2 * (i + 0.5)) / 400;
      const a = i * 2.399963;
      const r = Math.sqrt(1 - z * z);
      const n = [r * Math.cos(a), r * Math.sin(a), z];
      const [u, v] = encodeOctahedral(n[0], n[1], n[2]);
      expect(u).toBeGreaterThanOrEqual(1);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(u).toBeLessThanOrEqual(255);
      expect(v).toBeLessThanOrEqual(255);
      expect(dot(decodeOctahedral(u, v), n)).toBeGreaterThan(Math.cos(Math.PI / 180));
    }
  });

  it('gives a sphere’s foliage its radial normals and leaves bark without one', () => {
    const sphere = new IcosahedronGeometry(2, 1);
    const pos = sphere.getAttribute('position');
    const n = pos.count;
    const positions = new Float32Array(3 * (n + 3));
    const slots = new Float32Array(n + 3);
    for (let i = 0; i < n; i += 1) {
      positions.set([pos.getX(i), pos.getY(i) + 5, pos.getZ(i)], 3 * i);
      slots[i] = FOLIAGE_SLOT;
    }
    // A trunk: three bark vertices under the crown.
    positions.set([0, 0, 0, 0.2, 0, 0, 0, 3, 0], 3 * n);
    slots.fill(paletteSlot('Bark'), n);
    const bytes = crownNormalBytes(positions, slots, n + 3);
    expect(bytes).not.toBeNull();
    for (let i = 0; i < n; i += 1) {
      const radial = unit([pos.getX(i), pos.getY(i), pos.getZ(i)]);
      expect(dot(decodeOctahedral(bytes![2 * i], bytes![2 * i + 1]), radial)).toBeGreaterThan(0.995);
    }
    expect(Array.from(bytes!.slice(2 * n))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(crownNormalBytes(positions.slice(3 * n), slots.slice(n), 3)).toBeNull();
    sphere.dispose();
  });

  it('fits a squashed crown with its ellipsoid’s normals, not radial ones', () => {
    // An ellipsoid twice as wide as tall: at 45° up its side the normal is steeper than the radius.
    const positions = new Float32Array([2, 0, 0, -2, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 2, 0, 0, -2, Math.SQRT2, Math.SQRT1_2, 0]);
    const slots = new Float32Array(7).fill(FOLIAGE_SLOT);
    const bytes = crownNormalBytes(positions, slots, 7)!;
    const n = decodeOctahedral(bytes[12], bytes[13]);
    const want = unit([Math.SQRT2 / 4, Math.SQRT1_2, 0]);
    expect(dot(n, want)).toBeGreaterThan(0.999);
    expect(n[1] / n[0]).toBeGreaterThan(Math.SQRT1_2 / Math.SQRT2);
  });

  it('replaces a geometry’s _meta with a copy holding them, slot and storey kept, once', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([1, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0, 0]), 3));
    const meta = new BufferAttribute(new Uint8Array([FOLIAGE_SLOT, 0, 4, 0, FOLIAGE_SLOT, 0, 4, 0, FOLIAGE_SLOT, 0, 4, 0, 19, 0, 7, 0]), 4);
    geometry.setAttribute('_meta', meta);
    expect(prepareCrownNormals(geometry)).toBe(true);
    const next = geometry.getAttribute('_meta') as BufferAttribute;
    expect(next).not.toBe(meta);
    // The shared original is untouched.
    expect(Array.from(meta.array as Uint8Array).filter((_, i) => i % 2 === 1)).toEqual(new Array(8).fill(0));
    expect(next.normalized).toBe(false);
    for (let i = 0; i < 3; i += 1) {
      expect(next.getX(i)).toBe(FOLIAGE_SLOT);
      expect(next.getZ(i)).toBe(4);
      expect(next.getY(i) + next.getW(i)).toBeGreaterThan(0);
    }
    expect([next.getX(3), next.getY(3), next.getZ(3), next.getW(3)]).toEqual([19, 0, 7, 0]);
    const n0 = decodeOctahedral(next.getY(0), next.getW(0));
    // Box x −1…1, y 0…1: (1, 0, 0) sits on the ellipsoid's side below its centre (0, 0.5).
    expect(dot(n0, unit([1, -2, 0]))).toBeGreaterThan(0.999);
    // Idempotent: a second attach leaves it as it is.
    expect(prepareCrownNormals(geometry)).toBe(true);
    expect(geometry.getAttribute('_meta')).toBe(next);
    // No foliage: nothing replaced.
    const bare = new BufferGeometry();
    bare.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    const bareMeta = new BufferAttribute(new Uint8Array(12), 4);
    bare.setAttribute('_meta', bareMeta);
    expect(prepareCrownNormals(bare)).toBe(false);
    expect(bare.getAttribute('_meta')).toBe(bareMeta);
  });

  it.skipIf(!hasGeometry)('finds every species’ crown in the pack, near tree and far, pointing out of it', async () => {
    const pack = parsePack(JSON.parse(readFileSync(join(packDir, packFile as string), 'utf8')));
    const payload = await readPayload(new Uint8Array(readFileSync(join(packDir, pack.site!.file.path))), pack.site!.file.path);
    if (payload.kind !== 'gltf') throw new Error('site file');
    const site = siteParts((await parseGlb(createGlbLoader(), payload.bytes)).scene);
    if (site.kind !== 'site') throw new Error('site parts');
    expect(site.species.length).toBeGreaterThan(0);
    for (const s of site.species) {
      for (const part of [s.full, s.crown]) {
        const geometry = (part!.object as InstancedMesh).geometry;
        expect(prepareCrownNormals(geometry), `${s.name}`).toBe(true);
        const pos = geometry.getAttribute('position');
        const meta = geometry.getAttribute('_meta');
        let cx = 0; let cy = 0; let cz = 0; let k = 0;
        for (let i = 0; i < pos.count; i += 1) {
          if (meta.getX(i) !== FOLIAGE_SLOT) continue;
          cx += pos.getX(i); cy += pos.getY(i); cz += pos.getZ(i); k += 1;
        }
        expect(k).toBeGreaterThan(0);
        cx /= k; cy /= k; cz /= k;
        for (let i = 0; i < pos.count; i += 1) {
          const has = meta.getY(i) + meta.getW(i) > 0;
          expect(has).toBe(meta.getX(i) === FOLIAGE_SLOT);
          if (!has) continue;
          const out = [pos.getX(i) - cx, pos.getY(i) - cy, pos.getZ(i) - cz];
          if (Math.hypot(out[0], out[1], out[2]) < 1e-6) continue;
          expect(dot(decodeOctahedral(meta.getY(i), meta.getW(i)), out)).toBeGreaterThan(0);
        }
      }
    }
  }, 60_000);
});

describe('the style in the shader', () => {
  it('decodes the crown normal on instanced draws only, through the instance and normal matrices', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const { vertexShader } = patch(kit.opaque(createStoreyUniforms()));
    const at = vertexShader.indexOf('if ( _meta.y + _meta.w > 0.5 )');
    expect(at).toBeGreaterThan(0);
    expect(vertexShader.lastIndexOf('#ifdef USE_INSTANCING', at)).toBeGreaterThan(vertexShader.indexOf('vEstateCrown = 0.0;'));
    expect(vertexShader).toContain('vEstateCrownN = normalMatrix * ( estateIm * estateN );');
    // The near set (_STOREY.w) is marked for a rim; the far crowns take the normal alone.
    expect(vertexShader).toContain('vEstateCrown = _STOREY.w > 0.5 ? 2.0 : 1.0;');
    expect(vertexShader).toContain('flat varying float vEstateCrown;');
    kit.dispose();
  });

  it('reads a tree’s tone and lobe flag from the instance’s _STOREY bytes, instanced draws only (P5)', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const { vertexShader: v, fragmentShader: f } = patch(kit.opaque(createStoreyUniforms()));
    const tone = v.indexOf('vEstateTone = _STOREY.y;');
    expect(tone).toBeGreaterThan(v.indexOf('vEstateTone = 0.0;'));
    expect(v.lastIndexOf('#ifdef USE_INSTANCING', tone)).toBeGreaterThan(v.indexOf('vEstateTone = 0.0;'));
    // A lobe draws its foliage only: every other vertex collapses (no trunk).
    expect(v).toContain(`if ( _STOREY.z > 0.5 && abs( _meta.x - ${FOLIAGE_SLOT.toFixed(1)} ) > 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );`);
    expect(v).toContain('flat varying float vEstateTone;');
    expect(f).toContain('flat varying float vEstateTone;');
    kit.dispose();
  });

  it('redraws toon’s bands under uStyle from palette slots, inside toon’s block, with no discard', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const { fragmentShader: f } = patch(kit.opaque(createStoreyUniforms()));
    const toon = f.indexOf('if ( uToon > 0.5 && estateColour.a > 0.99 ) {');
    const style = f.indexOf('if ( uStyle > 0.5 ) {', toon);
    expect(toon).toBeGreaterThan(0);
    expect(style).toBeGreaterThan(toon);
    expect(style).toBeLessThan(f.indexOf('#include <opaque_fragment>'));
    // Foliage: the ramp from FOLIAGE_RAMP_BASE by band, shifted by the tree's tone (P5,
    // _STOREY.y − 1 → FOLIAGE_TONE_SHIFT, none at 0), kept within foliage-300…600.
    expect(f).toContain(`float estateRamp = clamp( ${FOLIAGE_RAMP_BASE.toFixed(1)} + estateBand + ( vEstateTone > 0.5 ? ( vEstateTone - 1.0 ) * 0.5 + -1.0 : 0.0 ), ${extraSlot('foliage-300').toFixed(1)}, ${extraSlot('foliage-600').toFixed(1)} );`);
    expect(f).toContain(`abs( vEstateSlot - ${FOLIAGE_SLOT.toFixed(1)} ) < 0.5`);
    // Every face but an accent roof is washed toward paper; grass becomes a pale green wash.
    expect(f).toContain(`estateAccent ? estateColour.rgb : mix( estateColour.rgb, estatePalette( ${extraSlot('paper').toFixed(1)} ).rgb, ${ILLUSTRATION.litWash} )`);
    expect(f).toContain(`if ( uStyle > 0.5 && abs( vEstateSlot - ${GRASS_SLOT.toFixed(1)} ) < 0.5 ) estateSlot = ${GRASS_STYLE_SLOT.toFixed(1)};`);
    expect(f).toContain(`estatePalette( ${extraSlot('shade').toFixed(1)} ).rgb`);
    expect(f).toContain('uStyleLevels.x : uStyleLevels.y');
    // The massing's storey lines are drawn again over the wash.
    expect(f).toContain('outgoingLight = mix( outgoingLight, estatePalette( estateInk ).rgb, estateLine );');
    // Toon without the style is what it was.
    expect(f).toContain('outgoingLight = diffuseColor.rgb * ( estateBand < 0.5 ? 1.0 : ( estateBand < 1.5 ? uToonLevels.x : uToonLevels.y ) );');
    // The only discards are the two-sided programs' (#ifdef DOUBLE_SIDED): Plan's
    // cut, and P6's cross-fade (back faces, the dither). None is the style's.
    expect(f.match(/discard/g)?.length).toBe(3);
    const twoSided = f.indexOf('#ifdef DOUBLE_SIDED\nif ( vEstateY > uPlanCut ) discard;');
    expect(twoSided).toBeGreaterThan(0);
    const end = f.indexOf('#endif', twoSided);
    for (let at = f.indexOf('discard'); at >= 0; at = f.indexOf('discard', at + 1)) {
      expect(at).toBeGreaterThan(twoSided);
      expect(at).toBeLessThan(end);
    }
    kit.dispose();
  });

  it('inks a near crown’s rim against N·V’s own derivative in CSS pixels, taken under the uniform style test alone', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const { fragmentShader: f } = patch(kit.opaque(createStoreyUniforms()));
    const ndv = f.indexOf('  estateNdvW = max( fwidth( estateNdv ), 1e-4 ) * uPixelScale;');
    expect(ndv).toBeGreaterThan(0);
    expect(ndv).toBeLessThan(f.indexOf('if ( uToon > 0.5 && estateColour.a > 0.99 )'));
    // Only the uniform uStyle test guards the derivatives: the default look pays nothing for them.
    expect(f.lastIndexOf('if ( uStyle > 0.5 ) {', ndv)).toBeGreaterThan(f.indexOf('float estateNdv = 1.0;'));
    expect(f).toContain('normalize( vViewPosition )');
    expect(f).toContain('if ( vEstateCrown > 1.5 ) {');
    expect(f).toContain(`float estateRimHi = max( ${CROWN_RIM_OUTER} * estateNdvW, min( ${CROWN_RIM_FACET}, ${CROWN_RIM_MAX_PX.toFixed(1)} * estateNdvW ) );`);
    expect(f).toContain(`smoothstep( estateRimHi * ${CROWN_RIM_INNER / CROWN_RIM_OUTER}, estateRimHi, estateNdv )`);
    expect(CROWN_RIM_INNER).toBeLessThan(CROWN_RIM_OUTER);
    expect(CROWN_RIM_FACET).toBeLessThan(0.5);
    // …faded out on crowns a few pixels across, by the view ray's derivative (not the surface's).
    const crown = f.indexOf('float estateCrownPx = ');
    expect(crown).toBeGreaterThan(0);
    expect(crown).toBeLessThan(f.indexOf('if ( uToon > 0.5 && estateColour.a > 0.99 )'));
    expect(f).toContain('length( fwidth( normalize( vViewPosition ) ) )');
    expect(f).toContain('uniform float uPixelScale;');
    expect(f).toContain(`smoothstep( ${CROWN_RIM_MIN_PX.toFixed(1)}, ${CROWN_RIM_FULL_PX.toFixed(1)}, estateCrownPx )`);
    // The crown is lit by its smooth normal under the style, after the guarded flat normal.
    expect(f.indexOf(CROWN_NORMAL)).toBeGreaterThan(f.indexOf(FLAT_NORMAL_GUARDED));
    expect(f.indexOf(CROWN_NORMAL)).toBeLessThan(f.indexOf('vec3 outgoingLight'));
    kit.dispose();
  });

  it('is uniforms only: one style object, its levels, no program key or source change', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const a = kit.opaque(createStoreyUniforms());
    const g = kit.glass(createStoreyUniforms());
    const source = patch(a).fragmentShader;
    const key = a.customProgramCacheKey();
    expect(patch(a).uniforms.uStyleLevels).toBe(kit.toon.uStyleLevels);
    expect(patch(g).uniforms.uStyle).toBe(kit.toon.uStyle);
    const levels = kit.toon.uStyleLevels.value;
    expect(levels.x).toBeGreaterThan(kit.toon.uToonLevels.value.x);
    expect(levels.y).toBeGreaterThan(kit.toon.uToonLevels.value.y);
    kit.setToon(true);
    kit.setStyle(true);
    expect(a.customProgramCacheKey()).toBe(key);
    expect(g.customProgramCacheKey()).toBe(key);
    expect(patch(a).fragmentShader).toBe(source);
    expect(kit.warmup).toHaveLength(6);
    kit.dispose();
  });
});

describe('the style follows toon (core.ts applyStyle)', () => {
  const host = () => {
    const attrs = new Map<string, string>();
    return {
      attrs,
      getAttribute: (n: string) => attrs.get(n) ?? null,
      setAttribute: (n: string, v: string) => { attrs.set(n, v); },
      hasAttribute: (n: string) => attrs.has(n),
      removeAttribute: (n: string) => { attrs.delete(n); },
    };
  };

  it('flips toon, the style and the ink’s wobble together, and marks the stage for the paper wash', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const stage = host();
    const core = { kit, options: { host: stage } };
    const applyStyle = (EstateCore.prototype as unknown as { applyStyle(this: unknown, on: boolean): void }).applyStyle;
    applyStyle.call(core, true);
    expect(kit.toon.uToon.value).toBe(1);
    expect(kit.toon.uStyle.value).toBe(1);
    expect(kit.inkUniforms.uInkWobble.value).toBe(STYLE_INK_WOBBLE_PX);
    expect(STYLE_INK_WOBBLE_PX).toBeLessThanOrEqual(INK_WOBBLE_MAX_PX);
    expect(stage.attrs.get(STYLE_ATTRIBUTE)).toBe(STYLE_ATTRIBUTE_VALUE);
    applyStyle.call(core, false);
    expect([kit.toon.uToon.value, kit.toon.uStyle.value, kit.inkUniforms.uInkWobble.value]).toEqual([0, 0, 0]);
    expect(stage.attrs.has(STYLE_ATTRIBUTE)).toBe(false);
    // A release clears it with the other readouts.
    applyStyle.call(core, true);
    expect(READOUT_ATTRIBUTES.style).toBe(STYLE_ATTRIBUTE);
    clearReadouts(stage as unknown as Element);
    expect(stage.attrs.size).toBe(0);
    // Before the kit exists nothing is written.
    const early = host();
    applyStyle.call({ kit: null, options: { host: early } }, true);
    expect(early.attrs.size).toBe(0);
    kit.dispose();
  });
});

describe('the paper wash (index.css)', () => {
  const css = readFileSync(join(root, 'index.css'), 'utf8');
  const start = css.indexOf(`[data-estate-style='${STYLE_ATTRIBUTE_VALUE}']`);
  const rule = css.slice(start, css.indexOf('}', start));

  it('is a static multiply layer keyed on the stage attribute, over the canvas and under the HUD', () => {
    expect(start).toBeGreaterThan(0);
    expect(css.slice(css.lastIndexOf('\n', start), start)).toContain('.wb-estate-figure:has(> .wb-estate-stage');
    expect(rule).toContain('::after');
    expect(rule).toContain('mix-blend-mode: multiply');
    expect(rule).toContain('pointer-events: none');
    expect(rule).toContain('z-index: 1;');
    expect(rule).not.toMatch(/animation|transition/);
    expect(css).toMatch(/\.wb-estate-hud \{[^}]*z-index: 2;/);
    // Only over a live or frozen canvas: never over the poster while loading, or on a GPU reset.
    expect(css.slice(css.lastIndexOf('\n', start), start)).toContain(".wb-estate:is([data-estate-phase='live'], [data-estate-phase='frozen'])");
  });

  it('uses tokens only: no hex colour in the rule, and none of the engine palette’s Estate-only inks', () => {
    expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(rule).not.toMatch(/--color-estate-(foliage|roof)/);
    // The warm paper is its own Estate-only token, defined with the others in :root and read by no palette slot.
    expect(rule).toContain('--estate-wash: color-mix(in srgb, var(--color-bg) 72%, var(--color-estate-paper));');
    expect(rule).toContain('var(--estate-wash)');
    expect(css).toMatch(/:root[^}]*--color-estate-paper: #[0-9a-f]{6};/);
    expect(JSON.stringify(ESTATE_PALETTE)).not.toContain('--color-estate-paper');
  });
});
