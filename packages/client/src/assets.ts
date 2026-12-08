// Every file the client loads from `public/`, by kind: the one place that knows which folder each
// kind is in and what its files are called (docs/ip-swap.md). A file is named by its content id, a
// unit's or an item's, or by the arena's or the track's, so replacing a model, a portrait, an item's
// art, an arena, the key art or a music track is replacing its file. vite.config.ts lists the folders' files from
// here too. No Three.js or DOM, so it can be tested.

/** Each kind of file in `public/`: its folder, and its files' extension. */
export const ASSETS = {
  /** Units', monsters' and summons' models: `<id>.glb`, with `<id>-2.glb` and `<id>-3.glb` for 2★ and 3★. */
  models: { folder: 'models', extension: '.glb' },
  /** The shop cards' unit portraits: `<unit id>.webp`. */
  portraits: { folder: 'portraits', extension: '.webp' },
  /** Item chips' art: `<item id>.svg`, `one-ring-<tier>.svg` and `smiths-tongs.svg`. */
  items: { folder: 'items', extension: '.svg' },
  /** The arenas: `<arena id>.glb`. */
  arenas: { folder: 'arenas', extension: '.glb' },
  /** The menu's key art, rendered from the models by art/key-art/: `menu.webp`. */
  keyArt: { folder: 'key-art', extension: '.webp' },
  /** The music: `<track>.mp3`. */
  music: { folder: 'music', extension: '.mp3' },
} as const;

export type AssetKind = keyof typeof ASSETS;

/**
 * Each file's version in a build, by `<folder>/<name>`: the start of a hash of its content, from
 * vite.config.ts. None in the dev server and the tests, nor while vite.config.ts reads `ASSETS`.
 */
const VERSIONS: Readonly<Record<string, string>> = typeof __ASSET_VERSIONS__ === 'undefined' ? {} : __ASSET_VERSIONS__;

/**
 * The URL of a file in `public/`, by its kind and its name without the extension; relative to the
 * page, so the built client works from any folder. In a build it ends in `?v=` and the file's
 * version, so browsers may keep it for good and a changed file has a new URL (docs/server-spec.md
 * section 9, Caching).
 */
export function assetUrl(kind: AssetKind, name: string, versions: Readonly<Record<string, string>> = VERSIONS): string {
  const { folder, extension } = ASSETS[kind];
  const version = versions[`${folder}/${name}`];
  return `${import.meta.env.BASE_URL}${folder}/${name}${extension}${version === undefined ? '' : `?v=${version}`}`;
}
