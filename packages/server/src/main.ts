// Runs the server (docs/server-spec.md section 9): `pnpm start`, or `pnpm dev` next to the client.
// `--chosen-seeds`, which `pnpm dev` passes, lets a lobby's creator choose its game's seed. It logs one
// line of JSON for each thing that happens to standard output (section 13.2).
// Reads PORT, and ALLOWED_ORIGINS for pages on other origins that may open a WebSocket.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SERVER } from './config.js';
import { errorInfo } from './log.js';
import { PROTOCOL_VERSION } from './protocol.js';
import { parseAllowedOrigins } from './security.js';
import { jsonLines, startServer } from './server.js';

/** The game's version, set by hand in the root `package.json`. */
const version = (JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string }).version;
const log = jsonLines((line) => process.stdout.write(line));

// Anything thrown outside a lobby's handling is a bug in the server itself: logged before Node stops.
process.on('uncaughtException', (error) => {
  log({ level: 'error', event: 'crash', error: errorInfo(error) });
  process.exit(1);
});

const clientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));
const built = existsSync(clientDir);
const chosenSeeds = process.argv.includes('--chosen-seeds');
const server = await startServer({
  port: Number(process.env.PORT ?? SERVER.port),
  clientDir: built ? clientDir : null,
  chosenSeeds,
  allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
  log,
  version,
});
log({ level: 'info', event: 'server-started', url: `http://localhost:${server.port}`, version, protocol: PROTOCOL_VERSION, client: built, chosenSeeds });
if (!built) console.error('No client build to serve: run pnpm build.');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    log({ level: 'info', event: 'server-stopping', signal, lobbies: server.lobbies.count });
    void server.close().then(() => process.exit(0));
  });
}
