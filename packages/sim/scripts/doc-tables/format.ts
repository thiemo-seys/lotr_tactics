// Formatting shared by the generated doc tables, and the checks on the numbers in text written by hand.

import type { ItemStats } from '../../src/data/items.js';
import { MONSTERS, type MonsterId } from '../../src/data/monsters.js';
import type { TemplateId } from '../../src/data/templates.js';
import { TRAITS, type TraitId } from '../../src/data/traits.js';
import type { AbilityDef, AbilityStep, BuffStat, Effect, Selector, UnitSelector } from '../../src/data/units.js';

/** "1 / 2 / 4", or with a sign and unit, "+20% / +45%". */
export const slash = (values: readonly number[], prefix = '', suffix = '') => values.map((v) => `${prefix}${v}${suffix}`).join(' / ');

/** An ability number as the docs write it: 60 (percent of D, S or H) is "0.6", 100 is "1.0". */
export const multiple = (pct: number) => (pct % 10 === 0 ? (pct / 100).toFixed(1) : (pct / 100).toString());

/** Attack Speed with two decimals, "0.60". */
export const speed = (value: number) => value.toFixed(2);

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const templateName = (id: TemplateId) => capitalise(id);

export const traitName = (id: TraitId) => TRAITS[id].name;

/** "1", or a range such as "4–6". */
export const span = (from: number, to: number) => (from === to ? `${from}` : `${from}–${to}`);

/** "a" or "an" before a word. */
export const article = (word: string) => (/^[AEIOU]/i.test(word) ? 'an' : 'a');

/** A list in prose: "a", "a and b", "a, b and c". */
export const and = (parts: readonly string[]) =>
  parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

const BUFF_STATS: Readonly<Record<BuffStat, (n: number) => string>> = {
  attackDamagePct: (n) => `+${n}% Attack Damage`,
  attackSpeedPct: (n) => `+${n}% Attack Speed`,
  armor: (n) => `+${n} Armor`,
  magicResist: (n) => `+${n} Magic Resist`,
  abilityPower: (n) => `+${n} Ability Power`,
};

export const buffText = (stat: BuffStat, amount: number) => BUFF_STATS[stat](amount);

/** Item and Gift stats in prose: "+20 Armor and Magic Resist", "+300 Health and +30 Armor and Magic Resist". */
export function statsText(stats: ItemStats): string {
  const parts: string[] = [];
  if (stats.health) parts.push(`+${stats.health} Health`);
  if (stats.attackDamagePct) parts.push(`+${stats.attackDamagePct}% Attack Damage`);
  if (stats.attackSpeedPct) parts.push(`+${stats.attackSpeedPct}% Attack Speed`);
  if (stats.armor && stats.armor === stats.magicResist) parts.push(`+${stats.armor} Armor and Magic Resist`);
  else {
    if (stats.armor) parts.push(`+${stats.armor} Armor`);
    if (stats.magicResist) parts.push(`+${stats.magicResist} Magic Resist`);
  }
  if (stats.abilityPower) parts.push(`+${stats.abilityPower} Ability Power`);
  if (stats.critChancePct) parts.push(`+${stats.critChancePct}% Crit Chance`);
  return parts.join(' and ');
}

const effectsOf = (steps: readonly AbilityStep[]): Effect[] => steps.flatMap((s) => ('effects' in s ? s.effects : effectsOf(s.steps)));

/** How an ability's timing table names its delivery: a dash, charge or pull in place of its strike. */
export function timingDelivery(ability: AbilityDef): string {
  const effects = effectsOf(ability.steps);
  if (effects.some((e) => e.kind === 'dashAdjacentTo')) return 'dash';
  if (effects.some((e) => e.kind === 'dashThroughLine')) return 'charge';
  if (effects.some((e) => e.kind === 'pull')) return 'pull';
  return ability.delivery;
}

/** How the specs name an ability's delivery: "strike", "projectile", "lob", "strike, dash", "strike, charge" or "strike, pull". */
export function specDelivery(ability: AbilityDef): string {
  const shown = timingDelivery(ability);
  return shown === ability.delivery ? shown : `${ability.delivery}, ${shown}`;
}

export const seconds = (value: number) => `${value} s`;

/** A monster's name, plural for more than one: "Moria goblins", "Cave Troll". */
export const monsterName = (id: MonsterId, count: number) => `${MONSTERS[id].name}${count === 1 ? '' : 's'}`;

/** A monster's name in a list of monsters: "2 Moria goblins", "1 goblin archer", "Cave Troll". */
export function monsterCount(id: MonsterId, count: number): string {
  if (count === 1 && MONSTERS[id].large) return MONSTERS[id].name;
  // Common nouns go lower case inside a list; names such as Warg and Moria keep their capitals.
  const name = monsterName(id, count);
  return `${count} ${id === 'goblin-archer' ? name.toLowerCase() : name}`;
}

// The check on hand-written ability text.

/** The cone's size in hexes (sim-spec 10.4), which the docs give though the data has no number for it. */
const CONE_HEXES = 6;

function selectorNumbers(select: Selector | UnitSelector): number[] {
  switch (select.kind) {
    case 'farthestEnemyWithin':
    case 'lowestHealthPctAllyWithin':
    case 'alliesWithin':
    case 'enemiesWithin':
      return [select.radius];
    case 'nearestEnemies':
    case 'lowestHealthPctAllies':
      return [select.count];
    case 'area':
      return [select.radius, ...('radius' in select.around ? [select.around.radius] : select.around.kind === 'throwLanding' ? [] : selectorNumbers(select.around))];
    case 'line':
      return select.length === 'edge' ? [] : [select.length];
    case 'cone':
      return [CONE_HEXES];
    case 'bounce':
      return [select.count, select.jump];
    default:
      return [];
  }
}

/**
 * The numbers an ability's text may give, and those it must: its values, durations and counts. A
 * bonus against an origin may be put in words ("double"), so it isn't required.
 */
export function abilityNumbers(ability: AbilityDef): { allowed: Set<number>; required: Set<number> } {
  const allowed = new Set<number>();
  const required = new Set<number>();
  const need = (...values: number[]) => values.forEach((v) => (allowed.add(v), required.add(v)));
  const allow = (...values: number[]) => values.forEach((v) => allowed.add(v));
  const walk = (steps: readonly AbilityStep[]) => {
    for (const step of steps) {
      if (!('effects' in step)) {
        need(step.delaySeconds);
        walk(step.steps);
        continue;
      }
      allow(...selectorNumbers(step.select));
      for (const effect of step.effects) {
        switch (effect.kind) {
          case 'damage':
            need(effect.pct / 100);
            if (effect.hits) need(effect.hits);
            if (effect.bonusVs) allow(effect.bonusVs.pct, effect.bonusVs.pct / 100);
            if (effect.killBuff) need(effect.killBuff.amount);
            break;
          case 'shield':
          case 'heal':
            need(effect.pct / 100);
            if (effect.kind === 'shield' && effect.seconds !== undefined) need(effect.seconds);
            break;
          case 'healFromDamage':
            need(effect.pct);
            break;
          case 'stun':
          case 'untargetable':
          case 'stunImmune':
            need(effect.seconds);
            break;
          case 'slow':
          case 'reduce':
            need(effect.pct, effect.seconds);
            if (effect.kind === 'reduce' && effect.bonusVs) allow(effect.bonusVs.pct, effect.bonusVs.pct / 100);
            break;
          case 'buff':
            need(effect.amount);
            if (effect.seconds !== undefined) need(effect.seconds);
            break;
          case 'drainMana':
            need(effect.amount);
            break;
          case 'despair':
            need(effect.pct, effect.seconds);
            break;
          case 'grace':
            need(effect.pct / 100, effect.seconds);
            break;
          case 'poison':
            need(effect.pct / 100, effect.seconds, effect.woundedPct);
            break;
          case 'summon':
            need(effect.count);
            break;
          case 'taunt':
          case 'silence':
            need(effect.seconds);
            break;
          case 'knockback':
            need(effect.hexes);
            break;
          case 'execute':
            need(effect.belowPct);
            break;
          case 'throw':
            allow(effect.near.radius);
            break;
          default:
            break;
        }
      }
    }
  };
  walk(ability.steps);
  if (ability.passive) need(ability.passive.pct);
  return { allowed, required };
}

/** The numbers in some prose, leaving out section numbers such as "section 10.3". */
export function numbersIn(text: string): number[] {
  const prose = text.replace(/sections? \d+(\.\d+)?( and \d+(\.\d+)?)?/g, '').replace(/step \d+/g, '');
  return [...prose.matchAll(/(?<![\w.])\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
}

/** What is wrong with an ability's hand-written text, measured against its data. */
export function abilityTextProblems(text: string, ability: AbilityDef, named: boolean): string[] {
  const problems: string[] = [];
  if (named && !text.includes(`**${ability.name}:**`)) problems.push(`doesn't name the ability ${ability.name}`);
  const { allowed, required } = abilityNumbers(ability);
  const found = numbersIn(text);
  const extra = found.filter((n) => !allowed.has(n));
  const missing = [...required].filter((n) => !found.includes(n));
  if (extra.length > 0) problems.push(`gives ${extra.join(', ')}, which the data doesn't have`);
  if (missing.length > 0) problems.push(`leaves out ${missing.join(', ')} from the data`);
  return problems;
}

/** Every number in some data, however deep. */
export function numbersOf(data: unknown): number[] {
  if (typeof data === 'number') return [data];
  if (data === null || typeof data !== 'object') return [];
  return Object.values(data).flatMap(numbersOf);
}

/** What is wrong with the numbers in a row written by hand, measured against the numbers it may and must give. */
export function rowNumberProblems(text: string, allowed: readonly number[], required: readonly number[]): string[] {
  const found = numbersIn(text);
  // Tick 0 is combat start, not a number from the data.
  const extra = found.filter((n) => n !== 0 && !allowed.includes(n) && !required.includes(n));
  const missing = required.filter((n) => !found.includes(n));
  return [
    ...(extra.length > 0 ? [`gives ${extra.join(', ')}, which the data doesn't have`] : []),
    ...(missing.length > 0 ? [`leaves out ${missing.join(', ')} from the data`] : []),
  ];
}
