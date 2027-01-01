// resumeRender.mjs: on-demand résumé renderer (api/resume.mjs and the
// build_resume MCP tool).
//
// This is a JS port of scripts/resume/{nus,harvard}_style.py + the assembly
// loop in build_resumes.py. The Python + MS Word pipeline stays the source of
// truth for the eight canonical résumés; this renderer exists because neither
// Python nor Word runs on Vercel, so custom builds need their own engine.
//
// What a STYLE decides — geometry, type, and what a section, entry, skills line
// and bullet look like — lives in resumeStyles.mjs. What it does not decide —
// page flow, the fit ladder, the spec codec — lives here. Two styles today:
// `nus` (default) and `harvard`.
//
// The line-box maths is calibrated against Word rather than guessed: line
// advance is lineRatio (1.15) x the nominal point size, the baseline sits
// ascentRatio below the line-box top, Word takes the MAX of a paragraph's
// space-after and the next one's space-before rather than summing them, and it
// paginates with widow and orphan control on (flow).
//
// Times-* and Helvetica-* are PDF Standard-14 fonts, metrically compatible with
// Times New Roman and Arial, so there is no font file to ship. The bullet,
// middle dot, en dash and non-breaking space are all in WinAnsi, which is the
// encoding pdfkit uses for these fonts.
//
// Imports only packages and JSON. Vercel compiles api/ per file as native ESM
// with no bundling.
import PDFDocument from 'pdfkit';
import {
  DEFAULT_TIER, ENTRY_SECTION_TYPES, TIERS, TIER_BUDGETS, assemble, bulletLine, byRank, requestedTier, resolveBullet,
  resolveBulletText, resolveRole, selectedBullets,
} from './resumeAssemble.mjs';
import { DEFAULT_STYLE, STYLES, headingLayout, measure, nusDatedHeading, styleFor, useFont } from './resumeStyles.mjs';

// Spec resolution lives in resumeAssemble.mjs so the checker and the builder
// window can reach it without loading pdfkit. Re-exported here because this is
// the path every existing caller imports it from.
export {
  DEFAULT_TIER, ENTRY_SECTION_TYPES, TIERS, TIER_BUDGETS, assemble, bulletLine, byRank, requestedTier, resolveBullet,
  resolveBulletText, resolveRole, selectedBullets,
};
export { DEFAULT_STYLE, STYLES, styleFor };

/** Body size of the default style, for callers that want the plain default. */
export const BODY_PT = STYLES[DEFAULT_STYLE].bodyPt;

// The page Word lays the DOCX out on: A4 as the DOCX declares it, in twips.
// 16838 twips is 841.9pt, a hundredth of a point taller than the true A4 the
// PDF is drawn on, and Word's page foot is measured on this one.
const A4_W_TWIP = 11906;
const A4_H_TWIP = 16838;
// Word keeps a line whose box ends up to one twip past the bottom margin
// (measured on 2026-11-29 by moving the top margin a twip at a time: at every
// size, a page's last line fits ending 1 twip past it and moves ending 1.5 past).
const FOOT_ALLOWANCE = 1 / 20;

// How many of a paragraph's `left` remaining lines Word sets on this page, with
// room for `room` more lines, on a page it starts (`fresh`) or not. Word applies
// widow and orphan control to every paragraph of these documents, although
// neither builder writes w:widowControl (measured on 2026-11-29): it never
// leaves a paragraph's first line alone at the foot of a page or carries its
// last line alone onto the next. So a paragraph of 2 or 3 lines never splits, it
// moves whole, and a longer one splits with at least 2 lines on each side. Only
// a paragraph longer than the room on a page it starts is split regardless.
const linesHere = (left, room, fresh) => {
  if (left <= room) return left;
  if (fresh) return Math.max(Math.min(room, left - 2), 1);
  const take = Math.min(room, left - 2);
  return take >= 2 ? take : 0;
};

// Assign every block a page and a y, the way Word paginates these documents.
// Word breaks a paragraph only where widow and orphan control allow
// (linesHere), and keep-with-next forbids a break BETWEEN a paragraph and the
// next. So a chain of keep-with-next paragraphs (section header -> entry
// line(s) -> first bullet) has to start on a page with room for everything up
// to and including the start of its last paragraph, as much of it as Word will
// leave at a page foot: the whole of a paragraph of up to 3 lines, 2 lines of a
// longer one, which may then run over onto the next page. (Counting the first
// line alone put a heading at a page foot above a 2-line bullet that Word moves
// whole, 2026-11-29.) A paragraph split this way comes back as two placed
// pieces, the second marked `continued` (all its lines hang, it has no
// right-flush column).
//
// A line is lineRatio x its size tall, and the lines and paragraph spacing add
// up exactly: Word's 1.15 accumulates without rounding (a 9pt page holds
// 74 x 207 twips to the twip), so the page foot is decided on the sum, not on
// the positions Word's PDF rounds to 1/600in. A ratio a fifth of a percent too
// large, as 1.152 was, gave a full 9pt page 1.3pt less room than Word's.
// Exported for tests/resume-word-layout.test.ts, which pins these rules.
export const flow = (blocks, marginLR, style) => {
  const { pageH: PAGE_H, marginTop: MARGIN_TOP, marginBottom: MARGIN_BOTTOM, lineRatio: LINE_RATIO } = style;
  const top = PAGE_H - MARGIN_TOP;
  const bottom = top - (A4_H_TWIP / 20 - MARGIN_TOP - MARGIN_BOTTOM) - FOOT_ALLOWANCE;
  const lineHeight = (item) => item.size * LINE_RATIO;
  // The lines of a chain's last paragraph that must share the chain's page.
  const firstPiece = (item) => (item.lines.length <= 3 ? item.lines.length : 2);
  const placed = [];
  let page = 0;
  let cursor = top;
  let previousAfter = 0;
  const newPage = () => {
    page += 1;
    cursor = top;
  };

  let index = 0;
  while (index < blocks.length) {
    let end = index;
    while (blocks[end].keepWithNext && end + 1 < blocks.length) end += 1;
    const chain = blocks.slice(index, end + 1);
    const gapBefore = (position) => (position === 0
      ? Math.max(previousAfter, chain[0].spaceBefore)
      : Math.max(chain[position - 1].spaceAfter, chain[position].spaceBefore));

    // What has to share a page: every paragraph of the chain but the last, and
    // the start of the last one that Word will leave at a page foot.
    let together = 0;
    chain.forEach((item, position) => {
      together += gapBefore(position) + (position < chain.length - 1 ? item.lines.length : firstPiece(item)) * lineHeight(item);
    });
    if (cursor - together < bottom - 1e-6 && cursor < top) {
      newPage();
      previousAfter = 0;
    }

    chain.forEach((item, position) => {
      cursor -= gapBefore(position);
      if (position < chain.length - 1) {
        placed.push({ ...item, page, boxTop: cursor, marginLR, paragraph: index + position });
        cursor -= item.lines.length * lineHeight(item);
        return;
      }
      for (let from = 0; from < item.lines.length;) {
        const room = Math.max(Math.floor((cursor - bottom) / lineHeight(item) + 1e-6), 0);
        // A line taller than what is left of a fresh page still goes on it.
        const take = linesHere(item.lines.length - from, room, cursor >= top);
        if (take === 0) {
          newPage();
          continue;
        }
        const last = from + take >= item.lines.length;
        placed.push({
          ...item,
          lines: item.lines.slice(from, from + take),
          continued: from > 0,
          rule: item.rule && last,
          page,
          boxTop: cursor,
          marginLR,
          paragraph: index + position,
        });
        cursor -= take * lineHeight(item);
        from += take;
        if (!last) newPage();
      }
    });
    previousAfter = chain[chain.length - 1].spaceAfter;
    index = end + 1;
  }
  return { placed, pages: page + 1 };
};

const draw = (doc, placed, pages, marginLR, style) => {
  const { pageW: PAGE_W, pageH: PAGE_H, marginTop: MARGIN_TOP, marginBottom: MARGIN_BOTTOM,
    lineRatio: LINE_RATIO, ascentRatio: ASCENT_RATIO } = style;
  const contentWidth = PAGE_W - marginLR * 2;
  let current = 0;
  for (const item of placed) {
    while (current < item.page) {
      doc.addPage({ size: [PAGE_W, PAGE_H], margins: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM, left: marginLR, right: marginLR } });
      current += 1;
    }
    item.lines.forEach((line, lineIndex) => {
      const lineTop = item.boxTop - lineIndex * item.size * LINE_RATIO;
      const baseline = lineTop - item.size * ASCENT_RATIO;
      // Kerning is off (useFont), so a run draws exactly the width it measured.
      const widths = line.map((run) => run.width);
      const lineWidth = widths.reduce((total, width) => total + width, 0);
      const firstLine = lineIndex === 0 && !item.continued;
      let x = marginLR + item.indent + (firstLine ? 0 : item.hanging);
      if (item.align === 'center') x = marginLR + (contentWidth - lineWidth) / 2;
      if (item.align === 'right') x = marginLR + contentWidth - lineWidth;

      // pdfkit anchors a run at the font ascender, so place by explicit
      // baseline instead and keep our own line-box maths authoritative.
      const y = PAGE_H - baseline;
      line.forEach((run, runIndex) => {
        useFont(doc, run.font, run.size).fillColor('#000000');
        doc.text(run.text, x, y, { lineBreak: false, baseline: 'alphabetic', ...(run.tracking ? { characterSpacing: run.tracking } : {}) });
        // Links are black and unmarked in both styles, but they must still be
        // real annotations; verify_resumes.py checks for them.
        if (run.link) doc.link(x, y - run.size * ASCENT_RATIO, widths[runIndex], run.size * LINE_RATIO, run.link);
        x += widths[runIndex];
      });

      // Right-flush column at the content edge (the Word right tab stop).
      // headingLayout has already left it the room, so nothing is drawn over it.
      if (firstLine && item.rightRun) {
        const width = measure(doc, item.rightRun.text, item.rightRun.font, item.rightRun.size);
        doc.fillColor('#000000');
        doc.text(item.rightRun.text, marginLR + contentWidth - width, y, { lineBreak: false, baseline: 'alphabetic' });
      }
    });

    if (item.rule) {
      const ruleY = PAGE_H - (item.boxTop - item.lines.length * item.size * LINE_RATIO) + (style.ruleGap ?? 0);
      style.drawRule(doc, marginLR, ruleY, contentWidth);
    }
    // The progression timeline: this piece's stretch of rail, then its node
    // over it, so an open node's white fill hides the rail inside the ring.
    if (item.timeline && style.timeline) {
      const t = style.timeline;
      const x = marginLR + t.x;
      const top = PAGE_H - item.boxTop;
      const span = style.railSpan(item.timeline, item.lines.length, item.size);
      if (span) {
        doc.rect(x - t.rail / 2, top + span.from, t.rail, span.to - span.from + (span.joins ? t.overlap : 0))
          .fillColor(t.color).fill();
      }
      if (item.timeline.node && !item.continued) {
        const y = top + style.nodeY(item.size);
        if (item.timeline.node === 'open') {
          doc.save().lineWidth(t.openStroke).circle(x, y, t.openNode / 2).fillAndStroke('#FFFFFF', t.color).restore();
        } else {
          doc.circle(x, y, t.node / 2).fillColor(t.color).fill();
        }
      }
    }
  }
};

/**
 * Wrapped line count for each bullet at a given typography, using the renderer's
 * own wrapper rather than a character-count approximation. The checker is
 * import-free by design, so it takes these counts as input instead of measuring
 * for itself; this keeps the geometry in the one file calibrated against Word.
 *
 * A fresh document is cheap to construct and renderResumePdf cannot be reused:
 * it never returns its document and calls .end() on the attempts that lose.
 */
export const measureBulletLines = (texts, { bodyPt, marginIn, style: styleName } = {}) => {
  if (!texts.length) return [];
  const style = styleFor(styleName);
  const size = bodyPt ?? style.bodyPt;
  const marginLR = (marginIn ?? style.marginLR / 72) * 72;
  const contentWidth = style.pageW - marginLR * 2;
  const doc = new PDFDocument({ size: [style.pageW, style.pageH], autoFirstPage: false });
  const counts = texts.map((text) => style.bulletWrap(doc, text, size, contentWidth).length);
  doc.end();
  return counts;
};

/**
 * The typography every tier budget is measured at (Rahul, 8 Nov 2026): the nus
 * style at 10pt with its 0.5in margins, the size the one-pagers are meant to
 * ship at. A `short` is 1 line here and a `standard` at most 2
 * (resumeAssemble.mjs TIER_BUDGETS), whatever size a build lands on — except
 * for an entry that can never print at 10pt (referenceBodyPt).
 */
export const REFERENCE_LAYOUT = Object.freeze({ style: 'nus', bodyPt: 10, marginIn: 0.5 });

const referenceSizes = new Map();
/**
 * The size an entry's bullets are budgeted at: 10pt, or the largest nus rung
 * below it at which the entry's heading holds its dates on one line, since an
 * auto-fitted build never prints that entry any larger (renderResumePdf skips a
 * rung whose headings wrap). STMicro's heading needs 9pt and both Abbott
 * headings 9.5pt; everything else is 10pt.
 *
 * Why (Rahul, 13 Nov 2026: "ensure the sizing does not cause the overflow"):
 * measured as Word measures (unkerned, hyphen breaks), stmicro-or's 1-line
 * `short` is 0.9pt too long at 10pt, and Word does wrap it there. But no build
 * that prints it can be at 10pt, and at the 9pt its heading allows it is one
 * line. Budgeting it at a size it can never print would fail a wording that
 * never overflows. The guarantee stays exact: a stored tier is within its budget
 * in every auto-fitted build.
 *
 * `entry` is anything with sectionType, organization, role (a string, or a
 * role-variant map whose `default` is used) and dateLabel — a pool entry with its
 * section type, or an assembled entry item.
 */
export const referenceBodyPt = (entry) => {
  const role = entry.role && typeof entry.role === 'object' ? entry.role.default : entry.role;
  const text = nusDatedHeading({ ...entry, role });
  const date = entry.dateLabel || null;
  const key = `${text}\u0000${date}`;
  if (referenceSizes.has(key)) return referenceSizes.get(key);
  const style = STYLES.nus;
  const rungs = style.fitLadder.map((step) => step.bodyPt ?? style.bodyPt)
    .filter((pt) => pt <= REFERENCE_LAYOUT.bodyPt).sort((a, b) => b - a);
  const doc = new PDFDocument({ size: [style.pageW, style.pageH], autoFirstPage: false });
  const contentWidth = style.pageW - REFERENCE_LAYOUT.marginIn * 72 * 2;
  const size = rungs.find((pt) => !headingLayout(doc, { text, font: style.bold, size: pt, right: date, contentWidth }).wrapped)
    ?? rungs[rungs.length - 1];
  doc.end();
  referenceSizes.set(key, size);
  return size;
};

/**
 * Lines at the reference layout, for budgets and the block menu. `entries`, in
 * step with `texts`, budgets each text at its own entry's reference size; a text
 * without one is measured at 10pt.
 */
export const referenceLines = (texts, entries = []) => {
  const sizes = texts.map((_, index) => (entries[index] ? referenceBodyPt(entries[index]) : REFERENCE_LAYOUT.bodyPt));
  const out = new Array(texts.length);
  for (const bodyPt of new Set(sizes)) {
    const at = sizes.flatMap((size, index) => (size === bodyPt ? [index] : []));
    measureBulletLines(at.map((index) => texts[index]), { ...REFERENCE_LAYOUT, bodyPt })
      .forEach((count, k) => { out[at[k]] = count; });
  }
  return out;
};

/** The pool entry behind a bullet ref or item, with its section type, for referenceLines. */
export const referenceEntry = (pools, sectionType, entryId) => {
  const entry = pools[sectionType]?.entries.find((row) => row.id === entryId);
  return entry ? { ...entry, sectionType } : null;
};

/**
 * The bullets that asked for a shorter tier than they could get: a `short` or
 * `standard` that does not exist, answered by a text over that tier's budget.
 * A full sentence already within 2 lines answers `standard` without a copy of
 * itself, so it is not listed; what is listed is exactly the wordings still
 * missing. `deep` has no budget, so a missing deep never appears here. Each is
 * measured at its entry's reference size, read off the entry line that precedes
 * it in `items`.
 */
export const tierFallbacks = (items) => {
  let entry = null;
  const rows = [];
  for (const item of items) {
    if (item.kind === 'entry') entry = item;
    else if (item.kind === 'bullet' && item.tierUsed !== item.tier && TIER_BUDGETS[item.tier]) rows.push({ item, entry });
  }
  const lines = referenceLines(rows.map((row) => row.item.text), rows.map((row) => row.entry));
  return rows
    .map(({ item }, index) => ({ block: item.ref, requested: item.tier, used: item.tierUsed, lines: lines[index] }))
    .filter((row, index) => lines[index] > TIER_BUDGETS[rows[index].item.tier]);
};

const renderOnce = (spec, pools, profile, bodyPt, marginLR, style) => {
  const doc = new PDFDocument({
    size: [style.pageW, style.pageH],
    margins: { top: style.marginTop, bottom: style.marginBottom, left: marginLR, right: marginLR },
    autoFirstPage: true,
    info: {
      Title: `${titleCase(profile.name)} - ${spec.subject ?? 'Resume'}`,
      Author: titleCase(profile.name),
      Subject: spec.subject ?? 'Resume',
      Keywords: `rahul-mitra.com, ${spec.subject ?? 'Resume'}`,
    },
  });
  const contentWidth = style.pageW - marginLR * 2;
  const items = assemble(spec, pools);
  const blocks = style.buildBlocks({ doc, items, profile, bodyPt, contentWidth });
  const { placed, pages } = flow(blocks, marginLR, style);
  // Headings that could not hold their right-flush column on one line at this
  // size (headingLayout): laid out cleanly, but the ladder prefers a size
  // without any.
  const wrappedHeadings = blocks.filter((item) => item.wrapped).map((item) => item.heading);
  return { doc, placed, pages, marginLR, bodyPt, wrappedHeadings };
};

/**
 * The rungs a fit may try: the spec's own typography first, then the style's
 * ladder, but only the rungs that give more room — smaller type, narrower
 * margins. A spec at 9pt that did not fit used to try 10pt next.
 */
const fitSteps = (spec, style) => {
  const resolve = (step) => ({
    bodyPt: step.bodyPt ?? spec.bodyPt ?? style.bodyPt,
    marginIn: step.marginIn ?? spec.marginIn ?? style.marginLR / 72,
  });
  const [start, ...rest] = style.fitLadder.map(resolve);
  const seen = new Set([`${start.bodyPt}/${start.marginIn}`]);
  return [start, ...rest.filter((step) => {
    const key = `${step.bodyPt}/${step.marginIn}`;
    if (step.bodyPt > start.bodyPt || step.marginIn > start.marginIn || seen.has(key)) return false;
    seen.add(key);
    return true;
  })];
};

const titleCase = (name) => name.replace(/\w\S*/g, (word) => word[0].toUpperCase() + word.slice(1).toLowerCase());

const toBuffer = (doc) => new Promise((resolve, reject) => {
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);
  doc.end();
});

/**
 * Render a résumé spec to PDF.
 *
 * Auto-fit walks that style's own typography ladder (nus: body 10.5 down to
 * 8.5pt at its fixed 0.5in margins; harvard: body 10.5 -> 10, then margins 0.7
 * -> 0.6 -> 0.5) and stops at the first setting that fits maxPages. It never
 * drops content; if nothing fits, `fit.overflow` describes by how much so the
 * caller can decide what to remove.
 */
/**
 * One short-first step: the weakest selected bullet that has a `short` wording
 * it is not already printing, given that tier in a copy of the spec. "Weakest"
 * is the highest rank number (unranked bullets count as weakest), and among
 * equals the one furthest down the page. A bullet whose tier the spec named
 * itself is never touched. Returns null when no bullet can shrink. Content is
 * never dropped: the bullet stays, in fewer words.
 */
const shortenWeakest = (spec, pools) => {
  const items = assemble(spec, pools).filter((item) => item.kind === 'bullet');
  const candidates = items
    .map((item, order) => ({ item, order }))
    .filter(({ item }) => {
      if (item.tierUsed === 'short' || item.tierPinned) return false;
      const bullet = pools[item.sectionType].entries.find((entry) => entry.id === item.entryId)
        .bullets.find((row) => row.id === item.bulletId);
      const short = resolveBullet(bullet, spec, 'short', item.ref);
      return short.tierUsed === 'short' && short.text !== item.text;
    })
    .sort((a, b) => ((b.item.rank ?? Infinity) - (a.item.rank ?? Infinity)) || b.order - a.order);
  if (!candidates.length) return null;
  const { item } = candidates[0];
  const next = structuredClone(spec);
  const section = next.sections.find((row) => row.type === item.sectionType && row.entries?.some((entry) => entry.id === item.entryId));
  const selection = section.entries.find((entry) => entry.id === item.entryId);
  const poolEntry = pools[item.sectionType].entries.find((entry) => entry.id === item.entryId);
  selection.bullets = selectedBullets(selection, poolEntry).map((row) => (row.id === item.bulletId
    ? { id: row.id, tier: 'short' }
    : row.tier ? row : row.id));
  delete selection.top;
  return { spec: next, swap: { block: item.ref, from: item.tier, to: 'short' } };
};

/**
 * Render a résumé spec to PDF.
 *
 * Auto-fit walks that style's own typography ladder (nus: body 10.5 down to
 * 8.5pt at its fixed 0.5in margins; harvard: body 10.5 -> 10, then margins 0.7
 * -> 0.6 -> 0.5) and stops at the first setting that fits maxPages. With
 * `fitStrategy: "short-first"` (the default for a one-page spec) it first swaps
 * the weakest bullets to their `short` wording, one at a time, at the spec's own
 * typography, and walks the ladder only if that is not enough: a slightly
 * shorter bullet reads better than a smaller body. Every swap is listed in
 * `fit.swaps`, and the spec as built comes back as `spec`, so the DOCX, the
 * Markdown, the check and the links describe the same document. It never drops
 * content; if nothing fits, `fit.overflow` says by how much.
 *
 * A rung also has to hold every entry heading on one line with its dates
 * (headingLayout). Counting pages alone, the fit landed the one-pagers at
 * 10–10.5pt, where STMicro's and both Abbott headings ran into their dates —
 * drawn over them in the PDF, split across two lines in Word. A rung whose
 * headings wrap is skipped without trying shorts, which cannot shorten a
 * heading. Only when even the last rung cannot hold one does the fit settle for
 * a wrapped heading — date on line 1, text continued underneath, nothing drawn
 * over anything — and `fit.wrappedHeadings` names it. With autoFit off the
 * spec's own size is kept, wrapped or not.
 */
export const renderResumePdf = async (spec, pools, profile) => {
  const style = styleFor(spec.style);
  const maxPages = spec.pages ?? 1;
  const autoFit = spec.autoFit !== false;
  const strategy = spec.fitStrategy ?? (maxPages === 1 ? 'short-first' : 'typography');
  const steps = autoFit ? fitSteps(spec, style) : fitSteps(spec, style).slice(0, 1);
  const attempts = [];
  let last = null;

  // One walk down the ladder. `cleanHeadings` skips the rungs where a heading
  // would wrap; the second walk, only needed when the last rung had one, takes
  // them as they are.
  let lastSkipped = false;
  const walk = (cleanHeadings) => {
    for (const step of steps) {
      const { bodyPt } = step;
      const marginLR = step.marginIn * 72;
      // Each size starts from the spec as asked and takes only the swaps it
      // needs: stepping down a size is the admission that the shorts were not
      // enough at the larger one, and the smaller size may need fewer of them.
      let current = spec;
      const swaps = [];
      let attempt = renderOnce(current, pools, profile, bodyPt, marginLR, style);
      lastSkipped = cleanHeadings && attempt.wrappedHeadings.length > 0;
      if (lastSkipped) {
        attempts.push({ bodyPt, marginIn: step.marginIn, pages: attempt.pages, wrappedHeadings: attempt.wrappedHeadings.length });
        attempt.doc.end();
        continue;
      }
      if (autoFit && strategy === 'short-first') {
        for (let next = shortenWeakest(current, pools); attempt.pages > maxPages && next; next = shortenWeakest(current, pools)) {
          attempt.doc.end();
          current = next.spec;
          swaps.push(next.swap);
          attempt = renderOnce(current, pools, profile, bodyPt, marginLR, style);
        }
      }
      attempts.push({
        bodyPt, marginIn: step.marginIn, pages: attempt.pages,
        ...(swaps.length ? { swaps: swaps.length } : {}),
        ...(attempt.wrappedHeadings.length ? { wrappedHeadings: attempt.wrappedHeadings.length } : {}),
      });
      if (last) last.attempt.doc.end();
      last = { attempt, current, swaps };
      if (attempt.pages <= maxPages) return last;
    }
    return null;
  };

  // Room only grows down the ladder, so a heading that wraps on the last rung
  // wraps on every rung: then nothing was tried in earnest, and the second walk
  // fits the pages with the wrap laid out cleanly.
  const hit = walk(autoFit) ?? (lastSkipped ? walk(false) : null);

  const { attempt, current, swaps } = hit ?? last;
  const marginIn = attempt.marginLR / 72;
  draw(attempt.doc, attempt.placed, attempt.pages, attempt.marginLR, style);
  const fit = {
    style: style.id, bodyPt: attempt.bodyPt, marginIn, maxPages, fitted: Boolean(hit), strategy, swaps, attempts,
    wrappedHeadings: attempt.wrappedHeadings,
  };
  if (!hit) {
    fit.overflow = `Does not fit ${maxPages} page(s) even at ${attempt.bodyPt}pt with ${marginIn}in margins; it runs to ${attempt.pages}. Remove content and rebuild: a project entry costs about 3 lines, a bullet about 2.`;
  }
  return { pdf: await toBuffer(attempt.doc), pages: attempt.pages, spec: current, fit };
};

/**
 * The builder's own layout of a spec at one typography, a row per Word
 * paragraph (every block is one): the lines it takes and the page it starts on.
 * scripts/resume/word_parity.mjs holds this against Word's layout of the DOCX
 * the builder wrote for the same spec, which is how "the PDF and the DOCX are
 * the same document" is checked rather than assumed.
 */
export const layoutResume = (spec, pools, profile, { bodyPt, marginIn, style: styleName } = {}) => {
  const style = styleFor(styleName ?? spec.style);
  const attempt = renderOnce(spec, pools, profile, bodyPt ?? spec.bodyPt ?? style.bodyPt,
    (marginIn ?? spec.marginIn ?? style.marginLR / 72) * 72, style);
  attempt.doc.end();
  // A paragraph split over a page break is one paragraph to Word: its lines
  // summed, on the page it starts, and marked `split`. `timeline`: the
  // progression timeline's rail runs beside it.
  const paragraphs = [];
  for (const item of attempt.placed) {
    const text = item.lines.map((line) => line.map((run) => run.text).join('')).join(' ').trim();
    const row = paragraphs[item.paragraph];
    if (row) {
      row.lines += item.lines.length;
      row.text = `${row.text} ${text}`;
      row.split = true;
    } else {
      paragraphs[item.paragraph] = {
        lines: item.lines.length, page: item.page + 1, text, ...(item.timeline ? { timeline: true } : {}),
      };
    }
  }
  return { pages: attempt.pages, paragraphs };
};

// ── DOCX ──────────────────────────────────────────────────────────────────
// Word cannot be driven here, so the DOCX inherits the typography the PDF pass
// settled on. Its page count is therefore expected rather than measured; the
// PDF is the one with a guaranteed fit. Its page is A4_W_TWIP x A4_H_TWIP,
// above with flow(), which paginates on it.

export const renderResumeDocx = async (spec, pools, profile, { bodyPt, marginIn, style: styleName } = {}) => {
  const docx = await import('docx');
  const { Document, Packer } = docx;
  const style = styleFor(styleName ?? spec.style);
  const size = Math.round((bodyPt ?? style.bodyPt) * 2);          // half-points
  const marginTwips = Math.round((marginIn ?? style.marginLR / 72) * 1440);
  // A measuring document, so a heading that cannot hold its date is split
  // where the PDF split it (headingLayout) rather than where Word would.
  const doc = new PDFDocument({ size: [style.pageW, style.pageH], autoFirstPage: false });
  const items = assemble(spec, pools);
  const bodySize = bodyPt ?? style.bodyPt;
  // The PDF pass's pagination, which is Word's: each paragraph's pieces (lines
  // and page), so the progression timeline's shapes follow a page break.
  const marginLR = marginTwips / 20;
  const { placed } = flow(style.buildBlocks({ doc, items, profile, bodyPt: bodySize, contentWidth: style.pageW - marginLR * 2 }),
    marginLR, style);
  const pieces = new Map();
  for (const piece of placed) {
    if (!pieces.has(piece.paragraph)) pieces.set(piece.paragraph, []);
    pieces.get(piece.paragraph).push({ lines: piece.lines.length, page: piece.page });
  }
  const children = style.docxChildren({
    docx,
    doc,
    items,
    profile,
    bodyPt: bodySize,
    contentTwips: A4_W_TWIP - marginTwips * 2,
    pieces,
  });
  doc.end();

  const subject = spec.subject ?? 'Resume';
  const single = { line: 240, lineRule: 'auto' };
  const document = new Document({
    creator: titleCase(profile.name),
    title: `${titleCase(profile.name)} - ${subject}`,
    subject,
    keywords: `rahul-mitra.com, ${subject}`,
    styles: { default: { document: { run: { font: style.docxFont, size }, paragraph: { spacing: { ...single, before: 0, after: 0 } } } } },
    sections: [{
      properties: {
        page: {
          size: { width: A4_W_TWIP, height: A4_H_TWIP },
          margin: {
            top: Math.round(style.marginTop * 20),
            bottom: Math.round(style.marginBottom * 20),
            left: marginTwips,
            right: marginTwips,
          },
        },
      },
      children,
    }],
  });
  return Packer.toBuffer(document);
};

// ── Markdown ──────────────────────────────────────────────────────────────
// Style-independent on purpose: Markdown has no typography to carry, and the
// résumé vocabulary jobSearch.mjs scores a posting against is computed from
// this output — so switching styles must not move a match score.
export const renderResumeMarkdown = (spec, pools, profile) => {
  const contact = profile.contact.map((item) => (item.url ? `[${item.text}](${item.url})` : item.text));
  if (profile.availability) contact.push(`**${profile.availability}**`);
  const out = [`# ${profile.name}`, contact.join(' · ')];
  for (const item of assemble(spec, pools)) {
    if (item.kind === 'section') out.push('', `## ${item.title}`);
    else if (item.kind === 'skill') out.push(`- **${item.label}:** ${item.items}`);
    else if (item.kind === 'text') out.push('', item.text);
    else if (item.kind === 'entry') {
      if (item.inline) continue; // its label leads its one bullet instead
      // No project carries a location, which printed "**Org**,  · *Role*".
      const where = item.location ? `, ${item.location}` : '';
      out.push('', item.role
        ? `**${item.organization}**${where} · *${item.role}*${item.dateLabel ? ` (${item.dateLabel})` : ''}`
        : `**${item.organization}**${item.dateLabel ? ` (${item.dateLabel})` : ''}`);
    } else out.push(`- ${bulletLine(item)}`);
  }
  return out.join('\n');
};

/** Render every format from one spec. The PDF pass decides the typography. */
export const renderResume = async (requested, pools, profile) => {
  const { pdf, pages, fit, spec } = await renderResumePdf(requested, pools, profile);
  const docx = await renderResumeDocx(spec, pools, profile, { bodyPt: fit.bodyPt, marginIn: fit.marginIn, style: fit.style });
  return { pdf, docx, markdown: renderResumeMarkdown(spec, pools, profile), pages, fit, spec };
};

// ── Spec encoding + validation ────────────────────────────────────────────
// A spec is exactly a résumé config (scripts/resume/content/resumes/<slug>.json)
// plus the optional depth/fit keys. It travels in the URL as deflated JSON so a
// built résumé is fully reproducible from its long link, with no server-side
// storage (the short links Rahul's builds get do store it: shortLinks.mjs).
import { deflateSync, inflateSync } from 'node:zlib';
import { z } from 'zod';

// The four length tiers (resumeAssemble.mjs TIERS). "short" was once accepted
// here with no bullet carrying it, a silent no-op; since Nov 2026 a missing tier
// is a reported fallback (tierFallbacks), never a quiet one.
const id = z.string().min(1).max(60);
const tier = z.enum(TIERS);

// A section heading is prose, and unlike everything else on a spec it is PRINTED:
// full width, in the document, on a file served from rahul-mitra.com under
// Rahul's name. As a free 80-character string it was eight sections' worth of
// whatever a caller wanted to say, through the open build_resume tool and
// through the unauthenticated api/resume endpoint — the one text channel this
// whole design exists to close. So headings are selected too, from the set the
// eight canonical résumés use (the Nov 2026 master CV's headings), plus the two
// they used before it, "PROJECTS AND COMPETITIONS" and "LEADERSHIP AND
// ACTIVITIES", so a spec in a link built earlier still parses. Per type rather
// than one shared list, so no heading can land on the wrong kind of section.
const entries = z.array(z.object({
  id,
  // A bullet id, or `{id, tier}` to give one bullet a tier of its own.
  bullets: z.array(z.union([id, z.object({ id, tier }).strict()])).max(10).optional(),
  // The N best-ranked bullets of the entry, in rank order, instead of a list.
  top: z.number().int().min(1).max(10).optional(),
  // This entry's tier, over the spec's `detail`.
  variant: tier.optional(),
  roleVariant: id.optional(),
  // No `after`: entries of one company group by rule now (resumeAssemble.mjs
  // groupByCompany). Zod strips the key, so a link built with it still parses
  // and prints the same order.
  // false drops an education entry's GPA from its degree line, for space.
  gpa: z.boolean().optional(),
  // false prints the heading without its dates, for an entry whose bullet
  // already says when.
  date: z.boolean().optional(),
}).refine((entry) => !(entry.top != null && entry.bullets?.length), {
  message: 'an entry selects either bullets or top, not both',
})).max(24);
const entrySection = (type, titles, extra = {}) => z.object({
  type: z.literal(type),
  title: z.enum(titles),
  entries,
  ...extra,
});
const skillsSection = z.object({
  type: z.literal('skills'),
  title: z.enum(['SKILLS AND CERTIFICATIONS']),
  lines: z.array(id).max(16),
});
const summarySection = z.object({
  type: z.literal('summary'),
  title: z.enum(['SUMMARY']),
});

export const specSchema = z.object({
  // The eight canonical slugs, not a free string. `slug` selects the per-slug
  // bullet overrides, so a free string was an undocumented content lever: an
  // agent could set slug "cyber-security" on a custom spec and silently pull in
  // overrides, or set a slug that exists nowhere and silently get nothing. Both
  // should be answered out loud.
  slug: z.enum(['software-engineer', 'solution-architect', 'ai-engineer',
    'operations-research-engineer', 'cyber-security', 'civic-tech-solution-architect',
    'highlights', 'general']).optional(),
  // Never printed on the page, but it IS the document title in the PDF and DOCX
  // metadata — what a browser tab and Word's properties pane show for a file
  // served under Rahul's name. jobSearch.mjs already froze this field to a
  // constant on the tailored path ("the one place a posting's prose could have
  // got onto a document"); the open paths get the same rule rather than a
  // different one. The eight canonical subjects are here so a spec fetched from
  // get_resume round-trips unchanged, plus the labels this repo's own two
  // builders use. The cost is that a build can no longer be titled after the
  // company it is aimed at, which is the same cost the tailored path already paid.
  subject: z.enum([
    'Resume', 'Custom Resume', 'Tailored résumé',
    'Software Engineer Resume', 'Solution Architect Resume', 'AI Engineer Resume',
    'Operations Research Engineer Resume', 'Cyber Security Resume',
    'Civic Tech Solution Architect Resume', 'Highlights Resume (One Page)',
    'General Master CV',
  ]).optional(),
  pages: z.number().int().min(1).max(3).optional(),
  // 8.5 is the `nus` floor — the size its own source document uses, and what
  // makes the two-page master CV fit. `harvard` still stops at 10: the real
  // floor is the style's fit ladder, and this bound only has to admit both.
  bodyPt: z.number().min(8.5).max(12).optional(),
  marginIn: z.number().min(0.5).max(1).optional(),
  // The tier every bullet asks for unless its entry or itself says otherwise;
  // `standard` when absent (resumeAssemble.mjs DEFAULT_TIER).
  detail: tier.optional(),
  autoFit: z.boolean().optional(),
  // How auto-fit makes room: `typography` steps the type size only;
  // `short-first` first swaps the weakest bullets to their `short` wording, one
  // at a time, and steps the type only if that is not enough. A one-page spec
  // defaults to short-first, anything longer to typography.
  fitStrategy: z.enum(['typography', 'short-first']).optional(),
  // Closed, like every other printed choice on a spec: a style decides the
  // geometry of a document served under Rahul's name, and there are two.
  style: z.enum(['nus', 'harvard']).optional(),
  // Alternative wordings, keyed on the same "entryId.bulletId" ref every finding
  // is reported against, so a rephrase remedy is directly writable as given.
  // Values are phrasing ids from list_resume_blocks; this never carries text.
  phrasings: z.record(
    z.string().regex(/^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/),
    z.string().regex(/^[a-z][a-z0-9-]{1,28}$/),
  ).optional(),
  sections: z.array(z.discriminatedUnion('type', [
    // Rahul's own summary paragraph (profile.json). It has no entries and takes
    // no text from the caller, so selecting it adds nothing a caller wrote.
    summarySection,
    entrySection('education', ['EDUCATION']),
    entrySection('experience', ['WORK EXPERIENCE', 'EXPERIENCE']),
    entrySection('research', ['RESEARCH EXPERIENCE']),
    // cv-inline prints each project as one bullet, "Role, Organization (Date):
    // text", the master CV's format; every entry then selects exactly one bullet.
    entrySection('projects', ['PROJECTS', 'PROJECTS AND COMPETITIONS'], { render: z.enum(['cv-inline']).optional() }),
    entrySection('leadership', ['CO-CURRICULAR ACTIVITIES AND VOLUNTEER EXPERIENCES', 'LEADERSHIP AND ACTIVITIES']),
    entrySection('national-service', ['NATIONAL SERVICE']),
    skillsSection,
  ])).min(1).max(8),
});

export const encodeSpec = (spec) => deflateSync(Buffer.from(JSON.stringify(spec), 'utf8')).toString('base64url');

export const decodeSpec = (encoded) => {
  if (typeof encoded !== 'string' || encoded.length > 8000) throw new Error('spec is missing or too large');
  return JSON.parse(inflateSync(Buffer.from(encoded, 'base64url')).toString('utf8'));
};
