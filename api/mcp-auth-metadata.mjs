import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from 'mcp-handler';
import { PRIVATE_MCP_URL, authIssuer } from '../server/ownerAuth.mjs';

// /.well-known/oauth-protected-resource/api/mcp-private (vercel.json rewrites it
// here): tells an MCP client where to sign in. Served at the private address's
// own path only, never at the bare /.well-known/oauth-protected-resource, where
// a client of the open api/mcp could read it as "sign in first".
export const GET = (request) => {
  const issuer = authIssuer();
  if (!issuer) {
    return new Response(JSON.stringify({ error: 'Sign-in is not configured on this deployment.' }), {
      status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  return protectedResourceHandler({ authServerUrls: [issuer], resourceUrl: PRIVATE_MCP_URL })(request);
};

export const OPTIONS = metadataCorsOptionsRequestHandler();
