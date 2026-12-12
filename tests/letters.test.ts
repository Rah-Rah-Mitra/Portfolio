import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Recommendation letters: redacted copies are public files, signed copies live
// only in the private Blob store behind the bearer token (server/letters.mjs).

const get = vi.fn();
vi.mock('@vercel/blob', () => ({ get: (...args: unknown[]) => get(...args) }));

const { checkBearer } = await import('../server/bearer.mjs');
const { LETTERS, letterById } = await import('../server/letters.mjs');
const { GET } = await import('../api/letters.mjs');
const { unifiedPortfolioData } = await import('../portfolioData');

const TOKEN = 'a-test-token-of-at-least-24-chars';
const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const request = (id: string, authorization?: string) =>
  new Request(`https://example.test/api/letters?id=${id}`, { headers: authorization ? { authorization } : {} });

// The redacted copies as committed (2026-12-12). A changed hash means someone
// replaced a public letter: check the new file shows no signature first.
const PUBLIC_SHA256: Record<string, string> = {
  'blended-amazon-robotics': '0f113d81e9ca461820f8827fdfba31a6cc2c73ec09f663b57b099a79203090ad',
  'abbott-commendation': '263796d749c6197f94a6d760369f885a4a57b700db5a6128e3d3a49ef3d00449',
};
// The SIGNED BlendED letter, public at /certificates/ from 03dd5f7 until this
// change. It stays in git history by Rahul's decision; it must not come back.
const SIGNED_BLENDED_SHA256_PREFIX = '5d71bce62f1a17b8';

const filesUnder = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? filesUnder(path) : [path];
});

describe('checkBearer', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('fails closed without a usable token', () => {
    vi.stubEnv('PORTFOLIO_JOB_TOKEN', '');
    expect(checkBearer(`Bearer ${TOKEN}`)).toBe('unconfigured');
    vi.stubEnv('PORTFOLIO_JOB_TOKEN', 'test');
    expect(checkBearer('Bearer test')).toBe('unconfigured');
  });

  it('accepts only the exact bearer token', () => {
    vi.stubEnv('PORTFOLIO_JOB_TOKEN', TOKEN);
    expect(checkBearer(`Bearer ${TOKEN}`)).toBe('ok');
    expect(checkBearer(`bearer   ${TOKEN}  `)).toBe('ok');
    expect(checkBearer(TOKEN)).toBe('unauthorized');
    expect(checkBearer(`Bearer ${TOKEN}x`)).toBe('unauthorized');
    expect(checkBearer(undefined)).toBe('unauthorized');
    expect(checkBearer('')).toBe('unauthorized');
  });
});

describe('GET /api/letters', () => {
  beforeEach(() => { vi.stubEnv('PORTFOLIO_JOB_TOKEN', TOKEN); get.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('404s an unknown letter before looking at the token', async () => {
    expect((await GET(request('nope'))).status).toBe(404);
    expect(get).not.toHaveBeenCalled();
  });

  it('401s a missing or wrong token, 503s an unconfigured deployment, and never reads the store', async () => {
    expect((await GET(request('abbott-commendation'))).status).toBe(401);
    expect((await GET(request('abbott-commendation', 'Bearer wrong-token-wrong-token-wrong'))).status).toBe(401);
    vi.stubEnv('PORTFOLIO_JOB_TOKEN', '');
    expect((await GET(request('abbott-commendation', `Bearer ${TOKEN}`))).status).toBe(503);
    expect(get).not.toHaveBeenCalled();
  });

  it('ignores a token in the query string', async () => {
    const response = await GET(new Request(`https://example.test/api/letters?id=abbott-commendation&token=${TOKEN}`));
    expect(response.status).toBe(401);
  });

  it('streams the signed copy from the private store, uncached and unindexed', async () => {
    get.mockResolvedValue({ statusCode: 200, stream: new Blob(['%PDF-signed']).stream(), headers: new Headers(), blob: {} });
    const response = await GET(request('abbott-commendation', `Bearer ${TOKEN}`));
    expect(get).toHaveBeenCalledWith('letters/abbott-commendation-2026-signed.pdf', { access: 'private' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('x-robots-tag')).toContain('noindex');
    expect(response.headers.get('content-disposition')).toContain('inline; filename="Rahul-Mitra-Abbott-Letter-of-Commendation-signed.pdf"');
    expect(await response.text()).toBe('%PDF-signed');
  });

  it('502s a letter not yet uploaded, and 503s a store it cannot reach without echoing the error', async () => {
    get.mockResolvedValue(null);
    expect((await GET(request('blended-amazon-robotics', `Bearer ${TOKEN}`))).status).toBe(502);
    get.mockRejectedValue(new Error('No token found for store store_secret_id'));
    const response = await GET(request('blended-amazon-robotics', `Bearer ${TOKEN}`));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('store_secret_id');
  });
});

describe('letter registry and public copies', () => {
  it('gives every letter a redacted public file with the pinned hash, and a private blob path', () => {
    expect(LETTERS.map((letter) => letter.id).sort()).toEqual(Object.keys(PUBLIC_SHA256).sort());
    for (const letter of LETTERS) {
      const path = join('public', letter.publicUrl);
      expect(existsSync(path), letter.publicUrl).toBe(true);
      expect(sha256(path), letter.id).toBe(PUBLIC_SHA256[letter.id]);
      expect(letter.publicUrl).toMatch(/-redacted\.pdf$/);
      expect(letter.blobPath).toMatch(/^letters\/.+-signed\.pdf$/);
    }
  });

  it('links each Proof row to its redacted copy and its gated letter', () => {
    for (const letter of LETTERS) {
      const row = unifiedPortfolioData.achievements.find((achievement) => achievement.letterId === letter.id);
      expect(row?.proofUrl, letter.id).toBe(letter.publicUrl);
      expect(letterById(letter.id)).toBe(letter);
    }
    for (const row of unifiedPortfolioData.achievements.filter((achievement) => achievement.letterId)) {
      expect(letterById(row.letterId), String(row.letterId)).not.toBeNull();
    }
  });

  it('serves no signed letter from public/, and redirects the old signed URL to the redacted one', () => {
    const offenders = filesUnder(join('public', 'certificates')).filter((path) => sha256(path).startsWith(SIGNED_BLENDED_SHA256_PREFIX));
    expect(offenders).toEqual([]);
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
    expect(vercel.redirects).toContainEqual({
      source: '/certificates/blended-amazon-robotics-pbl-evaluation-2026.pdf',
      destination: letterById('blended-amazon-robotics')?.publicUrl,
      permanent: true,
    });
  });
});
