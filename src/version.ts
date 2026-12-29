import { createRequire } from 'module';

// Read from package.json at runtime (dist/version.js -> ../package.json) so the version the
// server reports in the MCP handshake, /health and /api/info always matches the release.
export const SERVER_VERSION: string = createRequire(import.meta.url)('../package.json').version;
