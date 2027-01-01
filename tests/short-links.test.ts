// Short résumé links end to end: built through the real MCP handler, opened
// through the real api/resume handler, with Upstash faked at the fetch boundary.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { models = { generateContent }; },
  ThinkingLevel: { MINIMAL: 'MINIMAL' },
  FunctionCallingConfigMode: { ANY: 'ANY' },
}));
vi.mock('../server/posthogTelemetry.mjs', () => ({ emitServerLog: () => {}, flushServerLogs: async () => {} }));

const { POST } = await import('../api/mcp.mjs');
const { GET } = await import('../api/resume.mjs');
const { configBySlug } = await import('../server/resumeContent.mjs');
const { canonical, parseLink } = await import('../server/shortLinks.mjs');

const TOKEN = 'a'.repeat(32);
const SHORT = /^https:\/\/rahul-mitra\.com\/r\/[0-9a-v]{8}\.(pdf|docx)$/;
const LONG = /^https:\/\/rahul-mitra\.com\/api\/resume\?(format=docx&)?spec=/;
const spec = configBySlug('software-engineer')!;

let store: Map<string, string>;
let commands: string[][];
let down: boolean;

const call = async (name: string, args: unknown, token?: string) => {
  const response = await POST(new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }));
  const body = await response.text();
  const { result } = JSON.parse(body.startsWith('{') ? body : body.split('\n').filter((line) => line.startsWith('data:')).at(-1)!.slice(5));
  return { isError: result.isError === true, text: result.content[0].text as string, json: () => JSON.parse(result.content[0].text) };
};
// What vercel.json's rewrite turns /r/<link> into.
const open = (shortUrl: string) => GET(new Request(`http://localhost/api/resume?link=${new URL(shortUrl).pathname.slice('/r/'.length)}`));

beforeEach(() => {
  store = new Map(); commands = []; down = false;
  vi.stubEnv('PORTFOLIO_JOB_TOKEN', TOKEN);
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://fake-db.upstash.io');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'fake');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const command = JSON.parse(String(init.body)) as string[];
    commands.push(command);
    if (down) throw new Error('unreachable');
    const [verb, key, value, flag] = command;
    if (verb === 'GET') return Response.json({ result: store.get(key) ?? null });
    if (verb !== 'SET' || flag !== 'NX') throw new Error(`unexpected command ${command.join(' ')}`);
    if (store.has(key)) return Response.json({ result: null });
    store.set(key, value);
    return Response.json({ result: 'OK' });
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); generateContent.mockReset(); });

describe('short résumé links', () => {
  it('gives Rahul a short link that opens the document he built', async () => {
    const built = (await call('build_resume', { spec }, TOKEN)).json();
    expect(built.pdfUrl).toMatch(SHORT);
    expect(built.docxUrl).toMatch(SHORT);
    expect(built.pdfUrl.length).toBeLessThanOrEqual(40);
    const pdf = await open(built.pdfUrl);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await open(built.docxUrl)).headers.get('content-type')).toContain('wordprocessingml');
    expect(await (await open(built.pdfUrl.replace('.pdf', '.md'))).text()).toBe(built.markdown);
    // No extension is a PDF, and the original path works if it survives the rewrite.
    expect((await GET(new Request(built.pdfUrl.replace('.pdf', '')))).headers.get('content-type')).toBe('application/pdf');
  });

  it('gives the same selection the same link, whatever its key order, and stores it once with no expiry', async () => {
    const reversed = Object.fromEntries(Object.entries(spec).reverse());
    const [first, second] = [(await call('build_resume', { spec }, TOKEN)).json(), (await call('build_resume', { spec: reversed }, TOKEN)).json()];
    expect(second.pdfUrl).toBe(first.pdfUrl);
    expect(store.size).toBe(1);
    expect([...store.keys()][0]).toMatch(/^resume:link:/);
    for (const command of commands.filter(([verb]) => verb === 'SET')) expect(command).toHaveLength(4); // SET key value NX
    const other = (await call('build_resume', { spec: configBySlug('ai-engineer') }, TOKEN)).json();
    expect(other.pdfUrl).not.toBe(first.pdfUrl);
  });

  it('shortens build_tailored_resume too, and mints nothing on a dry run', async () => {
    const args = { block_ids: ['stmicro-or.layout-agnostic', 'se-skills'] };
    expect((await call('build_tailored_resume', { ...args, dry_run: true }, TOKEN)).json().pdf_url).toBeNull();
    expect(commands).toHaveLength(0);
    const built = (await call('build_tailored_resume', args, TOKEN)).json();
    expect(built.pdf_url).toMatch(SHORT);
    expect(built.docx_url).toMatch(SHORT);
  });

  it('shortens the build recommend_resume hands Rahul, and leaves a stranger the long one', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    const functionCalls = [{ name: 'submit_recommendation', args: { related: true, slug: 'ai-engineer', evidence: ['voltpulse.main'], add: ['abbott-contract.harness'], remove: ['swarmline.coordination'], gaps: [] } }];
    generateContent.mockResolvedValue({ functionCalls, candidates: [{ content: { role: 'model', parts: functionCalls.map((functionCall) => ({ functionCall })) } }] });
    const args = { jd_text: 'AI engineer building RAG and agents in PyTorch.' };
    expect((await call('recommend_resume', args)).json().tailored.pdfUrl).toMatch(LONG);
    expect(commands).toHaveLength(0);
    const { tailored } = (await call('recommend_resume', args, TOKEN)).json();
    expect(tailored.pdfUrl).toMatch(SHORT);
    expect(tailored.added).toHaveLength(1);
    expect((await open(tailored.pdfUrl)).status).toBe(200);
  });

  it('stores nothing for a stranger, who gets the long link', async () => {
    for (const token of [undefined, 'b'.repeat(32)]) {
      const built = (await call('build_resume', { spec }, token)).json();
      expect(built.pdfUrl).toMatch(LONG);
      expect(built.docxUrl).toMatch(LONG);
    }
    expect(commands).toHaveLength(0);
  });

  it('falls back to a long link that works when storage is down, unset, or holds another spec', async () => {
    down = true;
    const long = (await call('build_resume', { spec }, TOKEN)).json().pdfUrl;
    expect(long).toMatch(LONG);
    expect((await GET(new Request(long))).status).toBe(200);
    down = false;
    const short = (await call('build_resume', { spec }, TOKEN)).json().pdfUrl;
    store.set(`resume:link:${parseLink(short)!.id}`, '{"another":"spec"}');
    expect((await call('build_resume', { spec }, TOKEN)).json().pdfUrl).toBe(long);
    vi.stubEnv('UPSTASH_REDIS_REST_URL', ''); vi.stubEnv('KV_REST_API_URL', '');
    expect((await call('build_resume', { spec }, TOKEN)).json().pdfUrl).toBe(long);
  });

  it('answers 404 for a link nobody made and 503 when it cannot look', async () => {
    for (const link of ['00000000.pdf', 'nope', 'job:prefs', '00000000.exe', '']) {
      expect((await GET(new Request(`http://localhost/api/resume?link=${link}`))).status, link).toBe(404);
    }
    // Only a well-formed id is ever looked up, and only under its own prefix.
    expect(commands).toEqual([['GET', 'resume:link:00000000']]);
    down = true;
    expect((await GET(new Request('http://localhost/api/resume?link=00000000.pdf'))).status).toBe(503);
  });

  it('validates a stored spec like any other', async () => {
    store.set('resume:link:00000000', JSON.stringify({ sections: [{ type: 'skills', title: 'HIRE ME', lines: [] }] }));
    expect((await GET(new Request('http://localhost/api/resume?link=00000000'))).status).toBe(400);
  });

  it('lets check_resume take a short link', async () => {
    const built = (await call('build_resume', { spec }, TOKEN)).json();
    const checked = await call('check_resume', { encodedSpec: built.pdfUrl });
    expect(checked.json().metrics).toEqual(built.check.metrics);
    expect((await call('check_resume', { encodedSpec: '00000000' })).isError).toBe(true);
  });

  it('is routed by vercel.json, and keeps bullet order in the id', () => {
    const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
    expect(rewrites).toContainEqual({ source: '/r/:link', destination: '/api/resume?link=:link' });
    expect(canonical({ b: [2, 1], a: 1 })).toEqual({ a: 1, b: [2, 1] });
    expect(JSON.stringify(canonical({ b: [2, 1], a: 1 }))).toBe('{"a":1,"b":[2,1]}');
  });
});
