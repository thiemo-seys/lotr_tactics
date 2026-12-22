import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SERVER } from './config.js';
import { errorInfo } from './log.js';
import { discord, parseDiscordSettings } from './node/discord.js';
import { parseStatsPassword } from './node/password.js';
import { postgres } from './node/sql.js';
import { Storage } from './node/storage.js';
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
const databaseUrl = process.env.DATABASE_URL ?? '';
const storage =
  databaseUrl === ''
    ? null
    : new Storage({ database: postgres(databaseUrl, (error) => log({ level: 'warn', event: 'storage-connection-lost', error: errorInfo(error) })), version, log });
const discordSettings = parseDiscordSettings(process.env.DISCORD_CLIENT_ID, process.env.DISCORD_CLIENT_SECRET);
const server = await startServer({
  port: Number(process.env.PORT ?? SERVER.port),
  clientDir: built ? clientDir : null,
  chosenSeeds,
  allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
  log,
  version,
  storage,
  discord: discordSettings === null ? null : discord(discordSettings),
  statsPassword: parseStatsPassword(process.env.STATS_PASSWORD),
});
log({ level: 'info', event: 'server-started', url: `http://localhost:${server.port}`, version, protocol: PROTOCOL_VERSION, client: built, chosenSeeds, storage: storage !== null, signIn: storage !== null && discordSettings !== null });
if (!built) console.error('No client build to serve: run pnpm build.');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    log({ level: 'info', event: 'server-stopping', signal, lobbies: server.lobbies.count });
    void server.close().then(() => process.exit(0));
  });
}
