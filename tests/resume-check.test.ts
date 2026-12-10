import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHECK_VERSION, LEXICON, checkPool, checkResume, framesIn, hedgesIn, metricClasses, unattestedTokens,
  isLabelLine, isOngoing, isWinAnsi, leadLemma, metricsIn,
} from '../server/resumeCheck.mjs';
import { checkSpec, decoratedBlocks } from '../server/portfolioMcp.mjs';
import { pools, resumeConfigs } from '../server/resumeContent.mjs';
import { ENTRY_SECTION_TYPES } from '../server/resumeAssemble.mjs';
import { poolEntries } from '../scripts/resume/lint_pool.mjs';

// server/*.mjs is plain JS, so name the shapes this test relies on.
type Occurrence = { ref: string; surface?: string; lines?: number;
  instead?: string; names?: number; insteadNames?: number; hasMetric?: boolean };
type Finding = {
  rule: string; severity: 'error' | 'warn' | 'note'; category: string;
  where: Record<string, unknown>; occurrences: Occurrence[]; more?: number;
  remedy?: { kind: string; note?: string; candidates?: Array<{ ref: string }> };
};
type Report = {
  version: number;
  summary?: string;
  metrics: { bullets: number; distinctLeadLemmas: number; metricCoverage: number;
    topOpener: { openers: string[]; count: number } | null; maxBulletLines: number | null;
    typography?: { bodyPt: number; marginIn: number } };
  gate: string;
  counts: { errors: number; warnings: number; notes: number; omitted: number };
  findings: Finding[];
};
type PoolBullet = { id: string; text: Record<string, string> };
type PoolEntry = { id: string; blocked?: string; bullets?: PoolBullet[] };
type Spec = { slug: string; pages: number; bodyPt?: number; marginIn?: number };

const bullet = (ref: string, text: string, extra: Record<string, unknown> = {}) => ({
  ref, entryId: ref.split('.')[0], bulletId: ref.split('.')[1], sectionType: 'experience',
  variant: 'standard', text, ...extra,
});

const text = (ref: string) => {
  const [entryId, bulletId] = ref.split('.');
  for (const type of ENTRY_SECTION_TYPES as Array<keyof typeof pools>) {
    const entry = ((pools[type] as { entries?: unknown }).entries as PoolEntry[] | undefined)?.find((item) => item.id === entryId);
    const found = entry?.bullets?.find((item) => item.id === bulletId);
    if (found) return found.text.full;
  }
  throw new Error(`no such bullet: ${ref}`);
};

describe('checker module boundary', () => {
  // The checker has to stay reachable from the browser and from a serverless
  // function without dragging pdfkit (12 MB) along. This is the guard, not style.
  it('imports nothing', () => {
    const source = readFileSync('server/resumeCheck.mjs', 'utf8');
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toContain('require(');
  });

  it('freezes its lexicon', () => {
    expect(Object.isFrozen(LEXICON)).toBe(true);
    expect(Object.isFrozen(LEXICON.hedges)).toBe(true);
    expect(CHECK_VERSION).toBe(2);
  });
});

describe('lead verb lemmas', () => {
  it('collapses the tense and co- forms a reader sees as one opener', () => {
    expect(leadLemma('Built')).toBe(leadLemma('Build'));
    expect(leadLemma('Co-built')).toBe('build');
    expect(leadLemma('Led')).toBe('lead');
    expect(leadLemma('Engineered')).toBe('engineer');
    expect(leadLemma('Engineering')).toBe('engineer');
    expect(leadLemma('Reverse-engineer')).toBe('reverse-engineer');
  });

  it('keeps the manufactured stem internal and reports only words on the page', () => {
    // The stripper does make non-words ("Pursuing" gives "pursu"), which is fine
    // for a grouping key and unacceptable in agent-facing text. No finding may
    // carry a lemma; they carry the opening words as written.
    expect(leadLemma('Pursuing')).toBe('pursu');
    const bullets = ['a.one', 'a.two', 'a.three'].map((ref, index) => bullet(ref, `Pursuing a thing ${index}`));
    const report = checkResume(bullets) as Report;
    expect(JSON.stringify(report)).not.toContain('pursu"');
    const repeat = report.findings.find((item) => item.category === 'lead-verb-repeat');
    expect(repeat?.where.openers).toEqual(['Pursuing']);
  });

  it('groups the tense variants a reader sees as one opener', () => {
    const report = checkResume([
      bullet('a.one', 'Built a thing'), bullet('a.two', 'Build a thing'), bullet('a.three', 'Co-built a thing'),
    ]) as Report;
    const repeat = report.findings.find((item) => item.category === 'lead-verb-repeat');
    expect(repeat?.where.count).toBe(3);
    expect(repeat?.where.openers).toEqual(['Build', 'Built', 'Co-built']);
  });

  it('skips the deliberate label lines, and only those', () => {
    expect(isLabelLine(text('nus.coursework'))).toBe(true);
    expect(isLabelLine(text('nus.coursework-full'))).toBe(true);
    expect(isLabelLine(text('pa.churp'))).toBe(false);
    // A real bullet whose colon happens to land inside the character window.
    // The word count is what keeps it out; without it this dropped silently
    // from the quantified denominator and the lead-verb tally.
    // (amazon-vision.isp's sentence, retired from the pool in Nov 2026.)
    expect(isLabelLine('Built vision systems turning raw camera feeds into perception-ready frames across 3 workstreams: camera ISP, super-resolution, and image restoration.')).toBe(false);
  });
});

describe('metric classifier', () => {
  // Table-driven over every digit-bearing bullet in the real corpus. A naive
  // digit match calls 16 of them quantified; only these carry a measurement.
  const METRIC = ['nus.award', 'abbott-contract.harness', 'abbott-intern.pipeline',
    'pa.sparks', 'ywh.programs', 'brinhack.main', 'maritime.main', 'waaah.main',
    // The 2026-11 wordings write their measurements the way a screener can read
    // them, so the classifier has to read them too: a count with one adjective
    // before its noun, and a power/throughput rating. sr-reproduction (2026-12,
    // Rahul's own wording) took over from the retired frame-quality: a count and
    // the "8x" scale factors.
    // The Nov 2026 master CV retired stmicro-or.putaway ("3 live inputs"); its
    // shelf-ranking bullet's "4-stage" carries the entry's measurement now.
    'amazon-vision.sr-reproduction', 'hailo.main', 'stmicro-or.ranking-pipeline', 'pa.singpass',
    // The 2026-11 master CV pass replaced pa.infra's Redis/Kafka wording with a
    // count of the AWS services actually used, so it crossed from the other list.
    'pa.infra'];
  const NOT_METRIC = ['nus.coursework', 'nus.coursework-full', 'ywh.network',
    'portfolio.main', 'agewelllah.main', 'steminc.combined'];

  it.each(METRIC)('counts %s as quantified', (ref) => {
    expect(metricsIn(text(ref)).metrics.length).toBeGreaterThan(0);
  });

  it.each(NOT_METRIC)('does not count %s, whose digits name a product or a year', (ref) => {
    expect(metricsIn(text(ref)).metrics).toEqual([]);
  });

  it('names the digits it rejected, so nobody answers a low count by inventing one', () => {
    expect(metricsIn(text('agewelllah.main')).suppressed.map((item) => item.surface)).toContain('GPT-4');
    // pa.infra named Route 53 until the 8 Nov 2026 master CV shortened its service
    // list; the product-number guard is pinned on a sentence of its own.
    expect(metricsIn('Fronted it with Route 53 and ACM.').suppressed.map((item) => item.surface)).toContain('Route 53');
    expect(metricsIn(text('steminc.combined')).suppressed.map((item) => item.surface)).toContain('7th');
  });

  it('keeps a magnitude that a product-number guard would otherwise eat', () => {
    // "ASPIRE 2A" must be masked without taking "109M-parameter" with it.
    const found = metricsIn(text('maritime.main'));
    expect(found.metrics.map((item) => item.surface)).toContain('109M');
    expect(found.suppressed.map((item) => item.surface)).toContain('ASPIRE 2A');
    expect(metricsIn('Assessed A 400+ teams across four plants').metrics.map((item) => item.surface))
      .toEqual(['400+', 'four plants']);
  });

  it('reports spans that slice back to the text they claim', () => {
    for (const ref of METRIC) {
      const value = text(ref);
      for (const span of metricsIn(value).metrics) expect(value.slice(span.start, span.end)).toBe(span.surface);
    }
  });

  it('trims the punctuation that would otherwise ride along', () => {
    expect(metricsIn('Led a class of 24, then moved on').metrics[0].surface).toBe('class of 24');
  });
});

describe('hedges and frames', () => {
  it('does not fire inside a hyphenated compound', () => {
    expect(hedgesIn('Assessed programs for responsible-disclosure handling')).toEqual([]);
    expect(hedgesIn('Was responsible for the rollout').map((item) => item.surface)).toEqual(['responsible for']);
  });

  it('finds the two frames this corpus actually repeats', () => {
    const opener = framesIn('Built an end-to-end platform, spanning admin and public frontends');
    expect(opener.map((item) => item.kind)).toEqual(['opener', 'trailing-participle']);
    expect(opener[0].surface).toBe('built an');
    expect(framesIn('Led the fund bid').map((item) => item.kind)).toEqual([]);
  });
});

describe('ongoing dates', () => {
  it.each([
    ['Aug 2026 – Present', true],
    ['May 2024 – Present', true],
    ['Aug 2023 – Jul 2027', true],
    ['Jan 2026 – Jun 2026', false],
    ['Sep 2025 – Sep 2026', false],
    ['Mar 2026', false],
    ['2023 – 2024', false],
  ])('reads %s as ongoing=%s', (label, expected) => {
    expect(isOngoing(label, '2026-09')).toBe(expected);
  });
});

describe('checkResume', () => {
  it('is deterministic and independent of input order', () => {
    const bullets = [
      bullet('a.one', 'Built an alpha system, spanning two teams'),
      bullet('b.two', 'Built a beta service, packaging the result'),
      bullet('c.three', 'Built a gamma tool, validating the output'),
    ];
    const first = JSON.stringify(checkResume(bullets));
    expect(JSON.stringify(checkResume(bullets))).toBe(first);
    // Findings are keyed and sorted, so a reversed selection reports the same rules.
    const reversed = checkResume([...bullets].reverse()) as Report;
    expect(reversed.findings.map((item) => `${item.rule}:${item.category}`).sort())
      .toEqual((JSON.parse(first) as Report).findings.map((item) => `${item.rule}:${item.category}`).sort());
  });

  it('emits no string it did not read from its input', () => {
    const bullets = [bullet('x.one', 'Helped build a thing'), bullet('x.two', 'Helped ship a thing')];
    const report = checkResume(bullets) as Report;
    const inputs = bullets.map((item) => item.text.toLowerCase()).join(' ');
    const vocabulary = new Set([...LEXICON.hedges, ...LEXICON.metricKinds, ...Object.values(LEXICON.irregularLead)]);
    for (const item of report.findings) {
      for (const hit of item.occurrences) {
        expect(hit.ref).toMatch(/^[a-z0-9-]+\.[a-z0-9-]+$/);
        if (hit.surface) expect(inputs.includes(hit.surface.toLowerCase()) || vocabulary.has(hit.surface.toLowerCase())).toBe(true);
      }
    }
  });

  it('says so plainly when the menu holds no swap', () => {
    const bullets = ['p.one', 'p.two', 'p.three'].map((ref, index) => bullet(ref, `Built a project ${index}`, { sectionType: 'projects' }));
    const report = checkResume(bullets) as Report;
    const repeat = report.findings.find((item) => item.category === 'lead-verb-repeat');
    expect(repeat?.where.openers).toEqual(['Built']);
    expect(repeat?.remedy?.kind).toBe('none');
    expect(repeat?.remedy?.note).toMatch(/none of them has an alternative wording yet/);
  });

  it('offers a swap only from the section that fired, ranked by evidence', () => {
    const bullets = ['e.one', 'e.two', 'e.three'].map((ref, index) => bullet(ref, `Built a service ${index}`));
    const report = checkResume(bullets, {
      candidates: [
        { ref: 'e.spare', entryId: 'e', sectionType: 'experience', text: 'Led a 20+ test rollout' },
        { ref: 'e.plain', entryId: 'e', sectionType: 'experience', text: 'Designed a schema' },
        { ref: 'other.x', entryId: 'other', sectionType: 'projects', text: 'Shipped a tool' },
      ] as never,
    }) as Report;
    const repeat = report.findings.find((item) => item.category === 'lead-verb-repeat');
    expect(repeat?.remedy?.candidates?.map((item) => item.ref)).toEqual(['e.spare', 'e.plain']);
  });

  it('fails the gate only on a structural defect', () => {
    const clean = checkResume([bullet('a.one', 'Led a fund bid')]) as Report;
    expect(clean.gate).toBe('pass');
    expect(clean.counts.errors).toBe(0);
    const duplicated = checkResume([bullet('a.one', 'Led a bid'), bullet('a.one', 'Led a bid')]) as Report;
    expect(duplicated.gate).toBe('fail');
    expect(duplicated.findings.some((item) => item.category === 'duplicate-block')).toBe(true);
    const crowded = checkResume([...Array(5).keys()].map((index) => bullet(`a.b${index}`, `Led bid ${index}`))) as Report;
    expect(crowded.findings.some((item) => item.category === 'too-many-bullets')).toBe(true);
  });

  it('counts the ids it did not list rather than dropping them quietly', () => {
    const bullets = [...Array(20).keys()].map((index) => bullet(`e${index}.one`, `Shipped thing ${index}`));
    const note = (checkResume(bullets) as Report).findings.find((item) => item.category === 'unquantified');
    expect(note?.occurrences).toHaveLength(12);
    expect(note?.more).toBe(8);
    // The cap never hides the true size of what was found.
    expect(note?.where).toMatchObject({ quantified: 0, of: 20 });
  });

  it('rejects a glyph the PDF fonts cannot encode', () => {
    // WinAnsi is Latin-1 plus a scattered set in 0x80-0x9F, so a codepoint
    // ceiling would wave through Latin Extended-A, Greek and Cyrillic.
    for (const glyph of ['a', 'é', '–', '—', '€', '™', '·']) expect(isWinAnsi(glyph), glyph).toBe(true);
    for (const glyph of ['ā', 'Ω', 'д', '中', '🙂']) expect(isWinAnsi(glyph), glyph).toBe(false);
    const report = checkResume([bullet('a.one', 'Led a Ω project')]) as Report;
    expect(report.gate).toBe('fail');
    expect(report.findings.find((item) => item.category === 'unrenderable-glyph')?.occurrences[0].surface).toBe('Ω');
    // The one non-ASCII character the corpus does contain must stay legal.
    expect((checkResume([bullet('a.one', text('ywh.network'))]) as Report).counts.errors).toBe(0);
  });

  it('survives the empty and single-bullet cases without NaN', () => {
    const empty = checkResume([]) as Report;
    expect(empty.metrics).toEqual(expect.objectContaining({ bullets: 0, leadConcentration: 0, metricCoverage: 0 }));
    expect(JSON.stringify(empty)).not.toContain('null,"count"');
    const one = checkResume([bullet('a.one', 'Built a thing')]) as Report;
    expect(one.findings.filter((item) => item.category === 'lead-verb-repeat')).toEqual([]);
  });

  it('flags an over-long bullet only when a line count is supplied', () => {
    const long = bullet('a.one', 'Built a thing', { lines: 5 });
    expect((checkResume([long]) as Report).findings.some((item) => item.category === 'line-budget')).toBe(true);
    expect((checkResume([bullet('a.one', 'Built a thing')]) as Report).findings.some((item) => item.category === 'line-budget')).toBe(false);
  });
});

describe('the report leads with the problem', () => {
  it('names the biggest finding and the fix that costs nothing', () => {
    const rows = ['a.one', 'a.two', 'a.three'].map((ref, index) => bullet(ref, `Built a thing ${index}`));
    const report = checkResume(rows, {
      rephrasings: { 'a.two': [{ id: 'turn-first', text: 'Turned a thing.', lead: 'Turned', lemma: 'turn', frames: [], lines: 1, hasMetric: false }] },
    }) as Report & { summary: string };
    expect(report.summary).toContain('3 of 3 EXPERIENCE bullets open "Built"');
    expect(report.summary).toContain('a.two@turn-first');
    // The standing rule travels with every report, because the cheapest way to
    // clear a style finding is to delete the evidence that triggered it.
    expect(report.summary).toMatch(/Never drop a bullet, a role, or a measurement/);
  });

  it('never tells anyone to drop a role to fix a repeated verb', () => {
    const rows = ['a.one', 'b.two', 'c.three'].map((ref, index) => bullet(ref, `Built a thing ${index}`));
    const repeat = (checkResume(rows) as Report).findings.find((item) => item.category === 'lead-verb-repeat');
    expect(repeat?.remedy?.kind).toBe('none');
    expect(repeat?.remedy?.note).toMatch(/Never drop a role/);
    expect(repeat?.remedy?.note).not.toMatch(/dropping an entry/);
  });

  it('separates two lists under one heading from two headings', () => {
    const label = (ref: string, text: string) => ({ ...bullet(ref, text), sectionType: 'education' });
    // Two course lists on one entry would print two "Relevant coursework:" rows.
    expect((checkResume([
      label('nus.coursework', 'Relevant coursework: Simulation, Statistics.'),
      label('nus.coursework-full', 'Relevant coursework: Simulation, Computer Graphics.'),
    ]) as Report).gate).toBe('fail');
    // Two differently titled additional projects on one entry are deliberate.
    expect((checkResume([
      label('additional.nvidia', 'NVIDIA Disaster Risk Monitoring with Satellite Imagery: geospatial AI.'),
      label('additional.llm-cyber', 'Fine-tuning LLMs for Cybersecurity: coursework.'),
    ]) as Report).gate).toBe('pass');
  });
});

describe('evidence already on the page', () => {
  it('names a richer bullet sitting unused on an entry already selected', () => {
    const terms = ['SimPy', 'CP-SAT', 'Terraform'];
    const rows = [{ ...bullet('e.thin', 'Engineered a 15-stage pipeline with zero execution failures.') }];
    const report = checkResume(rows, {
      skillTerms: terms as never,
      candidates: [{ ref: 'e.rich', entryId: 'e', sectionType: 'experience', text: 'Modeled scheduling with SimPy, CP-SAT, and Terraform.' }] as never,
    }) as Report;
    const found = report.findings.find((item) => item.category === 'unused-evidence');
    expect(found?.severity).toBe('note');
    expect(found?.occurrences[0]).toMatchObject({ ref: 'e.thin', instead: 'e.rich', names: 0, insteadNames: 3 });
    // The thinner bullet is not called worse: it carries the measurement, and the
    // report says so rather than telling anyone to trade evidence for keywords.
    expect(found?.occurrences[0].hasMetric).toBe(true);
    expect(found?.remedy?.note).toMatch(/Not automatically better/);
  });

  it('stays quiet when the alternative is no richer, and when no lexicon is given', () => {
    const rows = [bullet('e.one', 'Engineered a pipeline with SimPy.')];
    const candidates = [{ ref: 'e.two', entryId: 'e', sectionType: 'experience', text: 'Built a thing with CP-SAT.' }] as never;
    expect((checkResume(rows, { skillTerms: ['SimPy', 'CP-SAT'] as never, candidates }) as Report)
      .findings.some((item) => item.category === 'unused-evidence')).toBe(false);
    expect((checkResume(rows, { candidates }) as Report)
      .findings.some((item) => item.category === 'unused-evidence')).toBe(false);
  });
});

// The house-style rules model one ATS screener (VMock), reverse-engineered in
// Sep 2026. The corpus deliberately reports NOTHING from P5 - the 2026-11 pass
// removed every instance - so these are synthetic by necessity. That silence is
// asserted in "the real corpus" below; this block proves the rules can still
// speak.
describe('house style (P5)', () => {
  const poolOf = (text: string, extra: Record<string, unknown> = {}) => checkPool([{
    entryId: 'e', sectionType: 'experience', dateLabel: 'Jan 2020 - Jan 2021',
    bullets: [{ ref: 'e.one', variant: 'full', text }], ...extra,
  }]) as Report;
  const categories = (report: Report) => report.findings.filter((item) => item.rule === 'P5')
    .map((item) => item.category);

  it('names a word the screener dictionary does not hold', () => {
    expect(categories(poolOf('Built an air-gapped platform with a quantized model.')))
      .toContain('banned-spelling');
    expect(categories(poolOf('Built an offline platform with a local model.')))
      .not.toContain('banned-spelling');
  });

  it('names an opening verb that is also a common noun', () => {
    expect(categories(poolOf('Engineer a test harness covering regression tests.')))
      .toContain('non-action-verb');
    expect(categories(poolOf('Automate a test harness covering regression tests.')))
      .not.toContain('non-action-verb');
  });

  it('names a measurement the specifics parser cannot see', () => {
    expect(categories(poolOf('Compressed a six-month cycle into a sub-three-minute report.')))
      .toContain('spelled-out-number');
    expect(categories(poolOf('Compressed a 6-month cycle into a 3-minute report.')))
      .not.toContain('spelled-out-number');
    // A number word inside a product name is not a count.
    expect(categories(poolOf('Built a local-first Blender-to-Three.js asset pipeline.')))
      .not.toContain('spelled-out-number');
  });

  it('names a digit glued to a letter, and leaves product numbers alone', () => {
    expect(categories(poolOf('Improved stages with 4x upscaling at 1.5W on 13TOPS silicon.')))
      .toContain('glued-digit');
    expect(categories(poolOf('Improved stages to upscale frames 4 times at 1.5 W on 13 TOPS silicon.')))
      .not.toContain('glued-digit');
    // 90th, 3D, GPT-4 and 109M all carry a glued digit and none is the defect.
    expect(categories(poolOf('Solved 3D challenges on GPT-4, finishing 90th with a 109M-parameter model.')))
      .not.toContain('glued-digit');
  });

  it('names a second "the" in one bullet', () => {
    expect(categories(poolOf('Provisioned the platform AWS infrastructure across the environment.')))
      .toContain('filler-density');
    expect(categories(poolOf('Provisioned AWS infrastructure across the environment.')))
      .not.toContain('filler-density');
  });

  it('names an internal run of capitals in a job title, and only there', () => {
    const title = (role: string, organization = 'Amazon') => categories(poolOf('Built vision systems.', { role, organization }));
    expect(title('Robotics Vision Engineer (BlendED AI+X)')).toContain('mixed-case-title');
    // Verified green in the editor and flagged by an earlier draft of this rule:
    // plain CamelCase brands, ALL-CAPS acronyms, ampersands and parentheses.
    expect(title('Robotics Vision Engineer')).not.toContain('mixed-case-title');
    expect(title('Software Engineer (Full Stack & Cloud)')).not.toContain('mixed-case-title');
    expect(title('Operations Research (NUS System Design Project), Contract')).not.toContain('mixed-case-title');
    // The Company field applies no such rule, which is why moving it there fixed it.
    expect(title('Robotics Vision Engineer', 'Amazon (BlendED AI+X)')).not.toContain('mixed-case-title');
  });
});

describe('verb families across one résumé (R8)', () => {
  // R1 counts opening verbs per section. This counts the family anywhere in the
  // sentence, which is what an ATS counts: a participle buried mid-bullet is the
  // same word to it. The two rules disagree on purpose.
  // Four inflections of one verb, only two of them openers. The noun
  // "automation" is deliberately NOT one of them: leadLemma refuses derivational
  // families on purpose, and R8 inherits that.
  const four = ['Automated endpoint discovery.', 'Automate quality gates.',
    'Built a loop, automating delivery.', 'Designed a job and automated its handover.']
    .map((line, index) => bullet(`e.b${index}`, line));

  it('counts inflections and mid-sentence uses, where R1 counts openers only', () => {
    const report = checkResume(four) as Report;
    const found = report.findings.find((item) => item.rule === 'R8');
    expect(found?.category).toBe('verb-family-cap');
    expect(found?.where).toMatchObject({ family: 'automat', count: 4, max: 3 });
    expect(found?.severity).toBe('warn');
    expect(report.findings.some((item) => item.category === 'lead-verb-repeat')).toBe(false);
  });

  it('stays quiet at the ceiling, and never fails a build', () => {
    const report = checkResume(four.slice(0, 3)) as Report;
    expect(report.findings.some((item) => item.rule === 'R8')).toBe(false);
    expect(checkResume(four).counts.errors).toBe(0);
  });
});

describe('the real corpus', () => {
  // These numbers are the point of the checker: they are what Rahul asked about.
  // A content edit that moves them should show up here rather than silently.
  it('reports the block pool the checker was built to describe', () => {
    const report = checkPool(poolEntries()) as Report;
    // 43 since Rahul's Oct 2026 master CV split Swarmline into two bullets, and
    // both read as measured: "5-person" is a unit, and "30 drones", "8 walking
    // targets" and "10 seeded runs" are populations (drones, targets, trials and
    // runs joined the population nouns with the first Swarmline bullet), so
    // coverage 0.53 -> 0.54. Its "2.1" (the baseline's average) and "5.8" still
    // mask as product numbers: NON_METRIC's version pattern takes any dotted
    // number, as it must for "Gemini 2.0". 46 in edition 2026-12: Amazon traded
    // frame-quality for Rahul's four new bullets, three of them measured ("12
    // models", "4 model families", "3 trained models"; robustness's "0.7 dB" is
    // no unit the classifier knows), so coverage 0.54 -> 0.55, and the new isp
    // wording ("Built vision systems") ties the Build family. Rahul then asked
    // for abbott-contract.setpoint to say "globally distributed plants" instead
    // of "4 plants", which was its only measurement, so coverage 0.55 -> 0.52.
    // 52 with the Nov 2026 master CV: +3 STMicro for putaway, +2 Abbott impact
    // bullets, A*STAR's attachment, Amazon's brief, Swarmline's combined line and
    // ywh's condensed one, less cicd and rules (merged into infra and survey).
    // Most of the new ones are measured ("4-stage", "5+ plants", "3 workstreams",
    // "4-month", "13+ other programs", "S$20,000"), so coverage 0.52 -> 0.54.
    // 53: PA's stack split out of pa.churp for the pro bono line (Nov 2026).
    // 54 with the 8 Nov 2026 master CV: the Abbott contract trades
    // decision-metrics for relaxation and validation (7 CV bullets, all measured
    // but relaxation: "4 sites", "6 dryers", "83%", "30-minute", "18-feature",
    // "20 engine tests"), so coverage 0.55 -> 0.60. pa.stack opens "Owned" now,
    // as the CV does, so "Led" falls to 3, and with the contract's present-tense
    // "Build" gone (datalayer reads "Built", in the CV's tense) "Built" is top.
    // 53 since amazon-vision.isp was retired (Nov 2026, Upgrade 7), and with its
    // "Built vision systems" gone "Led" (stack, sparks, maritime) is top again.
    // 54 since 2026-11-14: amazon-vision.recognition, worded from the BlendED
    // evaluation (docs/resume-detail-gaps.md §21).
    // 59 since Churp's launch (2026-11-29): the post-launch role's five bullets,
    // one of them measured ("358+ users"). PA's 150 sign-ups became "80
    // households competing for 44 plots", which reads as measured because
    // households and plots joined the population nouns.
    expect(report.metrics.bullets).toBe(59);
    expect(report.metrics.topOpener).toEqual({ openers: ['Led'], count: 3 });
    // 0.63 with the outcome/scale classifier (Nov 2026): dB, °C and "N of M" are
    // read now, a decimal before a unit is no longer masked as a version, and
    // dryers and defects joined the population nouns, so robustness ("up to
    // 0.7 dB") and relaxation ("2 QP defects") count.
    // 0.62 since 2026-11-14: amazon-vision.recognition carries no measurement.
    // 0.58 since Churp's launch: four of the post-launch role's five duties are
    // unmeasured. 0.60 with the Dec 2026 CV: audit (unmeasured) folded into
    // feedback, which carries the 80 households and 44 plots, and cofounded
    // carries the 350+ users.
    expect(report.metrics.metricCoverage).toBe(0.6);
    // Was the headline finding: seven of ten project bullets opened "Built", and
    // 24% of the pool carried a measurement. The 2026-11 pass spread the openers
    // and wrote the measurements in digits, so this rule now finds nothing in
    // PROJECTS at all. Asserted as absent rather than deleted: if it comes back,
    // the pool has drifted back to one verb.
    const projects = report.findings.find((item) => item.category === 'pool-lead-concentration'
      && item.where.sectionType === 'projects');
    expect(projects).toBeUndefined();
    // Tense fires on three entries whose dates run past today, each the master
    // CV's own wording: the bug-bounty role that is still open (past-tense
    // "Assessed"), STMicro's design milestones (Architected, Designed, Defined:
    // finished stages of work in a running role), and the incoming A*STAR
    // attachment, whose one bullet says Rahul was "Selected", which he was.
    // The Abbott contract joined them with the 8 Nov 2026 master CV, which writes
    // its finished work in the past tense ("Developed ADAM", "Converted"); the
    // four bullets off the CV were put in the same tense so the entry reads in one.
    // churp-founding joined them on 2026-11-29: a review asked for results over
    // duties, so the four things Rahul confirmed he had done since the launch read
    // in the past tense ("Fielded", "Triaged"); coordination, unconfirmed, stays
    // a present-tense duty and off the master CV.
    const tense = report.findings.filter((item) => item.category === 'tense-vs-dates');
    expect(tense.map((item) => item.where.entryId).sort()).toEqual(['abbott-contract', 'astar-artc', 'churp-founding', 'stmicro-or', 'ywh']);
    expect(report.counts.errors).toBe(0);
  });

  it.each(resumeConfigs as Spec[])('checks $slug at the typography it ships at', (config) => {
    const fit = { bodyPt: config.bodyPt ?? 10.5, marginIn: config.marginIn ?? 0.7 };
    const report = checkSpec(config, fit as never) as Report;
    expect(report.gate).toBe('pass');
    expect(report.counts.errors).toBe(0);
    // Nothing shipped runs past the line budget; the rule exists for deep builds.
    expect(report.findings.some((item) => item.category === 'line-budget')).toBe(false);
    expect(report.metrics.maxBulletLines).toBeLessThanOrEqual(3);
  });

  it('pins the digest of every canonical résumé', () => {
    const digest = Object.fromEntries((resumeConfigs as Spec[]).map((config) => {
      const report = checkSpec(config) as Report;
      return [config.slug, {
        bullets: report.metrics.bullets,
        top: report.metrics.topOpener?.count,
        codes: report.findings.map((item) => item.category).sort().join(','),
      }];
    }));
    expect(digest).toEqual({
      // Moved by the 2026-11 master CV pass. Each one-pager lost a project, so the
      // bullet counts drop; software-engineer and solution-architect lost their
      // frame-repeat with OnTheSpectrum and SmartExam, and ai-engineer lost its
      // hedge when abbott-intern.upskilling was rewritten off "day-to-day".
      // Swarmline joined seven of the eight in Oct 2026, paid for down the trim
      // ladder: software-engineer trades Waaah for both bullets (14 -> 15),
      // solution-architect the coursework line for both (14 -> 15), and
      // operations-research-engineer had room for both as it stood (13 -> 15).
      // ai-engineer, cyber-security and highlights take one bullet against one cut
      // each, so they hold. No résumé gained a finding code.
      // Edition 2026-12: the Amazon role ended (Oct 2026), so it now sorts below
      // the Abbott contract, which is still running. That made two openers
      // adjacent: cyber-security's STMicro "Design" beside Abbott's "Design", and
      // general's Abbott "Build" beside Amazon's "Built" (Rahul's own wording).
      // ai-engineer's top falls to 1 with frame-quality's "Train" gone.
      // Nov 2026 master CV: the five one-pagers that take the Abbott
      // fault-detection bullet gain one (solution-architect also folds cicd into
      // infra, so it holds at 15), and its "Develop" beside the internship's
      // "Developed" gives four of them a top of 2. cyber-security loses its
      // adjacent repeat: STMicro's opener is "Architected" now, not "Design".
      // Nov 2026, PA's pro bono line: pa.stack split out of pa.churp adds a bullet to
      // three one-pagers and general, operations-research-engineer drops coursework,
      // and "design, build" in Rahul's wording takes general over two more verb-family
      // caps; its frame-repeat went with the old PA and Led order.
      // 8 Nov 2026 master CV: pa.churp reads "designed, built, and deployed
      // Churp" and the Abbott platform bullet opens "Built", so with Amazon's
      // "Built" and NTUC's "building" four résumés reach the build family's cap
      // of 3 (R8). Rahul's own wording, and the lint says to accept it rather
      // than drop evidence. Their top opener is "Built" x2, not
      // "Develop/Developed": the contract reads "Developed ADAM", in the past
      // tense, beside the internship's "Developed".
      // The length tiers (Nov 2026): every one-pager prints at standard, with the
      // doc's 2-line wordings and, where the fit needed them, short ones; isp is
      // retired for sr-reproduction; ai-engineer, software-engineer and
      // highlights carry the APC rebuild and its verification for the Seeq
      // toolkit; cyber-security adds ADAM so guardrails is not orphaned. The
      // build-family cap clears on four of them (isp's "Built" and platform's
      // "Built" are gone), and top openers fall to 1 where "Developed" and
      // "Built" no longer repeat. R11 still fires where an entry leaves its
      // outcome unselected (the Abbott contract without the 83% verification,
      // the internship without the zero-failure pipeline): advisory, and
      // highlights is clear. ai-engineer and civic take a frame-repeat from the
      // standard wordings' trailing participles.
      // 2026-11-14, the BlendED evaluation: amazon-vision.recognition joins all
      // eight (+1 bullet each). software-engineer's fit swapped pa.churp to its
      // short "Built and deployed Churp", a second "Built" (top 2), and on
      // solution-architect R7 notes that the recognition line names none of the
      // brief's terms: advisory, the line is about the work rather than its tools.
      // 2026-11-29: every one-pager carries the Churp role, one bullet (two on
      // civic). Later that day its projects went one line each, as on the
      // master CV: two Swarmline bullets became the combined one (one fewer on
      // solution-architect and operations-research), and the combined
      // sentence's "building" trips the build family cap on software-engineer
      // and operations-research. software-engineer got pa.singpass back.
      // Dec 2026 CV: the one-pagers print Churp only. Each loses its People's
      // Association bullets (pa.churp's "Built", which clears the build family
      // cap on software-engineer and operations-research, and the second "Built"
      // that made software-engineer's top 2) and takes the Churp role's CV
      // bullets in their place: software-engineer 19 -> 18, solution-architect
      // 17 -> 16, civic 18 -> 16, highlights 18 -> 17. Those CV sentences end in
      // participles ("drawing", "triaging", "giving", "preparing"), a frame
      // repeat on operations-research and solution-architect: Rahul's wording,
      // a warning.
      // The same day Rahul put People's Association back on the one-pagers
      // (it holds most of the Churp build) and took National Service off them
      // (his order: experience, projects, co-curricular, then NS; general keeps
      // it, as the CV does). Churp prints cofounded (civic adds support), PA
      // its bullets from before, software-engineer adds pa.infra and
      // operations-research pa.survey and the Abbott verification, which
      // clears its R11. pa.churp's "built" (its full and short wordings both
      // say it) joins Swarmline's and NTUC's "building" in the build-family
      // cap on software-engineer, solution-architect and operations-research,
      // and makes "Built" the top opener, twice, on software-engineer,
      // highlights and solution-architect. civic and solution-architect lose
      // the Churp participles' frame repeat. Later that day pa.churp's standard
      // ("Designed and deployed", no "built") took operations-research out of
      // the cap.
      'software-engineer': { bullets: 19, top: 2, codes: 'no-outcome-entry,unquantified,unused-evidence,verb-family-cap' },
      'solution-architect': { bullets: 17, top: 2, codes: 'no-outcome-entry,unquantified,unused-evidence,verb-family-cap' },
      'ai-engineer': { bullets: 17, top: 1, codes: 'frame-repeat,no-outcome-entry,unquantified,unused-evidence,verb-family-cap' },
      'operations-research-engineer': { bullets: 17, top: 1, codes: 'frame-repeat,unquantified,unused-evidence' },
      'cyber-security': { bullets: 18, top: 1, codes: 'no-outcome-entry,unquantified,unused-evidence' },
      // 16 since 2026-11-29: the Abbott contract's two job-description bullets
      // (ai-systems, supply-chain) gave way to ADAM, the APC rebuild and its
      // verification, so the contract no longer prints without an outcome; 18
      // the same day with the Churp role's support and triage.
      'civic-tech-solution-architect': { bullets: 18, top: 1, codes: 'frame-repeat,no-outcome-entry,unquantified,unused-evidence' },
      highlights: { bullets: 17, top: 2, codes: 'unquantified,unused-evidence' },
      // R8 counts a verb family anywhere in the sentence, not just as an opener:
      // "Built", "Build", "building" and "hackathon build" are four uses of one
      // family that R1's per-section opener tally cannot see. The master CV now
      // trips it twice — "engineer" and "train" — and the seven People's
      // Association bullets are why its count jumped from 30 to 33. Swarmline in,
      // coursework and ywh.network out (Sep 2026): 32. Rahul's Oct 2026 master CV
      // puts both back and gives Swarmline a second bullet: 35. Its Amazon entry
      // grew from two bullets to five in edition 2026-12: 38. The Nov 2026 master
      // CV: 37 (STMicro 1 -> 3, Abbott contract 3 -> 5, A*STAR in, Amazon's isp
      // for its brief, Swarmline 2 -> 1, PA 7 -> 5, ywh 3 -> 1, STEM Inc out).
      // The adjacent repeat and the "engineer" family cap went with the old
      // order and wording; the trailing participles of the new
      // bullets ("flagging", "recommending", "running") make a frame repeat.
      // The 8 Nov 2026 master CV: 40 (Abbott contract 5 -> 7). pa.stack's
      // "Owned" takes general's top from "Led" x3 to 2, and the contract's new
      // trailing participles ("giving", "replacing", "matching") bring a frame
      // repeat back. The three family caps hold (build, train, design).
      // 18:31: the shorter wording drops one family cap and the unused-evidence
      // note, and "Led" (stack, sparks, maritime) is the top opener again.
      // Churp's launch (2026-11-29) adds the post-launch role's bullets: five,
      // then three the same day after a review found two repeating the PA entry.
      // The Dec 2026 CV gives the role four (cofounded in, triage out, audit
      // folded into feedback, coordination in): 45.
      general: { bullets: 45, top: 2, codes: 'frame-repeat,unquantified,verb-family-cap,verb-family-cap' },
    });
  });

  it('does not mutate the content pools', () => {
    const before = structuredClone(pools);
    checkSpec(resumeConfigs[0] as Spec);
    decoratedBlocks();
    expect(pools).toEqual(before);
  });

  it('keeps the render path free of the checker', () => {
    expect(readFileSync('server/resumeRender.mjs', 'utf8')).not.toContain('resumeCheck');
  });
});

describe('outcome and scale numbers (Nov 2026, Upgrade 6)', () => {
  // The spec's own examples. An outcome is a result held against a baseline or
  // target; a scale is a size or a count.
  it.each([
    'matching move direction in 83% of cases',
    'temperatures within 0.12 °C over 24 readings',
    '30 drones confirmed all 8 targets in 10 of 10 runs, versus an average 2.1 of 8',
    'with zero failures across operator and machine anomalies over 5 years',
    'recovering up to 0.7 dB across lens blur',
    'landing within 0.78 dB at 2x and 4x',
    'Top 8 Finalist of 50+ teams',
  ])('reads an outcome in "%s"', (text) => {
    expect(metricClasses(text).outcome).toBe(true);
  });

  it.each([
    'for 6 spray dryers across 4 global sites',
    'for 150 sign-ups at release',
    'training 12 models',
    'a 5-stage offline handbook RAG pipeline',
    'fixing 2 QP defects',
  ])('reads a scale and no outcome in "%s"', (text) => {
    expect(metricClasses(text)).toEqual({ outcome: false, scale: true });
  });

  it('still refuses a version number', () => {
    expect(metricClasses('with Gemini 2.0 Flash in Unreal Engine 5.8 C++')).toEqual({ outcome: false, scale: false });
  });

  it('carries the split on the block menu, with hasMetric as either', () => {
    type Row = { id: string; metric: { outcome: boolean; scale: boolean }; hasMetric: boolean };
    const blocks = decoratedBlocks() as { sections: Array<{ type: string; entries: Array<{ id: string; bullets: Row[] }> }> };
    const rows = new Map(blocks.sections.flatMap((section) => section.entries.flatMap((entry) => entry.bullets.map((row) => [`${entry.id}.${row.id}`, row] as const))));
    for (const row of rows.values()) expect(row.hasMetric).toBe(row.metric.outcome || row.metric.scale);
    expect(rows.get('abbott-contract.validation')?.metric).toEqual({ outcome: true, scale: false });
    expect(rows.get('amazon-vision.robustness')?.metric.outcome).toBe(true);
    expect(rows.get('abbott-contract.relaxation')?.metric).toEqual({ outcome: false, scale: true });
    expect(rows.get('abbott-contract.platform')?.metric).toEqual({ outcome: false, scale: true });
  });
});

describe('the tier rules (Nov 2026)', () => {
  const row = (ref: string, text: string, extra: Record<string, unknown> = {}) => bullet(ref, text, extra);

  it('R9 names a stored tier text over its budget, and nothing within it', () => {
    const report = checkResume([
      row('a.one', 'Built a planner.', { tierUsed: 'standard', referenceLines: 3 }),
      row('a.two', 'Built a scheduler.', { tierUsed: 'short', referenceLines: 1 }),
      row('a.three', 'Built a gateway.', { tierUsed: 'full', referenceLines: 4 }),
    ], { tierBudgets: { short: 1, standard: 2 } }) as Report;
    const finding = report.findings.find((item) => item.category === 'tier-over-budget');
    expect(finding?.occurrences).toEqual([{ ref: 'a.one', tier: 'standard', lines: 3, budget: 2 }]);
  });

  it('R10 names a bullet selected without the bullet it builds on', () => {
    const lone = checkResume([row('a.validation', 'Verified the replica.', { requires: ['setpoint'] })]) as Report;
    const finding = lone.findings.find((item) => item.category === 'orphaned-bullet');
    expect(finding?.remedy).toMatchObject({ kind: 'add', candidates: [{ ref: 'a.setpoint' }] });
    const paired = checkResume([row('a.setpoint', 'Rebuilt the models.'), row('a.validation', 'Verified the replica.', { requires: ['setpoint'] })]) as Report;
    expect(paired.findings.some((item) => item.category === 'orphaned-bullet')).toBe(false);
  });

  it('R11 names an entry that leaves its outcome unselected, and only where one exists', () => {
    const candidates = [{ ref: 'a.validation', entryId: 'a', sectionType: 'experience', text: 'Matched 83% of live setpoints.' }];
    const report = checkResume([row('a.platform', 'Built a toolkit with a 5-stage pipeline.')], { candidates: candidates as never }) as Report;
    const finding = report.findings.find((item) => item.category === 'no-outcome-entry');
    expect(finding?.occurrences).toEqual([{ ref: 'a', instead: ['a.validation'] }]);
    const without = checkResume([row('a.platform', 'Built a toolkit with a 5-stage pipeline.')]) as Report;
    expect(without.findings.some((item) => item.category === 'no-outcome-entry')).toBe(false);
  });

  it('names the claims a shorter wording would add, never the ones it drops', () => {
    expect(unattestedTokens("Rebuilt 4 sites' APC models as LP optimisers.", ["Rebuilt 4 sites' Advanced Process Control (APC) models as 7 gain models."])).toEqual(['lp']);
    expect(unattestedTokens("Rebuilt 9 sites' models on Gurobi.", ["Rebuilt 4 sites' models on HiGHS."])).toEqual(['9', 'gurobi']);
  });
});
