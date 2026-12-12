import type { CameraHold } from '../camera-hold.js';
import { textTip } from '../tips.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-free-camera';

export function freeCameraButton(button: HTMLElement, hold: CameraHold): void {
  hold.free = read() ?? false;
  const show = () => button.setAttribute('aria-pressed', String(hold.free));
  show();
  setTip(button, () => textTip('Free camera', 'The mouse turns, pans and zooms the camera. Locking it again puts the camera back.'));
  button.addEventListener('click', (event) => {
    hold.free = !hold.free;
    show();
    save(hold.free);
    if (event.detail > 0) button.blur();
  });
}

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
  } catch {}
}
