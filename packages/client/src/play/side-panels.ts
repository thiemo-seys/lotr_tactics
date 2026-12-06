// The play page's side panels (docs/game-spec.md section 12): the trait tracker on the left, from
// the sim's count of the board on screen, the person's or another player's they are looking at, or
// the person's side while their fight plays, and the players list on the right with the person's
// Gifts under it, as they were in planning while the fight plays (PlayFlow.shownView). A player's
// row shows their board when clicked. In the compact layout (docs/game-spec.md section 12, Phones and
// tablets) a trait is its icon and its count, a player their medallion and HP, and the
// person's Gifts open from a button at the end of the bottom strip.

import { GIFTS, TRAITS, type GiftId, type GiftRecord, type OwnedUnit, type Place, type PlayerView } from '@lotr-tactics/sim';
import { fellowshipChange, lastingTotal, totalText, type AmpChange } from '../gifts.js';
import { ordinal, type PlayFlow, type TrackedTeam } from '../flow.js';
import { plural } from '../hud.js';
import { GIFT_TIER_ICONS, TRAIT_ICONS } from '../icons.js';
import { playerRows, type PlayerRow } from '../players.js';
import { giftTip, textTip, traitTip } from '../tips.js';
import { TRAIT_COLOURS, crestNeeds, fedNote, fedUnit, forgeEmbers, forgeProgress, huntNote, pitsNote, traitRows, traitUnits, type TraitRow } from '../traits.js';
import { traitBadge } from '../ui/chips.js';
import { el, icon, rebuild } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

/**
 * Whose board the trait tracker shows, besides its units: `owner` names the player when it isn't the
 * person's own; `heat` and `pits` are that player's forge of Erebor's heat and breeding pits stacks,
 * which the Dwarf and Isengard rows show; `ring` is where the One Ring is on the person's own board,
 * for whom its Sages would feed; and on another player's board in planning, `hunt` gives the person's
 * unit their Nazgûl would hunt, for the Nazgûl trait's tooltip.
 */
export interface TrackerOwner {
  readonly owner?: string | null;
  readonly heat?: number | null;
  readonly pits?: number | null;
  readonly ring?: { readonly bearer: number | null; readonly corruption: number } | null;
  readonly hunt?: (() => OwnedUnit | null) | null;
}

/** What the trait tracker last showed: a new team comes with each state from the game, and each fight. */
let tracked: { team: TrackedTeam | null; owner: string | null; heat: number | null; pits: number | null; ring: TrackerOwner['ring']; hunt: (() => OwnedUnit | null) | null } = {
  team: null,
  owner: null,
  heat: null,
  pits: null,
  ring: null,
  hunt: null,
};

/** The trait tracker: every trait on a board, or the person's side in a fight, active ones first. */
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
  // A crest's +1 shows beside the count, as a pip in its tier's colour.
  const pip = row.crest === null ? null : el('span', `crest-pip tier-${row.crest.tier}`, icon('brooch'), '+1');
  // How many count and the next breakpoint, or how many alone once the top one is reached; a crest
  // with no unit of its trait says what it needs instead.
  const count = row.waiting
    ? el('span', 'trait-count', pip)
    : el('span', 'trait-count', pip, el('b', '', String(row.count)), row.next === null ? null : el('span', 'trait-next', `/${row.next}`));
  const top = row.level !== null && row.next === null;
  // The forge's heat, on the Dwarf row, set apart from the count.
  const forge = forgeProgress(row.trait, heat);
  // The breeding pits' stacks, on the Isengard row, set apart from the count as a White Hand's banner.
  const stacks = row.trait === 'isengard' && pits !== null ? pits : null;
  const item = el(
    'div',
    `trait-row ${row.level === null ? 'inactive' : 'active'}${top ? ' top' : ''}${row.waiting ? ' waiting' : ''}`,
    traitBadge(row.trait, row.level !== null),
    el('span', 'trait-text', el('span', 'trait-name', row.name), row.waiting ? el('span', 'trait-needs', crestNeeds(row.trait)) : null),
    count,
    forge === null || heat === null
      ? null
      : el('span', 'trait-heat', icon('forge'), el('span', 'heat-text', forge), el('span', 'heat-embers', ...forgeEmbers(heat).map((lit) => el('i', lit ? 'lit' : '')))),
    stacks === null ? null : el('span', 'trait-heat trait-pits', icon('isengard'), el('b', '', String(stacks))),
  );
  item.style.setProperty('--trait', TRAIT_COLOURS[row.trait]);
  item.tabIndex = 0;
  const crest = row.crest === null ? '' : `, ${row.waiting ? 'a crest waiting for one' : 'one of them a crest'}`;
  const next = row.next === null || row.waiting ? '' : `, next at ${row.next}`;
  item.setAttribute(
    'aria-label',
    `${row.name}: ${row.count}${crest}${row.level === null ? ', not active' : `, active at ${row.breakpoints[row.level]}`}${next}${forge === null ? '' : `, forge heat ${forge}`}${stacks === null ? '' : `, breeding pits ${stacks} ${stacks === 1 ? 'stack' : 'stacks'}`}`,
  );
  // The rows are rebuilt only when the counts change, so the trait's units are read from the board
  // and bench on screen when hovered: buying or benching a unit changes them without changing a row.
  setTip(item, () => traitTip(row.trait, row, owner, tracked.team === null ? undefined : traitUnits(row.trait, tracked.team), notesOf(row, owner, stacks)));
  return item;
}

/**
 * What a trait does on the board on screen now, for its tooltip: the breeding pits' stacks on the
 * Isengard row; with the Sage trait active, whom its Sages would feed; and on another player's board,
 * with their Nazgûl active, whom of the person's they would hunt.
 */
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

/** A unit being dragged in planning, and where the drop would put it, which The Fellowship's chip shows the amp after. */
export type DragMove = { readonly from: Place; readonly to: Place } | null;

/**
 * The players list, in standings order, with the person's Gifts under it. Clicking a player shows
 * their board. `move` is a unit's drop the person is dragging towards, for The Fellowship's chip.
 */
export function renderPlayers(panel: HTMLElement, flow: PlayFlow, move: DragMove = null): void {
  // As it was in planning while the person's fight plays, so it doesn't give the outcome away.
  const s = flow.shownView();
  // Which boards can be looked at, and whose is on screen.
  const viewing = `${flow.canViewBoards}-${flow.viewed()?.seat ?? flow.you}`;
  const moveKey = JSON.stringify(move);
  if (listed.state === s && listed.lobby === flow.lobby && listed.viewing === viewing && listed.move === moveKey) return;
  listed = { state: s, lobby: flow.lobby, viewing, move: moveKey };
  const rows = playerRows(s.players, flow.lobby?.seats, flow.you, s.ring, (seat) => flow.seatName(seat));
  const shown = flow.viewed()?.seat ?? flow.you;
  // Rebuilding the rows would lose the keyboard's place in the list, so it is given back after.
  const focused = panel.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.seat : undefined;
  const amp = s.me.gifts.includes('fellowship') ? fellowshipChange(s.me, move) : null;
  rebuild(panel, JSON.stringify([rows, s.ring.corruption, s.me.gifts, s.me.giftRecords, amp, viewing]), () => [
    el(
      'div',
      'player-list',
      ...rows.map((row) => {
        const view = flow.canViewBoard(row.seat) ? { shown: row.seat === shown, open: () => flow.viewBoard(row.seat) } : null;
        return playerRow(row, s.ring.corruption, view);
      }),
    ),
    ...yourGifts(s.me, amp),
  ]);
  if (focused !== undefined) panel.querySelector<HTMLElement>(`.player-row[data-seat="${focused}"]`)?.focus();
}

/** The icon before a medallion's HP: a person on the person's own, an eye on the board on screen, else none. */
function medalMark(you: boolean, shown: boolean): SVGSVGElement | null {
  return you ? icon('person') : shown ? icon('viewer') : null;
}

/** A row's board: whether it is the one on screen, and how to show it. */
interface RowBoard {
  readonly shown: boolean;
  readonly open: () => void;
}

function playerRow(row: PlayerRow, corruption: number, board: RowBoard | null): HTMLElement {
  // The winner has a place too, but isn't out.
  const out = row.placement !== null && row.placement > 1;
  const badges = el(
    'span',
    'badges',
    row.ringHolder ? el('span', 'badge ring', icon('one-ring')) : null,
    row.streak === null || row.streak.length < 2 ? null : el('span', `badge streak ${row.streak.kind}`, icon(row.streak.kind === 'win' ? 'streak-win' : 'streak-loss'), String(row.streak.length)),
    row.away ? el('span', 'badge away', icon('away')) : null,
    board?.shown === true && !row.you ? el('span', 'badge viewing', icon('viewer')) : null,
  );
  // A medallion with the player's crest, ringed by their HP, beside a plate with their name and HP.
  const crest = el('span', 'crest', icon(row.crest === null ? 'board' : TRAIT_ICONS[row.crest.origin]));
  if (row.crest !== null) crest.style.setProperty('--crest', row.crest.colour);
  const status =
    row.placement !== null
      ? el('span', 'status', out ? icon('knockout') : icon('trophy'), el('span', 'place', row.placement === 1 ? 'Winner' : `Out · ${ordinal(row.placement)}`))
      : el('span', 'status', el('span', 'hp-num', String(Math.max(0, row.hp))), el('span', 'hp-bar', el('i', '', '')));
  const item = el(
    'div',
    `player-row hp-${row.hpBand}${row.you ? ' you' : ''}${out ? ' out' : ''}${row.placement === 1 ? ' winner' : ''}${row.ringHolder ? ' ring-holder' : ''}${board === null ? '' : ' viewable'}${board?.shown === true ? ' shown' : ''}`,
    el('span', 'plate', el('span', 'plate-top', el('span', 'pname', row.name), badges), status),
    el('span', 'medal', crest),
    el('span', 'who', icon(row.bot ? 'bot' : 'person')),
    el('span', 'lvl', String(row.level)),
    // The compact layout's HP under the medallion, marked as the person's own or as the board on
    // screen by an icon as well as its colour (viewer-spec.md section 2, Never colour alone).
    row.placement === null ? el('span', 'medal-hp', medalMark(row.you, board?.shown === true), String(Math.max(0, row.hp))) : null,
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
      ...(row.crest === null ? [] : [`Leans on ${TRAITS[row.crest.origin].name}.`]),
      ...(row.away ? ['Away: a bot plays for them until they are back.'] : []),
      ...(row.streak === null ? [] : [`${plural(row.streak.length, row.streak.kind === 'win' ? 'win' : 'loss', row.streak.kind === 'win' ? 'wins' : 'losses')} in a row.`]),
      ...(row.ringHolder ? [`Holds the One Ring, at Corruption ${corruption}.`] : []),
      ...(row.gifts.length > 0 ? [`Gifts: ${row.gifts.map((g) => GIFTS[g].name).join(', ')}.`] : []),
    ),
  );
  return item;
}

/** Whether the compact layout's list of the person's Gifts is open. */
let giftsOpen = false;

/**
 * Opens or closes the compact layout's list of the person's Gifts, from its button at the end of the
 * bottom strip; whether it is open now.
 */
export function toggleGifts(): boolean {
  giftsOpen = !giftsOpen;
  document.querySelector('#players .gifts-pop')?.classList.toggle('open', giftsOpen);
  return giftsOpen;
}

/** The total each lasting Gift's chip last showed, so one that grows swells (docs/game-spec.md section 12, What a lasting Gift has given). */
const shownTotals = new Map<GiftId, number>();

/**
 * The person's Gifts, each with its tier's icon and what it does when hovered, with what it drew if
 * it drew at random. A lasting Gift's chip ends with what it has given so far, swelling as it grows,
 * and The Fellowship's with its amp now, and what a unit's drop would make it. In the compact layout
 * they open from a button at the end of the bottom strip (`toggleGifts`).
 */
function yourGifts(p: PlayerView, amp: AmpChange | null): HTMLElement[] {
  if (p.gifts.length === 0) return [];
  const list = el(
    'div',
    `gifts-pop${giftsOpen ? ' open' : ''}`,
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

/** What a Gift's chip ends with: a lasting Gift's total so far, or The Fellowship's amp; nothing for the rest. */
function giftValue(id: GiftId, record: GiftRecord | undefined, amp: AmpChange | null): HTMLElement | null {
  if (id === 'fellowship' && amp !== null) {
    const now = `+${amp.now}%`;
    if (amp.after === null) return el('span', 'gift-value', now);
    // Where the row is narrow, what it would become goes under what it is.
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
