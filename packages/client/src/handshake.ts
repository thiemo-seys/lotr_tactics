import { DEV_BUILD } from '@lotr-tactics/server';

export interface Versions {
  readonly protocol: number;
  readonly build: string;
}

export type VersionCheck =
  | { readonly kind: 'play' }
  | { readonly kind: 'reload' }
  | { readonly kind: 'refused'; readonly reason: string };

export function checkVersions(page: Versions, server: Versions, reloadedFor: string | null): VersionCheck {
  const sameBuild = page.build === server.build || page.build === DEV_BUILD || server.build === DEV_BUILD;
  if (sameBuild && page.protocol === server.protocol) return { kind: 'play' };
  if (page.build !== DEV_BUILD && reloadedFor !== server.build) return { kind: 'reload' };
  if (page.protocol === server.protocol) return { kind: 'play' };
  return {
    kind: 'refused',
    reason:
      page.protocol < server.protocol
        ? 'This page is out of date. Reload it to play.'
        : 'The game server runs an older version of the game. Try again later.',
  };
}
