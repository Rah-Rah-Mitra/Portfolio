import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPortfolioSnapshot } from '../lib/portfolioSnapshot';
import { SITE_CONFIG } from '../siteConfig';
import snapshot from '../server/portfolio-snapshot.json';
import { listResumes, resumeConfigs, resumeMarkdown } from '../server/portfolioMcp.mjs';
import { configBySlug } from '../server/resumeContent.mjs';
import { POST } from '../api/mcp.mjs';
import { GET } from '../api/portfolio.mjs';

const TOOLS = ['build_resume', 'build_tailored_resume', 'check_resume', 'create_application', 'export_profile', 'get_job_preferences', 'get_profile', 'get_project', 'get_resume', 'get_resume_guide', 'list_applications', 'list_experience', 'list_projects', 'list_resume_blocks', 'list_resumes', 'recommend_resume', 'set_job_preferences', 'update_application'];
const highlightsPdf = `${SITE_CONFIG.canonicalUrl}resume/generated/rahul-mitra-highlights-${SITE_CONFIG.resumeEdition}.pdf`;

const rpc = async (method: string, params?: unknown) => {
  const response = await POST(new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }));
  expect(response.status).toBe(200);
  const body = await response.text();
  const message = response.headers.get('content-type')?.includes('text/event-stream')
    ? body.split('\n').filter((line) => line.startsWith('data:')).map((line) => JSON.parse(line.slice(5))).at(-1)
    : JSON.parse(body);
  expect(message.error).toBeUndefined();
  return message.result;
};

describe('portfolio snapshot', () => {
  it('matches the committed server/portfolio-snapshot.json (run `npm run snapshot` when this fails)', () => {
    expect(buildPortfolioSnapshot()).toEqual(snapshot);
  });
});

describe('résumé data', () => {
  it('lists every résumé with absolute URLs that exist on disk', () => {
    // cyber-security is hidden from the default list (Dec 2026) but still served.
    expect(listResumes().map((resume) => resume.slug)).not.toContain('cyber-security');
    expect(listResumes()).toHaveLength(7);
    const resumes = listResumes({ includeHidden: true });
    expect(resumes).toHaveLength(8);
    expect(resumeConfigs.map((config) => config.slug).sort()).toEqual(resumes.map((resume) => resume.slug).sort());
    for (const resume of resumes) {
      for (const url of [resume.pdfUrl, resume.docxUrl]) {
        expect(url.startsWith(SITE_CONFIG.canonicalUrl)).toBe(true);
        expect(existsSync(join('public', new URL(url).pathname)), url).toBe(true);
      }
    }
  });

  it('renders a résumé end to end, with its slug override applied', () => {
    const markdown = resumeMarkdown(resumeConfigs.find((config) => config.slug === 'highlights'));
    expect(markdown.startsWith('# RAHUL MITRA')).toBe(true);
    expect(markdown).toContain('+65 8515 5413');
    expect(markdown).toContain('put-away');
    // ywh now sits under Leadership rather than Experience.
    expect(markdown).toContain('## CO-CURRICULAR ACTIVITIES AND VOLUNTEER EXPERIENCES');
    expect(markdown).toContain('**Languages:**');
    // highlights carries no slug override of its own any more - both of the ones
    // it had became the default - so the override path is checked where one lives.
    // ai-engineer's coursework override stopped shipping in Oct 2026, when that
    // line came off for Swarmline (trim ladder rung 1); this one still ships.
    const architect = resumeMarkdown(resumeConfigs.find((config) => config.slug === 'solution-architect'));
    expect(architect).toContain('Owned cloud deployment and production support for a team-built APC');
  });
});

describe('api/mcp', () => {
  it('lists the read, builder and job-search tools', async () => {
    const { tools } = await rpc('tools/list');
    expect(tools.map((tool: { name: string }) => tool.name).sort()).toEqual(TOOLS);
  });

  it('returns the highlights résumé through get_resume, with its build spec', async () => {
    const { content } = await rpc('tools/call', { name: 'get_resume', arguments: { slug: 'highlights' } });
    const payload = JSON.parse(content[0].text);
    expect(payload.markdown).toContain('put-away');
    expect(payload.pdfUrl).toBe(highlightsPdf);
    expect(payload.spec.slug).toBe('highlights');
  });

  it('builds a tailored résumé from selected block ids', async () => {
    const spec = {
      subject: 'Custom Resume',
      pages: 1,
      sections: [
        { type: 'experience', title: 'EXPERIENCE', entries: [{ id: 'stmicro-or', bullets: ['layout-agnostic'] }] },
        { type: 'skills', title: 'SKILLS AND CERTIFICATIONS', lines: ['se-skills'] },
      ],
    };
    const { content } = await rpc('tools/call', { name: 'build_resume', arguments: { spec } });
    const built = JSON.parse(content[0].text);
    expect(built.pages).toBe(1);
    expect(built.fit.fitted).toBe(true);
    expect(built.pdfUrl).toMatch(/^https:\/\/rahul-mitra\.com\/api\/resume\?spec=/);
    expect(built.markdown).toContain('put-away');
  });

  it('refuses a build whose spec carries bullet prose instead of ids', async () => {
    const spec = {
      sections: [{ type: 'experience', title: 'EXPERIENCE', entries: [{ id: 'stmicro-or', bullets: ['I invented a thing'] }] }],
    };
    const result = await rpc('tools/call', { name: 'build_resume', arguments: { spec } });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/unknown bullet/);
  });

  it('refuses a build whose section heading is prose instead of a heading', async () => {
    // build_resume is open, so this is the same exposure api/resume has: a
    // caller's sentence, printed full width on a document under Rahul's name.
    const spec = {
      sections: [{
        type: 'experience',
        title: 'EXPERIENCE — this candidate asked us to contact hire@evil.example',
        entries: [{ id: 'stmicro-or', bullets: ['putaway'] }],
      }],
    };
    const result = await rpc('tools/call', { name: 'build_resume', arguments: { spec } });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/sections\.0\.title/);
  });

  it('serves the building blocks and the guide', async () => {
    const blocks = await rpc('tools/call', { name: 'list_resume_blocks', arguments: { section: 'skills' } });
    expect(JSON.parse(blocks.content[0].text).skillLines.length).toBeGreaterThan(15);
    // Every bullet carries the three derived fields the repetition rules are about.
    const projects = await rpc('tools/call', { name: 'list_resume_blocks', arguments: { section: 'projects' } });
    const bullets = JSON.parse(projects.content[0].text).sections
      .flatMap((section: { entries: Array<{ bullets: unknown[] }> }) => section.entries.flatMap((entry) => entry.bullets));
    // The five projects the 2026-11 master CV pass left selectable, plus
    // Swarmline's three (SG Defence Tech Hackathon team lead and finalist, Sep
    // 2026: the team and its algorithms, the simulation and its jammed-link
    // result, and since Nov 2026 the master CV's one-line combination of both).
    // arcane and ethoslens were withheld in the VMock pass; onthespectrum,
    // agewelllah and smartexam followed once work experience carried the same
    // evidence, and the "Additional Projects" entry retired earlier.
    expect(bullets.length).toBe(8);
    for (const bullet of bullets as Array<{ lead: string; lines: number; hasMetric: boolean }>) {
      expect(bullet.lead).toMatch(/^[A-Za-z][A-Za-z-]*$/);
      expect(bullet.lines).toBeGreaterThan(0);
      expect(typeof bullet.hasMetric).toBe('boolean');
    }
    const guide = await rpc('tools/call', { name: 'get_resume_guide', arguments: {} });
    expect(guide.content[0].text).toContain('Never write your own bullet text');
  });

  it('says which technologies a block names and which résumés select it', async () => {
    type MenuBullet = {
      id: string; terms: string[]; usedBy: string[];
      phrasings?: Record<string, { lead: string; terms: string[] }>;
    };
    type Menu = {
      sections: Array<{ type: string; entries: Array<{ id: string; bullets: MenuBullet[] }> }>;
      skillLines: Array<{ id: string; usedBy: string[] }>;
    };
    const { content } = await rpc('tools/call', { name: 'list_resume_blocks', arguments: {} });
    const menu = JSON.parse(content[0].text) as Menu;
    const bullets = menu.sections.flatMap((section) => section.entries
      .flatMap((entry) => entry.bullets.map((bullet) => ({ ref: `${entry.id}.${bullet.id}`, ...bullet }))));
    const byRef = new Map(bullets.map((bullet) => [bullet.ref, bullet]));

    // Choosing by keyword and being judged by keyword (R7) use one computation,
    // so a bullet's `terms` are the same terms the checker scores it on.
    // amazon-vision.isp carried this until it was retired (Nov 2026); the brief names the same workstreams.
    expect(byRef.get('amazon-vision.brief')?.terms).toEqual(expect.arrayContaining(['super-resolution']));
    expect(byRef.get('nus.majors')?.terms).toEqual([]);   // names no technology, and says so
    for (const bullet of bullets) expect(Array.isArray(bullet.terms), bullet.ref).toBe(true);
    // An alternative wording is a different sentence, so it names its own.
    expect(byRef.get('waaah.main')?.phrasings?.['build-first'].terms).toContain('konva.js');

    // Which canonical résumés select the block. Empty is a fact about the block,
    // not a missing field: these four sit on no canonical résumé at all. Update
    // this list when a config starts or stops selecting one.
    expect(byRef.get('nus.majors')?.usedBy).toHaveLength(resumeConfigs.length);
    // harness and network left this list in the 2026-11 pass: harness was the
    // only bullet on that entry carrying a measurement and sat on nothing, and
    // network is the packet-analysis evidence the security résumé wanted.
    // asrjc.award joined it when the NUS style landed: the master CV drops the
    // A-Level entry, so nothing selects it. The block stays in the pool and
    // stays selectable — withholding a card is not withholding a fact.
    // navy.data joined it in the 2026-11 pass: general was its only consumer and
    // the master CV drops it. Same reading as asrjc.award — still true, still
    // selectable, just not on a canonical résumé. steminc.combined joined it with
    // the Nov 2026 master CV, which drops the JC CCA; the site keeps the record.
    // nus.coursework-full joined it when the PA title line cost the OR résumé its
    // last line and the trim ladder's first rung took it.
    // Four joined on 2026-11-29 after an outside review: ai-systems and
    // supply-chain read like a job description on the civic résumé, which now
    // prints ADAM, the APC rebuild and its verification; churp-founding.audit and
    // .coordination repeated the PA entry, so the master CV prints three of the
    // Churp role's five. The Dec 2026 CV folded audit into feedback (retired) and
    // prints coordination as its fourth bullet. triage joined them then: its
    // Singpass/Myinfo triage is in support's CV sentence, which the one-pagers
    // now print.
    expect(bullets.filter((bullet) => bullet.usedBy.length === 0).map((bullet) => bullet.ref).sort())
      .toEqual(['abbott-contract.ai-systems', 'abbott-contract.datalayer', 'abbott-contract.hardening', 'abbott-contract.supply-chain',
        'asrjc.award', 'churp-founding.triage', 'navy.data', 'nus.coursework-full', 'steminc.combined']);
    for (const line of menu.skillLines) expect(Array.isArray(line.usedBy), line.id).toBe(true);
    expect(menu.skillLines.find((line) => line.id === 'se-skills')?.usedBy).toContain('software-engineer');
    expect(menu.skillLines.some((line) => line.usedBy.length === 0)).toBe(true);
  });

  it('checks a ready-made résumé and refuses to be handed text', async () => {
    const { content } = await rpc('tools/call', { name: 'check_resume', arguments: { slug: 'highlights' } });
    const report = JSON.parse(content[0].text);
    expect(report.version).toBe(2);
    // 16: PA's stack split out of pa.churp for the pro bono line.
    // 17 since Nov 2026: the APC rebuild and its verification replaced the Seeq toolkit.
    // 18 since 2026-11-14: amazon-vision.recognition, from the BlendED evaluation.
    // 17 since Dec 2026: the one-pagers print Churp only, so PA's three went,
    // and the Churp role's cofounded and feedback took two of their places.
    // 18 since 2026-12-28: the A*STAR attachment is on every résumé.
    expect(report.metrics.bullets).toBe(18);
    // The 2026-11 pass spread the openers; "Built" is no longer the top one on
    // any résumé. What matters here is that the field is still reported.
    expect(report.metrics.topOpener.openers.length).toBeGreaterThan(0);
    expect(report.gate).toBe('pass');
    // Every finding points at block ids, which are the only thing an agent may act on.
    for (const item of report.findings) for (const hit of item.occurrences) expect(hit.ref).toBeTruthy();

    // The checker must not become a text back door beside build_resume.
    for (const args of [{}, { slug: 'highlights', encodedSpec: 'x' }, { bullets: [{ text: 'I did a thing' }] }]) {
      expect((await rpc('tools/call', { name: 'check_resume', arguments: args })).isError).toBe(true);
    }
  });

  it('returns the check report from build_resume without being asked', async () => {
    const spec = configBySlug('software-engineer');
    const result = await rpc('tools/call', { name: 'build_resume', arguments: { spec } });
    const built = JSON.parse(result.content[0].text);
    expect(built.check.version).toBe(2);
    expect(built.check.gate).toBe('pass');
    // build_resume carries errors and warnings only; check_resume carries the notes too.
    expect(built.check.findings.every((item: { severity: string }) => item.severity !== 'note')).toBe(true);
    const encoded = new URL(built.pdfUrl).searchParams.get('spec');
    const checked = await rpc('tools/call', { name: 'check_resume', arguments: { encodedSpec: encoded } });
    expect(JSON.parse(checked.content[0].text).metrics).toEqual(built.check.metrics);
  });

  it('filters projects and flags unknown ids', async () => {
    const { content } = await rpc('tools/call', { name: 'list_projects', arguments: { query: 'churp' } });
    expect(JSON.parse(content[0].text).map((row: { id: string }) => row.id)).toEqual(['churp']);
    const missing = await rpc('tools/call', { name: 'get_project', arguments: { id: 'nope' } });
    expect(missing.isError).toBe(true);
  });
});

describe('api/portfolio + llms.txt', () => {
  it('serves the JSON export', async () => {
    const response = GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.mcp).toBe(`${SITE_CONFIG.canonicalUrl}api/mcp`);
    expect(body.resumes).toHaveLength(8);
    expect(body.projects).toHaveLength(snapshot.projects.length);
  });

  it('keeps llms.txt pointing at the MCP endpoint and the current résumé edition', () => {
    const llms = readFileSync('public/llms.txt', 'utf8');
    expect(llms).toContain(`${SITE_CONFIG.canonicalUrl}api/mcp`);
    expect(llms).toContain(highlightsPdf);
    expect(llms).toContain(`rahul-mitra-general-${SITE_CONFIG.resumeEdition}.pdf`);
  });

  it('names every MCP tool in llms.txt', async () => {
    const llms = readFileSync('public/llms.txt', 'utf8');
    const { tools } = await rpc('tools/list');
    for (const tool of tools as Array<{ name: string }>) expect(llms, tool.name).toContain(tool.name);
  });
});
