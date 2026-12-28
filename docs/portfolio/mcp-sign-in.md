# Signing in to the portfolio MCP

> Set up on 2026-12-28 in WorkOS's Staging environment, with every step below
> done. No agent had signed in yet when this was written: the tests sign their
> own tokens, and the Gemini commands have not been run.

Two addresses serve the same tools:

| Address | Who | Job-search tools |
| --- | --- | --- |
| `https://rahul-mitra.com/api/mcp` | anyone | refused without `PORTFOLIO_JOB_TOKEN` |
| `https://rahul-mitra.com/api/mcp-private` | Rahul, after a browser sign-in | all work |

`PORTFOLIO_JOB_TOKEN` still works on both, for runs that cannot open a browser,
and is still what opens the signed letters (`api/letters.mjs`). Keep it in the
agent's settings, never in a prompt.

## One-time setup

1. Create a WorkOS account at <https://workos.com> and open its dashboard.
   AuthKit is the sign-in page it hosts.
2. Under **Connect → Configuration**:
   - turn on **Client ID Metadata Document (CIMD)**;
   - turn on **Dynamic Client Registration (DCR)**. Gemini CLI's documentation
     names no other way to register;
   - add this **Resource Indicator**, exactly, with no trailing slash:
     `https://rahul-mitra.com/api/mcp-private`
     and set it as the default ("..." → **Set as default**), so an agent that does
     not name the address still gets a usable sign-in.
3. Create one user for yourself and copy its user ID (`user_…`).
   Under **Connect → Configuration → Configure**, give both client types a longer
   **Inactivity timeout** (30 days): the default is 2 days, after which an unused
   agent has to sign in again.
4. Turn off public sign-up: **Authentication → Features → Sign-up → Manage**. This
   is tidiness, not the lock: the server refuses every user ID but yours.
5. In Vercel, set these for Production **before** deploying the code: the tools
   send agents to the private address as soon as it ships. Neither is a secret.
   - `MCP_AUTH_ISSUER`: the AuthKit domain with `https://` in front, from
     **Domains → AuthKit** (`https://<name>.authkit.app`)
   - `MCP_OWNER_SUB`: your user ID from step 3

Check it: `https://rahul-mitra.com/.well-known/oauth-protected-resource/api/mcp-private`
should show your AuthKit domain. A 503 there means `MCP_AUTH_ISSUER` is missing.

## Connecting an agent

- **Claude on the web, desktop and phone:** add a custom connector with the
  private address, leave the other fields empty, connect and sign in. Remove the
  older connector that uses `/api/mcp`, or Claude sees every tool twice.
- **Claude Code:** `claude mcp add --transport http rahul-portfolio https://rahul-mitra.com/api/mcp-private`,
  then `/mcp` to sign in.
- **Codex:** `codex mcp add rahul-portfolio --url https://rahul-mitra.com/api/mcp-private`,
  then `codex mcp login rahul-portfolio`.
- **Gemini CLI:** `gemini mcp add --transport http rahul-portfolio https://rahul-mitra.com/api/mcp-private`,
  then `/mcp auth rahul-portfolio`.

## When sign-in succeeds but the tools are refused

The function log prints `[mcp-auth]`, an error code and the claim that failed:

| Claim | Fix |
| --- | --- |
| `sub` | `MCP_OWNER_SUB` is not the user who signed in |
| `aud` | the Resource Indicator is missing, not the default, or not spelled exactly as above |
| `iss` | `MCP_AUTH_ISSUER` is not the AuthKit domain that issued the token |
