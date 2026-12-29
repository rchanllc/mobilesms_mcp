# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Building and Running
```bash
npm run build              # Compile TypeScript to dist/
npm run dev:sse           # Start development server with auto-reload (port 6900)
npm run start:sse         # Start production SSE server
npm run docker:compose    # Run with Docker
```

## Architecture Overview

This is an MCP (Model Context Protocol) server that bridges SMS API services to AI assistants. It provides two transport mechanisms:

1. **SSE Server (src/sse-server.ts)** - Primary production server
   - HTTP endpoint at `/mcp` for JSON-RPC calls
   - SSE endpoint at `/sse` for streaming connections
   - Per-connection API key authentication
   - Express-based with CORS support

2. **Stdio Server (src/index.ts)** - Original MCP implementation
   - Uses standard input/output for local connections
   - Single API key from environment

### Core Tools Implementation

All tools follow the same pattern:
1. Receive parameters from MCP request
2. Build URL with query parameters for SMS API
3. Make GET request to `SMS_API_BASE_URL`
4. Return formatted JSON response

Tool definitions and the name→query-param mapping live in a single shared module,
`src/tools.ts` (`TOOL_DEFS`, `buildParams`, `formatResult`, `toolsRestListing`).
Both `src/index.ts` (stdio) and `src/sse-server.ts` (SSE/HTTP) import from it, so the
tool list and dispatch cannot drift between transports — when adding/changing a tool,
edit `src/tools.ts` only, then `npm run build`.

Tools:
- Short-term: `generate_number`, `get_sms`, `get_balance`, `get_active_numbers`
- Long-term (LTN, US only): `ltn_get_numbers`, `ltn_rent_cost`, `ltn_rent`,
  `ltn_extend`, `ltn_get_sms`. `ltn_rent`/`ltn_extend` deduct from account credit and
  are instant-only (out-of-stock with no charge if unavailable).

### API Authentication Flow

- SSE: API key in header: `X-API-Key: YOUR_KEY` on `GET /sse` (`/sse?apiKey=YOUR_KEY` is still
  accepted for old client configs until March 15, 2027 (`SSE_QUERY_KEY_SUNSET`), with a warning
  and `Deprecation`/`Sunset` headers; from then on it returns 400)
- HTTP: API key in header: `X-API-Key: YOUR_KEY`
- Each connection creates its own MCP server instance with the provided API key
- The key goes to the SMS API in the `X-API-Key` header, never in the URL (the API stops accepting
  `?key=` on March 15, 2027)

## Versioning and the npm package

- Published to npm as `@mobilesmsio/mcp-server` (bin `mobilesms-mcp`, the stdio server) and listed
  in the MCP Registry from `server.json` (`mcpName` io.github.rchanllc/mobilesms_mcp).
- The version lives in three places that must match: `package.json` `version` and both
  `version` fields in `server.json`. Code reads it from `package.json` at runtime
  (`src/version.ts`), so the MCP handshake, `/health` and `/api/info` show the running release.
- Every change that reaches `main`, dependency updates included, gets a version bump.
- `server.json` `description` must stay at most 100 characters. Only the SSE remote is listed:
  `/mcp` handles just `tools/list` and `tools/call`, not a full Streamable HTTP session.
- `npm run build` clears `dist/` first, so stale files never reach the package (`files: ["dist"]`).
  Check the contents with `npm pack --dry-run` before publishing.

## Environment Configuration

Required environment variables:
- `SMS_API_BASE_URL` - SMS service endpoint (default: https://mobilesms.io/webapp/api.php)
- `PORT` - Server port (default: 6900)

## Docker Deployment

The project includes Docker configuration:
- Server runs on port 6900 inside container
- Health checks configured for auto-restart
- Use `./deploy.sh` for quick deployment
- Use `./deploy.sh --prune` to clean Docker resources before deployment

## Key Implementation Notes

1. **Error Handling**: Uses MCP-specific error codes (ErrorCode.MethodNotFound, ErrorCode.InternalError)
2. **TypeScript Config**: ES2020 target, ESNext modules, strict mode enabled
3. **No Global State**: Each connection is isolated with its own API key
4. **Timeout**: 30-second timeout on all SMS API requests
5. **Response Format**: All tools return MCP content array with text type