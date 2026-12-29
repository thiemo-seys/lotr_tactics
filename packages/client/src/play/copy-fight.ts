import type { CombatInput } from '@lotr-tactics/sim';
import { fightLink } from '../fight-link.js';
import { setText } from '../ui/dom.js';

const SAID_MS = 2000;

export function copyFightButton(button: HTMLElement, fightInput: () => CombatInput | null): void {
  const label = button.querySelector('.label')!;
  let said: ReturnType<typeof setTimeout> | undefined;
  button.addEventListener('click', () => {
    const input = fightInput();
    if (input === null) return;
    const link = fightLink(new URL('./index.html', location.href).href, input, __APP_VERSION__);
    const byHand = () => void prompt('Copy the fight link:', link);
    if (navigator.clipboard === undefined) return byHand();
    void navigator.clipboard.writeText(link).then(() => {
      setText(label, 'Fight link copied');
      clearTimeout(said);
      said = setTimeout(() => setText(label, 'Copy fight link'), SAID_MS);
    }, byHand);
  });
}
