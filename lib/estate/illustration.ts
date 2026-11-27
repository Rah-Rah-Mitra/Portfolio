import { extraSlot, paletteSlot, type PaletteExtraKey } from './palette';

// The illustration style's accent roofs (plan P4). A hand-drawn estate aerial
// colours a few roofs — muted teal-green, violet, cobalt — among the pale ones,
// so the eye has landmarks; here that is three of the fourteen buildings, with
// their "Roof waterproofing" faces drawn in an Estate-only token instead of
// neutral-400. Presentation only: the pack is unchanged (the swap is a
// per-building uniform, uRoofSlot, read by the shader under uStyle), so the
// choice lives in the engine, not upstream.
//
// The choice is deterministic and spread across the site: the civic building
// (the neighbourhood centre, NC_*) first, then farthest-point sampling over the
// residential blocks (BLK_*) — each next pick is the block whose nearest chosen
// building is farthest away — ties broken by id. The car park (MSCP_*) never
// takes one: its roof is a deck, not a landmark. Pure; positions are the
// pack's `at` (metres, plan frame), so the picks follow the pack, not the
// order sites are listed in.

/** The slot every building's roof faces carry in the pack (palette.json). */
export const ROOF_SLOT = paletteSlot('Roof waterproofing');

/** The accent roof tokens, in the order picks take them. */
export const ACCENT_ROOF_KEYS: readonly PaletteExtraKey[] = ['roof-a', 'roof-b', 'roof-c'];

/** uRoofSlot when a building keeps its own roof. */
export const ROOF_SLOT_OFF = -1;

/**
 * Only a face that looks up takes the accent: its normal's dot with world up
 * at least this (45°). The roofs are flat; a parapet side, planter or soffit
 * in the same slot keeps neutral-400, and a roof seen from below (its normal,
 * taken from screen derivatives, faces the eye) is not a roof from there.
 */
export const ROOF_UP_MIN = 0.7;

export interface AccentSite {
  readonly id: string;
  readonly at: readonly [number, number] | readonly number[];
}

const isCivic = (id: string) => id.startsWith('NC_');
const isBlock = (id: string) => id.startsWith('BLK_');
const byId = (a: AccentSite, b: AccentSite) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const distance = (a: AccentSite, b: AccentSite) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);

/**
 * Building id → the palette slot its roof is drawn in under the illustration
 * style. At most `count` (≤ the accent tokens) buildings; the rest are absent
 * and keep ROOF_SLOT.
 */
export const accentRoofs = (sites: readonly AccentSite[], count: number = ACCENT_ROOF_KEYS.length): Map<string, number> => {
  const want = Math.max(0, Math.min(Math.floor(count), ACCENT_ROOF_KEYS.length));
  const civic = sites.filter((s) => isCivic(s.id)).sort(byId);
  const blocks = sites.filter((s) => isBlock(s.id)).sort(byId);
  const chosen: AccentSite[] = [];
  if (want > 0) {
    const seed = civic[0] ?? blocks[0];
    if (seed) chosen.push(seed);
  }
  const pool = blocks.filter((b) => !chosen.includes(b));
  while (chosen.length < want && pool.length > 0) {
    let best = 0;
    let bestScore = -1;
    for (let i = 0; i < pool.length; i += 1) {
      let near = Number.POSITIVE_INFINITY;
      for (const c of chosen) near = Math.min(near, distance(pool[i], c));
      // Strictly greater: the pool is sorted by id, so a tie keeps the lower id.
      if (near > bestScore) { bestScore = near; best = i; }
    }
    chosen.push(pool[best]);
    pool.splice(best, 1);
  }
  return new Map(chosen.map((site, i) => [site.id, extraSlot(ACCENT_ROOF_KEYS[i])]));
};

// ---- the illustration style's look (plan P3) ----------------------------------------------
//
// The style is the viewer's Toon setting (core.ts applySettings flips toon,
// the style and the ink's wobble together). Under it the shader (materials.ts
// FRAGMENT_TOON) keeps toon's three bands but redraws them as a hand-drawn
// aerial does: a lit face is its token washed toward paper (near-white), a
// shaded one is that washed colour darkened by a lifted level and tinted
// toward a cool blue-grey; foliage reads a two-tone green ramp instead; tree
// crowns get an ink rim where they turn away from the eye; and the stage gets
// a paper wash in CSS (index.css, keyed on data-estate-style). The numbers live
// in toon.ts beside the bands they reshape; what is here is the slot plumbing
// and the crown normals.

/** The pack's foliage slot (crowns of every species; also hedges on the site). */
export const FOLIAGE_SLOT = paletteSlot('Foliage');

/**
 * Under the style a foliage face is drawn in FOLIAGE_RAMP_BASE + its toon band
 * (0 lit, 1 mid, 2 shade): foliage-400, -500, -600. foliage-300 is left below
 * the base so a per-tree tone (P5) may shift a tree's ramp one step lighter.
 */
export const FOLIAGE_RAMP_BASE = extraSlot('foliage-400');

/** The foliage ramp's lightest and darkest slots (foliage-300, foliage-600): a toned ramp never leaves them. */
export const FOLIAGE_RAMP_LIGHT = extraSlot('foliage-300');
export const FOLIAGE_RAMP_SHADE = extraSlot('foliage-600');

/**
 * A tree's own tone (render-quality plan P5, lib/estate/treeVariant.ts: 0…3)
 * shifts its ramp by this many slots, so the four foliage tokens each lead
 * somewhere: tone 0 is 300 / 400 / 500 (lit / mid / shade), tone 2 today's
 * 400 / 500 / 600, the half steps a mix of the two neighbouring tokens, and
 * tone 3's shade stops at 600. Every tone keeps three distinct bands, so the
 * crown stays two-tone (a lighter top, a darker underside). The shader reads
 * the tone per instance from _STOREY.y − 1 (0: none, today's ramp:
 * materials.ts), as `tone · 0.5 − 1`.
 */
export const FOLIAGE_TONE_SHIFT: readonly number[] = [-1, -0.5, 0, 0.5];

/**
 * The (fractional) palette slot a foliage face is drawn in under the style,
 * for toon band `band` (0 lit, 1 mid, 2 shade) and tone `tone` (null: none).
 * A fraction is a mix of the two slots either side. The shader's reference.
 */
export const foliageRampSlot = (band: number, tone: number | null): number => {
  const shift = tone === null ? 0 : FOLIAGE_TONE_SHIFT[tone];
  return Math.min(Math.max(FOLIAGE_RAMP_BASE + band + shift, FOLIAGE_RAMP_LIGHT), FOLIAGE_RAMP_SHADE);
};

/**
 * The pack's grass (the site's lawns, --color-accent-300 in the blueprint look)
 * is drawn under the style in GRASS_STYLE_SLOT (foliage-300), washed toward
 * paper like every pack slot: a pale green watercolour wash on the ground.
 */
export const GRASS_SLOT = paletteSlot('Grass');
export const GRASS_STYLE_SLOT = extraSlot('foliage-300');

/** The ink's static wobble under the style, device pixels (ink.ts clamps to INK_WOBBLE_MAX_PX). */
export const STYLE_INK_WOBBLE_PX = 0.5;

/**
 * The crown rim's inner and outer edge, in multiples of the screen derivative
 * of N·V per CSS pixel (the shader scales by the device pixel ratio the ink
 * is drawn at, so the rim keeps the façade ink's weight on a 2× screen and a
 * governor notch moves no rim): fully ink below the inner, none past the
 * outer. Near a smooth silhouette N·V falls about linearly to 0 over the last
 * pixels, so these are roughly CSS pixels from the crown's outline.
 */
export const CROWN_RIM_INNER = 0.8;
export const CROWN_RIM_OUTER = 1.8;

/**
 * The pack's crowns are low-poly (a near crown is an icosphere of about 80
 * triangles), and an interpolated vertex normal reaches N·V = 0 only where a
 * vertex happens to sit on the outline: elsewhere on it N·V stays up to about
 * 0.2–0.3. So the rim's outer edge is widened to CROWN_RIM_FACET where that is
 * no more than CROWN_RIM_MAX_PX CSS pixels of N·V's gradient: a mid-size crown
 * gets a continuous outline, a large one keeps a thin (if broken) one rather
 * than a thick band. Far crowns (12 triangles) take no rim at all.
 */
export const CROWN_RIM_FACET = 0.3;
export const CROWN_RIM_MAX_PX = 5;

/**
 * A constant pixel rim would ink a far crown solid (a 6 px tree is half rim),
 * so the rim fades in with the crown's size on screen: none below
 * CROWN_RIM_MIN_PX CSS pixels of radius, whole from CROWN_RIM_FULL_PX. The radius is
 * CROWN_RADIUS_M (the v1.2 species' crowns are 4–6.4 m across) over the
 * fragment's distance, in pixels from the screen derivative of the view ray,
 * which does not depend on how the surface is turned.
 */
export const CROWN_RADIUS_M = 2.5;
export const CROWN_RIM_MIN_PX = 3;
export const CROWN_RIM_FULL_PX = 7;

/**
 * A crown's radius on screen in pixels, as the shader estimates it: the radius
 * over the distance, over the angle a pixel spans. `rayFwidth` is
 * length(fwidth(normalize(viewPosition))), which sums |d/dx| and |d/dy| and so
 * reads about √2 times a pixel's angle.
 */
export const crownScreenRadius = (distanceM: number, rayFwidth: number, radiusM: number = CROWN_RADIUS_M): number =>
  radiusM / (Math.max(distanceM, 1e-3) * Math.max(rayFwidth * Math.SQRT1_2, 1e-6));

/** The stage attribute the engine writes while the style is on, and its value (index.css reads it). */
export const STYLE_ATTRIBUTE = 'data-estate-style';
export const STYLE_ATTRIBUTE_VALUE = 'illustrated';

/** One octahedral-encoded unit vector component as a byte 1…255 (0 is kept for "no normal"). */
const toByte = (v: number) => 1 + Math.round((Math.min(Math.max(v, -1), 1) * 0.5 + 0.5) * 254);
const fromByte = (b: number) => ((b - 1) / 127) - 1;

/** Octahedral encoding of a unit vector into two bytes, each 1…255. */
export const encodeOctahedral = (x: number, y: number, z: number): [number, number] => {
  const l1 = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / l1;
  let v = y / l1;
  if (z / l1 < 0) {
    const ou = u;
    u = (1 - Math.abs(v)) * (ou >= 0 ? 1 : -1);
    v = (1 - Math.abs(ou)) * (v >= 0 ? 1 : -1);
  }
  return [toByte(u), toByte(v)];
};

/** The shader's decode (materials.ts VERTEX_BODY), for tests: two bytes back to a unit vector. */
export const decodeOctahedral = (bu: number, bv: number): [number, number, number] => {
  const x = fromByte(bu);
  const y = fromByte(bv);
  let nx = x;
  let ny = y;
  const nz = 1 - Math.abs(x) - Math.abs(y);
  const t = Math.max(-nz, 0);
  nx += nx >= 0 ? -t : t;
  ny += ny >= 0 ? -t : t;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
};

/**
 * Smooth normals for a tree's crown, as bytes for _meta.y and _meta.w (the pack
 * writes both 0). The pack carries no normals (every estate surface is flat
 * shaded from screen derivatives), and a rim needs the crown's curvature, so
 * each foliage vertex gets the normal of the ellipsoid that fits the foliage's
 * box: (p − c) / r², per axis, in the geometry's own frame (the shader takes it
 * through the instance and normal matrices as three takes a vertex normal).
 * Vertices of any other slot keep 0, 0: no normal, no rim. `positions` is x, y,
 * z per vertex, `slots` the vertex's palette slot. Returns null when there is
 * no foliage. Pure.
 */
export const crownNormalBytes = (
  positions: ArrayLike<number>, slots: ArrayLike<number>, count: number, foliage: number = FOLIAGE_SLOT,
): Uint8Array | null => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let any = false;
  for (let i = 0; i < count; i += 1) {
    if (Math.round(slots[i]) !== foliage) continue;
    any = true;
    for (let c = 0; c < 3; c += 1) {
      const p = positions[3 * i + c];
      if (p < lo[c]) lo[c] = p;
      if (p > hi[c]) hi[c] = p;
    }
  }
  if (!any) return null;
  const centre = [0, 1, 2].map((c) => (lo[c] + hi[c]) / 2);
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  // A flat axis (a disc of a crown) would divide by zero: give it a hair of depth.
  const r2 = [0, 1, 2].map((c) => Math.max((hi[c] - lo[c]) / 2, span * 1e-3, 1e-9) ** 2);
  const out = new Uint8Array(2 * count);
  for (let i = 0; i < count; i += 1) {
    if (Math.round(slots[i]) !== foliage) continue;
    const nx = (positions[3 * i] - centre[0]) / r2[0];
    const ny = (positions[3 * i + 1] - centre[1]) / r2[1];
    const nz = (positions[3 * i + 2] - centre[2]) / r2[2];
    const l = Math.hypot(nx, ny, nz);
    // A vertex at the very centre has no outward direction: up.
    const [u, v] = l > 0 ? encodeOctahedral(nx / l, ny / l, nz / l) : encodeOctahedral(0, 1, 0);
    out[2 * i] = u;
    out[2 * i + 1] = v;
  }
  return out;
};
