import { pointBoxDistance } from '../../../../lib/estate/frames';
import { ESTATE_SITE_IDS } from '../../../../lib/estate/ids';
import { TYPICAL_STOREY_M } from '../../../../lib/estate/inkFade';
import {
  LOD_DETAIL, LOD_FACADE, LodSelector, type LodBuildingInput, type LodFrame, type LodLevel,
} from '../../../../lib/estate/lod';
import { buildingViews, type BuildingView, type EstateScheduler } from '../../../../lib/estate/scheduler';
import type { PackBuilding } from '../../../../lib/estate/schema';
import type { EstateTierRow } from '../../../../lib/estate/tiers';

// Detail selection, wired (plan §7.4 with the 2026-10-05 amendments): each
// frame the engine hands in what it measured — each building's frustum test and
// the camera's estate-frame position — and this turns it into lod.ts' inputs,
// runs the selector, and derives the scheduler's views from the same numbers:
//  - `resident` is scheduler.residentMask(site), so a level shows only once its
//    files are on the GPU;
//  - `maxLevel` is scheduler.levelCap(site), so a building whose D (or F) failed
//    for good settles on what it has;
//  - buildingViews() feeds both planWants (what to download) and setViews (what
//    eviction may take).
// Per-level costs come from pack.json: triangles drawn and draw calls at
// massing, F and D, with the ink (its draw and two triangles a segment, ink.ts)
// counted only where it draws, while `edges`: on a building within the detail
// reach (inkReach) every F segment; beyond it, within the outline reach (the
// fog's end), F's outline segments only (lib/estate/outline.ts); and at every
// level within the outline reach the massing's feature edges, one draw more at
// massing (scene.ts applyLevels draws exactly these). The outline counts come
// from the decoded files (setInkCounts, as each attaches); until F's is known
// F books every segment, an upper bound. Allocation happens in the
// constructor and setInkCounts, never per frame.

/** A building's cost at each level: [massing, F, D]. D includes F (D is drawn over it). */
export interface LevelCosts {
  tris: Float64Array;
  draws: Float64Array;
}

/** Triangles one ink segment draws: a screen-space quad (ink.ts). */
export const INK_TRIS_PER_SEGMENT = 2;

/** What of the ink a building books: none, the outline only (beyond the detail reach), or every segment. */
export const INK_NONE = 0;
export const INK_OUTLINE = 1;
export const INK_ALL = 2;
export type InkBooking = typeof INK_NONE | typeof INK_OUTLINE | typeof INK_ALL;

/**
 * A building's ink counts from its decoded files: F's outline segments (−1:
 * not yet known, F books every segment), its massing's feature-edge segments
 * (0: none, or not yet known; nothing draws without the file) and F's segments
 * in all (−1: not yet known, the pack's facade.edges; once known, those plus
 * the corner pieces of F's triangles the outline adds, ink.ts cornerPieces).
 */
export interface InkCounts {
  outline: number;
  massing: number;
  segments?: number;
}

const INK_UNKNOWN: InkCounts = { outline: -1, massing: 0, segments: -1 };

/**
 * Edge lines draw only while a typical storey (2.8 m) spans at least this many
 * pixels on screen: at K = 519 (600 px, 60°) that is within ~180 m. Farther
 * out, lines a few pixels apart read as a dark mass, not as line work.
 */
export const EDGE_MIN_STOREY_PX = 8;
/** Toon shading's ink outlines reach a third farther: a storey 6 px tall is enough (at 4 the line work of windows merged into a dark mass). */
export const TOON_EDGE_MIN_STOREY_PX = 6;
/**
 * The façade ink's reach moves to a new value over this long (a full reach in
 * INK_RETREAT_MS; lib/estate/inkFade.ts stepInkReach) — out to 0 when it stops
 * drawing (a tier notch, the visitor's switch), back when it starts, and by a
 * third when toon or the lens changes the edge reach — so its edge travels
 * through the scene rather than popping in one frame. A cut while motion is halted.
 */
export const INK_RETREAT_MS = 300;

/** Metres from the eye at which a typical storey is `minStoreyPx` CSS px tall: the reach of the ink (core.ts), for a K from lod.ts sseScale. */
export const edgeReachM = (k: number, minStoreyPx: number, pixelRatio: number): number =>
  (TYPICAL_STOREY_M * k) / (minStoreyPx * pixelRatio);

/**
 * Costs for one building. Massing is one draw, plus, while any ink draws
 * (`ink` INK_OUTLINE or INK_ALL) and the massing has feature edges, their
 * draw and INK_TRIS_PER_SEGMENT triangles a segment; F is its primitives
 * (triangle primitives plus the ink: the draw its LINES primitive was, and
 * INK_TRIS_PER_SEGMENT triangles per segment drawn — every one at INK_ALL,
 * `counts.segments` once known (the pack's facade.edges plus the corner
 * pieces the outline adds) and facade.edges before; the outline's at
 * INK_OUTLINE, none drawn and no
 * draw when it has none); D adds one draw per instanced batch and every
 * instance's triangles (pack detail.tris). `ink` true is INK_ALL, false INK_NONE.
 */
export const levelCosts = (
  site: PackBuilding, ink: boolean | InkBooking, out: LevelCosts = { tris: new Float64Array(3), draws: new Float64Array(3) },
  counts: InkCounts = INK_UNKNOWN,
): LevelCosts => {
  const booking: InkBooking = ink === true ? INK_ALL : ink === false ? INK_NONE : ink;
  const massingTris = site.massing?.tris ?? 0;
  const massingInk = booking !== INK_NONE && site.massing && counts.massing > 0;
  out.tris[0] = massingTris + (massingInk ? INK_TRIS_PER_SEGMENT * counts.massing : 0);
  out.draws[0] = (site.massing ? 1 : 0) + (massingInk ? 1 : 0);
  const f = site.facade;
  if (f) {
    const lineDraws = f.edges > 0 ? 1 : 0;
    const all = (counts.segments ?? -1) < 0 ? f.edges : (counts.segments as number);
    const segments = booking === INK_ALL ? all : booking === INK_OUTLINE ? (counts.outline < 0 ? all : counts.outline) : 0;
    out.tris[1] = f.tris + INK_TRIS_PER_SEGMENT * segments;
    out.draws[1] = f.draws - (segments > 0 ? 0 : lineDraws);
  } else {
    out.tris[1] = out.tris[0];
    out.draws[1] = out.draws[0];
  }
  const d = site.detail;
  out.tris[2] = out.tris[1] + (d?.tris ?? 0);
  out.draws[2] = out.draws[1] + (d?.draws ?? 0);
  return out;
};

export interface LevelFrame {
  now: number;
  /** sseScale() for the drawing buffer and the camera's vfov. */
  k: number;
  tier: EstateTierRow;
  /**
   * Façade ink draws this frame (the tier's rule, toon shading, the visitor's
   * switch, or a notch's retreat still running; core.ts): F's cost counts its
   * draw and triangles. Default the tier's.
   */
  edges?: boolean;
  /**
   * Metres from the eye (to a building's box, as `distance`) within which the
   * ink draws (core.ts: the edge reach, scaled over a notch). Default Infinity:
   * every building's F counts its ink while `edges`.
   */
  inkReach?: number;
  /**
   * Metres within which the outlines draw (F's beyond inkReach, and the
   * massing's): the fog's end, scaled to 0 with the ink (core.ts). Default
   * Infinity.
   */
  outlineReach?: number;
  lean: boolean;
  /** Index of the selected or targeted building, or −1. */
  focus: number;
  /**
   * Index of the building the camera is inside, or −1: its exterior is held at
   * F (§7.5), so D never draws over the open band and the interior's reserve
   * pays for it. Default −1.
   */
  inside?: number;
  /** Camera position, estate frame. */
  eye: ArrayLike<number>;
  /** Per building: inside the view frustum this frame. */
  visible: ArrayLike<boolean>;
  /** Already spoken for: the site, the ground grid (and in P5 the active interior). */
  reserveTris: number;
  reserveDraws: number;
}

export class LevelWiring {
  readonly selector: LodSelector;
  readonly inputs: LodBuildingInput[];
  readonly views: BuildingView[] = [];
  /** Per building: costs without the ink, with the outlines only, and with every segment. */
  private readonly plain: LevelCosts[];
  private readonly outlined: LevelCosts[];
  private readonly inked: LevelCosts[];
  private readonly counts: InkCounts[];
  private readonly frame: LodFrame = { now: 0, k: 1, tier: { tauPx: 1, maxTris: 1, maxDraws: 1 } };

  constructor(private readonly sites: readonly PackBuilding[]) {
    if (sites.length !== ESTATE_SITE_IDS.length) throw new RangeError(`LevelWiring: expected ${ESTATE_SITE_IDS.length} sites, got ${sites.length}`);
    this.selector = new LodSelector(sites.length);
    this.counts = sites.map(() => ({ ...INK_UNKNOWN }));
    this.plain = sites.map((site) => levelCosts(site, INK_NONE));
    this.outlined = sites.map((site) => levelCosts(site, INK_OUTLINE));
    this.inked = sites.map((site) => levelCosts(site, INK_ALL));
    this.inputs = sites.map((site, i) => ({
      visible: false,
      distance: Infinity,
      massingError: site.massing?.error ?? 0,
      resident: 0,
      tris: this.plain[i].tris,
      draws: this.plain[i].draws,
      focus: false,
      maxLevel: LOD_DETAIL as LodLevel,
    }));
  }

  /**
   * Building `index`'s ink counts, from its decoded files (core.ts, as F or the
   * massing attaches): its costs are recomputed in place. Returns whether they changed.
   */
  setInkCounts(index: number, outline: number, massing: number, segments = -1): boolean {
    const c = this.counts[index];
    if (!c || (c.outline === outline && c.massing === massing && c.segments === segments)) return false;
    c.outline = outline;
    c.massing = massing;
    c.segments = segments;
    const site = this.sites[index];
    levelCosts(site, INK_NONE, this.plain[index], c);
    levelCosts(site, INK_OUTLINE, this.outlined[index], c);
    levelCosts(site, INK_ALL, this.inked[index], c);
    return true;
  }

  /**
   * One frame: fills the inputs, selects, derives the views. Returns the
   * selector (its `level` array is what to draw); views are in `this.views`.
   */
  update(frame: LevelFrame, scheduler: EstateScheduler): LodSelector {
    const edges = frame.edges ?? frame.tier.edges;
    const inkReach = frame.inkReach ?? Infinity;
    const outlineReach = frame.outlineReach ?? Infinity;
    const sites = this.sites;
    for (let i = 0; i < sites.length; i += 1) {
      const site = sites[i];
      const input = this.inputs[i];
      input.visible = frame.visible[i] === true;
      input.distance = pointBoxDistance(frame.eye, site.bounds[0], site.bounds[1]);
      const costs = !edges ? this.plain[i]
        : inkReach > 0 && input.distance <= inkReach ? this.inked[i]
          : input.distance <= outlineReach ? this.outlined[i] : this.plain[i];
      input.tris = costs.tris;
      input.draws = costs.draws;
      input.resident = scheduler.residentMask(site.id);
      const cap = scheduler.levelCap(site.id);
      input.maxLevel = i === frame.inside && cap > LOD_FACADE ? LOD_FACADE : cap;
      input.focus = i === frame.focus;
    }
    const f = this.frame;
    f.now = frame.now;
    f.k = frame.k;
    f.tier = frame.tier;
    f.lean = frame.lean;
    f.reserveTris = frame.reserveTris;
    f.reserveDraws = frame.reserveDraws;
    this.selector.select(this.inputs, f);
    buildingViews(this.selector, this.inputs, this.views);
    return this.selector;
  }

  /** Forget level history (a context restore re-uploads everything). */
  reset(): void {
    this.selector.reset();
  }
}
