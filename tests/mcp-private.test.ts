// The signed-in MCP address, driven through its real handlers with tokens signed
// here and WorkOS's key set faked at the fetch boundary.
import { readFileSync } from 'node:fs';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as OPEN } from '../api/mcp.mjs';
import { GET as METADATA } from '../api/mcp-auth-metadata.mjs';
import { POST } from '../api/mcp-private.mjs';
import { METADATA_PATH, PRIVATE_MCP_URL } from '../server/ownerAuth.mjs';
import { SITE_CONFIG } from '../siteConfig';

const ISSUER = 'https://test-portfolio.authkit.app';
const OWNER = 'user_rahul';
const TOKEN = 'a'.repeat(32);

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let strangerKeys: typeof keys;
let jwks: { keys: object[] };

type Claims = { sub?: string; aud?: string; iss?: string; exp?: string | null; extra?: Record<string, unknown>; key?: CryptoKey };
const sign = ({ sub = OWNER, aud = PRIVATE_MCP_URL, iss = ISSUER, exp = '5m', extra = {}, key }: Claims = {}) => {
  const jwt = new SignJWT({ client_id: 'client_claude', ...extra })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject(sub).setAudience(aud).setIssuer(iss).setIssuedAt();
  if (exp) jwt.setExpirationTime(exp);
  return jwt.sign(key ?? keys.privateKey);
};

const send = (handler: typeof POST, body: object, bearer?: string) => handler(new Request('http://localhost/api/mcp-private', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
  },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }),
}));
const callTool = (name: string) => ({ method: 'tools/call', params: { name, arguments: {} } });
const read = async (response: Response) => {
  const body = await response.text();
  return JSON.parse(body.startsWith('{') ? body : body.split('\n').filter((line) => line.startsWith('data:')).at(-1)!.slice(5)).result;
};

beforeAll(async () => {
  keys = await generateKeyPair('RS256');
  strangerKeys = await generateKeyPair('RS256');
  jwks = { keys: [{ ...await exportJWK(keys.publicKey), kid: 'k1', alg: 'RS256', use: 'sig' }] };
});

beforeEach(() => {
  vi.stubEnv('MCP_AUTH_ISSUER', ISSUER);
  vi.stubEnv('MCP_OWNER_SUB', OWNER);
  vi.stubEnv('PORTFOLIO_JOB_TOKEN', TOKEN);
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://fake-db.upstash.io');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'fake');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
    if (String(url) === `${ISSUER}/oauth2/jwks`) return Response.json(jwks);
    if (String(url).startsWith('https://fake-db.upstash.io')) return Response.json({ result: null });
    throw new Error(`Unexpected fetch: ${url}`);
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('api/mcp-private', () => {
  it('answers 401 with a challenge naming the metadata, which is what opens the browser', async () => {
    for (const body of [{ method: 'tools/list' }, callTool('get_profile')]) {
      const response = await send(POST, body);
      expect(response.status).toBe(401);
      expect(response.headers.get('www-authenticate')).toMatch(/^Bearer /);
      expect(response.headers.get('www-authenticate')).toContain(`resource_metadata="https://rahul-mitra.com${METADATA_PATH}"`);
    }
  });

  it('lets Rahul, signed in, use the gated and the open tools', async () => {
    const bearer = await sign();
    expect((await read(await send(POST, { method: 'tools/list' }, bearer))).tools).toHaveLength(18);
    for (const name of ['get_job_preferences', 'get_profile']) {
      const result = await read(await send(POST, callTool(name), bearer));
      expect(result.isError, name).toBeUndefined();
    }
  });

  it('gives a signed-in build a short link, with no job token involved', async () => {
    vi.stubEnv('PORTFOLIO_JOB_TOKEN', '');
    const store = new Map<string, string>();
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
      if (String(url) === `${ISSUER}/oauth2/jwks`) return Response.json(jwks);
      const [verb, key, value] = JSON.parse(String(init?.body)) as string[];
      if (verb === 'GET') return Response.json({ result: store.get(key) ?? null });
      if (store.has(key)) return Response.json({ result: null });
      store.set(key, value);
      return Response.json({ result: 'OK' });
    }));
    const build = { method: 'tools/call', params: { name: 'build_tailored_resume', arguments: { block_ids: ['stmicro-or.layout-agnostic', 'se-skills'] } } };
    const built = JSON.parse((await read(await send(POST, build, await sign()))).content[0].text);
    expect(built.pdf_url).toMatch(/^https:\/\/rahul-mitra\.com\/r\/[0-9a-v]{8}\.pdf$/);
    expect(store.size).toBe(1);
  });

  it('works signed in with no job token configured at all', async () => {
    vi.stubEnv('PORTFOLIO_JOB_TOKEN', '');
    expect((await read(await send(POST, callTool('get_job_preferences'), await sign()))).isError).toBeUndefined();
  });

  it('still takes the job token, for runs with no browser', async () => {
    vi.stubEnv('MCP_AUTH_ISSUER', '');
    vi.stubEnv('MCP_OWNER_SUB', '');
    expect((await read(await send(POST, callTool('get_job_preferences'), TOKEN))).isError).toBeUndefined();
    expect((await send(POST, callTool('get_job_preferences'), 'b'.repeat(32))).status).toBe(401);
  });

  it('refuses every other token, a stranger who signed in properly above all', async () => {
    const refused: Record<string, string> = {
      'another person': await sign({ sub: 'user_stranger' }),
      'another audience': await sign({ aud: 'https://rahul-mitra.com/api/mcp' }),
      'another issuer': await sign({ iss: 'https://evil.authkit.app' }),
      expired: await sign({ exp: '-10m' }),
      'no expiry': await sign({ exp: null }),
      'another key': await sign({ key: strangerKeys.privateKey }),
      'an agent identity': await sign({ extra: { sub_profile: 'ai_agent' } }),
      garbage: 'not-a-jwt',
    };
    for (const [name, bearer] of Object.entries(refused)) {
      expect((await send(POST, callTool('get_job_preferences'), bearer)).status, name).toBe(401);
    }
  });

  it('fails closed until the owner is named', async () => {
    vi.stubEnv('MCP_OWNER_SUB', '');
    expect((await send(POST, callTool('get_profile'), await sign())).status).toBe(401);
  });

  it('never logs the token it refused', async () => {
    const bearer = await sign({ sub: 'user_stranger' });
    await send(POST, callTool('get_profile'), bearer);
    const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(logged).toContain('sub');
    expect(logged).not.toContain(bearer);
    expect(logged).not.toContain('user_stranger');
  });
});

describe('the open address beside it', () => {
  it('stays open, and a sign-in token there opens nothing and breaks nothing', async () => {
    const bearer = await sign();
    expect((await read(await send(OPEN, callTool('get_profile'), bearer))).isError).toBeUndefined();
    const gated = await read(await send(OPEN, callTool('get_job_preferences'), bearer));
    expect(gated.isError).toBe(true);
    expect(gated.content[0].text).toContain(PRIVATE_MCP_URL);
  });

  it('never tells an agent that a token is wanted', async () => {
    const { tools } = await read(await send(OPEN, { method: 'tools/list' }));
    const gated = tools.filter((tool: { description: string }) => tool.description.startsWith('Rahul only'));
    expect(gated).toHaveLength(5);
    for (const tool of tools) expect(tool.description, tool.name).not.toMatch(/bearer|token/i);
    for (const file of ['api/mcp.mjs', 'server/mcpServer.mjs']) {
      expect(readFileSync(file, 'utf8').match(/createPortfolioHandler\('.*'\)|const ABOUT = .*/)?.[0], file).not.toMatch(/bearer|token/i);
    }
  });
});

describe('sign-in metadata', () => {
  it('names the resource and the sign-in server', async () => {
    const response = METADATA(new Request(`http://localhost${METADATA_PATH}`));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ resource: PRIVATE_MCP_URL, authorization_servers: [ISSUER] });
    expect(PRIVATE_MCP_URL).toBe(`${SITE_CONFIG.canonicalUrl}api/mcp-private`);
  });

  it('is a 503 while no sign-in server is configured, or it is not https', () => {
    for (const issuer of ['', 'http://test-portfolio.authkit.app']) {
      vi.stubEnv('MCP_AUTH_ISSUER', issuer);
      expect(METADATA(new Request(`http://localhost${METADATA_PATH}`)).status).toBe(503);
    }
  });

  it('is routed at the private address only, never at the bare well-known path', () => {
    const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
    expect(rewrites.filter(({ source }: { source: string }) => source.startsWith('/.well-known'))).toEqual([{ source: METADATA_PATH, destination: '/api/mcp-auth-metadata' }]);
  });
});
