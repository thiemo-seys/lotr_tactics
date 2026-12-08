import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityHeaders } from '@lotr-tactics/server/security';
import { defineConfig, type Plugin } from 'vite';
import { ASSETS, type AssetKind } from './src/assets.js';

/** The game's version, set by hand in the root `package.json` and shown on the play page's menu. */
const VERSION = (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

/**
 * The build id: a new one for each `vite build`, from the game's version, the time and a random
 * part, and `dev` (the server's `DEV_BUILD`) for the dev server and the tests. It is built into the
 * bundle, and written beside it in `build.json` for the game server that serves it, which sends it
 * to clients so that a page from another build reloads (docs/server-spec.md section 8). It needs
 * neither git nor anything outside this package, so a Docker build makes one too.
 */
function buildId(command: 'build' | 'serve'): string {
  return command === 'build' ? `${VERSION}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}` : 'dev';
}

/**
 * Each file's version in `public/`'s folders (src/assets.ts), by `<folder>/<name>`: the start of a
 * hash of its content, which `assetUrl` puts in the file's URL in a build, so the game server lets
 * browsers keep it for good and a changed file has a new URL (docs/server-spec.md section 9, Caching).
 */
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

/** Writes `build.json` with the build id into the built client. */
function buildFile(build: string): Plugin {
  return {
      name: 'build-file',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build.json', source: `${JSON.stringify({ build })}\n` });
      },
    };
  }

  /**
   * The game's name, tagline, notice and source (src/brand.json, docs/ip-swap.md), for the pages: Vite
   * puts each `import.meta.env` value into index.html and play.html where they say `%GAME_NAME%` and so on.
   */
  const BRAND = JSON.parse(readFileSync(new URL('src/brand.json', import.meta.url), 'utf8')) as Record<'name' | 'tagline' | 'notice' | 'source', string>;
  const BRAND_ENV = {
    'import.meta.env.GAME_NAME': JSON.stringify(BRAND.name),
    'import.meta.env.GAME_TAGLINE': JSON.stringify(BRAND.tagline),
    'import.meta.env.GAME_NOTICE': JSON.stringify(BRAND.notice),
    'import.meta.env.GAME_SOURCE': JSON.stringify(BRAND.source),
  };

  /**
   * A virtual module that lists the files in a folder of `public`, by name without their extension, so
   * the client asks only for files that exist (their folders and extensions are in src/assets.ts): `virtual:models` for the models in `public/models`, so a
   * unit without one is drawn as a pawn without a failed request (docs/viewer-spec.md section 4),
   * `virtual:portraits` for the unit cards' portraits in `public/portraits`, and `virtual:music` for the
   * music tracks in `public/music` (docs/game-spec.md section 12, Sound), which may have no folder yet.
   * In the dev server, the list is read again on the next page load after a file is added or removed.
   */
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

  /**
   * The game server's security headers (docs/server-spec.md section 9) on everything the dev server and
   * `vite preview` serve, worked out for each request's Host, as the game server does, so `connect-src`
   * names the page's own WebSocket for older Safari. The dev server's policy allows inline styles, since
   * it puts each CSS file in a <style> element.
   */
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
    // Relative asset paths, so the built client works from any folder.
    base: './',
    plugins: [securityHeadersPlugin(), fileList('virtual:models', 'models'), fileList('virtual:portraits', 'portraits'), fileList('virtual:music', 'music'), buildFile(build)],
    define: { __APP_VERSION__: JSON.stringify(VERSION), __BUILD_ID__: JSON.stringify(build), __ASSET_VERSIONS__: JSON.stringify(command === 'build' ? assetVersions() : {}), ...BRAND_ENV },
    server: {
      // pnpm dev runs the game server next to Vite (docs/server-spec.md section 3), which takes WebSockets
      // and error reports. The proxy keeps the
      // page's Host, so the game server sees the page's own origin.
      proxy: { '/ws': { target: 'ws://localhost:8080', ws: true }, '/report': { target: 'http://localhost:8080' } },
    },
    build: {
      // Three.js with its addons is about 650 kB minified, and the rest of what both pages share about 140 kB.
      chunkSizeWarningLimit: 800,
      // The licences of the libraries bundled into the build, as dist/licenses.md, so they go with it (CREDITS.md).
      license: { fileName: 'licenses.md' },
      rolldownOptions: {
        // The fight viewer and the play page.
        input: { viewer: 'index.html', play: 'play.html' },
        // Three.js and its addons in a chunk of their own, apart from the sim and the client, so
        // neither grows towards the limit with the other, and Three.js stays cached between builds.
        output: { codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] } },
      },
    },
  };
});
