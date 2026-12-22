import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityHeaders } from '@lotr-tactics/server/security';
import { defineConfig, type Plugin } from 'vite';
import { ASSETS, type AssetKind } from './src/assets.js';

const VERSION = (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

function buildId(command: 'build' | 'serve'): string {
  return command === 'build' ? `${VERSION}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}` : 'dev';
}

function assetVersions(): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const { folder, extension } of Object.values(ASSETS)) {
    const dir = fileURLToPath(new URL(`public/${folder}`, import.meta.url));
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(extension))) {
      versions[`${folder}/${file.slice(0, -extension.length)}`] = createHash('sha256').update(readFileSync(join(dir, file))).digest('base64url').slice(0, 8);
    }
  }
  return versions;
}

function buildFile(build: string): Plugin {
  return {
      name: 'build-file',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build.json', source: `${JSON.stringify({ build })}\n` });
      },
    };
  }

  const BRAND = JSON.parse(readFileSync(new URL('src/brand.json', import.meta.url), 'utf8')) as Record<'name' | 'tagline' | 'notice' | 'source', string>;
  const BRAND_ENV = {
    'import.meta.env.GAME_NAME': JSON.stringify(BRAND.name),
    'import.meta.env.GAME_TAGLINE': JSON.stringify(BRAND.tagline),
    'import.meta.env.GAME_NOTICE': JSON.stringify(BRAND.notice),
    'import.meta.env.GAME_SOURCE': JSON.stringify(BRAND.source),
  };

  function fileList(id: string, kind: AssetKind): Plugin {
    const { folder, extension } = ASSETS[kind];
    const resolved = `\0${id}`;
    const dir = fileURLToPath(new URL(`public/${folder}`, import.meta.url));
    return {
      name: `file-list:${folder}`,
      resolveId: (source) => (source === id ? resolved : undefined),
      load(source) {
        if (source !== resolved) return undefined;
        const files = existsSync(dir)
          ? readdirSync(dir)
              .filter((file) => file.endsWith(extension))
              .map((file) => file.slice(0, -extension.length))
              .sort()
          : [];
        return `export default ${JSON.stringify(files)};`;
      },
      configureServer(server) {
        const changed = (file: string) => {
          if (!file.startsWith(dir)) return;
          const module = server.moduleGraph.getModuleById(resolved);
          if (module !== undefined) server.moduleGraph.invalidateModule(module);
        };
        server.watcher.add(dir);
        server.watcher.on('add', changed);
        server.watcher.on('unlink', changed);
      },
    };
  }

  function securityHeadersPlugin(): Plugin {
    const headers = (inlineStyles: boolean) => (request: { headers: { host?: string } }, response: { setHeader(name: string, value: string): unknown }, next: () => void) => {
      for (const [name, value] of Object.entries(securityHeaders(request.headers.host, inlineStyles))) response.setHeader(name, value);
      next();
    };
    return {
      name: 'security-headers',
      configureServer: (server) => void server.middlewares.use(headers(true)),
      configurePreviewServer: (server) => void server.middlewares.use(headers(false)),
    };
  }

  export default defineConfig(({ command }) => {
    const build = buildId(command);
    return {
    base: './',
    plugins: [securityHeadersPlugin(), fileList('virtual:models', 'models'), fileList('virtual:portraits', 'portraits'), fileList('virtual:music', 'music'), buildFile(build)],
    define: { __APP_VERSION__: JSON.stringify(VERSION), __BUILD_ID__: JSON.stringify(build), __ASSET_VERSIONS__: JSON.stringify(command === 'build' ? assetVersions() : {}), ...BRAND_ENV },
    server: {
      proxy: { '/ws': { target: 'ws://localhost:8080', ws: true }, '/report': { target: 'http://localhost:8080' }, '/api': { target: 'http://localhost:8080' }, '/auth': { target: 'http://localhost:8080' } },
    },
    build: {
      chunkSizeWarningLimit: 800,
      license: { fileName: 'licenses.md' },
      rolldownOptions: {
        input: { viewer: 'index.html', play: 'play.html', privacy: 'privacy.html', stats: 'stats.html' },
        output: { codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] } },
      },
    },
  };
});
