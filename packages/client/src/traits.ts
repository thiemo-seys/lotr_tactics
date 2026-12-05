// How traits read in the client (docs/game-spec.md section 12): what each trait does at each
// breakpoint, built from the trait data so the numbers shown are always the sim's, and the rows of
// the trait tracker, from the sim's own count of a board's traits. No Three.js or DOM, so it can be
// tested.

import {
  GIFTS,
  FORGE,
  ITEMS,
  TRAITS,
  UNITS,
  boardPlace,
  preyOf,
  teamTraitCounts,
  traitLevelsOf,
  type GiftId,
  type GiftTier,
  type OwnedUnit,
  type PlacedUnit,
  type TraitHolder,
  type Cost,
  type Star,
  type TraitId,
  type UnitId,
  type TraitLevels as TraitValues,
} from '@lotr-tactics/sim';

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

/** What a trait does: a rule that holds at every level, if any, and what each level gives, for whoever's board it is. */
const RULES: { readonly [K in TraitId]: { readonly rule?: string | ((whose: Whose) => string); readonly level: (values: TraitValues[K], whose: Whose) => string } } = {
  hobbit: {
    rule: "Stout hearts: a shrugged stun doesn't take hold, so it interrupts nothing; the rest of the ability still lands.",
    level: (v) => `Hobbits gain +${v.health} Health and each shrugs off the first ${v.shrugs === 1 ? 'stun' : `${v.shrugs} stuns`} an enemy puts on it.`,
  },
  elf: { level: (v) => `Elves gain +${v.attackSpeedPct}% Attack Speed${v.dodgePct > 0 ? ` and ${v.dodgePct}% Dodge` : ''}.` },
  dwarf: {
    rule: (w) => `The forge of Erebor: every ${FORGE.heatPerComponent} heat makes ${w.you} a random item component. Heat is kept for the rest of the game.`,
    level: (v, w) => `Dwarves gain +${v.armor} Armor, and the forge gains ${v.forgeHeat} heat each round ${w.your} fight starts.`,
  },
  gondor: { level: (v) => `All front-row allies gain +${v.armor} Armor and +${v.magicResist} Magic Resist.` },
  rohan: {
    rule: "The tide of battle: summons falling don't count.",
    level: (v) => `Each time a unit falls, an ally or an enemy, Rohan units gain +${v.attackSpeedPctPerDeath}% Attack Speed for the rest of the fight, stacking.`,
  },
  istari: {
    rule: 'Growing power: an interrupted cast gives nothing.',
    level: (v) => `Each time an Istari's ability goes off, every Istari gains +${v.abilityPowerPerCast} Ability Power for the rest of the fight, stacking.`,
  },
  orc: { rule: 'Grunts get stronger each stage.', level: (v) => `${v.grunts === 1 ? 'An Orc grunt spawns' : `${v.grunts} Orc grunts spawn`} at combat start.` },
  nazgul: {
    rule: "Hunters of the Ring: at combat start the Nazgûl mark their prey, the enemy bearing the One Ring, or else the enemy holding the most items. Nazgûl go for it, and see through the Ring's invisibility.",
    level: (v) => `Nazgûl deal the prey +${v.preyAmpPct}% damage, or +${v.ringBearerAmpPct}% if it bears the One Ring.`,
  },
  ent: { rule: 'Treebeard is Large.', level: (v) => `Treebeard regenerates ${v.regenPctPerSecond}% of his max Health every second.` },
  'dark-lord': { rule: 'Sauron is Large.', level: (v, w) => `${capital(w.your)} Orcs and Nazgûl deal ${v.damageAmpPct}% more damage.` },
  guardian: { level: (v) => `Guardians start combat with a ${v.shield} shield for ${v.shieldSeconds} seconds.` },
  archer: { level: (v) => `Archers gain +${v.attackSpeedPctPerStack}% Attack Speed with each attack, up to ${v.maxStacks} times.` },
  rider: {
    rule: `The flank charge: ${RIDER.fromSeconds} seconds into the fight, each Rider charges the farthest enemy within ${RIDER.reach} hexes of it and makes it its target.`,
    level: (v) => `The charge deals ${v.chargeDamage} bonus physical damage on arrival.`,
  },
  burglar: {
    rule: 'Burglars leap to the enemy backline at combat start and target the farthest enemy.',
    level: (v) => `Burglars gain +${v.critDamagePct}% Crit Damage.`,
  },
  captain: {
    rule: "A Captain's file runs straight ahead of it and behind it, across the board. Several Captains don't stack.",
    level: (v) => `Allies in a Captain's file deal ${v.damageAmpPct}% more damage.`,
  },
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
export function traitInfo(trait: TraitId, owner: string | null = null): TraitInfo {
  const def = TRAITS[trait];
  const rules = RULES[trait] as { readonly rule?: string | ((whose: Whose) => string); readonly level: (values: unknown, whose: Whose) => string };
  const whose = owner === null ? YOURS : { you: owner, your: `${owner}'s` };
  return {
    name: def.name,
    kind: def.kind === 'origin' ? 'Origin' : 'Class',
    rule: rules.rule === undefined ? null : typeof rules.rule === 'string' ? rules.rule : rules.rule(whose),
    levels: def.breakpoints.map((count, i) => ({ count, text: rules.level(def.levels[i], whose) })),
  };
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Each trait's own colour, which its badge, its tracker row, its tooltip and the unit cards' trait
 * tags wear while it is active, whatever level it has reached (docs/game-spec.md section 12, Trait
 * tracker). Each is light enough for dark ink on it, and no two are alike.
 */
export const TRAIT_COLOURS: Readonly<Record<TraitId, string>> = {
  hobbit: '#ea9a52',
  elf: '#62d5bf',
  dwarf: '#6b98f2',
  gondor: '#b4c6e0',
  rohan: '#e8c240',
  istari: '#f2e8cc',
  orc: '#a8a83c',
  nazgul: '#9d8bee',
  ent: '#5fbf68',
  'dark-lord': '#ec5034',
  guardian: '#4ebde9',
  archer: '#bde055',
  rider: '#d6a77a',
  burglar: '#f08cc4',
  captain: '#e85f7c',
  sorcerer: '#c776ea',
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
 * The forge of Erebor's heat towards its next component, as the Dwarf trait's row shows it, such as
 * "3/4" (game-spec section 12, The forge's heat); null for every other trait, or with no heat known.
 */
export function forgeProgress(trait: TraitId, heat: number | null): string | null {
  return trait === 'dwarf' && heat !== null ? `${heat}/${FORGE.heatPerComponent}` : null;
}

/**
 * The forge's heat as the compact layout's tracker shows it, beside the anvil, so it doesn't read as
 * a second count: one ember for each heat a component takes, the heat there is lit.
 */
export function forgeEmbers(heat: number): boolean[] {
  return Array.from({ length: FORGE.heatPerComponent }, (_, i) => i < heat);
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
): OwnedUnit | null {
  const owned: OwnedUnit[] = [];
  const placed: PlacedUnit[] = [];
  board.forEach((unit, slot) => {
    if (unit === null) return;
    const place: PlacedUnit = { unitId: unit.unitId, star: unit.star, ...boardPlace(slot), items: [...unit.items] };
    owned.push(unit);
    placed.push(ring !== null && ring.bearer === unit.id ? { ...place, ring: ring.corruption } : place);
  });
  const prey = preyOf(placed, gifts, stage);
  return prey === null ? null : (owned[prey] ?? null);
}

/** What a crest's waiting row says in place of its breakpoints: the trait's one unit it needs. */
export function crestNeeds(trait: TraitId): string {
  return `Needs one ${TRAITS[trait].name} on the board`;
}
