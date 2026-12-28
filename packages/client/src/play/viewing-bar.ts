import type { PlayFlow } from '../flow.js';
import { textTip } from '../tips.js';
import { itemChip, ringChip, tongsChip } from '../ui/chips.js';
import { el, icon, kbd, rebuild } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';
import '../styles/watching.css';

export function renderViewingBar(bar: HTMLElement, flow: PlayFlow): void {
  const p = flow.viewed();
  if (p === null) return;
  bar.classList.toggle('beside-fight', flow.fights.watched !== null);
  const name = flow.seatName(p.seat);
  const bot = flow.lobby?.seats[p.seat]?.kind === 'bot';
  const ring = flow.ringOf(p.seat);
  const unworn = ring !== null && ring.bearer === null ? ring.corruption : null;
  const fielded = p.board.filter((u) => u !== null).length;
  const watching = flow.fights.watched !== null;
  const back = watching && flow.fights.own !== null ? 'Your fight' : watching || flow.out ? 'Stop watching' : 'Your board';
  rebuild(bar, JSON.stringify([back, p.seat, name, bot, p.hp, p.level, p.gold, fielded, p.items, p.tongs, unworn]), () => {
    const stat = (className: string, tip: string | null, ...children: (Node | string)[]) => {
      const pill = el('span', `viewing-stat ${className}`, ...children);
      if (tip !== null) setTip(pill, textTip(name, tip));
      return pill;
    };
    const leave = el('button', 'btn btn-secondary btn-sm viewing-back', icon('leave'), back, kbd('Esc'));
    leave.addEventListener('click', () => flow.viewBoard(null));
    const items = [...(unworn === null ? [] : [ringChip(unworn, 'sm')]), ...p.items.map((id) => itemChip(id, 'sm'))];
    return [
      el('span', 'viewing-eyebrow', icon('viewer'), 'Viewing'),
      el('span', 'viewing-name', icon(bot ? 'bot' : 'person'), el('span', '', name)),
      el(
        'span',
        'viewing-stats',
        stat('hp', null, icon('hp'), String(Math.max(0, p.hp))),
        stat('level', null, el('b', 'level-badge', String(p.level)), `${fielded}/${p.level}`),
        stat('gold', null, icon('gold'), String(p.gold)),
      ),
      items.length === 0 ? null : el('span', 'viewing-items', ...items),
      p.tongs > 0 ? el('span', 'viewing-tongs', tongsChip(p.tongs, 'sm')) : null,
      leave,
    ].filter((node): node is HTMLElement => node !== null);
  });
}
