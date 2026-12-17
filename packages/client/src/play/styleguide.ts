import { UNITS, type Star, type UnitId } from '@lotr-tactics/sim';
import { unitCard } from './shop-bar.js';
import { blockDisabledClicks, el, icon } from '../ui/dom.js';
import { tipCard } from '../ui/tip-card.js';
import { initTooltips } from '../ui/tooltip.js';
import '../style.css';
import '../styles/styleguide.css';

function sample(id: UnitId, copies = 0, refused = false): HTMLElement {
  const owned: Star[] = Array.from({ length: copies }, () => 1);
  function cycle(card: HTMLElement): void {
    const next = sample(id, (copies + 1) % 3);
    card.replaceWith(next);
    next.focus({ preventScroll: true });
  }
  return unitCard(
    id, owned, copies === 2,
    refused ? { ok: false, reason: 'Not enough gold.' } : { ok: true },
    refused ? 'refused' : 'buy', cycle,
    () => ({ owned, board: [], gifts: [] }),
  );
}

blockDisabledClicks();
initTooltips(tipCard);
const roster = Object.keys(UNITS) as UnitId[];
const tiers = new Set<number>();
for (const id of [...roster].sort((a, b) => UNITS[a].cost - UNITS[b].cost)) {
  const cost = UNITS[id].cost;
  if (!tiers.has(cost)) document.getElementById('tiers')!.append(sample(id));
  tiers.add(cost);
  document.getElementById('roster')!.append(sample(id));
}
document.getElementById('states')!.append(
  sample('sam'), sample('merry', 1), sample('faramir', 2), sample('frodo', 0, true),
  el('div', 'unit-card empty', icon('board')),
);
