// The handshake's check of the page's versions against the server's (docs/server-spec.md sections 8
// and 10): whether the page plays, reloads to get the server's build, or can't play. No DOM, so it
// can be tested.

import { DEV_BUILD } from '@lotr-tactics/server';

/** A protocol version and a build id: the page's own, or the server's from `welcome`. */
export interface Versions {
  readonly protocol: number;
  readonly build: string;
}

export type VersionCheck =
  | { readonly kind: 'play' }
  /** The server serves another build: reload the page to get it. */
  | { readonly kind: 'reload' }
  /** The versions disagree and a reload can't help, or has already been tried. */
  | { readonly kind: 'refused'; readonly reason: string };

/**
 * What the page does after the server's `welcome`. `reloadedFor` is the server build the page last
 * reloaded for, if any, so it reloads at most once for each build. Builds are compared only when
 * neither is the dev build; then only the protocol versions are.
 */
export function checkVersions(page: Versions, server: Versions, reloadedFor: string | null): VersionCheck {
  const sameBuild = page.build === server.build || page.build === DEV_BUILD || server.build === DEV_BUILD;
  if (sameBuild && page.protocol === server.protocol) return { kind: 'play' };
  // A page from the dev server would only reload itself; a built one gets the server's build.
  if (page.build !== DEV_BUILD && reloadedFor !== server.build) return { kind: 'reload' };
  // The reload didn't bring the server's build: play on if the protocols agree, since the fights' check still guards what is shown.
  if (page.protocol === server.protocol) return { kind: 'play' };
  return {
    kind: 'refused',
    reason:
      page.protocol < server.protocol
        ? 'This page is out of date. Reload it to play.'
        : 'The game server runs an older version of the game. Try again later.',
  };
}
