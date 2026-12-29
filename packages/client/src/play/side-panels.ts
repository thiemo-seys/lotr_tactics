import { GIFTS, TRAITS, type GiftId, type GiftRecord, type OwnedUnit, type Place, type PlayerView } from '@lotr-tactics/sim';
import { fellowshipChange, lastingTotal, totalText, type AmpChange } from '../gifts.js';
import type { PlayFlow } from '../flow.js';
import { ordinal } from '../standings.js';
import { plural } from '../hud.js';
import { GIFT_TIER_ICONS, TRAIT_ICONS } from '../icons.js';
import { playerRows, type PlayerRow } from '../players.js';
import { giftTip, textTip, traitTip } from '../tips.js';
import { TRAIT_COLOURS, crestNeeds, fedNote, fedUnit, forgeProgress, huntNote, pitsNote, traitRows, traitUnits, type TraitRow } from '../traits.js';
import { traitBadge } from '../ui/chips.js';
import type { TrackedTeam } from '../watching.js';
import { el, icon, rebuild } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';
import '../styles/side-panels-short.css';

export interface TrackerOwner {
  readonly owner?: string | null;
  readonly heat?: number | null;
  readonly pits?: number | null;
  readonly ring?: { readonly bearer: number | null; readonly corruption: number } | null;
  readonly hunt?: (() => OwnedUnit | null) | null;
}

let tracked: { team: TrackedTeam | null; owner: string | null; heat: number | null; pits: number | null; ring: TrackerOwner['ring']; hunt: (() => OwnedUnit | null) | null } = {
  team: null,
  owner: null,
  heat: null,
  pits: null,
  ring: null,
  hunt: null,
};

export function renderTraits(panel: HTMLElement, team: TrackedTeam, { owner = null, heat = null, pits = null, ring = null, hunt = null }: TrackerOwner = {}): void {
  if (team === tracked.team && owner === tracked.owner && heat === tracked.heat && pits === tracked.pits) {
    tracked.hunt = hunt;
    tracked.ring = ring;
    return;
  }
  tracked = { team, owner, heat, pits, ring, hunt };
  const rows = traitRows(team.board, team.gifts);
  panel.setAttribute('aria-label', owner === null ? 'Traits on your board' : `Traits on ${owner}'s board`);
  rebuild(panel, JSON.stringify([rows, owner, heat, pits]), () => [
    el('h3', 'side-title', icon('board'), 'Traits', owner === null ? null : el('span', 'side-owner', icon('viewer'), el('span', '', owner))),
    ...(rows.length === 0
      ? [el('p', 'side-empty', owner === null ? 'No traits yet.' : `${owner} has no units on the board.`)]
      : rows.map((row) => traitRow(row, owner, heat, pits))),
  ]);
}

function traitRow(row: TraitRow, owner: string | null, heat: number | null, pits: number | null): HTMLElement {
  const pip = row.crest === null ? null : el('span', `crest-pip tier-${row.crest.tier}`, icon('brooch'), '+1');
  const count = row.waiting
    ? el('span', 'trait-count', pip)
    : el('span', 'trait-count', pip, el('b', '', String(row.count)), row.next === null ? null : el('span', 'trait-next', `/${row.next}`));
  const top = row.level !== null && row.next === null;
  const forge = forgeProgress(row.trait, heat);
  const stacks = row.trait === 'isengard' && pits !== null ? pits : null;
  const item = el(
    'div',
    `trait-row ${row.level === null ? 'inactive' : 'active'}${top ? ' top' : ''}${row.waiting ? ' waiting' : ''}`,
    traitBadge(row.trait, row.level !== null),
    el('span', 'trait-text', el('span', 'trait-name', row.name), row.waiting ? el('span', 'trait-needs', crestNeeds(row.trait)) : null),
    count,
    forge === null || heat === null ? null : el('span', 'trait-heat', icon('forge'), el('span', 'heat-text', forge)),
    stacks === null ? null : el('span', 'trait-heat trait-pits', icon('isengard'), el('b', '', String(stacks))),
  );
  item.style.setProperty('--trait', TRAIT_COLOURS[row.trait]);
  item.dataset.trait = row.trait;
  item.tabIndex = 0;
  const crest = row.crest === null ? '' : `, ${row.waiting ? 'a crest waiting for one' : 'one of them a crest'}`;
  const next = row.next === null || row.waiting ? '' : `, next at ${row.next}`;
  item.setAttribute(
    'aria-label',
    `${row.name}: ${row.count}${crest}${row.level === null ? ', not active' : `, active at ${row.breakpoints[row.level]}`}${next}${forge === null ? '' : `, forge heat ${forge}`}${stacks === null ? '' : `, breeding pits ${stacks} ${stacks === 1 ? 'stack' : 'stacks'}`}`,
  );
  setTip(item, () => traitTip(row.trait, row, owner, tracked.team === null ? undefined : traitUnits(row.trait, tracked.team), notesOf(row, owner, stacks)));
  return item;
}

function notesOf(row: TraitRow, owner: string | null, stacks: number | null): string[] {
  const own = owner === null;
  if (row.trait === 'isengard' && stacks !== null) {
    const note = pitsNote(stacks, row.level !== null, own);
    return note === null ? [] : [note];
  }
  if (row.trait === 'sage' && row.level !== null && tracked.team !== null) return [fedNote(fedUnit(tracked.team.board, tracked.team.gifts, tracked.pits ?? 0, own ? tracked.ring : null), own)];
  if (row.trait === 'nazgul' && row.level !== null && tracked.hunt !== null) return [huntNote(tracked.hunt())];
  return [];
}

let listed: { state: unknown; lobby: unknown; viewing: string; move: string } = { state: null, lobby: null, viewing: '', move: '' };

export type DragMove = { readonly from: Place; readonly to: Place } | null;

export function renderPlayers(panel: HTMLElement, flow: PlayFlow, move: DragMove = null): void {
  const unshown = (seat: number) => seat !== flow.you && flow.fights.isUnshown(seat);
  const s = flow.shownView();
  const shown = flow.viewed()?.seat ?? flow.you;
  const foe = flow.foe();
  const viewing = JSON.stringify([shown, foe, s.players.map((p) => [flow.canViewBoard(p.seat), unshown(p.seat)])]);
  const moveKey = JSON.stringify(move);
  if (listed.state === s && listed.lobby === flow.lobby && listed.viewing === viewing && listed.move === moveKey) return;
  listed = { state: s, lobby: flow.lobby, viewing, move: moveKey };
  const rows = playerRows(s.players, flow.lobby?.seats, flow.you, s.ring, (seat) => flow.seatName(seat), foe);
  const focused = panel.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.seat : undefined;
  const amp = s.me.gifts.includes('fellowship') ? fellowshipChange(s.me, move) : null;
  rebuild(panel, JSON.stringify([rows, s.ring.corruption, s.me.gifts, s.me.giftRecords, amp, viewing]), () => [
    el(
      'div',
      'player-list',
      ...rows.map((row) => {
        const view = flow.canViewBoard(row.seat) ? { shown: row.seat === shown, open: () => flow.viewBoard(row.seat) } : null;
        return playerRow(row, s.ring.corruption, view, unshown(row.seat));
      }),
    ),
    ...yourGifts(s.me, amp),
  ]);
  if (focused !== undefined) panel.querySelector<HTMLElement>(`.player-row[data-seat="${focused}"]`)?.focus();
}

interface RowBoard {
  readonly shown: boolean;
  readonly open: () => void;
}

function playerRow(row: PlayerRow, corruption: number, board: RowBoard | null, unshown: boolean): HTMLElement {
  const out = row.placement !== null && row.placement > 1;
  const badges = el(
    'span',
    'badges',
    row.ringHolder ? el('span', 'badge ring', icon('one-ring')) : null,
    row.streak === null || row.streak.length < 2 ? null : el('span', `badge streak ${row.streak.kind}`, icon(row.streak.kind === 'win' ? 'streak-win' : 'streak-loss'), String(row.streak.length)),
    row.away ? el('span', 'badge away', icon('away')) : null,
    board?.shown === true && !row.you ? el('span', 'badge viewing', icon('viewer')) : null,
  );
  const crest = el('span', 'crest', icon(row.crest === null ? 'board' : TRAIT_ICONS[row.crest.origin]));
  if (row.crest !== null) crest.style.setProperty('--crest', row.crest.colour);
  const status =
    row.placement !== null
      ? el('span', 'status', out ? icon('knockout') : icon('trophy'), el('span', 'place', row.placement === 1 ? 'Winner' : `Out · ${ordinal(row.placement)}`))
      : el('span', 'status', el('span', 'hp-num', String(Math.max(0, row.hp))), el('span', 'hp-bar', el('i', '', '')));
  const item = el(
    'div',
    `player-row hp-${row.hpBand}${row.you ? ' you' : ''}${out ? ' out' : ''}${row.placement === 1 ? ' winner' : ''}${row.ringHolder ? ' ring-holder' : ''}${row.foe === null ? '' : row.foe === 'ghost' ? ' foe ghost' : ' foe'}${board === null ? '' : ' viewable'}${board?.shown === true ? ' shown' : ''}`,
    el('span', 'plate', el('span', 'plate-top', el('span', 'pname', row.name), badges), status),
    el('span', 'medal', crest),
    el('span', 'who', icon(row.bot ? 'bot' : 'person')),
    el('span', 'lvl', String(row.level)),
    row.foe === null ? null : foeMark(row.foe),
  );
  item.style.setProperty('--hp-share', `${Math.round(row.hpShare * 100)}%`);
  item.tabIndex = 0;
  item.dataset.seat = String(row.seat);
  if (board !== null) {
    item.setAttribute('role', 'button');
    item.setAttribute('aria-pressed', String(board.shown));
    item.addEventListener('click', board.open);
    item.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      board.open();
    });
  }
  setTip(
    item,
    textTip(
      row.name,
      row.placement === 1 ? 'The winner.' : out ? `Out in ${ordinal(row.placement!)} place.` : `${plural(row.hp, 'HP', 'HP')} · level ${row.level}`,
      ...(unshown ? ["Their fight isn't shown, since this page played it out differently. Reloading updates the page."] : []),
      ...(row.foe === 'ghost' ? ['The fight is against a ghost of this board, so it costs its owner nothing.'] : []),
      ...(row.crest === null ? [] : [`Leans on ${TRAITS[row.crest.origin].name}.`]),
      ...(row.away ? ['Away: a bot plays for them until they are back.'] : []),
      ...(row.streak === null ? [] : [`${plural(row.streak.length, row.streak.kind === 'win' ? 'win' : 'loss', row.streak.kind === 'win' ? 'wins' : 'losses')} in a row.`]),
      ...(row.ringHolder ? [`Holds the One Ring, at Corruption ${corruption}.`] : []),
      ...(row.gifts.length > 0 ? [`Gifts: ${row.gifts.map((g) => GIFTS[g].name).join(', ')}.`] : []),
    ),
  );
  return item;
}

function foeMark(foe: 'player' | 'ghost'): HTMLElement {
  const mark = el('span', 'foe-mark', icon('pvp'));
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', foe === 'ghost' ? 'Ghost opponent' : 'Opponent');
  return mark;
}

const shownTotals = new Map<GiftId, number>();

function yourGifts(p: PlayerView, amp: AmpChange | null): HTMLElement[] {
  if (p.gifts.length === 0) return [];
  const list = el(
    'div',
    'your-gifts',
    el('h3', 'side-title', icon('brooch'), 'Your Gifts'),
    el(
      'div',
      'gift-list',
      ...p.gifts.map((id, i) => {
        const tier = GIFTS[id].tier;
        const record = p.giftRecords[i];
        const gift = el('div', `gift-chip tier-${tier}`, icon(GIFT_TIER_ICONS[tier]), el('span', 'gift-chip-name', GIFTS[id].name), giftValue(id, record, amp));
        gift.tabIndex = 0;
        setTip(gift, giftTip(id, record));
        return gift;
      }),
    ),
  );
  return [list];
}

function giftValue(id: GiftId, record: GiftRecord | undefined, amp: AmpChange | null): HTMLElement | null {
  if (id === 'fellowship' && amp !== null) {
    const now = `+${amp.now}%`;
    if (amp.after === null) return el('span', 'gift-value', now);
    return el('span', 'gift-value change', el('span', '', now, el('i', '', ' →')), el('b', amp.after > amp.now ? 'up' : 'down', `+${amp.after}%`));
  }
  const total = record === undefined ? null : lastingTotal(record);
  const amount = total?.amount ?? 0;
  const before = shownTotals.get(id);
  shownTotals.set(id, amount);
  if (total === null) return null;
  const value = el('span', `gift-value${before !== undefined && amount > before ? ' swell' : ''}`, total.kind === 'gold' ? icon('gold') : null, totalText(total));
  value.setAttribute('aria-label', total.kind === 'gold' ? `${total.amount} gold so far` : `${total.amount} XP so far`);
  return value;
}
