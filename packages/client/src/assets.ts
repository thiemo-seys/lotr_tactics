export const ASSETS = {
  models: { folder: 'models', extension: '.glb' },
  portraits: { folder: 'portraits', extension: '.webp' },
  items: { folder: 'items', extension: '.svg' },
  arenas: { folder: 'arenas', extension: '.glb' },
  arenaSkins: { folder: 'arena-skins', extension: '.webp' },
  keyArt: { folder: 'key-art', extension: '.webp' },
  music: { folder: 'music', extension: '.mp3' },
} as const;

export type AssetKind = keyof typeof ASSETS;

const VERSIONS: Readonly<Record<string, string>> = typeof __ASSET_VERSIONS__ === 'undefined' ? {} : __ASSET_VERSIONS__;

export function assetUrl(kind: AssetKind, name: string, versions: Readonly<Record<string, string>> = VERSIONS): string {
  const { folder, extension } = ASSETS[kind];
  const version = versions[`${folder}/${name}`];
  return `${import.meta.env.BASE_URL}${folder}/${name}${extension}${version === undefined ? '' : `?v=${version}`}`;
}
