// The play page's Free camera switch, in the top bar's menu (docs/game-spec.md section 12). The
// choice is remembered in the browser. Until the person chooses, the camera is locked.

import type { CameraHold } from '../camera-hold.js';
import { textTip } from '../tips.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-free-camera';

/** Frees or locks `hold` with `button`, as the person last left it, or locked until they choose. */
export function freeCameraButton(button: HTMLElement, hold: CameraHold): void {
  hold.free = read() ?? false;
  const show = () => button.setAttribute('aria-pressed', String(hold.free));
  show();
  setTip(button, () => textTip('Free camera', 'The mouse turns, pans and zooms the camera. Locking it again puts the camera back.'));
  button.addEventListener('click', (event) => {
    hold.free = !hold.free;
    show();
    save(hold.free);
    // A click with the mouse doesn't keep the keyboard, so the space bar keeps its job on the page.
    if (event.detail > 0) button.blur();
  });
}

/** The person's choice, or null if they haven't made one. */
function read(): boolean | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === null ? null : saved === 'on';
  } catch {
    return null;
  }
}

function save(free: boolean): void {
  try {
    localStorage.setItem(KEY, free ? 'on' : 'off');
  } catch {
    // The choice just isn't remembered.
  }
}
