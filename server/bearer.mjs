import { createHash, timingSafeEqual } from 'node:crypto';

// The one bearer check for everything gated by PORTFOLIO_JOB_TOKEN: the MCP
// job-search tools (server/jobSearch.mjs requireToken) and the signed letters
// (api/letters.mjs). Read per call so tests can stub the env.
export const bearerToken = () => process.env.PORTFOLIO_JOB_TOKEN ?? '';

/**
 * 'ok' when the Authorization header carries the token; 'unconfigured' when the
 * deployment has no usable token (a stub under 24 characters fails closed, since
 * nothing here is rate-limited); 'unauthorized' otherwise.
 */
export const checkBearer = (authorizationHeader) => {
  const expected = bearerToken();
  if (expected.length < 24) return 'unconfigured';
  const presented = /^bearer\s+(.+)$/i.exec(String(authorizationHeader ?? '').trim())?.[1] ?? '';
  // Digest both sides first: equal-length inputs, so timingSafeEqual cannot throw
  // and the comparison leaks neither the bytes nor the length.
  const a = createHash('sha256').update(presented).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b) ? 'ok' : 'unauthorized';
};

/**
 * Whether an MCP tool call is Rahul's: signed in at api/mcp-private.mjs (which
 * alone sets authInfo), or carrying the token. For open tools that do something
 * more for him; a gated tool refuses with requireToken (jobSearch.mjs).
 */
export const isOwner = (ctx) => ctx?.http?.authInfo?.extra?.owner === true
  || checkBearer(ctx?.http?.req?.headers?.get?.('authorization')) === 'ok';
