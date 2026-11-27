// Ink line work fades in with screen size instead of popping at a distance.
//
// The engine draws two kinds of ink: the façade edge lines and the massing's
// storey lines. Both used to switch on and off whole at `edgeReach`, the
// distance where a typical storey is `minStoreyPx` CSS pixels tall, so a dark
// line set appeared in one frame. Now each pixel weighs its own ink by the
// storey pitch it sees on screen: none at `inkPx` (the reach), all of it at
// `inkPx · INK_FULL_RATIO`. At the reach the ink is already gone, so the CPU's
// on/off gate there changes nothing on screen.
//
// The shaders restate these curves in GLSL (engine/materials.ts interpolates
// the constants); the functions here are their reference, pinned by
// tests/estate-ink-fade.test.ts.

/** A typical HDB storey, metres: the pitch the reach is measured on. */
export const TYPICAL_STOREY_M = 2.8;

/** Ink is whole once a storey is this many times `inkPx` tall on screen. */
export const INK_FULL_RATIO = 1.5;

/**
 * A storey line's coverage, by distance from its centre in device pixels: whole
 * within BAND_INNER_PX, none beyond BAND_OUTER_PX (about 1.5 px wide overall,
 * the old hard band's width, now with a smooth edge instead of a stair-step).
 */
export const BAND_INNER_PX = 0.35;
export const BAND_OUTER_PX = 1.15;

/**
 * The ground grid's lines fade once a cell is narrower than this many pixels
 * per line pitch (cells per pixel, fwidth of the grid coordinate): beyond it the
 * lines alias into moiré, so the grid reads as its base colour instead.
 */
export const GRID_FADE_START = 0.25;
export const GRID_FADE_END = 0.5;

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Ink weight for a storey `pitchPx` device pixels tall, given the reach's `inkPx`. */
export const storeyInkFade = (pitchPx: number, inkPx: number): number =>
  smoothstep(inkPx, inkPx * INK_FULL_RATIO, pitchPx);

/** A storey line's coverage at `px` device pixels from its centre. */
export const bandCoverage = (px: number): number => 1 - smoothstep(BAND_INNER_PX, BAND_OUTER_PX, Math.abs(px));

/** The grid lines' weight at `cellsPerPx` grid cells per pixel. */
export const gridFade = (cellsPerPx: number): number => 1 - smoothstep(GRID_FADE_START, GRID_FADE_END, cellsPerPx);

/** GLSL float literal for a constant (always carries a decimal point). */
export const glslFloat = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
