// Line counts for nus_style.py's progression timeline. python-docx cannot
// measure text, and each stretch of the timeline's rail is as tall as the
// paragraph it runs beside, so the canonical builder asks the custom builder's
// wrapper (server/resumeStyles.mjs), which breaks every line where Word does
// (scripts/resume/word_parity.mjs proves it). JSON in on stdin:
//
//   { "bodyPt": 9, "marginIn": 0.5, "items": [
//     { "kind": "bullet", "text": "Fielded questions ..." },
//     { "kind": "heading", "text": "Founding Software Engineer ...", "right": "Nov 2026 – Present" } ] }
//
// and a JSON array of line counts out on stdout, one per item. A bullet's text
// is without its "• ", which the wrapper adds; a heading is bold with its
// right-flush column, as nus_style.py prints both.
import { pathToFileURL } from 'node:url';
import PDFDocument from 'pdfkit';
import { headingLayout, styleFor } from '../../server/resumeStyles.mjs';

/**
 * @param {{ style?: string, bodyPt: number, marginIn?: number | null,
 *   items: Array<{ kind: string, text: string, right?: string | null }> }} input
 * @returns {number[]}
 */
export const measureLines = ({ style: styleName = 'nus', bodyPt, marginIn = null, items }) => {
  const style = styleFor(styleName);
  const marginLR = marginIn == null ? style.marginLR : marginIn * 72;
  const contentWidth = style.pageW - marginLR * 2;
  const doc = new PDFDocument({ size: [style.pageW, style.pageH], autoFirstPage: false });
  const counts = items.map((item) => (item.kind === 'bullet'
    ? style.bulletWrap(doc, item.text, bodyPt, contentWidth).length
    : headingLayout(doc, {
      text: item.text, font: style.bold, size: bodyPt, right: item.right || null, rightFont: style.bold, contentWidth,
    }).lines.length));
  doc.end();
  return counts;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) input += chunk;
  process.stdout.write(JSON.stringify(measureLines(JSON.parse(input))));
}
