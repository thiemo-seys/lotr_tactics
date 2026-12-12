import {
  GIFTS,
  MELEE_TEMPLATES,
  MERGE_SIZE,
  MONSTERS,
  SUMMONS,
  TRAITS,
  UNITS,
  ampSourceOf,
  baseStats,
  combineModifiers,
  finalStats,
  giftStatModifiers,
  itemModifiers,
  ownedUnits,
  perspective,
  standingAmpPct,
  teamGiftAmpPct,
  teamTraitCounts,
  toOffset,
  traitLevelsOf,
  type BaseStats,
  type CombatEvent,
  type ComponentId,
  type Cost,
  type GiftId,
  type GiftRecord,
  type GiftTier,
  type ItemId,
  type OriginId,
  type OwnedUnit,
  type Owner,
  type Place,
  type StatModifiers,
  type Team,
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
import { TIER_NAMES, giftDraw, giftEffect, giftEffects, highestTier, type GiftBadge, type GiftDraw } from './gifts.js';
import { streakSteps, type IncomeRow, type IncomeView, type StepsView, type Streak } from './hud.js';
import { GIFT_TIER_ICONS, TRAIT_ICONS, type IconName } from './icons.js';
import { TONGS_NAME, itemInfo, tongsLines } from './items.js';
import { liveryOf } from './livery.js';
import { meterRows } from './meter.js';
import { ringInfo } from './ring.js';
import { statusLines } from './status-lines.js';
import { TRAIT_COLOURS, traitInfo, traitRows, type TraitUnit } from './traits.js';
import { isRosterUnit } from './units.js';

export type TipIcon =
  | { readonly kind: 'icon'; readonly name: IconName }
  | { readonly kind: 'item'; readonly id: ItemId }
  | { readonly kind: 'ring'; readonly corruption: number }
  | { readonly kind: 'tongs' }
  | { readonly kind: 'trait'; readonly trait: TraitId; readonly active: boolean };

export interface TipLine {
  readonly text: string;
  readonly bad?: boolean;
}

export interface Tip {
  readonly icon?: TipIcon;
  readonly title: string;
  readonly subtitle?: string;
  readonly tone?: string;
  readonly accent?: string;
  readonly recipe?: readonly ComponentId[];
  readonly stats?: readonly string[];
  readonly body?: readonly TipLine[];
  readonly effect?: string;
  readonly levels?: readonly { readonly count: number; readonly text: string; readonly active: boolean; readonly passed: boolean }[];
  readonly units?: readonly TraitUnit[];
  readonly drawn?: GiftDraw;
  readonly unit?: UnitCard;
  readonly odds?: readonly {
    readonly label: string;
    readonly percents: readonly number[];
    readonly now: boolean;
    readonly trend: readonly ('up' | 'down' | null)[];
  }[];
  readonly income?: { readonly title: string; readonly columns: readonly string[]; readonly rows: readonly IncomeRow[]; readonly totals: readonly number[] };
  readonly steps?: readonly StepsView[];
  readonly key?: string;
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

export function tongsTip(reason?: string): Tip {
  return { icon: { kind: 'tongs' }, title: TONGS_NAME, tone: 'tongs', body: tongsLines().map((text) => ({ text })), ...(reason === undefined ? {} : { note: { text: reason, reason: true } }) };
}

export function giftTip(id: GiftId, record?: GiftRecord): Tip {
  const { name, tier } = GIFTS[id];
  const drawn = record === undefined ? null : giftDraw(record);
  return {
    icon: { kind: 'icon', name: GIFT_TIER_ICONS[tier] },
    title: name,
    subtitle: `${TIER_NAMES[tier]} Gift of Lothlórien`,
    tone: `tier-${tier}`,
    body: giftEffects(id).map((text) => ({ text })),
    ...(drawn === null ? {} : { drawn }),
  };
}

export function giftBadgeTip(badge: GiftBadge): Tip {
  if (badge.gifts.length === 1) return giftTip(badge.gifts[0]!);
  return {
    icon: { kind: 'icon', name: GIFT_TIER_ICONS[badge.tier] },
    title: 'Gifts of Lothlórien',
    tone: `tier-${badge.tier}`,
    body: badge.gifts.map((id) => ({ text: `${GIFTS[id].name}: ${giftEffect(id)}` })),
  };
}

export function traitTip(
  trait: TraitId,
  counted?: { readonly count: number; readonly level: number | null },
  owner: string | null = null,
  units?: readonly TraitUnit[],
  notes: readonly string[] = [],
): Tip {
  const info = traitInfo(trait, owner);
  return {
    icon: { kind: 'trait', trait, active: (counted?.level ?? null) !== null },
    title: info.name,
    subtitle: counted === undefined || owner === null ? info.kind : `${info.kind} · ${owner}'s board`,
    ...((counted?.level ?? null) === null ? {} : { accent: TRAIT_COLOURS[trait] }),
    body: [...(info.rule === null ? [] : [{ text: info.rule }]), ...notes.map((text) => ({ text }))],
    ...(info.effect === null ? {} : { effect: info.effect }),
    levels: info.levels.map((l, i) => ({ count: l.count, text: l.text, active: counted?.level === i, passed: i < (counted?.level ?? -1) })),
    ...(units === undefined || units.length === 0 ? {} : { units }),
  };
}

export interface UnitCard {
  readonly portrait: UnitId | null;
  readonly emblem: IconName;
  readonly name: string;
  readonly role: string;
  readonly star: Star | null;
  readonly cost: Cost | null;
  readonly livery: string;
  readonly traits: readonly CardTrait[];
  readonly vitals?: { readonly health: number; readonly maxHealth: number; readonly shield: number; readonly mana: number; readonly maxMana: number };
  readonly statuses: readonly { readonly icon: IconName; readonly text: string }[];
  readonly main: readonly CardStat[];
  readonly more: readonly CardStat[];
  readonly items: readonly ItemId[];
  readonly ring: number | null;
  readonly ability: CardAbility | null;
  readonly foot: readonly string[];
}

export interface CardTrait {
  readonly trait: TraitId;
  readonly name: string;
  readonly count: string | null;
  readonly active: boolean;
  readonly reaches: boolean;
}

export interface CardStat {
  readonly label: string;
  readonly value: string;
  readonly change: 'up' | 'down' | null;
  readonly gift?: { readonly value: string; readonly tier: GiftTier };
}

export interface CardAbility {
  readonly name: string;
  readonly mana: { readonly now: number; readonly max: number } | null;
  readonly lines: readonly (readonly AbilityPart[])[];
}

export const ROLES: Readonly<Record<TemplateId, string>> = {
  tank: 'Tank',
  bruiser: 'Bruiser',
  fighter: 'Fighter',
  skirmisher: 'Skirmisher',
  archer: 'Archer',
  caster: 'Caster',
  support: 'Support',
};

export interface Shopper {
  readonly owned: readonly Star[];
  readonly board: readonly (TraitHolder | null)[];
  readonly gifts: readonly GiftId[];
}

export function shopperOf(player: Owner & { readonly gifts: readonly GiftId[] }, id: UnitId): Shopper {
  return { owned: ownedUnits(player).flatMap(({ unit }) => (unit.unitId === id ? [unit.star] : [])), board: player.board, gifts: player.gifts };
}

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
      active: false,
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
      ...plannedStats(id, stats, stats, stats, NO_PARTS, null),
      items: [],
      ring: null,
      ability: { name: def.ability.name, mana: manaOf(stats), lines: abilityParts(def.ability, casterOf(id, 1, stats.abilityPower)) },
      foot: shopper === undefined ? [] : ownedLine(shopper.owned),
    },
    ...(note === undefined ? {} : { note }),
  };
}

export interface CardOwner {
  readonly board: readonly (TraitHolder | null)[];
  readonly gifts: readonly GiftId[];
  readonly pitsStacks?: number;
}

export function ownedUnitTip(unit: OwnedUnit, ring: number | null = null, owner?: CardOwner, place: Place | null = null, oneRingCorruption = 0): Tip {
  const def = UNITS[unit.unitId];
  const base = baseStats(def, unit.star);
  const items = itemModifiers(unit.items);
  const withItems = finalStats(base, items);
  const row = owner === undefined || place === null || 'bench' in place ? null : place.row;
  const gifts = row === null ? NO_PARTS : giftParts(base, items, owner!.gifts, row);
  const stats = row === null ? withItems : finalStats(base, combineModifiers(items, giftStatModifiers(owner!.gifts, row)));
  const rows = owner === undefined ? [] : traitRows(owner.board, owner.gifts);
  const team = row === null ? null : { gifts: owner!.gifts, units: owner!.board.filter((u) => u !== null) };
  const amp = standingAmp({ unitId: unit.unitId, origin: def.origin, items: unit.items, ring }, team, oneRingCorruption, owner?.pitsStacks ?? 0);
  return {
    title: def.name,
    tone: `cost-${def.cost}`,
    unit: {
      ...rosterHead(unit.unitId, unit.star),
      traits: traitsOf(unit.unitId).map((trait) => {
        const row = rows.find((r) => r.trait === trait && !r.waiting);
        return { trait, name: TRAITS[trait].name, count: row === undefined ? null : String(row.count), active: (row?.level ?? null) !== null, reaches: false };
      }),
      statuses: [],
      ...plannedStats(unit.unitId, stats, base, withItems, gifts, amp),
      items: unit.items,
      ring,
      ability: { name: def.ability.name, mana: manaOf(base), lines: abilityParts(def.ability, casterOf(unit.unitId, unit.star, stats.abilityPower)) },
      foot: ring === null ? [] : [`Bears the One Ring, at Corruption ${ring}.`],
    },
  };
}

type StatKey = 'maxHealth' | 'attackDamage' | 'attackSpeed' | 'armor' | 'magicResist' | 'abilityPower' | 'critChancePct' | 'dodgePct';
const STAT_KEYS: readonly StatKey[] = ['maxHealth', 'attackDamage', 'attackSpeed', 'armor', 'magicResist', 'abilityPower', 'critChancePct', 'dodgePct'];

type GiftParts = Partial<Record<StatKey, { readonly amount: number; readonly tier: GiftTier }>>;
const NO_PARTS: GiftParts = {};

function giftParts(base: Stats, mods: Partial<StatModifiers>, gifts: readonly GiftId[], row: number): GiftParts {
  const without = finalStats(base, mods);
  const all = finalStats(base, combineModifiers(mods, giftStatModifiers(gifts, row)));
  const each = gifts.map((gift) => ({ gift, stats: finalStats(base, combineModifiers(mods, giftStatModifiers([gift], row))) }));
  const parts: { -readonly [K in StatKey]?: { amount: number; tier: GiftTier } } = {};
  for (const key of STAT_KEYS) {
    const amount = all[key] - without[key];
    if (amount <= 0) continue;
    const tier = highestTier(each.filter((g) => g.stats[key] !== without[key]).map((g) => g.gift));
    if (tier !== null) parts[key] = { amount, tier };
  }
  return parts;
}

interface StandingAmp {
  readonly total: number;
  readonly gift: number;
  readonly tier: GiftTier | null;
}

interface AmpHolder {
  readonly unitId: TraitHolder['unitId'];
  readonly origin: OriginId | null;
  readonly items: readonly ItemId[];
  readonly ring: number | null;
}

function standingAmp(unit: AmpHolder, team: { readonly gifts: readonly GiftId[]; readonly units: readonly TraitHolder[] } | null, oneRingCorruption: number, pits: number): StandingAmp {
  const gift = team === null ? 0 : teamGiftAmpPct(team.gifts, team.units);
  const ampGifts = team === null ? [] : team.gifts.filter((id) => teamGiftAmpPct([id], team.units) > 0);
  const traits = team === null ? {} : traitLevelsOf(teamTraitCounts(team.units, team.gifts));
  const total = standingAmpPct(ampSourceOf(unit.origin, unit.items, unit.ring), { traits, giftAmpPct: gift, oneRingCorruption, pits });
  return { total, gift, tier: highestTier(ampGifts) };
}

export interface FightGifts {
  readonly teams: { readonly [T in Team]: readonly TraitHolder[] };
  readonly gifts?: { readonly [T in Team]: readonly GiftId[] };
  readonly oneRingCorruption?: number;
  readonly pits?: { readonly [T in Team]: number };
}

export function fighterTip(unit: UnitState, name: string, events: readonly CombatEvent[] = [], start: Stats = unit.stats, fight?: FightGifts): Tip {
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
  const statuses = statusLines(unit, events);
  const gifts = fight?.gifts?.[unit.team] ?? [];
  const spawn = events.find((e) => e.type === 'spawn' && e.unit === unit.id);
  const row = spawn?.type === 'spawn' && !spawn.summon && roster !== null ? toOffset(perspective(unit.team, spawn.hex)).row : null;
  const parts = row === null || gifts.length === 0 ? NO_PARTS : giftParts(base, {}, gifts, row);
  const team = fight === undefined || unit.summon ? null : { gifts, units: fight.teams[unit.team] };
  const amp = standingAmp({ unitId: unit.unitId as TraitHolder['unitId'], origin: unit.origin, items: unit.items, ring: unit.ring }, team, fight?.oneRingCorruption ?? 0, team === null ? 0 : (fight?.pits?.[unit.team] ?? 0));
  const tally = (tab: 'dealt' | 'taken') => meterRows(events, unit.team, tab).find((r) => r.unit === unit.id)?.total ?? null;
  const dealt = tally('dealt');
  const taken = tally('taken');
  return {
    title: name,
    ...(roster === null ? {} : { tone: `cost-${roster.cost}` }),
    unit: {
      ...head,
      name,
      traits: roster === null ? [] : traitsOf(roster.id).map((trait) => ({ trait, name: TRAITS[trait].name, count: null, active: false, reaches: false })),
      vitals: { health: Math.ceil(unit.health), maxHealth: Math.round(stats.maxHealth), shield: Math.round(unit.statuses.shield), mana: Math.floor(unit.mana), maxMana: base.maxMana },
      statuses,
      main: [
        stat('Attack', stats.attackDamage, start.attackDamage, 0, parts.attackDamage),
        stat('Atk speed', stats.attackSpeed, start.attackSpeed, 2, parts.attackSpeed),
        stat('Ability pw.', stats.abilityPower, start.abilityPower, 0, parts.abilityPower),
        range(stats.range, roster !== null ? MELEE_TEMPLATES.has(roster.template) : stats.range <= 1),
      ],
      more: [...moreStats(stats, start, false, parts), ...ampStat(amp)],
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

function plannedStats(id: UnitId, stats: Stats, base: Stats, withItems: Stats, gifts: GiftParts, amp: StandingAmp | null): Pick<UnitCard, 'main' | 'more'> {
  const melee = MELEE_TEMPLATES.has(UNITS[id].template);
  return {
    main: [
      stat('Health', stats.maxHealth, base.maxHealth, 0, gifts.maxHealth, withItems.maxHealth),
      stat('Attack', stats.attackDamage, base.attackDamage, 0, gifts.attackDamage, withItems.attackDamage),
      stat('Atk speed', stats.attackSpeed, base.attackSpeed, 2, gifts.attackSpeed, withItems.attackSpeed),
      range(stats.range, melee),
    ],
    more: [...moreStats(stats, base, true, gifts, withItems), ...(amp === null ? [] : ampStat(amp))],
  };
}

function moreStats(stats: Stats, base: Stats, withPower: boolean, gifts: GiftParts = NO_PARTS, marked: Stats = stats): CardStat[] {
  const pct = (label: string, key: 'critChancePct' | 'dodgePct') => ({
    ...stat(label, stats[key], base[key], 0, gifts[key], marked[key]),
    value: `${Math.round(stats[key])}%`,
    ...(gifts[key] === undefined || Math.round(gifts[key].amount) <= 0 ? {} : { gift: { value: `+${Math.round(gifts[key].amount)}%`, tier: gifts[key].tier } }),
  });
  return [
    stat('Armor', stats.armor, base.armor, 0, gifts.armor, marked.armor),
    stat('MR', stats.magicResist, base.magicResist, 0, gifts.magicResist, marked.magicResist),
    ...(withPower ? [stat('AP', stats.abilityPower, base.abilityPower, 0, gifts.abilityPower, marked.abilityPower)] : []),
    pct('Crit', 'critChancePct'),
    ...(stats.dodgePct > 0 ? [pct('Dodge', 'dodgePct')] : []),
  ];
}

function ampStat(amp: StandingAmp): CardStat[] {
  if (amp.total <= 0) return [];
  return [
    {
      label: 'Amp',
      value: `${Math.round(amp.total)}%`,
      change: null,
      ...(amp.gift <= 0 || amp.tier === null ? {} : { gift: { value: `+${Math.round(amp.gift)}%`, tier: amp.tier } }),
    },
  ];
}

function stat(label: string, value: number, before: number, digits = 0, gift?: GiftParts[StatKey], compared = value): CardStat {
  const shown = digits === 0 ? Math.round(value).toLocaleString('en-US') : value.toFixed(digits);
  const was = digits === 0 ? Math.round(before) : Number(before.toFixed(digits));
  const now = digits === 0 ? Math.round(compared) : Number(compared.toFixed(digits));
  const part = gift === undefined ? 0 : digits === 0 ? Math.round(gift.amount) : Number(Number(gift.amount.toFixed(9)).toFixed(digits));
  return {
    label,
    value: shown,
    change: now > was ? 'up' : now < was ? 'down' : null,
    ...(gift === undefined || part <= 0 ? {} : { gift: { value: `+${digits === 0 ? part.toLocaleString('en-US') : part.toFixed(digits)}`, tier: gift.tier } }),
  };
}

function range(hexes: number, melee: boolean): CardStat {
  if (!melee) return { label: 'Range', value: String(hexes), change: null };
  return { label: hexes <= 1 ? 'Range' : `Range ${hexes}`, value: 'Melee', change: null };
}

function ownedLine(owned: readonly Star[]): string[] {
  if (owned.length === 0) return [];
  const ones = owned.filter((s) => s === 1).length;
  const short = ones % MERGE_SIZE;
  const more = ones === 0 ? '' : short === 0 ? ' · they make a 2★ once the fight ends' : ` · ${MERGE_SIZE - short} more for 2★`;
  return [`You own ${owned.length}${more}`];
}

function hexColour(colour: number): string {
  return `#${colour.toString(16).padStart(6, '0')}`;
}

export function actionTip(title: string, what: string, reason: string | null, key?: string): Tip {
  return {
    title,
    body: [{ text: what }],
    ...(key === undefined ? {} : { key }),
    ...(reason === null ? {} : { note: { text: reason, reason: true } }),
  };
}

export function goldTip(income: IncomeView): Tip {
  const { columns, rows, totals } = income;
  return {
    title: 'Gold',
    ...(income.note === null ? {} : { body: [{ text: income.note }] }),
    income: { title: 'Next round', columns, rows, totals },
    steps: [income.interest],
  };
}

export function streakTip(streak: Streak): Tip {
  return { title: `${streak.kind === 'win' ? 'Win' : 'Loss'} streak · ${streak.length}`, steps: [streakSteps(streak)] };
}

export function textTip(title: string, ...lines: string[]): Tip {
  return { title, body: lines.map((text) => ({ text })) };
}
