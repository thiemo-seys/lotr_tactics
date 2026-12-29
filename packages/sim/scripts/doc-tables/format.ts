import type { ItemStats } from '../../src/data/items.js';
import { MONSTERS, type MonsterId } from '../../src/data/monsters.js';
import type { TemplateId } from '../../src/data/templates.js';
import { TRAITS, type TraitId } from '../../src/data/traits.js';
import type { AbilityDef, AbilityStep, BuffStat, Effect, Selector, UnitSelector } from '../../src/data/units.js';

export const slash = (values: readonly number[], prefix = '', suffix = '') => values.map((v) => `${prefix}${v}${suffix}`).join(' / ');

export const multiple = (pct: number) => (pct % 10 === 0 ? (pct / 100).toFixed(1) : (pct / 100).toString());

export const speed = (value: number) => value.toFixed(2);

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const templateName = (id: TemplateId) => capitalise(id);

export const traitName = (id: TraitId) => TRAITS[id].name;

export const span = (from: number, to: number) => (from === to ? `${from}` : `${from}–${to}`);

export const article = (word: string) => (/^[AEIOU]/i.test(word) ? 'an' : 'a');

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

export function timingDelivery(ability: AbilityDef): string {
  const effects = effectsOf(ability.steps);
  if (effects.some((e) => e.kind === 'dashAdjacentTo')) return 'dash';
  if (effects.some((e) => e.kind === 'dashThroughLine')) return 'charge';
  if (effects.some((e) => e.kind === 'pull')) return 'pull';
  if (effects.some((e) => e.kind === 'slide')) return 'slide';
  return ability.delivery;
}

export function specDelivery(ability: AbilityDef): string {
  const shown = timingDelivery(ability);
  return shown === ability.delivery ? shown : `${ability.delivery}, ${shown}`;
}

export const seconds = (value: number) => `${value} s`;

export const monsterName = (id: MonsterId, count: number) => `${MONSTERS[id].name}${count === 1 ? '' : 's'}`;

export function monsterCount(id: MonsterId, count: number): string {
  if (count === 1 && MONSTERS[id].large) return MONSTERS[id].name;
  const name = monsterName(id, count);
  return `${count} ${id === 'goblin-archer' ? name.toLowerCase() : name}`;
}

const CONE_HEXES = 6;

function selectorNumbers(select: Selector | UnitSelector): number[] {
  switch (select.kind) {
    case 'farthestEnemyWithin':
    case 'lowestHealthPctAllyWithin':
    case 'alliesWithin':
    case 'enemiesWithin':
    case 'nearSlide':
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
          case 'slide':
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

export function numbersIn(text: string): number[] {
  const prose = text.replace(/sections? \d+(\.\d+)?( and \d+(\.\d+)?)?/g, '').replace(/step \d+/g, '');
  return [...prose.matchAll(/(?<![\w.])\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
}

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

export function numbersOf(data: unknown): number[] {
  if (typeof data === 'number') return [data];
  if (data === null || typeof data !== 'object') return [];
  return Object.values(data).flatMap(numbersOf);
}

export function rowNumberProblems(text: string, allowed: readonly number[], required: readonly number[]): string[] {
  const found = numbersIn(text);
  const extra = found.filter((n) => n !== 0 && !allowed.includes(n) && !required.includes(n));
  const missing = required.filter((n) => !found.includes(n));
  return [
    ...(extra.length > 0 ? [`gives ${extra.join(', ')}, which the data doesn't have`] : []),
    ...(missing.length > 0 ? [`leaves out ${missing.join(', ')} from the data`] : []),
  ];
}
