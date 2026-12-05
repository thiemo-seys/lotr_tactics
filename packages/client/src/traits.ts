// How traits read in the client (docs/game-spec.md section 12): what each trait does at each
// breakpoint, built from the trait data so the numbers shown are always the sim's, and the rows of
// the trait tracker, from the sim's own count of a board's traits. No Three.js or DOM, so it can be
// tested.

import {
  GIFTS,
  ITEMS,
  TRAITS,
  UNITS,
  teamTraitCounts,
  traitLevelsOf,
  type GiftId,
  type GiftTier,
  type TraitHolder,
  type Cost,
  type Star,
  type TraitId,
  type UnitId,
  type TraitLevels as TraitValues,
} from '@lotr-tactics/sim';

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

/** What a trait does: a rule that holds at every level, if any, and what each level gives. */
const RULES: { readonly [K in TraitId]: { readonly rule?: string; readonly level: (values: TraitValues[K]) => string } } = {
  hobbit: {
    rule: 'Enemies target other units first while a non-Hobbit ally is next to the Hobbit.',
    level: (v) => `Hobbits gain +${v.health} Health.`,
  },
  elf: { level: (v) => `Elves gain +${v.attackSpeedPct}% Attack Speed${v.dodgePct > 0 ? ` and ${v.dodgePct}% Dodge` : ''}.` },
  dwarf: { level: (v) => `Dwarves gain +${v.armor} Armor and deal ${v.damageVsLargePct}% more damage to Large units.` },
  gondor: { level: (v) => `All front-row allies gain +${v.armor} Armor and +${v.magicResist} Magic Resist.` },
  rohan: { level: (v) => `Each time a Rohan unit falls, the other Rohan units gain +${v.attackSpeedPctPerDeath}% Attack Speed, stacking.` },
  istari: { level: (v) => `Istari gain ${v.manaPerSecond} mana every second.` },
  orc: { rule: 'Grunts get stronger each stage.', level: (v) => `${v.grunts === 1 ? 'An Orc grunt spawns' : `${v.grunts} Orc grunts spawn`} at combat start.` },
  nazgul: { level: (v) => `Enemies within ${v.radius} hexes of a Nazgûl attack ${v.slowPct}% slower.` },
  ent: { rule: 'Treebeard is Large.', level: (v) => `Treebeard regenerates ${v.regenPctPerSecond}% of his max Health every second.` },
  'dark-lord': { rule: 'Sauron is Large.', level: (v) => `Your Orcs and Nazgûl deal ${v.damageAmpPct}% more damage.` },
  guardian: { level: (v) => `Guardians start combat with a ${v.shield} shield for ${v.shieldSeconds} seconds.` },
  archer: { level: (v) => `Archers gain +${v.attackSpeedPctPerStack}% Attack Speed with each attack, up to ${v.maxStacks} times.` },
  rider: { level: (v) => `Riders charge their target at combat start, dealing ${v.chargeDamage} bonus physical damage on arrival.` },
  burglar: {
    rule: 'Burglars leap to the enemy backline at combat start and target the farthest enemy.',
    level: (v) => `Burglars gain +${v.critDamagePct}% Crit Damage.`,
  },
  captain: { level: (v) => `Allies next to a Captain deal ${v.damageAmpPct}% more damage.` },
  sorcerer: { level: (v) => `Sorcerers gain +${v.abilityPower} Ability Power.` },
};

export interface TraitInfo {
  readonly name: string;
  readonly kind: 'Origin' | 'Class';
  /** What the trait does at every level, if anything. */
  readonly rule: string | null;
  /** Each breakpoint: the units it needs and what it gives. */
  readonly levels: readonly { readonly count: number; readonly text: string }[];
}

/** A trait's name, kind, rule and what each breakpoint gives, from the trait data. */
export function traitInfo(trait: TraitId): TraitInfo {
  const def = TRAITS[trait];
  const rules = RULES[trait] as { readonly rule?: string; readonly level: (values: unknown) => string };
  return {
    name: def.name,
    kind: def.kind === 'origin' ? 'Origin' : 'Class',
    rule: rules.rule ?? null,
    levels: def.breakpoints.map((count, i) => ({ count, text: rules.level(def.levels[i]) })),
  };
}

/** How a trait's badge looks: by the level reached, gold at the top one, and its own look for a unique trait. */
export type TraitTone = 'bronze' | 'silver' | 'gold' | 'unique';

export interface TraitRow {
  readonly trait: TraitId;
  readonly name: string;
  /** How many count towards it, as the sim counts them. */
  readonly count: number;
  readonly breakpoints: readonly number[];
  /** The active level's index into `breakpoints`, or null if the trait isn't active. */
  readonly level: number | null;
  readonly tone: TraitTone | null;
  /** How many of them are units, without a crest's +1. */
  readonly units: number;
  /** The crest Gift that adds one more, with its tier, or null (docs/game-spec.md section 12, Crests). */
  readonly crest: { readonly gift: GiftId; readonly tier: GiftTier } | null;
  /** A crest whose trait has no unit on the board, so it counts nothing yet. */
  readonly waiting: boolean;
}

const TONE_RANK: Readonly<Record<TraitTone, number>> = { unique: 3, gold: 2, silver: 1, bronze: 0 };

function tone(breakpoints: readonly number[], level: number | null): TraitTone | null {
  if (level === null) return null;
  if (breakpoints.length === 1) return 'unique';
  return level === breakpoints.length - 1 ? 'gold' : level === 0 ? 'bronze' : 'silver';
}

/**
 * The trait tracker's rows: every trait the board's units count towards, as the sim counts them,
 * with crest Gifts and the Nine's Nazgûl. The board is a player's, or their side in a fight. Active
 * traits come first, highest tone first, then the rest by how many count.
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
    if (count === undefined) return crest === null ? [] : [{ trait, name, count: 0, breakpoints, level: null, tone: null, units: 0, crest, waiting: true }];
    const level = levels[trait] ?? null;
    return [{ trait, name, count, breakpoints, level, tone: tone(breakpoints, level), units: unitCounts[trait] ?? 0, crest, waiting: false }];
  });
  const rank = (row: TraitRow) => (row.tone === null ? -1 : TONE_RANK[row.tone]);
  return rows.sort((a, b) => rank(b) - rank(a) || b.count - a.count || a.name.localeCompare(b.name));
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
const wearsNine = (unit: TraitHolder) => unit.items.some((id) => ITEMS[id].effect?.kind === 'nazgul');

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
 * How a trait stands in the compact layout's tracker, where a row is only its icon and this: how
 * many count and the next breakpoint, such as "3/4", or the top breakpoint once it is reached.
 */
export function traitProgress(row: Pick<TraitRow, 'count' | 'breakpoints'>): string {
  const next = row.breakpoints.find((count) => count > row.count) ?? row.breakpoints[row.breakpoints.length - 1]!;
  return `${row.count}/${next}`;
}

/** What a crest's waiting row says in place of its breakpoints: the trait's one unit it needs. */
export function crestNeeds(trait: TraitId): string {
  return `Needs one ${TRAITS[trait].name} on the board`;
}
