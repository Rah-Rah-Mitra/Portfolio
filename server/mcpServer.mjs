// mcpServer.mjs: the one MCP server, mounted twice. api/mcp.mjs is the open
// address; api/mcp-private.mjs is the same tools behind Rahul's sign-in.
import { createMcpHandler } from 'mcp-handler';
import { registerPortfolioTools } from './portfolioMcp.mjs';
import { registerJobSearchTools } from './jobSearch.mjs';
import { registerResumeAgent } from './resumeAgent.mjs';

const ABOUT = 'Portfolio and résumé data for Rahul Mitra (rahul-mitra.com). Start with get_profile or list_resumes; get_resume returns a full résumé as Markdown plus PDF/DOCX links; recommend_resume takes a job description and picks one for it.';

/** @param {string} access one sentence on what this address lets the caller do */
export const createPortfolioHandler = (access) => createMcpHandler((server) => {
  registerPortfolioTools(server);
  registerJobSearchTools(server);
  registerResumeAgent(server);
}, {
  serverInfo: { name: 'rahul-mitra-portfolio', version: '1.3.0' },
  instructions: `${ABOUT} ${access}`,
});
