// What the client's tooltips say (docs/game-spec.md section 12, docs/viewer-spec.md section 4):
// cards for items, the One Ring, Rings of Power, Gifts, traits, units and actions, laid out in
// parts and built from the data through items.ts, gifts.ts, ring.ts and traits.ts, so the numbers
// shown are always the sim's. No Three.js or DOM, so it can be tested.

import {
  GIFTS,
  MONSTERS,
  SUMMONS,
  TRAITS,
  UNITS,
  baseStats,
  finalStats,
  itemModifiers,
  ownedUnits,
  teamTraitCounts,
  traitLevelsOf,
  type BaseStats,
  type CombatEvent,
  type ComponentId,
  type Cost,
  type GiftId,
  type ItemId,
  type OwnedUnit,
  type Owner,
  type Star,
  type Stats,
  type SummonId,
  type TemplateId,
  type TraitHolder,
  type TraitId,
  type UnitId,
  type UnitState,
} from '@lotr-tactics/sim';
import { abilityParts, type AbilityPart, type Caster } from './abilities.js';
import { TIER_NAMES, giftEffects } from './gifts.js';
import { streakSteps, type IncomeRow, type IncomeView, type StepsView, type Streak } from './hud.js';
import { GIFT_TIER_ICONS, TRAIT_ICONS, type IconName } from './icons.js';
import { itemInfo } from './items.js';
import { liveryOf } from './livery.js';
import { meterRows } from './meter.js';
import { ringInfo } from './ring.js';
import { traitInfo, traitRows, type TraitTone, type TraitUnit } from './traits.js';
import { displayName, isRosterUnit } from './units.js';

/** What a tooltip's header shows next to its title. */
export type TipIcon =
  | { readonly kind: 'icon'; readonly name: IconName }
  | { readonly kind: 'item'; readonly id: ItemId }
  | { readonly kind: 'ring'; readonly corruption: number }
  | { readonly kind: 'trait'; readonly trait: TraitId; readonly tone: TraitTone | null };

export interface TipLine {
  readonly text: string;
  /** A drawback reads as bad news. */
  readonly bad?: boolean;
}

export interface Tip {
  readonly icon?: TipIcon;
  readonly title: string;
  readonly subtitle?: string;
  /** A class that colours the card's accent: `cost-N`, a Gift tier, a trait tone or a ring tier. */
  readonly tone?: string;
  /** A combined item's two components. */
  readonly recipe?: readonly ComponentId[];
  readonly stats?: readonly string[];
  readonly body?: readonly TipLine[];
  /** A trait's breakpoints, with the active one marked. */
  readonly levels?: readonly { readonly count: number; readonly text: string; readonly active: boolean }[];
  /** A trait's units, with the copies a player owns. */
  readonly units?: readonly TraitUnit[];
  /** A unit's card, which takes the place of the rest but the note (docs/viewer-spec.md section 4, Unit cards). */
  readonly unit?: UnitCard;
  /** Shop odds by unit cost, a row per level. */
  readonly odds?: readonly {
    readonly label: string;
    readonly percents: readonly number[];
    readonly now: boolean;
    readonly trend: readonly ('up' | 'down' | null)[];
  }[];
  /** Gold coming in by kind, in one column or one for each result of a fight, with the totals. */
  readonly income?: { readonly title: string; readonly columns: readonly string[]; readonly rows: readonly IncomeRow[]; readonly totals: readonly number[] };
  /** Steps that pay more the further along them a player is, such as interest, with those reached. */
  readonly steps?: readonly StepsView[];
  /** A keyboard shortcut. */
  readonly key?: string;
  /** A hint on how to use the thing, or the reason it can't be used now. */
  readonly note?: { readonly text: string; readonly reason: boolean };
}

export function itemTip(id: ItemId, hint?: string): Tip {
  const info = itemInfo(id);
  return {
    icon: { kind: 'item', id },
    title: info.name,
    subtitle: info.kindText,
    tone: info.kind === 'ring-of-power' ? 'ring-of-power' : info.kind,
    ...(info.recipe === null ? {} : { recipe: info.recipe }),
    stats: info.stats,
    body: [...(info.effect === null ? [] : [{ text: info.effect }]), ...(info.kin === null ? [] : [{ text: info.kin }])],
    ...(hint === undefined ? {} : { note: { text: hint, reason: false } }),
  };
}

export function ringTip(corruption: number, hint?: string): Tip {
  const info = ringInfo(corruption);
  return {
    icon: { kind: 'ring', corruption },
    title: 'The One Ring',
    subtitle: `Corruption ${corruption} · ${info.tier}`,
    tone: `ring-${info.tier.toLowerCase()}`,
    body: [...info.effects.map((e) => ({ text: e.text, bad: e.drawback })), { text: info.note }],
    ...(hint === undefined ? {} : { note: { text: hint, reason: false } }),
  };
}

export function giftTip(id: GiftId): Tip {
  const { name, tier } = GIFTS[id];
  return {
    icon: { kind: 'icon', name: GIFT_TIER_ICONS[tier] },
    title: name,
    subtitle: `${TIER_NAMES[tier]} Gift of Lothlórien`,
    tone: `tier-${tier}`,
    body: giftEffects(id).map((text) => ({ text })),
  };
}

/**
 * A trait, and how many of a player's units count towards it if it is on their board: the person's,
 * or `owner`'s. `units` lists the trait's units with the copies that player owns.
 */
export function traitTip(
  trait: TraitId,
  counted?: { readonly count: number; readonly level: number | null; readonly tone: TraitTone | null },
  owner: string | null = null,
  units?: readonly TraitUnit[],
  prey?: { readonly unitId: UnitId; readonly star: Star } | null,
): Tip {
  const info = traitInfo(trait);
  // On another player's board with their Nazgûl active: whom of the person's they would hunt.
  const hunt =
    prey === undefined ? [] : [{ text: prey === null ? 'Their Nazgûl would find no prey on your board.' : `Their Nazgûl would hunt your ${prey.star}★ ${displayName(prey.unitId)}.` }];
  return {
    icon: { kind: 'trait', trait, tone: counted?.tone ?? null },
    title: info.name,
    subtitle: counted === undefined ? info.kind : `${info.kind} · ${counted.count} on ${owner === null ? 'your' : `${owner}'s`} board`,
    ...(counted === undefined || counted.tone === null ? {} : { tone: `trait-${counted.tone}` }),
    body: [...(info.rule === null ? [] : [{ text: info.rule }]), ...hunt],
    levels: info.levels.map((l, i) => ({ count: l.count, text: l.text, active: counted?.level === i })),
    ...(units === undefined || units.length === 0 ? {} : { units }),
  };
}

/** What a unit's card shows (docs/viewer-spec.md section 4, Unit cards). */
export interface UnitCard {
  /** Its portrait, if it is a roster unit; otherwise `emblem` stands in. */
  readonly portrait: UnitId | null;
  readonly emblem: IconName;
  readonly name: string;
  /** What it does in a fight, from its stat template: Tank, Bruiser and so on, or Monster or Summon. */
  readonly role: string;
  /** Null for monsters and summons. */
  readonly star: Star | null;
  readonly cost: Cost | null;
  /** Its livery colour, `#rrggbb`, behind its portrait. */
  readonly livery: string;
  readonly traits: readonly CardTrait[];
  /** In a fight: Health, shield and mana now. */
  readonly vitals?: { readonly health: number; readonly maxHealth: number; readonly shield: number; readonly mana: number; readonly maxMana: number };
  readonly statuses: readonly { readonly icon: IconName; readonly text: string }[];
  /** Four stats shown large, then the rest small. */
  readonly main: readonly CardStat[];
  readonly more: readonly CardStat[];
  readonly items: readonly ItemId[];
  /** The One Ring's Corruption on its bearer. */
  readonly ring: number | null;
  readonly ability: CardAbility | null;
  /** Lines at the foot: copies owned in the shop, damage dealt and taken in a fight. */
  readonly foot: readonly string[];
}

export interface CardTrait {
  readonly trait: TraitId;
  readonly name: string;
  /** How many count towards it: now, or now and after buying, such as "1→2". */
  readonly count: string | null;
  readonly tone: TraitTone | null;
  /** Buying the unit and placing it would make the trait reach a new level. */
  readonly reaches: boolean;
}

export interface CardStat {
  readonly label: string;
  readonly value: string;
  /** Raised or lowered: by items before a fight, by buffs and statuses in one. */
  readonly change: 'up' | 'down' | null;
}

export interface CardAbility {
  readonly name: string;
  /** The mana it starts with and casts at; in a fight, what it has now. */
  readonly mana: { readonly now: number; readonly max: number } | null;
  readonly lines: readonly (readonly AbilityPart[])[];
}

/** What a unit does in a fight: its stat template's name (docs/viewer-spec.md section 4, Unit cards). */
export const ROLES: Readonly<Record<TemplateId, string>> = {
  tank: 'Tank',
  bruiser: 'Bruiser',
  fighter: 'Fighter',
  skirmisher: 'Skirmisher',
  archer: 'Archer',
  caster: 'Caster',
  support: 'Support',
};

/** The player a shop or Council card is shown to: their copies of the unit, their board and their Gifts. */
export interface Shopper {
  readonly owned: readonly Star[];
  readonly board: readonly (TraitHolder | null)[];
  readonly gifts: readonly GiftId[];
}

/** A player as a shop or Council card for unit `id` sees them. */
export function shopperOf(player: Owner & { readonly gifts: readonly GiftId[] }, id: UnitId): Shopper {
  return { owned: ownedUnits(player).flatMap(({ unit }) => (unit.unitId === id ? [unit.star] : [])), board: player.board, gifts: player.gifts };
}

/**
 * A unit as the shop and the Council offer it: its 1★ stats and ability, with the ability's numbers
 * at each star level, and for `shopper`, the copies they own and what it would add to their traits.
 */
export function unitTip(id: UnitId, note?: Tip['note'], shopper?: Shopper): Tip {
  const def = UNITS[id];
  const stats = baseStats(def, 1);
  const before = shopper === undefined ? null : levelled(shopper.board, shopper.gifts);
  const after = shopper === undefined || before === null ? null : levelled([...shopper.board, { unitId: id, items: [] }], shopper.gifts);
  const traits = traitsOf(id).map((trait): CardTrait => {
    const from = before?.counts[trait] ?? 0;
    const to = after?.counts[trait] ?? 0;
    return {
      trait,
      name: TRAITS[trait].name,
      count: shopper === undefined || to === 0 ? null : to > from ? `${from}→${to}` : String(from),
      tone: null,
      reaches: (after?.levels[trait] ?? -1) > (before?.levels[trait] ?? -1),
    };
  });
  return {
    title: def.name,
    tone: `cost-${def.cost}`,
    unit: {
      ...rosterHead(id, 1),
      traits,
      statuses: [],
      ...plannedStats(stats, stats),
      items: [],
      ring: null,
      ability: { name: def.ability.name, mana: manaOf(stats), lines: abilityParts(def.ability, casterOf(id, 1, stats.abilityPower)) },
      foot: shopper === undefined ? [] : ownedLine(shopper.owned),
    },
    ...(note === undefined ? {} : { note }),
  };
}

/**
 * One of a player's units on the bench or the board: its stats at its star level with its items,
 * before traits, with what the items raised marked, and its ability at that level. `ring` is the One
 * Ring's Corruption on its bearer, and `owner` the player, for how many count towards its traits.
 */
export function ownedUnitTip(unit: OwnedUnit, ring: number | null = null, owner?: { readonly board: readonly (TraitHolder | null)[]; readonly gifts: readonly GiftId[] }): Tip {
  const def = UNITS[unit.unitId];
  const base = baseStats(def, unit.star);
  const stats = finalStats(base, itemModifiers(unit.items));
  const rows = owner === undefined ? [] : traitRows(owner.board, owner.gifts);
  return {
    title: def.name,
    tone: `cost-${def.cost}`,
    unit: {
      ...rosterHead(unit.unitId, unit.star),
      traits: traitsOf(unit.unitId).map((trait) => {
        const row = rows.find((r) => r.trait === trait);
        return { trait, name: TRAITS[trait].name, count: row === undefined ? null : String(row.count), tone: row?.tone ?? null, reaches: false };
      }),
      statuses: [],
      ...plannedStats(stats, base),
      items: unit.items,
      ring,
      ability: { name: def.ability.name, mana: manaOf(base), lines: abilityParts(def.ability, casterOf(unit.unitId, unit.star, stats.abilityPower)) },
      foot: ring === null ? [] : [`Bears the One Ring, at Corruption ${ring}.`],
    },
  };
}

/**
 * A unit in a fight, as it is now: Health, shield, mana and statuses, its current stats with what
 * buffs and statuses changed since `start`, its stats as it spawned, marked, its ability at its
 * Ability Power, and from `events`, the fight's events so far, the damage it has dealt and taken.
 */
export function fighterTip(unit: UnitState, name: string, events: readonly CombatEvent[] = [], start: Stats = unit.stats): Tip {
  const roster = isRosterUnit(unit.unitId) ? UNITS[unit.unitId as UnitId] : null;
  const monster = roster === null && Object.hasOwn(MONSTERS, unit.unitId) ? MONSTERS[unit.unitId as keyof typeof MONSTERS] : null;
  const summon = roster === null && monster === null && Object.hasOwn(SUMMONS, unit.unitId) ? SUMMONS[unit.unitId as SummonId] : null;
  const def = roster ?? monster;
  const { stats, base } = unit;
  const ability = def?.ability === undefined ? null : def.ability;
  const head =
    roster !== null
      ? rosterHead(roster.id, unit.star)
      : {
          portrait: null,
          emblem: summon !== null ? TRAIT_ICONS[summon.origin] : ('pve' as IconName),
          name,
          role: monster !== null ? 'Monster' : 'Summon',
          star: null,
          cost: null,
          livery: hexColour(liveryOf(unit.unitId)),
        };
  const statuses = [
    ...(unit.statuses.has('stun') ? [{ icon: 'stun' as const, text: 'Stunned' }] : []),
    ...(unit.statuses.has('untargetable') ? [{ icon: 'untargetable' as const, text: 'Untargetable' }] : []),
    ...(unit.statuses.has('stunImmune') ? [{ icon: 'guardian' as const, text: "Can't be stunned" }] : []),
  ];
  const tally = (tab: 'dealt' | 'taken') => meterRows(events, unit.team, tab).find((r) => r.unit === unit.id)?.total ?? null;
  const dealt = tally('dealt');
  const taken = tally('taken');
  return {
    title: name,
    ...(roster === null ? {} : { tone: `cost-${roster.cost}` }),
    unit: {
      ...head,
      name,
      traits: roster === null ? [] : traitsOf(roster.id).map((trait) => ({ trait, name: TRAITS[trait].name, count: null, tone: null, reaches: false })),
      vitals: { health: Math.ceil(unit.health), maxHealth: Math.round(stats.maxHealth), shield: Math.round(unit.statuses.shield), mana: Math.floor(unit.mana), maxMana: base.maxMana },
      statuses,
      main: [stat('Attack', stats.attackDamage, start.attackDamage), stat('Atk speed', stats.attackSpeed, start.attackSpeed, 2), stat('Ability pw.', stats.abilityPower, start.abilityPower), range(stats.range)],
      more: moreStats(stats, start, false),
      items: unit.items,
      ring: unit.ring,
      ability:
        ability === null || def === null
          ? null
          : { name: ability.name, mana: base.maxMana > 0 ? { now: Math.floor(unit.mana), max: base.maxMana } : null, lines: abilityParts(ability, { cost: def.cost, star: unit.star, abilityPower: stats.abilityPower, ...(roster === null ? {} : { origin: roster.origin }) }, roster !== null) },
      foot: dealt === null ? [] : [`This fight: ${Math.round(dealt).toLocaleString('en-US')} dealt · ${Math.round(taken ?? 0).toLocaleString('en-US')} taken`],
    },
  };
}

/** A roster unit's portrait, name, role, star level, cost and livery. */
function rosterHead(id: UnitId, star: Star): Pick<UnitCard, 'portrait' | 'emblem' | 'name' | 'role' | 'star' | 'cost' | 'livery'> {
  const def = UNITS[id];
  return { portrait: id, emblem: TRAIT_ICONS[def.origin], name: def.name, role: ROLES[def.template], star, cost: def.cost, livery: hexColour(liveryOf(id)) };
}

function traitsOf(id: UnitId): TraitId[] {
  return [UNITS[id].origin, ...UNITS[id].classes];
}

function levelled(board: readonly (TraitHolder | null)[], gifts: readonly GiftId[]) {
  const counts = teamTraitCounts(board.filter((u) => u !== null), gifts);
  return { counts, levels: traitLevelsOf(counts) };
}

function casterOf(id: UnitId, star: Star, abilityPower: number): Caster {
  return { cost: UNITS[id].cost, star, abilityPower, origin: UNITS[id].origin };
}

function manaOf(base: BaseStats): CardAbility['mana'] {
  return base.maxMana <= 0 ? null : { now: base.startMana, max: base.maxMana };
}

/** Before a fight: Health, Attack Damage, Attack Speed and range large, with what `stats` raised over `base`. */
function plannedStats(stats: Stats, base: Stats): Pick<UnitCard, 'main' | 'more'> {
  return {
    main: [stat('Health', stats.maxHealth, base.maxHealth), stat('Attack', stats.attackDamage, base.attackDamage), stat('Atk speed', stats.attackSpeed, base.attackSpeed, 2), range(stats.range)],
    more: moreStats(stats, base, true),
  };
}

function moreStats(stats: Stats, base: Stats, withPower: boolean): CardStat[] {
  return [
    stat('Armor', stats.armor, base.armor),
    stat('MR', stats.magicResist, base.magicResist),
    ...(withPower ? [stat('AP', stats.abilityPower, base.abilityPower)] : []),
    { ...stat('Crit', stats.critChancePct, base.critChancePct), value: `${Math.round(stats.critChancePct)}%` },
    ...(stats.dodgePct > 0 ? [{ ...stat('Dodge', stats.dodgePct, base.dodgePct), value: `${Math.round(stats.dodgePct)}%` }] : []),
  ];
}

function stat(label: string, value: number, before: number, digits = 0): CardStat {
  const shown = digits === 0 ? Math.round(value).toLocaleString('en-US') : value.toFixed(digits);
  const was = digits === 0 ? Math.round(before) : Number(before.toFixed(digits));
  const now = digits === 0 ? Math.round(value) : Number(value.toFixed(digits));
  return { label, value: shown, change: now > was ? 'up' : now < was ? 'down' : null };
}

function range(hexes: number): CardStat {
  return { label: 'Range', value: hexes <= 1 ? 'Melee' : String(hexes), change: null };
}

/**
 * The copies of a unit a player owns, and how many more make the next 2★. Three 1★ copies wait on
 * the board for the fight to end before they merge.
 */
function ownedLine(owned: readonly Star[]): string[] {
  if (owned.length === 0) return [];
  const ones = owned.filter((s) => s === 1).length;
  const short = ones % 3;
  const more = ones === 0 ? '' : short === 0 ? ' · they make a 2★ once the fight ends' : ` · ${3 - short} more for 2★`;
  return [`You own ${owned.length}${more}`];
}

function hexColour(colour: number): string {
  return `#${colour.toString(16).padStart(6, '0')}`;
}

/** A button: what it does, its key, and why it can't be used now. */
export function actionTip(title: string, what: string, reason: string | null, key?: string): Tip {
  return {
    title,
    body: [{ text: what }],
    ...(key === undefined ? {} : { key }),
    ...(reason === null ? {} : { note: { text: reason, reason: true } }),
  };
}

/** The HUD's gold: what the next round brings, by kind, and the interest steps. */
export function goldTip(income: IncomeView): Tip {
  const { columns, rows, totals } = income;
  return {
    title: 'Gold',
    ...(income.note === null ? {} : { body: [{ text: income.note }] }),
    income: { title: 'Next round', columns, rows, totals },
    steps: [income.interest],
  };
}

/** The HUD's streak: the streak gold steps and what the next result in a row brings. */
export function streakTip(streak: Streak): Tip {
  return { title: `${streak.kind === 'win' ? 'Win' : 'Loss'} streak · ${streak.length}`, steps: [streakSteps(streak)] };
}

/** A plain tooltip: a title and lines under it. */
export function textTip(title: string, ...lines: string[]): Tip {
  return { title, body: lines.map((text) => ({ text })) };
}
