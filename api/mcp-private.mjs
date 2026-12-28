import { withMcpAuth } from 'mcp-handler';
import { createPortfolioHandler } from '../server/mcpServer.mjs';
import { METADATA_PATH, SITE_ORIGIN, verifyOwner } from '../server/ownerAuth.mjs';

// https://rahul-mitra.com/api/mcp-private: every tool of api/mcp.mjs, for Rahul
// alone. The whole address answers 401 until he is signed in, because that is
// what makes an MCP client open the browser; the challenge names METADATA_PATH
// (api/mcp-auth-metadata.mjs), which names the sign-in server.
const handler = withMcpAuth(
  createPortfolioHandler('Rahul is signed in on this address, so every tool works, the job-search ones (preferences, application tracker) included.'),
  verifyOwner,
  { required: true, resourceUrl: SITE_ORIGIN, resourceMetadataPath: METADATA_PATH },
);

export { handler as GET, handler as POST, handler as DELETE };
