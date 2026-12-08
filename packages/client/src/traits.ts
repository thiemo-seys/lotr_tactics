// How traits read in the client (docs/game-spec.md section 12): what each trait does at each
// breakpoint, built from the trait data so the numbers shown are always the sim's, and the rows of
// the trait tracker, from the sim's own count of a board's traits. No Three.js or DOM, so it can be
// tested.

import {
  GIFTS,
  FORGE,
  PITS,
  ITEMS,
  TRAITS,
  UNITS,
  boardPlace,
  fedUnitOf,
  preyOf,
  teamTraitCounts,
  traitLevelsOf,
  type GiftId,
  type GiftTier,
  type ItemId,
  type OwnedUnit,
  type PlacedUnit,
  type TraitHolder,
  type Cost,
  type Star,
  type TraitId,
  type UnitId,
  type TraitLevels as TraitValues,
} from '@lotr-tactics/sim';
import { displayName } from './units.js';

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

const RIDER = TRAITS.rider.levels[0]!;

/**
 * Whose board a trait's text is about: the person's ("you", "your") or another player's, by name
 * ("Bot 3", "Bot 3's").
 */
interface Whose {
  readonly you: string;
  readonly your: string;
}

const YOURS: Whose = { you: 'you', your: 'your' };

/**
 * What a trait does, for whoever's board it is: a rule that holds at every level, if any; then, for
 * a trait with several levels, what they give in one sentence, `effect`, and each level's own
 * numbers, `value`, so the sentence isn't repeated for each (docs/game-spec.md section 12, Trait
 * tracker); for a trait with one level, `level`, the whole of what it gives.
 */
type Rule = string | ((whose: Whose) => string);
type TraitText<V> =
  | { readonly rule?: Rule; readonly effect: Rule; readonly value: (values: V) => string }
  | { readonly rule?: Rule; readonly level: (values: V, whose: Whose) => string };

const GUARDIAN = TRAITS.guardian.levels[0]!;
const ARCHER = TRAITS.archer.levels[0]!;
const ELF_DODGE_AT = TRAITS.elf.breakpoints[TRAITS.elf.levels.findIndex((v) => v.dodgePct > 0)];

const RULES: { readonly [K in TraitId]: TraitText<TraitValues[K]> } = {
  hobbit: {
    rule: "Stout hearts: a shrugged stun, silence, taunt, knockback or throw doesn't take hold, so a shrugged stun interrupts nothing; the rest of the ability still lands.",
    effect: 'Hobbits gain Health, and each shrugs off the first few control effects an enemy puts on it.',
    value: (v) => `+${v.health} Health, ${v.shrugs} ${v.shrugs === 1 ? 'control effect' : 'control effects'}`,
  },
  elf: {
    effect: `Elves gain Attack Speed${ELF_DODGE_AT === undefined ? '' : `, and Dodge from ${ELF_DODGE_AT}`}.`,
    value: (v) => `+${v.attackSpeedPct}% Attack Speed${v.dodgePct > 0 ? `, ${v.dodgePct}% Dodge` : ''}`,
  },
  dwarf: {
    rule: (w) => `The forge of Erebor: every ${FORGE.heatPerComponent} heat makes ${w.you} a random item component. Heat is kept for the rest of the game.`,
    effect: (w) => `Dwarves gain Armor, and the forge gains heat each round ${w.your} fight starts.`,
    value: (v) => `+${v.armor} Armor, ${v.forgeHeat} heat`,
  },
  gondor: { effect: 'All front-row allies gain Armor and Magic Resist.', value: (v) => `+${v.armor} Armor, +${v.magicResist} Magic Resist` },
  rohan: {
    rule: "The tide of battle: summons falling don't count.",
    effect: 'Each time a unit falls, an ally or an enemy, Rohan units gain Attack Speed for the rest of the fight, stacking.',
    value: (v) => `+${v.attackSpeedPctPerDeath}%`,
  },
  istari: {
    rule: 'Growing power: an interrupted cast gives nothing.',
    level: (v) => `Each time an Istari's ability goes off, every Istari gains +${v.abilityPowerPerCast} Ability Power for the rest of the fight, stacking.`,
  },
  isengard: {
    rule: (w) => `The breeding pits: while the trait is active, each stack gives Isengard units +${PITS.ampPctPerStack}% damage and +${PITS.healthPerStack} Health. ${capital(w.your)} stacks are kept for the rest of the game.`,
    effect: (w) => `The pits gain stacks each round ${w.your} fight starts with the trait active.`,
    value: (v) => `${v.pitsStacks} ${v.pitsStacks === 1 ? 'stack' : 'stacks'}`,
  },
  mordor: { rule: 'Grunts get stronger each stage.', effect: 'Orc grunts spawn at combat start.', value: (v) => `${v.grunts} ${v.grunts === 1 ? 'grunt' : 'grunts'}` },
  nazgul: {
    rule: "Hunters of the Ring: at combat start the Nazgûl mark their prey, the enemy bearing the One Ring, or else the enemy holding the most items. Nazgûl go for it, and see through the Ring's invisibility.",
    effect: 'Nazgûl deal the prey more damage, and more still if it bears the One Ring.',
    value: (v) => `+${v.preyAmpPct}%, or +${v.ringBearerAmpPct}% on the Ring's bearer`,
  },
  ent: { rule: 'Treebeard is Large.', level: (v) => `Treebeard regenerates ${v.regenPctPerSecond}% of his max Health every second.` },
  'dark-lord': { rule: 'Sauron is Large.', level: (v, w) => `${capital(w.your)} Mordor and Nazgûl units deal ${v.damageAmpPct}% more damage.` },
  guardian: { effect: `Guardians start combat with a shield for ${GUARDIAN.shieldSeconds} seconds.`, value: (v) => String(v.shield) },
  archer: { effect: `Archers gain Attack Speed with each attack, up to ${ARCHER.maxStacks} times.`, value: (v) => `+${v.attackSpeedPctPerStack}%` },
  rider: {
    rule: `The flank charge: ${RIDER.fromSeconds} seconds into the fight, each Rider charges the farthest enemy within ${RIDER.reach} hexes of it and makes it its target.`,
    effect: 'The charge deals bonus physical damage on arrival.',
    value: (v) => String(v.chargeDamage),
  },
  burglar: {
    rule: 'Burglars leap to the enemy backline at combat start and target the farthest enemy.',
    effect: 'Burglars gain Crit Damage.',
    value: (v) => `+${v.critDamagePct}%`,
  },
  captain: {
    rule: "A Captain's file runs straight ahead of it and behind it, across the board. Several Captains don't stack.",
    effect: "Allies in a Captain's file deal more damage.",
    value: (v) => `+${v.damageAmpPct}%`,
  },
  sorcerer: { effect: 'Sorcerers gain Ability Power.', value: (v) => `+${v.abilityPower}` },
  sage: {
    rule: 'Feeding the carry: the non-Sage ally holding the most items, wherever it stands.',
    effect: "When a Sage's ability goes off, the carry gains mana.",
    value: (v) => `${v.mana} mana`,
  },
};

export interface TraitInfo {
  readonly name: string;
  readonly kind: 'Origin' | 'Class';
  /** What the trait does at every level, if anything. */
  readonly rule: string | null;
  /** What its levels give, without their numbers, for a trait with several; null for a trait with one, whose level says it all. */
  readonly effect: string | null;
  /** Each breakpoint: the units it needs and what it gives: its numbers after `effect`, or the whole sentence. */
  readonly levels: readonly { readonly count: number; readonly text: string }[];
}

const said = (rule: Rule | undefined, whose: Whose): string | null => (rule === undefined ? null : typeof rule === 'string' ? rule : rule(whose));

/** A trait's name, kind, rule and what each breakpoint gives, from the trait data. */
export function traitInfo(trait: TraitId, owner: string | null = null): TraitInfo {
  const def = TRAITS[trait];
  const text = RULES[trait] as TraitText<unknown>;
  const whose = owner === null ? YOURS : { you: owner, your: `${owner}'s` };
  return {
    name: def.name,
    kind: def.kind === 'origin' ? 'Origin' : 'Class',
    rule: said(text.rule, whose),
    effect: 'effect' in text ? said(text.effect, whose) : null,
    levels: def.breakpoints.map((count, i) => ({ count, text: 'effect' in text ? text.value(def.levels[i]) : text.level(def.levels[i], whose) })),
  };
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Each trait's own colour, which its badge, its tracker row, its tooltip and the unit cards' trait
 * tags wear while it is active, whatever level it has reached, and the shop cards' badges always
 * (docs/game-spec.md section 12, Trait tracker and Shop bar). Each is light enough for dark ink on it,
 * and no two are alike.
 */
export const TRAIT_COLOURS: Readonly<Record<TraitId, string>> = {
  hobbit: '#ea9a52',
  elf: '#62d5bf',
  dwarf: '#6b98f2',
  gondor: '#b4c6e0',
  rohan: '#e8c240',
  istari: '#f2e8cc',
  isengard: '#c9c4d6',
  mordor: '#a8a83c',
  nazgul: '#9d8bee',
  ent: '#5fbf68',
  'dark-lord': '#ec5034',
  guardian: '#4ebde9',
  archer: '#bde055',
  rider: '#d6a77a',
  burglar: '#f08cc4',
  captain: '#e85f7c',
  sorcerer: '#c776ea',
  sage: '#e0b48c',
};

export interface TraitRow {
  readonly trait: TraitId;
  readonly name: string;
  /** How many count towards it, as the sim counts them. */
  readonly count: number;
  readonly breakpoints: readonly number[];
  /** The active level's index into `breakpoints`, or null if the trait isn't active. */
  readonly level: number | null;
  /** The next breakpoint to reach, or null once the top one is reached. */
  readonly next: number | null;
  /** How many of them are units, without a crest's +1. */
  readonly units: number;
  /** The crest Gift that adds one more, with its tier, or null (docs/game-spec.md section 12, Crests). */
  readonly crest: { readonly gift: GiftId; readonly tier: GiftTier } | null;
  /** A crest whose trait has no unit on the board, so it counts nothing yet. */
  readonly waiting: boolean;
}

/** The next breakpoint above `count`, or null once the top one is reached. */
export function nextBreakpoint(count: number, breakpoints: readonly number[]): number | null {
  return breakpoints.find((b) => b > count) ?? null;
}

/** How far up its breakpoints a trait has got, 1 at the top one, -1 while it isn't active. */
function reach(row: TraitRow): number {
  return row.level === null ? -1 : (row.level + 1) / row.breakpoints.length;
}

/**
 * The trait tracker's rows: every trait the board's units count towards, as the sim counts them,
 * with crest Gifts and the Nine's Nazgûl. The board is a player's, or their side in a fight. Active
 * traits come first, the furthest up their breakpoints first, then the rest by how many count.
 */
export function traitRows(board: readonly (TraitHolder | null)[], gifts: readonly GiftId[]): TraitRow[] {
  const units = board.filter((u) => u !== null);
  const counts = teamTraitCounts(units, gifts);
  const unitCounts = teamTraitCounts(units, []);
  const levels = traitLevelsOf(counts);
  const crests = new Map(gifts.flatMap((gift) => {
    const trait = GIFTS[gift].combat?.crest;
    return trait === undefined ? [] : [[trait, { gift, tier: GIFTS[gift].tier }] as const];
  }));
  const rows = TRAIT_IDS.flatMap((trait): TraitRow[] => {
    const crest = crests.get(trait) ?? null;
    const count = counts[trait];
    const { name, breakpoints } = TRAITS[trait];
    // A crest with no unit of its trait counts nothing, but waits in a row of its own.
    if (count === undefined) return crest === null ? [] : [{ trait, name, count: 0, breakpoints, level: null, next: breakpoints[0]!, units: 0, crest, waiting: true }];
    const level = levels[trait] ?? null;
    return [{ trait, name, count, breakpoints, level, next: nextBreakpoint(count, breakpoints), units: unitCounts[trait] ?? 0, crest, waiting: false }];
  });
  return rows.sort((a, b) => reach(b) - reach(a) || b.count - a.count || a.name.localeCompare(b.name));
}

/** A unit with a trait, and the copies of it a player owns. */
export interface TraitUnit {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: Cost;
  /** The star level of each copy owned, on the board or the bench, highest first. */
  readonly stars: readonly Star[];
  /** Whether a copy is on the board, where it counts towards the trait. */
  readonly onBoard: boolean;
  /** Whether it has the trait only through a Ring of the Nine its copies wear: then `stars` are the wearers'. */
  readonly nine: boolean;
}

/** A unit on a board or bench, as a player's view or a fight's side has it. */
export type StarredHolder = TraitHolder & { readonly star: Star };

type Units = readonly (StarredHolder | null)[];

/** Whether a unit wears a Ring of the Nine, which makes it a Nazgûl (design.md, Ring of the Nine). */
const wearsNine = (unit: { readonly items: readonly ItemId[] }) => unit.items.some((id) => ITEMS[id].effect?.kind === 'nazgul');

/**
 * Whether a unit counts towards a trait, as the trait tracker counts it, for the trait's highlight
 * (game-spec section 12, The trait highlight): by its origin and classes, and for the Nazgûl by wearing a
 * Ring of the Nine too. A monster or summon counts towards none.
 */
export function countsTowards(trait: TraitId, unit: { readonly unitId: string; readonly items: readonly ItemId[] }): boolean {
  if (!Object.hasOwn(UNITS, unit.unitId)) return false;
  const def = UNITS[unit.unitId as UnitId];
  return def.origin === trait || (def.classes as readonly TraitId[]).includes(trait) || (trait === 'nazgul' && wearsNine(unit));
}

/**
 * Every roster unit with a trait, by cost then name, with the copies `owner` has on the board and
 * the bench; for the Nazgûl, then the other units wearing a Ring of the Nine, which count too.
 */
export function traitUnits(trait: TraitId, owner: { readonly board: Units; readonly bench?: Units }): TraitUnit[] {
  const has = (id: UnitId) => UNITS[id].origin === trait || (UNITS[id].classes as readonly TraitId[]).includes(trait);
  const tile = (id: UnitId, nine: boolean): TraitUnit => {
    const copies = (units: Units) => units.flatMap((u) => (u !== null && u.unitId === id && (!nine || wearsNine(u)) ? [u.star] : []));
    const onBoard = copies(owner.board);
    return { id, name: UNITS[id].name, cost: UNITS[id].cost, stars: [...onBoard, ...copies(owner.bench ?? [])].sort((a, b) => b - a), onBoard: onBoard.length > 0, nine };
  };
  const byCost = (a: TraitUnit, b: TraitUnit) => a.cost - b.cost || a.name.localeCompare(b.name);
  const roster = (Object.keys(UNITS) as UnitId[]).filter(has).map((id) => tile(id, false));
  if (trait !== 'nazgul') return roster.sort(byCost);
  // Only roster units wear rings; a fight's side may name a monster, which has no traits.
  const isUnit = (id: string): id is UnitId => id in UNITS;
  const wearers = new Set([...owner.board, ...(owner.bench ?? [])].flatMap((u) => (u !== null && isUnit(u.unitId) && !has(u.unitId) && wearsNine(u) ? [u.unitId] : [])));
  return [...roster.sort(byCost), ...[...wearers].map((id) => tile(id, true)).sort(byCost)];
}

/**
 * The forge of Erebor's heat towards its next component, as the Dwarf trait's row shows it, such as
 * "3/4" (game-spec section 12, The forge's heat); null for every other trait, or with no heat known.
 */
export function forgeProgress(trait: TraitId, heat: number | null): string | null {
  return trait === 'dwarf' && heat !== null ? `${heat}/${FORGE.heatPerComponent}` : null;
}

/**
 * The person's unit another player's Nazgûl would make their prey (game-spec section 12, The prey),
 * from the sim's `preyOf` on the person's board, as fight input, and their Gifts: `bearer` is the
 * unit bearing the One Ring, with its Corruption. Null if the board has none. It is the prey as
 * things stand; the One Ring equipping itself before the fights can change it.
 */
export function huntedUnit(
  board: readonly (OwnedUnit | null)[],
  gifts: readonly GiftId[],
  ring: { readonly bearer: number | null; readonly corruption: number } | null,
  stage: number,
  pits = 0,
): OwnedUnit | null {
  const { units, placed } = asPlaced(board, ring);
  const prey = preyOf(placed, gifts, stage, pits);
  return prey === null ? null : (units[prey] ?? null);
}

/**
 * The unit a board's Sages would feed (game-spec section 12, Feeding the carry), from the sim's
 * `fedUnitOf` on the board, its Gifts and its breeding pits stacks: a planning board by slot, or a
 * fight's side as placed. Null with the Sage trait inactive or no unit to feed. It is the unit as
 * things stand at the start of a fight; in the fight, the fed unit can change as units die.
 */
export function fedUnit<U extends StarredHolder>(
  board: readonly (U | null)[],
  gifts: readonly GiftId[],
  pits: number,
  ring: { readonly bearer: number | null; readonly corruption: number } | null = null,
): U | null {
  const { units, placed } = asPlaced(board, ring);
  const fed = fedUnitOf(placed, gifts, pits);
  return fed === null ? null : (units[fed] ?? null);
}

/** A board's units as fight input, in order: a unit placed already keeps its hex, one in a slot takes the slot's. */
function asPlaced<U extends StarredHolder>(board: readonly (U | null)[], ring: { readonly bearer: number | null; readonly corruption: number } | null) {
  const units: U[] = [];
  const placed: PlacedUnit[] = [];
  board.forEach((unit, slot) => {
    if (unit === null) return;
    const hex = 'col' in unit && 'row' in unit ? { col: unit.col as number, row: unit.row as number } : boardPlace(slot);
    const place: PlacedUnit = { unitId: unit.unitId as PlacedUnit['unitId'], star: unit.star, ...hex, items: [...unit.items] };
    const bears = ring !== null && 'id' in unit && ring.bearer === unit.id;
    const worn = 'ring' in unit && typeof unit.ring === 'number' ? unit.ring : null;
    units.push(unit);
    placed.push(bears ? { ...place, ring: ring.corruption } : worn !== null ? { ...place, ring: worn } : place);
  });
  return { units, placed };
}

/** What a player's breeding pits stacks give now, for the Isengard trait's tooltip, or say they wait; none at 0. */
export function pitsNote(stacks: number, active: boolean, own: boolean): string | null {
  if (stacks <= 0) return null;
  const whose = `${own ? 'Your' : 'Their'} ${stacks} ${stacks === 1 ? 'stack' : 'stacks'}`;
  const one = stacks === 1;
  if (!active) return `${whose} ${one ? 'waits' : 'wait'} until Isengard is active again.`;
  return `${whose} ${one ? 'gives' : 'give'} Isengard units +${stacks * PITS.ampPctPerStack}% damage and +${stacks * PITS.healthPerStack} Health.`;
}

/** The unit a board's Sages would feed, for the Sage trait's tooltip, or that there is none. */
export function fedNote(fed: StarredHolder | null, own: boolean): string {
  const whose = own ? 'your' : 'their';
  return fed === null ? `${capital(whose)} Sages would find no ally to feed.` : `${capital(whose)} Sages would feed ${whose} ${fed.star}★ ${displayName(fed.unitId)}.`;
}

/** The person's unit another player's Nazgûl would hunt, for the Nazgûl trait's tooltip, or that there is none. */
export function huntNote(prey: StarredHolder | null): string {
  return prey === null ? 'Their Nazgûl would find no prey on your board.' : `Their Nazgûl would hunt your ${prey.star}★ ${displayName(prey.unitId)}.`;
}

/** What a crest's waiting row says in place of its breakpoints: the trait's one unit it needs. */
export function crestNeeds(trait: TraitId): string {
  return `Needs one ${TRAITS[trait].name} on the board`;
}
