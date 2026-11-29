// The Full screen switch (docs/game-spec.md section 12, Phones and tablets): on a touch device whose
// browser has the Fullscreen API, buttons in the menu and the top bar's menu that put the page full
// screen and back, locking it to landscape while it is, where the browser allows. iPhone Safari has
// no Fullscreen API for pages; there the web app manifest does it from the home screen.

import { show } from './dom.js';

/** The Fullscreen API, prefixed in older Safari. */
interface FullscreenDocument {
  readonly fullscreenEnabled?: boolean;
  readonly webkitFullscreenEnabled?: boolean;
  readonly fullscreenElement?: Element | null;
  readonly webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => void;
}

interface FullscreenElement {
  requestFullscreen?: (options?: FullscreenOptions) => Promise<void>;
  webkitRequestFullscreen?: () => void;
}

/** The screen's orientation, which some browsers can lock while the page is full screen. */
interface LockableOrientation {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

/** Makes `buttons` switch the page full screen and back, on a touch device with the Fullscreen API; otherwise hides them. */
export function fullscreenSwitch(buttons: readonly HTMLElement[], touchDevice: boolean): void {
  const doc = document as unknown as FullscreenDocument;
  const root = document.documentElement as unknown as FullscreenElement;
  const available = touchDevice && (doc.fullscreenEnabled === true || doc.webkitFullscreenEnabled === true);
  for (const button of buttons) show(button, available);
  if (!available) return;
  const isFull = () => (doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null) !== null;
  const orientation = screen.orientation as unknown as LockableOrientation | undefined;
  const changed = () => {
    const full = isFull();
    for (const button of buttons) button.setAttribute('aria-pressed', String(full));
    // Landscape only while full screen, where the browser allows it; it throws or refuses elsewhere.
    try {
      if (full) void orientation?.lock?.('landscape').catch(() => {});
      else orientation?.unlock?.();
    } catch {
      // No lock here.
    }
  };
  document.addEventListener('fullscreenchange', changed);
  document.addEventListener('webkitfullscreenchange', changed);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (isFull()) {
        if (doc.exitFullscreen !== undefined) void doc.exitFullscreen().catch(() => {});
        else doc.webkitExitFullscreen?.();
      } else if (root.requestFullscreen !== undefined) void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      else root.webkitRequestFullscreen?.();
    });
  }
  changed();
}
