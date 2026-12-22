import { ITEMS, TRAITS, UNITS, type OwnedUnit } from '@lotr-tactics/sim';
import { endPlayers, mvpIndex, podiumOrder, podiumStep, type EndPlayer, type EndTrait, type LastBoards, type LastFight, type Mvp } from '../end.js';
import { ordinal, type PlayFlow } from '../flow.js';
import type { KeepOffer } from '../keep-game.js';
import { plural } from '../hud.js';
import { TRAIT_ICONS } from '../icons.js';
import { medal } from '../players.js';
import { portraitUrl } from '../portraits.js';
import { ownedUnitTip, traitTip } from '../tips.js';
import { el, icon, rebuild } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

export interface OverActions {
  readonly newGame: () => void;
  readonly menu: () => void;
  readonly keep: () => void;
}

export function renderOver(panel: HTMLElement, flow: PlayFlow, alone: boolean, boards: LastBoards, last: LastFight, keep: KeepOffer | null, actions: OverActions): void {
  const s = flow.state!;
  const placement = s.me.placement!;
  const finished = s.step.kind === 'over';
  const players = endPlayers(s.players, boards);
  const seats = flow.lobby?.seats;
  const round = finished ? `${s.stage}-${s.round}` : last.out === null ? null : `${last.out.stage}-${last.out.round}`;
  const beaten = placement === 1 ? null : last.beatenBy(flow.you);
  const key = JSON.stringify(['over', placement, finished, round, beaten, alone, keep, seats, players.map((p) => [p.seat, p.placement, p.hp, p.level, p.units])]);
  rebuild(panel, key, () => {
    const mine = players.find((p) => p.seat === flow.you)!;
    const shown = mine.units.length > 0;
    panel.className = `panel over${placement === 1 ? ' won' : ''}${shown ? '' : ' single'}`;
    const who = (p: EndPlayer) => ({ name: flow.seatName(p.seat), you: p.seat === flow.you, bot: seats?.[p.seat]?.kind === 'bot' });
    const head = { placement, finished, round, beatenBy: beaten === null ? null : flow.seatName(beaten) };
    const buttons = actionsView(alone, actions);
    const kept = keepView(keep, actions.keep);
    return shown ? [standingsView(players, head, who, kept), fellowship(mine, last.mvp(), buttons)] : [standingsView(players, head, who, kept, buttons)];
  });
}

type Who = (p: EndPlayer) => { name: string; you: boolean; bot: boolean };

interface Head {
  readonly placement: number;
  readonly finished: boolean;
  readonly round: string | null;
  readonly beatenBy: string | null;
}

function standingsView(players: readonly EndPlayer[], head: Head, who: Who, kept: HTMLElement | null, buttons: HTMLElement | null = null): HTMLElement {
  const prize = medal(head.placement);
  const eyebrow = head.finished ? 'The game is over' : 'The game goes on without you';
  return el(
    'div',
    'over-standings',
    el('p', 'eyebrow', head.round === null ? eyebrow : `${eyebrow} · ${head.round}`),
    el('div', `place-big${prize === null ? '' : ` medal-${prize}`}`, prize === null ? null : icon(head.placement === 1 ? 'trophy' : 'medal'), `${ordinal(head.placement)} of ${players.length}`),
    head.placement === 1 ? el('h2', 'over-title', 'You win!') : head.beatenBy === null ? null : el('p', 'beaten-by', `Beaten by ${head.beatenBy} in the final fight`),
    el('ol', 'podium', ...podiumOrder(players.slice(0, 3)).map((p) => step(p, who(p)))),
    players.length > 3 ? el('ol', 'places', ...players.slice(3).map((p) => placeRow(p, who(p)))) : null,
    kept,
    buttons,
  );
}

function placeLabel(p: EndPlayer): HTMLElement {
  if (p.placement === null) return el('span', 'place still-in', icon('hp'), plural(p.hp, 'HP', 'HP'));
  const m = medal(p.placement);
  return el('span', `place${m === null ? '' : ` medal-${m}`}`, m === null ? null : icon(p.placement === 1 ? 'trophy' : 'medal'), ordinal(p.placement));
}

function nameLine(who: ReturnType<Who>): HTMLElement {
  return el('span', 'who', el('span', 'name', who.name), who.you ? el('span', 'you-tag', 'You') : who.bot ? el('span', 'bot-tag', 'bot') : null);
}

function face(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  const lead = p.units[0];
  if (lead === undefined) return el('span', 'face empty', icon(who.bot ? 'bot' : 'person'));
  const url = portraitUrl(lead.unitId);
  return el('span', 'face', url === null ? icon(TRAIT_ICONS[UNITS[lead.unitId].origin], 'emblem') : image(url));
}

function traitText(traits: readonly EndTrait[], count: number): HTMLElement {
  const parts = traits.slice(0, count).flatMap((t, i) => [i > 0 ? ' · ' : null, el('span', 'trait-count', `${TRAITS[t.trait].name} ${t.count}`)]);
  return el('span', 'traits', ...parts);
}

function step(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  return el('li', `step ${podiumStep(p.placement)}${who.you ? ' you' : ''}`, face(p, who), el('div', 'plinth', placeLabel(p), nameLine(who), traitText(p.traits, 2)));
}

function placeRow(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  return el('li', who.you ? 'you' : '', placeLabel(p), face(p, who), nameLine(who), traitText(p.traits, 1));
}

function fellowship(mine: EndPlayer, mvp: Mvp | null, buttons: HTMLElement): HTMLElement {
  const star = mvpIndex(mine.units, mvp);
  return el(
    'div',
    'over-fellowship',
    el('div', 'fellowship-head', el('h2', '', 'Your Fellowship'), el('span', 'level', `Level ${mine.level}`)),
    el('ul', `units${mine.units.length > 8 ? ' many' : ''}`, ...mine.units.map((unit, i) => unitCard(unit, i === star))),
    mvp === null ? null : mvpBar(mvp),
    mine.traits.length > 0 ? el('ul', 'over-traits', ...mine.traits.map(traitPill)) : null,
    buttons,
  );
}

const STARS = ['', '★', '★★', '★★★'];

function unitCard(unit: OwnedUnit, mvp: boolean): HTMLElement {
  const def = UNITS[unit.unitId];
  const url = portraitUrl(unit.unitId);
  const items = unit.items.map((id) => ITEMS[id].name).join(' · ');
  const card = el(
    'li',
    `over-unit cost-${def.cost}${mvp ? ' mvp' : ''}`,
    el('span', 'face-art', url === null ? icon(TRAIT_ICONS[def.origin], 'emblem') : image(url, 'art')),
    el('span', 'cost-bar'),
    el('span', 'cost-gem', el('span', '', String(def.cost))),
    el('span', 'info', el('span', 'name-line', el('span', 'name', def.name), el('span', `stars star-${unit.star}`, STARS[unit.star])), el('span', 'items', items)),
    mvp ? el('span', 'mvp-tag', 'MVP') : null,
  );
  card.setAttribute('aria-label', `${def.name}, ${unit.star} star${items === '' ? '' : `, with ${items}`}${mvp ? ', MVP' : ''}`);
  setTip(card, () => ownedUnitTip(unit));
  return card;
}

function mvpBar(mvp: Mvp): HTMLElement {
  const fill = el('i');
  fill.style.width = `${mvp.share}%`;
  return el('p', 'mvp-bar', el('span', 'mvp-name', UNITS[mvp.unitId].name), el('span', '', `dealt ${mvp.share}% of your board's damage`), el('span', 'share', fill));
}

function traitPill(t: EndTrait): HTMLElement {
  const pips = el('span', 'pips', ...Array.from({ length: t.levels }, (_, i) => el('i', i <= t.level ? 'on' : '')));
  const pill = el('li', `metal-${t.metal}`, el('b', '', String(t.count)), TRAITS[t.trait].name, pips);
  setTip(pill, () => traitTip(t.trait, { count: t.count, level: t.level }));
  return pill;
}

function keepView(offer: KeepOffer | null, keep: () => void): HTMLElement | null {
  if (offer === null) return null;
  if (offer.state === 'kept' || offer.state === 'refused') return el('p', 'keep-game', offer.state === 'kept' ? icon('account') : null, offer.label);
  const button = el('button', 'btn btn-secondary keep-game', icon('account'), offer.label);
  button.disabled = offer.state === 'asking';
  button.addEventListener('click', keep);
  return button;
}

function actionsView(alone: boolean, actions: OverActions): HTMLElement {
  const again = alone ? el('button', 'btn btn-primary', 'New game') : null;
  const back = el('button', alone ? 'btn btn-secondary' : 'btn btn-primary', 'Back to menu');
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
