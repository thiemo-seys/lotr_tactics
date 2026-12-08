// The button that lets the arenas move or holds them still (docs/viewer-spec.md section 3, Ambience),
// on both pages, the same choice for both, remembered in the browser. Until the person chooses, they
// move. It only changes what is drawn round the board, never a fight.

import type { FightScene } from '../scene.js';
import { textTip } from '../tips.js';
import { setTip } from './tooltip.js';

const KEY = 'lotr-tactics-ambience';

/** Switches `scene`'s arena ambience with `button`, on or off as the person last left it, or on until they choose. */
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
    // A click with the mouse doesn't keep the keyboard, so the space bar keeps its job on the page.
    if (event.detail > 0) button.blur();
  });
}

/** Whether the person lets the arenas move: yes, until they switch it off. */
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
  } catch {
    // The choice just isn't remembered.
  }
}
