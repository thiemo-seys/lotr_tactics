// The button that switches the frame rate cap on and off (docs/viewer-spec.md section 6), on both
// pages. The choice is remembered in the browser. Until the person chooses, the cap is off, or on
// for the play page on a touch device (docs/game-spec.md section 12, Phones and tablets).

import { CAPPED_FPS, FrameCap } from '../frame-cap.js';
import { textTip } from '../tips.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-frame-cap';

/** A frame cap switched by `button`, on or off as the person last left it, or as `byDefault` until they choose. */
export function frameCapButton(button: HTMLElement, byDefault = false): FrameCap {
  const cap = new FrameCap(read() ?? byDefault);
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
    // A click with the mouse doesn't keep the keyboard, so the space bar keeps its job on the page.
    if (event.detail > 0) button.blur();
  });
  return cap;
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

function save(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // The choice just isn't remembered.
  }
}
