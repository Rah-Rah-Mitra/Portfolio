import { describe, expect, it } from 'vitest';
import {
  BAND_INNER_PX, BAND_OUTER_PX, INK_FULL_RATIO, bandCoverage, glslFloat, gridFade, storeyInkFade,
} from '../lib/estate/inkFade';
import { createMaterialKit, createStoreyUniforms } from '../components/workbench/estate/engine/materials';
import { createPalette } from '../components/workbench/estate/engine/palette';

const COLOURS = new Proxy({}, { get: () => 'rgb(140, 150, 160)' }) as Record<string, string>;

describe('ink fade curves (lib/estate/inkFade.ts)', () => {
  it('storey ink is none at the reach and whole at 1.5 × the reach, rising monotonically', () => {
    const ink = 12;
    expect(storeyInkFade(ink, ink)).toBe(0);
    expect(storeyInkFade(ink * 0.5, ink)).toBe(0);
    expect(storeyInkFade(ink * INK_FULL_RATIO, ink)).toBe(1);
    expect(storeyInkFade(ink * 4, ink)).toBe(1);
    let last = -1;
    for (let p = ink; p <= ink * INK_FULL_RATIO; p += 0.25) {
      const v = storeyInkFade(p, ink);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('a storey band is whole at its centre and gone past 1.15 px, with no hard step', () => {
    expect(bandCoverage(0)).toBe(1);
    expect(bandCoverage(BAND_INNER_PX)).toBe(1);
    expect(bandCoverage(BAND_OUTER_PX)).toBe(0);
    expect(bandCoverage(-0.75)).toBeCloseTo(bandCoverage(0.75), 12);
    // Samples 0.05 px apart never jump by more than a fifth: the edge is a ramp.
    for (let px = 0; px < 1.5; px += 0.05) expect(Math.abs(bandCoverage(px + 0.05) - bandCoverage(px))).toBeLessThan(0.2);
  });

  it('grid lines fade out before a cell shrinks under two pixels', () => {
    expect(gridFade(0.1)).toBe(1);
    expect(gridFade(0.5)).toBe(0);
    expect(gridFade(2)).toBe(0);
  });

  it('GLSL literals always carry a decimal point', () => {
    expect(glslFloat(2)).toBe('2.0');
    expect(glslFloat(1.15)).toBe('1.15');
  });
});

describe('the shaders restate the curves', () => {
  it('the massing band and the grid use smooth coverage, not step()', () => {
    const kit = createMaterialKit(createPalette(COLOURS));
    const material = kit.opaque(createStoreyUniforms(), [3, 6]);
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: `#include <common>\nvec4 diffuseColor = vec4( diffuse, opacity );\n#include <normal_fragment_begin>\n#include <opaque_fragment>` };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader).not.toMatch(/step\( abs\( vEstateY/);
    expect(shader.fragmentShader).toContain('uInkPx * 1.5');
    expect(shader.fragmentShader).toContain('smoothstep( 0.35, 1.15');
    expect(kit.grid.fragmentShader).toContain('smoothstep( 0.25, 0.5');
    expect(kit.setInkPx(16)).toBe(true);
    expect(kit.setInkPx(16)).toBe(false);
    expect(kit.toon.uInkPx.value).toBe(16);
    kit.dispose();
  });
});

