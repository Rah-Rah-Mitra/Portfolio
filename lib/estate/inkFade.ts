// Ink line work fades in with screen size instead of popping at a distance.
//
// The engine draws two kinds of ink: the façade's (engine/ink.ts, quads drawn
// from the pack's edge lines) and the massing's storey lines. Both used to switch on and off whole at `edgeReach`, the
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
 * The outline ink (engine/ink.ts, lib/estate/outline.ts) is whole within its
 * reach (the fog's end) divided by this, and gone at the reach: it fades only
 * over the last fifth of the way to the fog's end, where the fog has already
 * taken most of its colour.
 */
export const OUTLINE_FULL_RATIO = 1.25;

/** The outline ink's weight at `distanceM` from the eye, given its reach (the shader's restatement). */
export const outlineReachFade = (reachM: number, distanceM: number): number =>
  smoothstep(1, OUTLINE_FULL_RATIO, reachM / Math.max(distanceM, 1e-3));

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

/**
 * The façade ink's weight at `distanceM` metres from the eye, given the reach
 * (engine/ink.ts): the storey pitch there is reach / distance times the reach's
 * own pitch, so this is storeyInkFade by distance — none at the reach, whole
 * from reach / INK_FULL_RATIO in. Distance, not view depth, because the CPU's
 * reach test measures the eye's distance to the building's nearest point: no
 * fragment of a building past the reach can still carry ink.
 */
export const inkReachFade = (reachM: number, distanceM: number): number =>
  smoothstep(1, INK_FULL_RATIO, reachM / Math.max(distanceM, 1e-3));

/**
 * The ink's coverage of a pixel `px` device pixels from the line's axis, for a
 * line `widthPx` wide: whole within half the width less half a pixel, none past
 * half the width plus half a pixel, linear between, so the coverage across a
 * line integrates to its width.
 */
export const inkCoverage = (px: number, widthPx: number): number =>
  Math.min(Math.max(widthPx / 2 + 0.5 - Math.abs(px), 0), 1);

/**
 * The ink's coverage along a segment `lengthPx` long of a pixel centred `px`
 * device pixels from its first end: the pixel's overlap with [0, length]. Butt
 * ends, so two segments meeting end to end cover a pixel at the joint once
 * between them (their coverages sum to 1), never twice: square caps blended a
 * joint twice and beaded every façade line while it faded.
 */
export const inkAlongCoverage = (px: number, lengthPx: number): number =>
  Math.min(Math.max(Math.min(px + 0.5, lengthPx) - Math.max(px - 0.5, 0), 0), 1);

/**
 * The façade ink's reach is never set, it is moved: toward `target` (the edge
 * reach, or 0 while the ink is off) at `fullReach` metres per `retreatMs`, so a
 * tier notch, toon, a lens change or the visitor's switch moves the ink's edge
 * through the scene instead of popping it. NaN (the first frame) and `halted`
 * (motion halted) take the target at once; the step lands exactly on it, so a
 * caller comparing `!==` knows when to stop requesting frames.
 */
export const stepInkReach = (current: number, target: number, fullReach: number, dtSeconds: number, retreatMs: number, halted: boolean): number => {
  if (Number.isNaN(current) || halted) return target;
  const step = (fullReach * dtSeconds * 1000) / retreatMs;
  return target > current ? Math.min(target, current + step) : Math.max(target, current - step);
};

/** A storey line's coverage at `px` device pixels from its centre. */
export const bandCoverage = (px: number): number => 1 - smoothstep(BAND_INNER_PX, BAND_OUTER_PX, Math.abs(px));

/** The grid lines' weight at `cellsPerPx` grid cells per pixel. */
export const gridFade = (cellsPerPx: number): number => 1 - smoothstep(GRID_FADE_START, GRID_FADE_END, cellsPerPx);

/** GLSL float literal for a constant (always carries a decimal point). */
export const glslFloat = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
