// The play page's Council of Elrond (docs/game-spec.md section 12, Council): the pick order as a
// row of wax seals, a group to each bracket, and the options as cards led by their unit's portrait.
// Each pick is stamped as it comes, on its card and on its picker's seal. The panel can be put away
// to see the board, by its button or the B key (see-board.ts), until the person brings it back, their
// turn starts or ends, or the Council is over.

import { ITEMS, UNITS, type CouncilOptionView } from '@lotr-tactics/sim';
import { FreshPicks, councilKey, councilOrder, type OrderGroup, type OrderSeat } from '../council.js';
import type { PlayFlow } from '../flow.js';
import { TRAIT_ICONS } from '../icons.js';
import { portraitUrl } from '../portraits.js';
import { SeeBoard } from '../see-board.js';
import { shopperOf, unitTip } from '../tips.js';
import { itemChip, ringChip, traitTag } from '../ui/chips.js';
import { el, icon, rebuild, setEnabled, setText, show } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;
const fresh = new FreshPicks();
/** Whether the person has put the Council away, keyed by the round and whether it is their turn. */
export const councilSeeBoard = new SeeBoard();

/** Sets up the buttons that put the Council away to see the board, and bring it back. */
export function setUpCouncil(): void {
  for (const id of ['hide-council', 'show-council']) element(id).addEventListener('click', () => councilSeeBoard.toggle());
}

/** Each frame: the Council's panel while it is up, or the button that brings it back while it is put away. */
export function showCouncil(flow: PlayFlow, up: boolean): void {
  const s = flow.state;
  const away = councilSeeBoard.update(up && s !== null && s.council !== null ? councilKey(s.stage, s.round, yourPicks(flow).includes(true)) : null);
  show(element('council'), up && !away);
  show(element('show-council'), away);
}

/** Which options the person can pick now: none unless it is their turn. */
function yourPicks(flow: PlayFlow): boolean[] {
  return flow.state!.council!.options.map((_, option) => flow.check({ type: 'pick', option }).ok);
}

export function renderCouncil(flow: PlayFlow, now: number): void {
  const s = flow.state!;
  const c = s.council;
  if (c === null) return;
  const picks = yourPicks(flow);
  const picking = picks.includes(true);
  const status = element('council-status');
  const waitingFor = flow.councilWaiting().map((seat) => flow.seatName(seat));
  rebuild(status, JSON.stringify([picking, waitingFor]), () =>
    picking ? [el('strong', '', 'Your turn')] : [el('span', '', waitingFor.length > 0 ? `Waiting for ${waitingFor.join(' and ')}` : 'Waiting for the others')],
  );
  status.classList.toggle('your-turn', picking);
  const seconds = flow.secondsLeft(now);
  const timer = element('council-timer');
  show(timer, seconds !== null);
  if (seconds !== null) setText(timer.querySelector('.seconds')!, `${seconds}`);
  timer.classList.toggle('urgent', seconds !== null && seconds <= 5);

  const order = councilOrder(c, flow.you, (seat) => flow.seatName(seat));
  const corruption = s.ring.corruption;
  const key = JSON.stringify([c.options, c.group, picks, corruption, flow.lobby?.seats]);
  const options = element('options');
  if (options.dataset.key === key) return;
  const stamped = fresh.update(`${s.stage}-${s.round}`, c);
  const seats = new Map(order.flatMap((group) => group.seats).map((seat) => [seat.seat, seat]));
  rebuild(element('council-order'), key, () => order.map((group) => pairView(group, c.options, corruption, stamped)));
  rebuild(options, key, () =>
    c.options.map((option, i) =>
      card(flow, option, option.pickedBy === null ? null : seats.get(option.pickedBy)!, corruption, stamped.has(i), picks[i]! ? () => flow.act({ type: 'pick', option: i }) : null),
    ),
  );
}

/** A group in the pick order: its seals over a bracket, with a mark for a turn that is over or now. */
function pairView(group: OrderGroup, options: readonly CouncilOptionView[], corruption: number, stamped: Set<number>): HTMLElement {
  const mark = group.state === 'done' ? icon('ready', 'pair-mark') : group.state === 'now' ? icon('play', 'pair-mark') : null;
  const label = group.state === 'done' ? 'picked' : group.state === 'now' ? 'picking now' : 'still to pick';
  const pair = el('li', `council-pair ${group.state}`, el('ol', 'seals', ...group.seats.map((seat) => sealView(seat, options, corruption, stamped))), el('span', 'bracket'), mark);
  pair.setAttribute('aria-label', `${group.seats.map((seat) => seat.name).join(' and ')}, ${label}`);
  return pair;
}

/** A seat's wax seal, which becomes the unit it took, with the item that came with it. */
function sealView(seat: OrderSeat, options: readonly CouncilOptionView[], corruption: number, stamped: Set<number>): HTMLElement {
  const took = seat.option === null ? null : options[seat.option]!;
  const classes = `seal-seat${seat.you ? ' you' : ''}${took === null ? '' : ' picked'}${seat.option !== null && stamped.has(seat.option) ? ' fresh' : ''}`;
  let face: HTMLElement;
  if (took === null) {
    face = el('span', 'seal', seat.you ? icon('person') : seat.initials);
  } else {
    const url = portraitUrl(took.unitId);
    const portrait = url === null ? icon(TRAIT_ICONS[UNITS[took.unitId].origin], 'emblem') : image(url);
    face = el('span', `seal took cost-${UNITS[took.unitId].cost}`, portrait, broughtChip(took, corruption, 'sm'));
  }
  const view = el('li', classes, face, el('span', 'seat-name', seat.name));
  if (took !== null) {
    const what = `${UNITS[took.unitId].name} with ${broughtName(took)}`;
    view.setAttribute('aria-label', `${seat.name} took ${what}`);
    setTip(face, { title: seat.name, subtitle: `Took ${what}` });
  } else {
    view.setAttribute('aria-label', seat.name);
  }
  return view;
}

/** An option: the unit's portrait filling the card, its cost, the item it brings, and who took it. */
function card(flow: PlayFlow, option: CouncilOptionView, picker: OrderSeat | null, corruption: number, stamp: boolean, pick: (() => void) | null): HTMLElement {
  const def = UNITS[option.unitId];
  const taken = picker !== null;
  const ringOfPower = option.item !== null && ITEMS[option.item].ringOfPower !== undefined;
  const url = portraitUrl(option.unitId);
  const byYou = picker?.you === true;
  const takenBy = picker?.name ?? '';
  const view = el(
    'button',
    `council-card cost-${def.cost}${option.ring ? ' one-ring' : ''}${ringOfPower ? ' ring-of-power' : ''}${taken ? ' taken' : ''}${stamp ? ' fresh' : ''}`,
    url === null ? icon(TRAIT_ICONS[def.origin], 'emblem') : image(url),
    el('span', 'cost-gem', String(def.cost)),
    el('span', 'brings', broughtChip(option, corruption, 'xl')),
    el(
      'span',
      'info',
      el('span', 'name', def.name),
      el('span', 'traits', ...[def.origin, ...def.classes].map(traitTag)),
      el('span', 'brings-name', broughtName(option)),
    ),
    picker === null
      ? null
      : el(
          'span',
          `taken-mark${byYou ? ' yours' : ''}`,
          el('span', 'wax', byYou ? icon('person') : picker.initials),
          el('span', 'taken-by', icon(flow.lobby?.seats[picker.seat]?.kind === 'bot' ? 'bot' : 'person'), byYou ? 'Yours' : takenBy),
        ),
  );
  view.setAttribute('aria-label', `${def.name} with ${broughtName(option)}${taken ? `, taken by ${takenBy}` : ''}`);
  setEnabled(view, pick !== null);
  setTip(view, () => unitTip(option.unitId, taken ? { text: `Taken by ${takenBy}.`, reason: true } : undefined, shopperOf(flow.me(), option.unitId)));
  if (pick !== null) view.addEventListener('click', pick);
  return view;
}

function broughtChip(option: CouncilOptionView, corruption: number, size: 'sm' | 'xl'): HTMLElement {
  return option.item === null ? ringChip(corruption, size, 'Nobody is made to take it.') : itemChip(option.item, size);
}

function broughtName(option: CouncilOptionView): string {
  return option.item === null ? 'The One Ring' : ITEMS[option.item].name;
}

/** A unit's portrait, which the card or seal names, so it says nothing to a screen reader. */
function image(src: string): HTMLImageElement {
  const img = el('img', 'art');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  return img;
}
