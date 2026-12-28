import { createPortfolioHandler } from '../server/mcpServer.mjs';

// https://rahul-mitra.com/api/mcp. The portfolio, résumé and profile-export
// tools are open; the job-search tools refuse a caller without
// PORTFOLIO_JOB_TOKEN, checked per call rather than per request so a stale
// credential cannot take the open tools down with it. Signing in happens at
// the other address, api/mcp-private.mjs: an MCP client only starts a sign-in
// on an HTTP 401, which this one must never answer.
// ponytail: stateless per-request server; mcp-handler answers legacy GET/DELETE session ops itself.
const handler = createPortfolioHandler('The portfolio, résumé and profile-export tools are open; the job-search tools (preferences, application tracker) are Rahul\'s own and work once he has signed in at https://rahul-mitra.com/api/mcp-private.');

export { handler as GET, handler as POST };
