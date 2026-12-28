// ownerAuth.mjs: who may use api/mcp-private.mjs. Two credentials pass:
//   1. an access token WorkOS AuthKit issued after Rahul signed in, which the
//      MCP client gets and refreshes by itself (nothing is pasted anywhere);
//   2. PORTFOLIO_JOB_TOKEN (bearer.mjs), for runs that cannot open a browser.
//
// A valid AuthKit token proves only that SOMEBODY signed in: the subject must
// also be MCP_OWNER_SUB, Rahul's WorkOS user id. Unset, no sign-in passes.
// Env is read per call so tests can stub it.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { checkBearer } from './bearer.mjs';
import snapshot from './portfolio-snapshot.json' with { type: 'json' };

export const PRIVATE_MCP_PATH = '/api/mcp-private';
export const METADATA_PATH = `/.well-known/oauth-protected-resource${PRIVATE_MCP_PATH}`;
export const SITE_ORIGIN = new URL(snapshot.site.canonicalUrl).origin;
// The OAuth resource and the token's audience. WorkOS compares it as a string
// with the Resource Indicator in its dashboard, so both must read exactly this.
export const PRIVATE_MCP_URL = `${SITE_ORIGIN}${PRIVATE_MCP_PATH}`;

/** The AuthKit domain, https://<name>.authkit.app, or '' when unset or not https. */
export const authIssuer = () => {
  const issuer = (process.env.MCP_AUTH_ISSUER ?? '').trim().replace(/\/+$/, '');
  return issuer.startsWith('https://') ? issuer : '';
};

// One key set per issuer: jose caches the keys and rate-limits its refetches,
// but only while the same object is kept.
const keySets = new Map();
const keysOf = (issuer) => {
  if (!keySets.has(issuer)) keySets.set(issuer, createRemoteJWKSet(new URL(`${issuer}/oauth2/jwks`)));
  return keySets.get(issuer);
};

// `owner` is what jobSearch.mjs requireToken reads. The credential itself is not
// passed on: no tool needs it.
const owner = (clientId, expiresAt) => ({ token: '', clientId, scopes: [], expiresAt, extra: { owner: true } });

/** withMcpAuth's verifier: AuthInfo for Rahul, undefined (a 401) for anyone else. */
export const verifyOwner = async (request, bearer) => {
  if (!bearer) return undefined;
  if (checkBearer(request.headers.get('authorization')) === 'ok') return owner('portfolio-job-token');
  const issuer = authIssuer();
  const subject = (process.env.MCP_OWNER_SUB ?? '').trim();
  if (!issuer || !subject) return undefined;
  try {
    const { payload } = await jwtVerify(bearer, keysOf(issuer), {
      issuer, audience: PRIVATE_MCP_URL, subject, requiredClaims: ['exp'],
    });
    // Tokens WorkOS issues to agents of their own come from the same issuer.
    if (payload.sub_profile === 'ai_agent') return undefined;
    return owner(String(payload.client_id ?? 'authkit'), payload.exp);
  } catch (error) {
    // The code and the failed claim say which setting is wrong (aud, iss, sub);
    // the token and its contents are never logged.
    console.warn('[mcp-auth]', error?.code ?? 'ERR_UNKNOWN', error?.claim ?? '');
    return undefined;
  }
};
