// redis.mjs: Upstash Redis over its REST API, for the application tracker
// (jobSearch.mjs) and the short résumé links (shortLinks.mjs). One database, so
// keys are prefixed: job:* is the tracker's, resume:link:* the links'.

// The marker the tool wrapper catches. Anything else that escapes is a bug and
// is answered with a fixed string, so a stack trace or an Upstash response body
// cannot reach a public endpoint.
export class ToolError extends Error {}

// ── storage ───────────────────────────────────────────────────────────────
// Read lazily: server.mjs loads .env only for the dev server and vitest declares
// no setupFiles, so a module-scope const could not be stubbed. Both naming pairs
// are accepted with UPSTASH_* preferred — the precedence @upstash/redis's own
// fromEnv() uses, because the Vercel Marketplace integration may inject KV_*.
const redisEnv = () => ({
  url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
});

export const redis = async (...command) => {
  const { url, token } = redisEnv();
  if (!url || !token) throw new ToolError('Job storage is not configured on this deployment.');
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      // Deliberately no Upstash-Encoding header. The SDK sets base64 by default,
      // so copying its headers by imitation silently base64s every value read back.
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(command),
    });
  } catch {
    throw new ToolError('Job storage is unreachable.');
  }
  const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
  // The upstream error body never travels into the message: it can echo the key
  // and the caller is on a public endpoint.
  if (payload?.error) throw new ToolError(`Job storage rejected ${command[0]} (HTTP ${response.status}).`);
  return payload?.result;
};
