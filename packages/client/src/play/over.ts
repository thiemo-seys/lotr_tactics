// The end of the game on the play page (docs/game-spec.md section 12, End): on the left the
// person's place and the standings, the top three on a podium; on the right their Fellowship, the
// board they ended the game with, and the buttons. What it shows is worked out in end.ts.

import { TRAITS, UNITS, type OwnedUnit } from '@lotr-tactics/sim';
import { endPlayers, podiumOrder, podiumStep, type EndPlayer, type EndTrait, type LastBoards } from '../end.js';
import { ordinal, type PlayFlow } from '../flow.js';
import { plural } from '../hud.js';
import { TRAIT_ICONS } from '../icons.js';
import { medal } from '../players.js';
import { portraitUrl } from '../portraits.js';
import { ownedUnitTip } from '../tips.js';
import { itemChip, traitBadge } from '../ui/chips.js';
import { el, icon, rebuild, starBadge } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

export interface OverActions {
  readonly newGame: () => void;
  readonly menu: () => void;
}

/** The end of the game; `alone` offers a new game against bots, for a person who had only bots to play. */
export function renderOver(panel: HTMLElement, flow: PlayFlow, alone: boolean, boards: LastBoards, actions: OverActions): void {
  const s = flow.state!;
  const placement = s.me.placement!;
  const finished = s.step.kind === 'over';
  const players = endPlayers(s.players, boards);
  const seats = flow.lobby?.seats;
  const key = JSON.stringify(['over', placement, finished, alone, seats, players.map((p) => [p.seat, p.placement, p.hp, p.level, p.units])]);
  rebuild(panel, key, () => {
    const mine = players.find((p) => p.seat === flow.you)!;
    const shown = mine.units.length > 0;
    panel.className = `panel over${placement === 1 ? ' won' : ''}${shown ? '' : ' single'}`;
    const who = (p: EndPlayer) => ({ name: flow.seatName(p.seat), you: p.seat === flow.you, bot: seats?.[p.seat]?.kind === 'bot' });
    return [standingsView(players, placement, finished, who), shown ? fellowship(mine, actionsView(alone, actions)) : actionsView(alone, actions)];
  });
}

type Who = (p: EndPlayer) => { name: string; you: boolean; bot: boolean };

/** The left half: the person's place, the podium and the places below it. */
function standingsView(players: readonly EndPlayer[], placement: number, finished: boolean, who: Who): HTMLElement {
  const prize = medal(placement);
  return el(
    'div',
    'over-standings',
    el('p', 'eyebrow', finished ? 'The game is over' : 'The game goes on without you'),
    el(
      'div',
      `place-big${prize === null ? '' : ` medal-${prize}`}`,
      prize === null ? null : icon(placement === 1 ? 'trophy' : 'medal'),
      el('span', '', ordinal(placement)),
      el('span', 'of', `of ${players.length}`),
    ),
    // The big place says it all, apart from a win.
    placement === 1 ? el('h2', 'over-title', 'You win!') : null,
    el('ol', 'podium', ...podiumOrder(players.slice(0, 3)).map((p) => step(p, who(p)))),
    players.length > 3 ? el('ol', 'places', ...players.slice(3).map((p) => placeRow(p, who(p)))) : null,
  );
}

/** A player's place, or their HP while they are still in. */
function placeLabel(p: EndPlayer): HTMLElement {
  if (p.placement === null) return el('span', 'place still-in', icon('hp'), plural(p.hp, 'HP', 'HP'));
  const m = medal(p.placement);
  return el('span', `place${m === null ? '' : ` medal-${m}`}`, m === null ? null : icon(p.placement === 1 ? 'trophy' : 'medal'), ordinal(p.placement));
}

function nameLine(who: ReturnType<Who>): HTMLElement {
  return el('span', 'who', icon(who.bot ? 'bot' : 'person'), el('span', 'name', who.name), who.you ? el('span', 'you-tag', 'You') : null);
}

/** A player's strongest unit, as their face on the podium and in the places below it. */
function face(p: EndPlayer): HTMLElement {
  const lead = p.units[0];
  if (lead === undefined) return el('span', 'face empty');
  const url = portraitUrl(lead.unitId);
  return el('span', 'face', url === null ? icon(TRAIT_ICONS[UNITS[lead.unitId].origin], 'emblem') : image(url));
}

const traitText = (traits: readonly EndTrait[], count: number) => traits.slice(0, count).map((t) => `${TRAITS[t.trait].name} ${t.count}`).join(' · ');

/** One of the top three on their step of the podium: a medal step for a place, a plain one for a player still in. */
function step(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  return el(
    'li',
    `step ${podiumStep(p.placement)}${who.you ? ' you' : ''}`,
    face(p),
    el('div', 'plinth', placeLabel(p), nameLine(who), el('span', 'traits', traitText(p.traits, 2)), el('span', 'level', `Level ${p.level}`)),
  );
}

/** 4th place and below: one line each. */
function placeRow(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  return el('li', who.you ? 'you' : '', placeLabel(p), face(p), nameLine(who), el('span', 'traits', traitText(p.traits, 1)));
}

/** The right half: the person's last board, its traits, and the buttons. */
function fellowship(mine: EndPlayer, buttons: HTMLElement): HTMLElement {
  return el(
    'div',
    'over-fellowship',
    el('div', 'fellowship-head', el('h2', '', 'Your Fellowship'), el('span', 'level', `Level ${mine.level}`)),
    el('ul', 'units', ...mine.units.map(unitCard)),
    mine.traits.length > 0 ? el('ul', 'over-traits', ...mine.traits.map((t) => el('li', '', traitBadge(t.trait, true), el('b', '', String(t.count)), TRAITS[t.trait].name))) : null,
    buttons,
  );
}

/** A unit: its portrait filling the card, its cost, star level and name, and its items. */
function unitCard(unit: OwnedUnit): HTMLElement {
  const def = UNITS[unit.unitId];
  const url = portraitUrl(unit.unitId);
  const card = el(
    'li',
    `over-unit cost-${def.cost}`,
    url === null ? icon(TRAIT_ICONS[def.origin], 'emblem') : image(url, 'art'),
    el('span', 'cost-gem', String(def.cost)),
    el('span', 'info', el('span', 'name-line', el('span', 'name', def.name), starBadge(unit.star, 'star')), unit.items.length > 0 ? el('span', 'items', ...unit.items.map((id) => itemChip(id, 'sm'))) : null),
  );
  card.setAttribute('aria-label', `${def.name}, ${unit.star} star`);
  setTip(card, () => ownedUnitTip(unit));
  return card;
}

function actionsView(alone: boolean, actions: OverActions): HTMLElement {
  const again = alone ? el('button', 'btn btn-primary', icon('pvp'), 'New game') : null;
  const back = el('button', alone ? 'btn btn-secondary' : 'btn btn-primary', icon('leave'), 'Back to menu');
  again?.addEventListener('click', actions.newGame);
  back.addEventListener('click', actions.menu);
  return el('div', 'actions', back, again);
}

function image(src: string, className = ''): HTMLImageElement {
  const img = el('img', className);
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  return img;
}
