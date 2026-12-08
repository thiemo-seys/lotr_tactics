/** The game's version from the root `package.json`, such as `0.1.0` (from `define` in vite.config.ts). */
declare const __APP_VERSION__: string;
/**
 * This build's id, new with each `vite build` and `dev` in the dev server and tests (from `define` in
 * vite.config.ts; docs/server-spec.md section 8).
 */
declare const __BUILD_ID__: string;
/**
 * Each file's version in `public/`'s folders, by `<folder>/<name>`, in a build; empty in the dev server
 * and tests (from `define` in vite.config.ts; src/assets.ts).
 */
declare const __ASSET_VERSIONS__: Readonly<Record<string, string>>;
