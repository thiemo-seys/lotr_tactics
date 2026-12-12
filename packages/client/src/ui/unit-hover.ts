import type { FightScene, UnitPick } from '../scene.js';
import type { Tip } from '../tips.js';
import { pointTip } from './tooltip.js';

export function hoverUnits(view: HTMLElement, scene: FightScene, tipFor: (pick: UnitPick) => Tip | null, canHover: () => boolean = () => true): void {
  view.addEventListener('pointermove', (event) => {
    const pick = event.buttons !== 0 || !canHover() ? null : scene.unitAt(event.clientX, event.clientY, event.target);
    if (pick === null) pointTip(null);
    else pointTip(pick.label, () => tipFor(pick), pick.kind === 'fight');
  });
  view.addEventListener('pointerleave', () => pointTip(null));
}
