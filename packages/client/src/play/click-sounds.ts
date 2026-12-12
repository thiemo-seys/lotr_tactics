import { cue } from '../sound.js';

export function clickSounds(): void {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('button, a.btn, a.hud-menu-item, [role="button"]') : null;
      if (target === null) return;
      if (target.closest('[aria-disabled="true"]') !== null) cue('denied');
      else if (!target.matches('[data-sound="own"], .unit-card, .council-card, .gift-card')) cue('click');
    },
    { capture: true },
  );
}
