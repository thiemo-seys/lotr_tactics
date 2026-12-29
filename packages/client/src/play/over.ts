import type { GameRating, PastGame, PastSeat } from '@lotr-tactics/server';
import { GIFTS, UNITS, type OwnedUnit } from '@lotr-tactics/sim';
import { endPlayers, mvpIndex, podiumOrder, podiumStep, type EndPlayer, type EndTrait, type LastBoards, type LastFight, type Mvp } from '../end.js';
import type { PlayFlow } from '../flow.js';
import { ordinal } from '../standings.js';
import type { KeepOffer } from '../keep-game.js';
import { plural } from '../hud.js';
import { GIFT_TIER_ICONS, TRAIT_ICONS } from '../icons.js';
import { giftName, isGift, isItem, isTrait, isUnit, itemName, traitName, unitCost, unitName } from '../past-content.js';
import { outcomeLabel, pastGameWords, pastPlayer } from '../past-game.js';
import { medal } from '../players.js';
import { portraitUrl } from '../portraits.js';
import { ratingWords } from '../rating-words.js';
import { giftTip, ownedUnitTip, traitTip } from '../tips.js';
import { el, icon, rebuild } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

export interface OverActions {
  readonly newGame: () => void;
  readonly menu: () => void;
  readonly keep: () => void;
}

export function renderOver(panel: HTMLElement, flow: PlayFlow, alone: boolean, boards: LastBoards, last: LastFight, keep: KeepOffer | null, rating: GameRating | null, actions: OverActions): void {
  const s = flow.state!;
  const placement = s.me.placement!;
  const finished = s.step.kind === 'over';
  const players = endPlayers(s.players, boards);
  const seats = flow.lobby?.seats;
  const round = finished ? `${s.stage}-${s.round}` : last.out === null ? null : `${last.out.stage}-${last.out.round}`;
  const beaten = placement === 1 ? null : last.beatenBy(flow.you);
  const key = JSON.stringify(['over', placement, finished, round, beaten, alone, keep, rating, seats, players.map((p) => [p.seat, p.placement, p.hp, p.level, p.units])]);
  rebuild(panel, key, () => {
    const mine = players.find((p) => p.seat === flow.you)!;
    const shown = mine.units.length > 0;
    panel.className = `panel over${placement === 1 ? ' won' : ''}${shown ? '' : ' single'}`;
    const who = (p: EndPlayer) => ({ name: flow.seatName(p.seat), you: p.seat === flow.you, bot: seats?.[p.seat]?.kind === 'bot' });
    const eyebrow = finished ? 'The game is over' : 'The game goes on without you';
    const beatenBy = beaten === null ? null : `Beaten by ${flow.seatName(beaten)} in the final fight`;
    const head = { placement, title: `${ordinal(placement)} of ${players.length}`, eyebrow: round === null ? eyebrow : `${eyebrow} · ${round}`, line: beatenBy };
    const buttons = actionsView(alone, actions);
    const kept = el('div', 'after-game', rating === null ? null : el('p', 'game-rating', ratingWords(rating)), keepView(keep, actions.keep));
    return shown ? [standingsView(players, head, who, kept), fellowship(mine, last.mvp(), buttons)] : [standingsView(players, head, who, kept, buttons)];
  });
}

export function renderPastGame(panel: HTMLElement, game: PastGame, back: () => void): void {
  const mine = game.seats.find((seat) => seat.you)!;
  const seats = new Map(game.seats.map((seat) => [seat.seat, seat]));
  const who = (p: EndPlayer) => {
    const seat = seats.get(p.seat)!;
    return { name: seat.name, you: seat.you, bot: seat.kind === 'bot', ...(seat.place === null ? { without: outcomeLabel(seat) } : {}) };
  };
  const title = mine.place === null ? outcomeLabel(mine) : `${ordinal(mine.place)} of ${game.seats.length}`;
  const head = { placement: mine.place, title, eyebrow: pastGameWords(game), line: null };
  const button = el('button', 'btn btn-primary', 'Back');
  button.addEventListener('click', back);
  panel.replaceChildren(standingsView(game.seats.map(pastPlayer), head, who, null), fellowship(pastPlayer(mine), null, el('div', 'actions', button), pastGifts(mine)));
}

type Who = (p: EndPlayer) => { name: string; you: boolean; bot: boolean; without?: string };

interface Head {
  readonly placement: number | null;
  readonly title: string;
  readonly eyebrow: string;
  readonly line: string | null;
}

function standingsView(players: readonly EndPlayer[], head: Head, who: Who, kept: HTMLElement | null, buttons: HTMLElement | null = null): HTMLElement {
  const prize = head.placement === null ? null : medal(head.placement);
  return el(
    'div',
    'over-standings',
    el('p', 'eyebrow', head.eyebrow),
    el('div', `place-big${prize === null ? '' : ` medal-${prize}`}`, prize === null ? null : icon(head.placement === 1 ? 'trophy' : 'medal'), head.title),
    head.placement === 1 ? el('h2', 'over-title', 'You win!') : head.line === null ? null : el('p', 'beaten-by', head.line),
    el('ol', 'podium', ...podiumOrder(players.slice(0, 3)).map((p) => step(p, who(p)))),
    players.length > 3 ? el('ol', 'places', ...players.slice(3).map((p) => placeRow(p, who(p)))) : null,
    kept,
    buttons,
  );
}

function placeLabel(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  if (who.without !== undefined) return el('span', 'place still-in', who.without);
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
  const url = isUnit(lead.unitId) ? portraitUrl(lead.unitId) : null;
  return el('span', 'face', url === null ? emblem(lead.unitId) : image(url));
}

function traitText(traits: readonly EndTrait[], count: number): HTMLElement {
  const parts = traits.slice(0, count).flatMap((t, i) => [i > 0 ? ' · ' : null, el('span', 'trait-count', `${traitName(t.trait)} ${t.count}`)]);
  return el('span', 'traits', ...parts);
}

function step(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  return el('li', `step ${podiumStep(p.placement)}${who.you ? ' you' : ''}`, face(p, who), el('div', 'plinth', placeLabel(p, who), nameLine(who), traitText(p.traits, 2)));
}

function placeRow(p: EndPlayer, who: ReturnType<Who>): HTMLElement {
  return el('li', who.you ? 'you' : '', placeLabel(p, who), face(p, who), nameLine(who), traitText(p.traits, 1));
}

function fellowship(mine: EndPlayer, mvp: Mvp | null, buttons: HTMLElement, gifts: HTMLElement | null = null): HTMLElement {
  const star = mvpIndex(mine.units, mvp);
  return el(
    'div',
    'over-fellowship',
    el('div', 'fellowship-head', el('h2', '', 'Your Fellowship'), el('span', 'level', `Level ${mine.level}`)),
    el('ul', `units${mine.units.length > 8 ? ' many' : ''}`, ...mine.units.map((unit, i) => unitCard(unit, i === star))),
    mvp === null ? null : mvpBar(mvp),
    mine.traits.length > 0 ? el('ul', 'over-traits', ...mine.traits.map(traitPill)) : null,
    gifts,
    buttons,
  );
}

const STARS = ['', '★', '★★', '★★★'];

function unitCard(unit: OwnedUnit, mvp: boolean): HTMLElement {
  const known = isUnit(unit.unitId);
  const name = unitName(unit.unitId);
  const url = known ? portraitUrl(unit.unitId) : null;
  const items = unit.items.map(itemName).join(' · ');
  const card = el(
    'li',
    `over-unit cost-${unitCost(unit.unitId)}${mvp ? ' mvp' : ''}`,
    el('span', 'face-art', url === null ? emblem(unit.unitId) : image(url, 'art')),
    el('span', 'cost-bar'),
    known ? el('span', 'cost-gem', el('span', '', String(unitCost(unit.unitId)))) : null,
    el('span', 'info', el('span', 'name-line', el('span', 'name', name), el('span', `stars star-${unit.star}`, STARS[unit.star])), el('span', 'items', items)),
    mvp ? el('span', 'mvp-tag', 'MVP') : null,
  );
  card.setAttribute('aria-label', `${name}, ${unit.star} star${items === '' ? '' : `, with ${items}`}${mvp ? ', MVP' : ''}`);
  if (known) setTip(card, () => ownedUnitTip({ ...unit, items: unit.items.filter(isItem) }));
  return card;
}

function mvpBar(mvp: Mvp): HTMLElement {
  const fill = el('i');
  fill.style.width = `${mvp.share}%`;
  return el('p', 'mvp-bar', el('span', 'mvp-name', UNITS[mvp.unitId].name), el('span', '', `dealt ${mvp.share}% of your board's damage`), el('span', 'share', fill));
}

function traitPill(t: EndTrait): HTMLElement {
  const pips = el('span', 'pips', ...Array.from({ length: t.levels }, (_, i) => el('i', i <= t.level ? 'on' : '')));
  const pill = el('li', `metal-${t.metal}`, el('b', '', String(t.count)), traitName(t.trait), pips);
  if (isTrait(t.trait)) setTip(pill, () => traitTip(t.trait, { count: t.count, level: t.level }));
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

function emblem(unitId: string): SVGSVGElement {
  return isUnit(unitId) ? icon(TRAIT_ICONS[UNITS[unitId].origin], 'emblem') : icon('person', 'emblem');
}

function pastGifts({ gifts }: PastSeat): HTMLElement | null {
  if (gifts.length === 0) return null;
  const chips = gifts.map((id) => {
    if (!isGift(id)) return el('div', 'gift-chip', icon('brooch'), el('span', 'gift-chip-name', giftName(id)));
    const { tier } = GIFTS[id];
    const chip = el('div', `gift-chip tier-${tier}`, icon(GIFT_TIER_ICONS[tier]), el('span', 'gift-chip-name', giftName(id)));
    chip.tabIndex = 0;
    setTip(chip, giftTip(id));
    return chip;
  });
  return el('div', 'over-gifts', ...chips);
}

export function image(src: string, className = ''): HTMLImageElement {
  const img = el('img', className);
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  return img;
}
