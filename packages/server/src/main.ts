// Runs the server (docs/server-spec.md section 9): `pnpm start`, or `pnpm dev` next to the client.
// `--chosen-seeds`, which `pnpm dev` passes, lets a lobby's creator choose its game's seed.
// Reads PORT, and ALLOWED_ORIGINS for pages on other origins that may open a WebSocket.

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SERVER } from './config.js';
import { parseAllowedOrigins } from './security.js';
import { startServer } from './server.js';

const clientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));
const built = existsSync(clientDir);
const chosenSeeds = process.argv.includes('--chosen-seeds');
const server = await startServer({
  port: Number(process.env.PORT ?? SERVER.port),
  clientDir: built ? clientDir : null,
  chosenSeeds,
  allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
});
const notes = [built ? null : 'no client build to serve: run pnpm build', chosenSeeds ? 'chosen seeds allowed' : null].filter((n) => n !== null);
console.log(`LOTR Tactics server on http://localhost:${server.port}${notes.length === 0 ? '' : ` (${notes.join('; ')})`}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void server.close().then(() => process.exit(0)));
}
