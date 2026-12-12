// The setting that switches the performance stats on and off (docs/viewer-spec.md section 6,
// Performance stats), on both pages. The choice is remembered in the browser, for both pages. Until
// the person chooses, the stats are off.

import { textTip } from '../tips.js';
import type { PerfPanel } from './perf-panel.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-perf-stats';

/** Switches `panel` with `button`, on or off as the person last left it, or off until they choose. */
export function perfSwitch(button: HTMLElement, panel: PerfPanel): void {
  panel.on = read() ?? false;
  const show = () => button.setAttribute('aria-pressed', String(panel.on));
  show();
  setTip(button, () => textTip('Performance stats', 'Frame rate, rendering, CPU and network, with a copy for bug reports.'));
  button.addEventListener('click', (event) => {
    panel.on = !panel.on;
    show();
    save(panel.on);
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

function save(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // The choice just isn't remembered.
  }
}
