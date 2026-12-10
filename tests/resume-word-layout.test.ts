import { inflateRawSync } from 'node:zlib';
// @ts-expect-error -- pdfkit ships no type declarations; the renderer it serves is plain JS
import PDFDocument from 'pdfkit';
import { describe, expect, it } from 'vitest';
import {
  REFERENCE_LAYOUT, TIER_BUDGETS, flow, layoutResume, measureBulletLines, referenceBodyPt, referenceEntry, referenceLines,
  renderResume, renderResumeMarkdown, renderResumePdf,
} from '../server/resumeRender.mjs';
import { STYLES, block, headingLayout, measure, useFont, wrapRuns } from '../server/resumeStyles.mjs';
import { configBySlug, pools, profile, resumeConfigs } from '../server/resumeContent.mjs';

// The builder against Microsoft Word (2026-11-13). Word was installed on the
// build machine that day and showed the builder's PDF and the DOCX it ships
// beside it disagreeing: headings drawn over their dates, a one-page link whose
// DOCX ran to two pages, line ends a word apart. scripts/resume/word_parity.mjs
// is the end-to-end check against Word itself (19 documents, 1,542 lines on
// 2026-11-29, all identical); these pin the rules that made it pass, so a change
// that undoes one fails here without Word installed.

type Spec = { slug?: string; pages: number; bodyPt?: number; marginIn?: number; autoFit?: boolean; sections: unknown[] };
type Fit = { bodyPt: number; fitted: boolean; wrappedHeadings: string[]; attempts: Array<{ bodyPt: number }> };
type Run = { text: string };

const configs = resumeConfigs as Spec[];
const unpinned = ({ bodyPt: _bodyPt, marginIn: _marginIn, ...rest }: Spec) => rest as Spec;
const doc = () => new PDFDocument({ autoFirstPage: false });
const CONTENT_WIDTH = 595.276 - 72; // nus: A4 less its 0.5in margins

// The heading lines the canonical one-pagers print, as Word measures them.
const STMICRO = 'Warehouse AI & Optimisation Engineer, STMicroelectronics (NUS IE3100R Capstone)';
const ABBOTT_CONTRACT = 'Global Operational AI Systems & Data Engineer, Abbott Laboratories (Contract, Part-Time)';
const BLENDED = 'Computer Vision Researcher, BlendED AI+X Global Challenge (Amazon Robotics project)';
const ABBOTT_INTERN = 'Data Analytics & Product Management Intern, Abbott Laboratories (Converted to Contract)';

/** One file out of a DOCX (a zip), by its central directory. */
const unzip = (zip: Buffer, name: string) => {
  let end = zip.length - 22;
  while (zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  let at = zip.readUInt32LE(end + 16);
  for (let entry = 0; entry < zip.readUInt16LE(end + 10); entry += 1) {
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const entryName = zip.toString('utf8', at + 46, at + 46 + nameLength);
    if (entryName === name) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      return (zip.readUInt16LE(at + 10) === 8 ? inflateRawSync(data) : data).toString('utf8');
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`${name} not in the archive`);
};

describe('measuring like Word', () => {
  it('measures and draws without kerning, as Word sets these documents', () => {
    // "AV" is a kerned pair in Helvetica: by default pdfkit sets it tighter than
    // Word does. A document whose fonts went through useFont measures (and so
    // draws) each glyph at its own advance. If a pdfkit upgrade moves the
    // internals useFont reaches into, the first assertion fails here.
    const ours = doc();
    const pdfkits = doc();
    const glyphs = 3 * (measure(ours, 'A', 'Helvetica', 10) + measure(ours, 'V', 'Helvetica', 10));
    expect(measure(ours, 'AVAVAV', 'Helvetica', 10)).toBeCloseTo(glyphs, 6);
    pdfkits.font('Helvetica').fontSize(10);
    expect(pdfkits.widthOfString('AVAVAV')).toBeLessThan(glyphs);
    // And only that document: a fresh one still kerns until it selects a font through useFont.
    expect(useFont(doc(), 'Helvetica', 10).widthOfString('AVAVAV')).toBeCloseTo(glyphs, 6);
    ours.end();
    pdfkits.end();
  });

  it('breaks a line after a hyphen between letters or digits, never before one', () => {
    const d = doc();
    const text = 'keeping balloting fair for 150 sign-ups at release';
    const upTo = measure(d, 'keeping balloting fair for 150 sign-', 'Helvetica', 10);
    const lines = (wrapRuns(d, [{ text, font: 'Helvetica', size: 10 }], upTo + 1, 500) as Run[][])
      .map((line) => line.map((run) => run.text).join(''));
    expect(lines).toEqual(['keeping balloting fair for 150 sign-', 'ups at release']);
    d.end();
  });
});

// Measured on 2026-11-29 by laying synthetic DOCX files (A4, Arial, single
// spacing, the builder's own paragraph settings) out in Word over COM, after the
// deep master CV put a blank line at a page foot that Word kept and the builder
// moved, and a 10.5pt build put a heading at a page foot that Word moved and
// the builder kept. Each number below is what Word did.
describe('paginating like Word', () => {
  type Placed = { page: number; paragraph: number; lines: unknown[] };
  type Style = typeof STYLES.nus;
  const nus = STYLES.nus as Style;
  const paragraph = (lines: number, extra: object = {}) => block(Array.from({ length: lines }, () => []), { size: 9, ...extra });
  const filler = (count: number) => Array.from({ length: count }, () => paragraph(1));
  const placed = (blocks: unknown[], style: Style = nus) => (flow(blocks, 36, style) as { placed: Placed[] }).placed;
  /** [page, lines] of each piece of paragraph `index`. */
  const pieces = (rows: Placed[], index: number) => rows.filter((row) => row.paragraph === index).map((row) => [row.page, row.lines.length]);

  it('sets single spacing at exactly 1.15x the size, in both fonts', () => {
    // Word: Arial 8-19.5pt and Times New Roman 9.5-16pt, a page of lines each:
    // a 9pt line is 207 twips, an 8.5pt one 195.5, a 10.5pt one 241.5.
    expect(nus.lineRatio).toBe(1.15);
    expect(STYLES.harvard.lineRatio).toBe(1.15);
  });

  it('fits the lines Word fits on a page, to the twip', () => {
    // Word: 74 lines of 9pt under an 801-twip top margin, 73 under 802. Its A4
    // is the DOCX's 16838 twips, and a line may end 1 twip past the margin.
    const onFirstPage = (topTwips: number) => placed(filler(80), { ...nus, marginTop: topTwips / 20 }).filter((row) => row.page === 0).length;
    expect(onFirstPage(801)).toBe(74);
    expect(onFirstPage(802)).toBe(73);
    // So a 9pt page under the 0.5in margin has room for 74 lines and 4pt more.
    expect(onFirstPage(720)).toBe(74);
  });

  it('never leaves one line of a paragraph alone at a page foot or atop the next', () => {
    // [lines of room left on the page, the paragraph's lines, lines Word set
    // on the first page]. No w:widowControl is written: Word applies it anyway.
    const word = [[1, 2, 0], [1, 3, 0], [2, 3, 0], [1, 5, 0], [2, 4, 2], [3, 4, 2], [2, 5, 2], [3, 5, 3], [4, 5, 3]];
    for (const [room, lines, first] of word) {
      const rows = placed([...filler(74 - room), paragraph(lines), ...filler(3)]);
      expect(pieces(rows, 74 - room), `${lines} lines, room for ${room}`)
        .toEqual(first ? [[0, first], [1, lines - first]] : [[1, lines]]);
    }
  });

  it('keeps a heading with as much of the next paragraph as Word will leave at a page foot', () => {
    // [room left for the paragraph after the heading, its lines, lines Word set
    // on the first page]: a 2- or 3-line paragraph whole, 2 lines of a longer one.
    const word = [[1, 2, 0], [2, 2, 2], [2, 3, 0], [3, 3, 3], [1, 5, 0], [2, 4, 2], [2, 5, 2], [3, 5, 3]];
    for (const [room, lines, first] of word) {
      const heading = 73 - room;
      const rows = placed([...filler(heading), paragraph(1, { keepWithNext: true }), paragraph(lines), ...filler(3)]);
      expect(pieces(rows, heading), `heading over ${lines} lines, room for ${room}`).toEqual([[first ? 0 : 1, 1]]);
      expect(pieces(rows, heading + 1)).toEqual(first === lines ? [[0, lines]] : first ? [[0, first], [1, lines - first]] : [[1, lines]]);
    }
  });

  it('leaves a blank line at the foot of a page, above a heading that moves on', () => {
    // The deep master CV's miss: a blank line that only just fits stays, as a
    // 74th line under the 801-twip top margin above, and the heading after it
    // goes over with its bullet.
    const style = { ...nus, marginTop: 801 / 20 };
    const rows = placed([...filler(73), block([[]], { size: 9 }), paragraph(1, { keepWithNext: true }), paragraph(2)], style);
    expect(pieces(rows, 73)).toEqual([[0, 1]]);
    expect(pieces(rows, 74)).toEqual([[1, 1]]);
  });
});

describe('entry headings never run into their dates', () => {
  it('wraps a heading before its date when the date would not fit beside it', () => {
    const d = doc();
    const layout = headingLayout(d, { text: STMICRO, font: 'Helvetica-Bold', size: 10.5, right: 'Aug 2026 – Present', contentWidth: CONTENT_WIDTH });
    expect(layout.wrapped).toBe(true);
    // The first line leaves the date its own width plus a space.
    expect(measure(d, layout.first, 'Helvetica-Bold', 10.5) + measure(d, ' Aug 2026 – Present', 'Helvetica-Bold', 10.5)).toBeLessThanOrEqual(CONTENT_WIDTH);
    expect(layout.first + layout.rest).toBe(STMICRO);
    d.end();
  });

  it('holds each long heading on one line exactly where Word does', () => {
    const d = doc();
    const wraps = (text: string, date: string, size: number) => headingLayout(d, { text, font: 'Helvetica-Bold', size, right: date, contentWidth: CONTENT_WIDTH }).wrapped;
    // Word: STMicro's date glued to its text at 9.5pt, the internship's split at 10pt.
    // The Abbott contract's heading, "Global" back in its title (Rahul,
    // 2026-12-10), holds its date at 10pt and wraps at 10.5pt.
    // STMicro's, "(Capstone)" no longer printed twice (2026-12-10), holds to 10pt.
    expect([10, 10.5].map((pt) => wraps(STMICRO, 'Aug 2026 – Present', pt))).toEqual([false, true]);
    expect([10, 10.5].map((pt) => wraps(ABBOTT_CONTRACT, 'Jun 2026 – Present', pt))).toEqual([false, true]);
    expect([9.5, 10].map((pt) => wraps(ABBOTT_INTERN, 'Jan 2026 – Jun 2026', pt))).toEqual([false, true]);
    d.end();
  });

  it('auto-fits every canonical résumé to a size where every heading holds its date', async () => {
    for (const config of configs) {
      const { fit } = await renderResumePdf(unpinned(config), pools, profile) as { fit: Fit };
      expect(fit.fitted, config.slug).toBe(true);
      expect(fit.wrappedHeadings, config.slug).toEqual([]);
      // All of them print the Abbott internship, whose heading needs 9.5pt.
      // (STMicro's held them to 9 until its role stopped repeating "(Capstone)".)
      expect(fit.bodyPt, config.slug).toBeLessThanOrEqual(9.5);
    }
  });

  it('wraps cleanly at a size the spec fixes, in the PDF layout and in the DOCX alike', async () => {
    const spec = { ...configBySlug('ai-engineer'), bodyPt: 10.5, autoFit: false } as Spec;
    const result = await renderResume(spec, pools, profile) as { docx: Buffer; fit: Fit; spec: Spec };
    // With "Global" back the Abbott contract's heading wraps at 10.5pt too.
    expect(result.fit.wrappedHeadings).toEqual([STMICRO, ABBOTT_CONTRACT, ABBOTT_INTERN, BLENDED]);
    const layout = layoutResume(result.spec, pools, profile, result.fit) as { paragraphs: Array<{ lines: number; text: string }> };
    const stmicro = layout.paragraphs.find((row) => row.text.startsWith('Warehouse AI'));
    expect(stmicro?.lines).toBe(2);
    // The DOCX carries the PDF's split: line 1, a real tab, the date, a break, the rest.
    const xml = unzip(result.docx, 'word/document.xml');
    const paragraph = xml.split('<w:p>').find((part) => part.includes('Warehouse AI')) ?? '';
    expect(paragraph).toMatch(/Warehouse AI[^<]*<\/w:t>.*<w:tab\/>.*Aug 2026 – Present.*<w:br\/>.*Capstone\)/s);
    expect(xml).not.toContain('\t');
  });

  it('only steps down from a size the spec asks for', async () => {
    const { fit } = await renderResumePdf({ ...configBySlug('general'), pages: 1, bodyPt: 9 } as Spec, pools, profile) as { fit: Fit };
    expect(Math.max(...fit.attempts.map((attempt) => attempt.bodyPt))).toBe(9);
  });
});

describe('tier budgets at the size an entry can print at', () => {
  const entry = (sectionType: string, id: string) => referenceEntry(pools, sectionType, id);

  it('budgets STMicro and the Abbott contract at 10pt and the internship at 9.5pt, where their headings fit', () => {
    // STMicro 10 since its role stopped repeating "(Capstone)" (2026-12-10).
    expect(referenceBodyPt(entry('experience', 'stmicro-or'))).toBe(10);
    // 10 since the Dec 2026 CV dropped "Global" and moved "Part-Time" into the organisation.
    expect(referenceBodyPt(entry('experience', 'abbott-contract'))).toBe(10);
    expect(referenceBodyPt(entry('experience', 'abbott-intern'))).toBe(9.5);
    expect(referenceBodyPt(entry('experience', 'pa'))).toBe(REFERENCE_LAYOUT.bodyPt);
    expect(referenceBodyPt(entry('education', 'nus'))).toBe(REFERENCE_LAYOUT.bodyPt);
  });

  it("keeps STMicro's short to one line at the size every build prints it at", () => {
    const short = (pools.experience.entries as unknown as Array<{ id: string; bullets: Array<{ id: string; text: Record<string, string> }> }>)
      .find((row) => row.id === 'stmicro-or')!.bullets.find((bullet) => bullet.id === 'layout-agnostic')!.text.short;
    // One line at a flat 10pt since 2026-12-10, when its heading stopped
    // holding it to 9pt and "floor plan" became "layout".
    expect(measureBulletLines([short], REFERENCE_LAYOUT)).toEqual([1]);
    expect(referenceLines([short], [entry('experience', 'stmicro-or')])).toEqual([TIER_BUDGETS.short]);
  });
});

describe('Markdown', () => {
  it('prints no empty location', () => {
    for (const config of configs) expect(renderResumeMarkdown(config, pools, profile), config.slug).not.toMatch(/\*\*,\s+·|,\s+·/);
  });
});
