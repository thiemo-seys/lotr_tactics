import { textTip } from '../tips.js';
import type { PerfPanel } from './perf-panel.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-perf-stats';

export function perfSwitch(button: HTMLElement, panel: PerfPanel): void {
  panel.on = read() ?? false;
  const show = () => button.setAttribute('aria-pressed', String(panel.on));
  show();
  setTip(button, () => textTip('Performance stats', 'Frame rate, rendering, CPU and network, with a copy for bug reports.'));
  button.addEventListener('click', (event) => {
    panel.on = !panel.on;
    show();
    save(panel.on);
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

function save(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
}
