import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import type { PlayFlow } from '../flow.js';
import { TRAIT_ICONS } from '../icons.js';
import { crestOf } from '../players.js';
import { foeOf, sideName, versusFrame } from '../versus.js';
import { el, icon, rebuild, show } from '../ui/dom.js';
import '../styles/versus.css';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function renderVersus(card: HTMLElement, flow: PlayFlow): void {
  const shown = flow.inGame ? flow.onScreen() : null;
  const foe = shown === null ? null : foeOf(shown.fight, shown.seat);
  const frame = shown === null || foe === null ? null : versusFrame((shown.playback.time + shown.playback.opening.leadTicks) / TICKS_PER_SECOND, reducedMotion.matches);
  if (shown === null || foe === null || frame === null) {
    show(card, false);
    return;
  }
  const { players } = flow.shownView();
  const side = (seat: number, ghost: boolean) => {
    const { level, board, gifts } = players[seat]!;
    return { ...sideName(flow.seatName(seat), ghost, seat === flow.you), level, crest: crestOf(board, gifts), ghost };
  };
  const sides = [side(shown.seat, false), side(foe.seat, foe.ghost)];
  rebuild(card, JSON.stringify(sides), () => {
    const [near, far] = sides.map(({ lead, name, level, crest, ghost }, i) => {
      const seal = el('span', 'versus-crest', icon(crest === null ? 'board' : TRAIT_ICONS[crest.origin]), el('b', '', String(level)));
      if (crest !== null) seal.style.setProperty('--crest', crest.colour);
      return el('div', `versus-side ${i === 0 ? 'near' : 'far'}${ghost ? ' ghost' : ''}`, seal, el('span', 'versus-name', lead === null ? null : el('small', '', `${lead} `), name));
    });
    return [near!, icon('pvp', 'versus-swords'), far!];
  });
  card.style.opacity = frame.opacity.toFixed(2);
  card.style.setProperty('--apart', frame.apart.toFixed(3));
  show(card, true);
}
