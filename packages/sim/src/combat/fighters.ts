// The units of a fight as they start it, and what they are (docs/sim-spec.md sections 6.2, 7 and
// 12): stats with the bonuses from traits, items, Gifts and the One Ring that hold for the whole
// fight, origins and classes, and the item effects each unit carries. No random draws: the fight
// itself is in combat.ts.

import { GIFTS, type GiftCombat, type GiftId } from '../data/gifts.js';
import { ITEMS, type ItemEffect, type ItemId } from '../data/items.js';
import { MONSTERS, type FighterId, type MonsterId } from '../data/monsters.js';
import { RING } from '../data/ring.js';
import { MELEE_TEMPLATES } from '../data/templates.js';
import type { ClassId, OriginId } from '../data/traits.js';
import { SUMMONS, UNITS, type AbilityDef, type Cost, type SummonId, type UnitDef, type UnitId } from '../data/units.js';
import { BOARD_ROWS, distance, fromPlacement, type Hex } from '../hex.js';
import type { Star, Team } from '../types.js';
import type { PlacedUnit, UnitState } from './combat.js';
import { itemEffects, itemModifiers } from './items.js';
import type { AmpSource } from './modifiers.js';
import { startingSlots } from './order.js';
import { baseStats, combineModifiers, finalStats, monsterStats, type BaseStats, type StatModifiers } from './stats.js';
import { Statuses } from './statuses.js';
import { toTicks } from './time.js';
import { activeTrait, traitCounts, traitLevelsOf, traitModifiers, type TraitCounts, type TraitLevels } from './traits.js';

export const HALF_ROWS = BOARD_ROWS / 2;

export interface ItemEffectState<E extends ItemEffect = ItemEffect> {
  readonly effect: E;
  readonly pct: number;
  uses: number;
}

export type Unit = { -readonly [K in Exclude<keyof UnitState, 'statuses'>]: UnitState[K] } & {
  readonly statuses: Statuses;
  busyUntil: number;
  readonly melee: boolean;
  flankCharged: boolean;
  targetsFarthest: boolean;
  nextAttackTick: number;
  readonly ability: AbilityDef | null;
  readonly cost: Cost;
  castingUntil: number;
  claim: Hex | null;
  readonly classes: readonly ClassId[];
  readonly large: boolean;
  readonly shopCost: number;
  readonly staticBonus: Partial<StatModifiers>;
  readonly effects: readonly ItemEffectState[];
  readonly effectsByKind: EffectsByKind;
  auraShredPct: number;
  auraHastePct: number;
  readonly wraith: boolean;
  archerStacks: number;
  readonly drawback: number;
  readonly betrayUntil: number;
  hunts: Unit | null;
  tauntUntil: number;
  displacedUntil: number;
};

type EffectsByKind = { readonly [K in ItemEffect['kind']]?: readonly ItemEffectState<Extract<ItemEffect, { kind: K }>>[] };

export type TeamGift = GiftCombat & { readonly id: GiftId };

export interface TeamSetup {
  readonly traits: TraitLevels;
  readonly gifts: readonly TeamGift[];
  readonly giftMana: number;
  readonly pits: number;
}

export interface TraitHolder {
  readonly unitId: FighterId;
  readonly items: readonly ItemId[];
}

export function teamTraitCounts(units: readonly TraitHolder[], giftIds: readonly GiftId[]): TraitCounts {
  const crests = giftIds.flatMap((id) => GIFTS[id].combat?.crest ?? []);
  const unitIds = units.map((u) => u.unitId).filter(isUnitId);
  const nine = units.flatMap((u) => (isUnitId(u.unitId) && wearsNine(u.items) ? [{ unitId: u.unitId, trait: 'nazgul' as const }] : []));
  return traitCounts(unitIds, crests, nine);
}

export function teamSetup(placements: readonly PlacedUnit[], giftIds: readonly GiftId[], pits = 0): TeamSetup {
  const gifts = giftIds.flatMap((id): TeamGift[] => {
    const combat = GIFTS[id].combat;
    return combat === undefined ? [] : [{ ...combat, id }];
  });
  return {
    traits: traitLevelsOf(teamTraitCounts(placements, giftIds)),
    gifts,
    giftMana: gifts.reduce((mana, g) => mana + (g.startMana ?? 0), 0),
    pits,
  };
}

export function giftAmpPct(gifts: readonly GiftCombat[], units: readonly Unit[]): number {
  return ampFromGifts(gifts, new Set(units.flatMap(originsOf)).size);
}

export function teamGiftAmpPct(giftIds: readonly GiftId[], units: readonly TraitHolder[]): number {
  const gifts = giftIds.flatMap((id) => GIFTS[id].combat ?? []);
  return ampFromGifts(gifts, new Set(units.flatMap(holderOrigins)).size);
}

function ampFromGifts(gifts: readonly GiftCombat[], origins: number): number {
  return gifts.reduce((pct, g) => pct + (g.damageAmpPct ?? 0) + (g.damageAmpPctPerOrigin ?? 0) * origins, 0);
}

function holderOrigins({ unitId, items }: TraitHolder): OriginId[] {
  const origin = isUnitId(unitId) ? UNITS[unitId].origin : null;
  return [...(origin === null ? [] : [origin]), ...(wearsNine(items) ? (['nazgul'] as const) : [])];
}

export function giftStatModifiers(giftIds: readonly GiftId[], row: number): StatModifiers {
  return giftModifiers(giftIds.flatMap((id) => GIFTS[id].combat ?? []), row);
}

export function giftReaches(gift: GiftCombat, row: number, base: BaseStats): boolean {
  return (gift.stats !== undefined && giftAppliesTo(gift, row)) || ((gift.startMana ?? 0) > 0 && base.startMana < base.maxMana);
}

export interface Arrival {
  readonly id: number;
  readonly team: Team;
  readonly slot: number;
  readonly stage: number;
  readonly setup: TeamSetup;
  readonly placements: readonly PlacedUnit[];
}

export function createUnit(p: PlacedUnit, { id, team, slot, stage, setup, placements }: Arrival): Unit {
  const fighter = isUnitId(p.unitId)
    ? unitFighter(UNITS[p.unitId], p.star, setup, p.row === HALF_ROWS - 1, p.items)
    : monsterFighter(p.unitId, stage);
  const { base } = fighter;
  const ring = p.ring ?? null;
  const drawback = ring === null ? 0 : ring - (samNextTo(placements, p) ? RING.samRelief : 0);
  let staticBonus = combineModifiers(fighter.staticBonus, giftModifiers(setup.gifts, p.row));
  if (ring !== null && drawback >= RING.burden.from) {
    const pct = RING.burden.healthPctPerPoint * (drawback - RING.burden.from + 1);
    const lost = Math.round((finalStats(base, staticBonus).maxHealth * pct) / 100);
    staticBonus = combineModifiers(staticBonus, { health: -lost });
  }
  const stats = finalStats(base, staticBonus);
  const effects = itemEffects(p.items, fighter.origin).map(({ effect, pct }) => ({ effect, pct, uses: 0 }));
  const hobbit = fighter.origin === 'hobbit' ? activeTrait(setup.traits, 'hobbit') : undefined;
  return {
    ...startOfFight(),
    id,
    unitId: p.unitId,
    team,
    origin: fighter.origin,
    star: p.star,
    summon: false,
    slot,
    hex: fromPlacement(team, p),
    health: stats.maxHealth,
    mana: Math.min(base.startMana + setup.giftMana, base.maxMana),
    base,
    stats,
    targetsFarthest: setup.traits.burglar !== undefined && fighter.classes.includes('burglar'),
    melee: fighter.melee,
    shrugs: hobbit?.shrugs ?? 0,
    ability: fighter.ability,
    cost: fighter.cost,
    shopCost: fighter.shopCost,
    classes: fighter.classes,
    large: fighter.large,
    staticBonus,
    items: [...p.items],
    effects,
    effectsByKind: byKind(effects),
    wraith: wearsNine(p.items),
    ring,
    drawback,
    betrayUntil: ring !== null && drawback >= RING.betrayal.at ? 1 + toTicks(RING.betrayal.seconds) : 0,
  };
}

export function createSummon(id: number, team: Team, slot: number, unitId: SummonId, hex: Hex, base: BaseStats): Unit {
  return {
    ...startOfFight(),
    id,
    unitId,
    team,
    origin: SUMMONS[unitId].origin,
    star: 1,
    summon: true,
    slot,
    hex,
    health: base.maxHealth,
    mana: 0,
    base,
    stats: finalStats(base, {}),
    targetsFarthest: false,
    melee: base.range < 2,
    shrugs: 0,
    ability: null,
    cost: 1,
    shopCost: 0,
    classes: [],
    large: false,
    staticBonus: {},
    items: [],
    effects: [],
    effectsByKind: {},
    wraith: false,
    ring: null,
    drawback: 0,
    betrayUntil: 0,
  };
}

export function preyAmong(units: readonly Unit[]): Unit | null {
  let best: Unit | null = null;
  for (const u of units) {
    if (!u.alive || u.summon) continue;
    if (best === null || comparePrey(u, best) < 0) best = u;
  }
  return best;
}

function comparePrey(a: Unit, b: Unit): number {
  const bearer = (u: Unit) => (u.ring === null ? 0 : 1);
  return bearer(b) - bearer(a) || compareCarry(a, b);
}

export function compareCarry(a: Unit, b: Unit): number {
  return (
    b.items.length - a.items.length ||
    b.shopCost - a.shopCost ||
    b.star - a.star ||
    b.stats.maxHealth - a.stats.maxHealth ||
    a.slot - b.slot
  );
}

export function preyOf(units: readonly PlacedUnit[], gifts: readonly GiftId[], stage = 1, pits = 0): number | null {
  const prey = preyAmong(boardUnits(units, gifts, stage, pits).units);
  return prey === null ? null : prey.id;
}

export function boardUnits(units: readonly PlacedUnit[], gifts: readonly GiftId[], stage: number, pits: number): { units: Unit[]; setup: TeamSetup } {
  const setup = teamSetup(units, gifts, pits);
  const slots = startingSlots(units);
  return { units: units.map((p, i) => createUnit(p, { id: i, team: 'A', slot: slots[i]!, stage, setup, placements: units })), setup };
}

function startOfFight() {
  return {
    target: null,
    alive: true,
    statuses: new Statuses(),
    busyUntil: 0,
    nextAttackTick: 1,
    castingUntil: 0,
    claim: null,
    flankCharged: false,
    auraShredPct: 0,
    auraHastePct: 0,
    archerStacks: 0,
    hunts: null,
    taunter: null,
    tauntUntil: 0,
    displacedUntil: 0,
  };
}

const NO_EFFECTS: readonly never[] = [];

export function effectsOf<K extends ItemEffect['kind']>(unit: Unit, kind: K): readonly ItemEffectState<Extract<ItemEffect, { kind: K }>>[] {
  return unit.effectsByKind[kind] ?? NO_EFFECTS;
}

function byKind(effects: readonly ItemEffectState[]): EffectsByKind {
  const groups: { [K in ItemEffect['kind']]?: ItemEffectState[] } = {};
  for (const state of effects) (groups[state.effect.kind] ??= []).push(state);
  return groups as EffectsByKind;
}

export function isUnitId(id: FighterId | SummonId): id is UnitId {
  return Object.hasOwn(UNITS, id);
}

export function isSummonId(id: FighterId | SummonId): id is SummonId {
  return Object.hasOwn(SUMMONS, id);
}

export function originsOf(unit: Unit): OriginId[] {
  return [...(unit.origin === null ? [] : [unit.origin]), ...(unit.wraith ? (['nazgul'] as const) : [])];
}

export function hasOrigin(unit: Unit, origin: OriginId): boolean {
  return unit.origin === origin || (origin === 'nazgul' && unit.wraith);
}

export function isNazgul(unit: Unit): boolean {
  return hasOrigin(unit, 'nazgul');
}

interface Fighter {
  readonly base: BaseStats;
  readonly staticBonus: Partial<StatModifiers>;
  readonly origin: OriginId | null;
  readonly classes: readonly ClassId[];
  readonly ability: AbilityDef | null;
  readonly cost: Cost;
  readonly shopCost: number;
  readonly large: boolean;
  readonly melee: boolean;
}

function unitFighter(def: UnitDef, star: Star, { traits, pits }: TeamSetup, inFrontRow: boolean, items: readonly ItemId[]): Fighter {
  return {
    base: baseStats(def, star),
    staticBonus: combineModifiers(traitModifiers(def, traits, inFrontRow, pits), itemModifiers(items)),
    origin: def.origin,
    classes: def.classes,
    ability: def.ability,
    cost: def.cost,
    shopCost: def.cost,
    large: def.large === true,
    melee: MELEE_TEMPLATES.has(def.template),
  };
}

function monsterFighter(id: MonsterId, stage: number): Fighter {
  const def = MONSTERS[id];
  const base = monsterStats(def, stage);
  return {
    base,
    staticBonus: {},
    origin: null,
    classes: [],
    ability: def.ability ?? null,
    cost: def.cost,
    shopCost: 0,
    large: def.large === true,
    melee: base.range < 2,
  };
}

function giftModifiers(gifts: readonly GiftCombat[], row: number): StatModifiers {
  return combineModifiers(...gifts.flatMap((g) => (g.stats !== undefined && giftAppliesTo(g, row) ? [g.stats] : [])));
}

function giftAppliesTo({ who }: GiftCombat, row: number): boolean {
  return who === undefined || who === 'all' || row === (who === 'front' ? HALF_ROWS - 1 : 0);
}

export function ampSourceOf(origin: OriginId | null, items: readonly ItemId[], ring: number | null): AmpSource {
  const ninePctPerCorruption = items.reduce((pct, id) => {
    const effect = ITEMS[id].effect;
    return pct + (effect?.kind === 'nazgul' ? effect.damagePctPerCorruption : 0);
  }, 0);
  return { origin, nazgul: origin === 'nazgul' || wearsNine(items), ring, ninePctPerCorruption };
}

function wearsNine(items: readonly ItemId[]): boolean {
  return items.some((id) => ITEMS[id].effect?.kind === 'nazgul');
}

function samNextTo(placements: readonly PlacedUnit[], p: PlacedUnit): boolean {
  return placements.some((q) => q.unitId === 'sam' && q !== p && distance(fromPlacement('A', q), fromPlacement('A', p)) === 1);
}
