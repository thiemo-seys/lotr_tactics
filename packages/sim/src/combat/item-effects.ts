import type { ItemEffect } from '../data/items.js';
import type { Selector } from '../data/units.js';
import { distance } from '../hex.js';
import { effectsOf, type Unit } from './fighters.js';
import { buff, heal, itemDamage, shield, status, type Happening, type UnitsFor } from './happenings.js';
import { toTicks } from './time.js';

const NEARBY_ALLIES: Selector = { kind: 'alliesWithin', radius: 1 };
const LOWEST_ALLY: Selector = { kind: 'lowestHealthPctAllies', count: 1 };

function shieldPulse(unit: Unit, effect: Extract<ItemEffect, { kind: 'shieldPulse' }>, pct: number, unitsFor: UnitsFor): Happening[] {
  return unitsFor(unit, { kind: 'alliesWithin', radius: effect.radius }).map((ally) => shield(unit, ally, (effect.amount * pct) / 100, effect.seconds));
}

// The unit's items act in the order it holds them, whatever their kind.
export function itemsAtStart(unit: Unit, unitsFor: UnitsFor): Happening[] {
  return unit.effects.flatMap(({ effect, pct }): Happening[] => {
    switch (effect.kind) {
      case 'startShield':
        return unitsFor(unit, NEARBY_ALLIES).map((ally) => shield(unit, ally, effect.amount, effect.seconds));
      case 'shieldPulse':
        return shieldPulse(unit, effect, pct, unitsFor);
      case 'startBuff':
        return unitsFor(unit, NEARBY_ALLIES).map((ally) => buff(unit, ally, effect.stat, effect.amount));
      case 'startStunImmune':
        return [status(unit, unit, { kind: 'stunImmune', seconds: effect.seconds })];
      default:
        return [];
    }
  });
}

export function opensWithStun(unit: Unit): boolean {
  return effectsOf(unit, 'startStun').length > 0;
}

export function openingStuns(unit: Unit, unitsFor: UnitsFor): Happening[] {
  return effectsOf(unit, 'startStun').flatMap(({ effect }) => {
    const enemy = unitsFor(unit, { kind: 'farthestEnemy' })[0];
    return enemy === undefined ? [] : [status(unit, enemy, { kind: 'stun', seconds: effect.seconds })];
  });
}

// One at a time, in the order the unit holds its items, whatever their kind: each is worked out
// once the one before has been applied, so a heal pulse picks its ally after the unit's own regen.
export function* itemsEachSecond(unit: Unit, tick: number, unitsFor: UnitsFor): Generator<Happening> {
  for (const { effect, pct } of unit.effects) {
    if (effect.kind === 'regen') yield heal(unit, unit, (unit.stats.maxHealth * effect.maxHealthPct) / 100);
    if (effect.kind === 'shieldPulse' && tick % toTicks(effect.everySeconds) === 0) yield* shieldPulse(unit, effect, pct, unitsFor);
    if (effect.kind === 'healPulse' && tick % toTicks(effect.everySeconds) === 0) {
      const ally = unitsFor(unit, LOWEST_ALLY)[0];
      if (ally !== undefined) yield heal(unit, ally, (effect.amount * pct) / 100);
    }
    if (effect.kind !== 'burn') continue;
    for (const enemy of unitsFor(unit, { kind: 'adjacentEnemies' })) {
      yield itemDamage(unit, enemy, (unit.stats.maxHealth * effect.maxHealthPct) / 100, 'magic');
    }
  }
}

export function attackMana(unit: Unit): number {
  return effectsOf(unit, 'manaOnAttack').reduce((mana, { effect }) => mana + effect.amount, 0);
}

export function attackStacks(unit: Unit): Happening[] {
  const stacks: Happening[] = [];
  for (const state of effectsOf(unit, 'stackOnAttack')) {
    const { effect } = state;
    if (state.uses >= effect.maxStacks) continue;
    state.uses++;
    stacks.push(buff(unit, unit, effect.stat, effect.amount));
  }
  return stacks;
}

export interface ExtraAttack {
  readonly target: Unit;
  readonly damagePct: number;
}

// Extra attacks go at the nearest other enemies in range, chosen as the attack fires.
export function extraAttacks(unit: Unit, target: Unit, unitsFor: UnitsFor): ExtraAttack[] {
  const bows = effectsOf(unit, 'extraAttack');
  if (bows.length === 0) return [];
  const others = unitsFor(unit, { kind: 'nearestEnemies', count: Infinity }).filter((u) => u !== target && distance(u.hex, unit.hex) <= unit.stats.range);
  return bows.flatMap(({ effect }, i) => {
    const other = others[i];
    return other === undefined ? [] : [{ target: other, damagePct: effect.damagePct }];
  });
}

export function reflections(holder: Unit, attacker: Unit, dealt: number): Happening[] {
  if (dealt <= 0) return [];
  return effectsOf(holder, 'reflect').map(({ effect }) => itemDamage(holder, attacker, (dealt * effect.pct) / 100, 'magic'));
}

export function healsFromDamage(source: Unit, amount: number): Happening[] {
  return effectsOf(source, 'healOnDamage').map(({ effect }) => heal(source, source, (amount * effect.pct) / 100));
}

// One at a time: each low-Health effect is checked once the one before has been applied, and acts
// once a fight.
export function* lowHealthEffects(unit: Unit): Generator<Happening> {
  for (const state of effectsOf(unit, 'lowHealth')) {
    const { effect } = state;
    if (state.uses > 0 || unit.health * 100 >= unit.stats.maxHealth * effect.belowPct) continue;
    state.uses = 1;
    if (effect.untargetableSeconds !== undefined) yield status(unit, unit, { kind: 'untargetable', seconds: effect.untargetableSeconds });
    if (effect.shield !== undefined) yield shield(unit, unit, (unit.stats.maxHealth * effect.shield.maxHealthPct) / 100, effect.shield.seconds);
    yield buff(unit, unit, effect.buff.stat, effect.buff.amount);
  }
}

export function killBuffs(killer: Unit): Happening[] {
  if (!killer.alive) return [];
  return effectsOf(killer, 'buffOnKill').map(({ effect }) => buff(killer, killer, effect.stat, effect.amount));
}

export function healsOnCast(unit: Unit): boolean {
  return effectsOf(unit, 'healOnCast').length > 0;
}

// One at a time: each heal picks its ally once the one before has been applied.
export function* castHeals(unit: Unit, unitsFor: UnitsFor): Generator<Happening> {
  for (const { effect } of effectsOf(unit, 'healOnCast')) {
    const ally = unitsFor(unit, LOWEST_ALLY)[0];
    if (ally !== undefined) yield heal(unit, ally, effect.amount);
  }
}

export function critsAbilities(unit: Unit): boolean {
  return effectsOf(unit, 'abilityCrit').length > 0;
}
