import type { FightScene } from '../scene.js';
import { textTip } from '../tips.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-ambience';

export function ambienceButton(button: HTMLElement, scene: FightScene): void {
  let on = savedAmbience();
  const show = () => button.setAttribute('aria-pressed', String(on));
  scene.arena.setMoving(on);
  show();
  setTip(button, () =>
    textTip('Arena ambience', 'Embers, ash, smoke and the fire’s glow, in Mordor for now. Off, the arena holds still and spares the graphics card.'),
  );
  button.addEventListener('click', (event) => {
    on = !on;
    scene.arena.setMoving(on);
    show();
    save(on);
    if (event.detail > 0) button.blur();
  });
}

function savedAmbience(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

function save(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
}
