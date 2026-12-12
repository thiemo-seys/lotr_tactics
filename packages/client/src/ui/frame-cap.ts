import { CAPPED_FPS, FrameCap } from '../frame-cap.js';
import { textTip } from '../tips.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-frame-cap';

export function frameCapButton(button: HTMLElement): FrameCap {
  const cap = new FrameCap(read() ?? false);
  const show = () => button.setAttribute('aria-pressed', String(cap.on));
  show();
  setTip(button, () =>
    textTip(
      `Cap at ${CAPPED_FPS} fps`,
      'Fewer frames spare the graphics card and the battery. Fights play at the same speed either way.',
    ),
  );
  button.addEventListener('click', (event) => {
    cap.on = !cap.on;
    show();
    save(cap.on);
    if (event.detail > 0) button.blur();
  });
  return cap;
}

function read(): boolean | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === null ? null : saved === 'on';
  } catch {
    return null;
  }
}

function save(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
}
