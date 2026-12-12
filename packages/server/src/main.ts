import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SERVER } from './config.js';
import { errorInfo } from './log.js';
import { PROTOCOL_VERSION } from './protocol.js';
import { parseAllowedOrigins } from './security.js';
import { jsonLines, startServer } from './server.js';

const version = (JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string }).version;
const log = jsonLines((line) => process.stdout.write(line));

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
