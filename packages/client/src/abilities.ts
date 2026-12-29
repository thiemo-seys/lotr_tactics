import {
  ABILITIES,
  SUMMONS,
  TRAITS,
  UNITS,
  abilityValue,
  type AbilityDef,
  type AbilityStep,
  type BonusVs,
  type BuffStat,
  type Cost,
  type DamageType,
  type Effect,
  type OriginId,
  type Selector,
  type Star,
  type UnitSelector,
} from '@lotr-tactics/sim';

const BUFF_NAMES: Readonly<Record<BuffStat, { readonly name: string; readonly pct: boolean }>> = {
  attackDamagePct: { name: 'Attack Damage', pct: true },
  attackSpeedPct: { name: 'Attack Speed', pct: true },
  armor: { name: 'Armor', pct: false },
  magicResist: { name: 'Magic Resist', pct: false },
  abilityPower: { name: 'Ability Power', pct: false },
};

export interface Caster {
  readonly cost: Cost;
  readonly star: Star;
  readonly abilityPower: number;
  readonly origin?: OriginId;
}

export function describeAbility(ability: AbilityDef, caster: Caster): string[] {
  const lines = describeSteps(ability.steps, caster);
  const passive = ability.passive;
  if (passive !== undefined) {
    const from = passive.fromOrigins.map((o) => TRAITS[o].name).join(' and ');
    const except = passive.exceptUnits.map((u) => UNITS[u].name).join(' and ');
    lines.push(`Passive: takes ${passive.pct}% less damage from ${from} units${except === '' ? '' : `, except ${except}`}.`);
  }
  return lines;
}

type PlainStep = Extract<AbilityStep, { readonly select: Selector }>;

interface Group {
  readonly selects: readonly Selector[];
  readonly effects: readonly Effect[];
}

function describeSteps(steps: readonly AbilityStep[], caster: Caster): string[] {
  const lines: string[] = [];
  let previous: Group | null = null;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    if ('delaySeconds' in step) {
      const later = describeSteps(step.steps, caster).map((line) => lowerFirst(line).replace(/\.$/, '')).join(', then ');
      if (previous !== null && lines.length > 0 && lastsExactly(previous.effects, step.delaySeconds)) {
        lines.push(`${lines.pop()!.replace(/\.$/, '')}, then ${later}.`);
      } else {
        lines.push(`After ${seconds(step.delaySeconds)}, ${later}.`);
      }
      previous = null;
      continue;
    }
    const group = { selects: [step.select], effects: step.effects };
    let next = steps[i + 1];
    while (next !== undefined && !('delaySeconds' in next) && sameEffects(next, step)) {
      group.selects.push(next.select);
      next = steps[++i + 1];
    }
    let text = clause(group, caster);
    if (group.effects.every((e) => e.kind === 'dashAdjacentTo') && next !== undefined && !('delaySeconds' in next)) {
      text = `${text}, then ${clause({ selects: [next.select], effects: next.effects }, caster)}`;
      i++;
    }
    lines.push(`${upperFirst(text)}.`);
    previous = group;
  }
  return lines;
}

function sameEffects(a: PlainStep, b: PlainStep): boolean {
  return JSON.stringify(a.effects) === JSON.stringify(b.effects);
}

function lastsExactly(effects: readonly Effect[], s: number): boolean {
  return effects.length > 0 && effects.every((e) => 'seconds' in e && e.seconds === s);
}

class Units {
  private said = false;

  constructor(
    private readonly phrase: string,
    private readonly plural: boolean,
  ) {}

  get(): string {
    if (this.said) return this.plural ? 'them' : 'it';
    this.said = true;
    return this.phrase;
  }

  their(thing: string): string {
    if (this.said) return `${this.plural ? 'their' : 'its'} ${thing}`;
    this.said = true;
    return `the ${thing} of ${this.phrase}`;
  }
}

interface Part {
  readonly verb: readonly [string, string];
  readonly words: () => string;
  readonly seconds?: number;
  readonly gift?: string;
}

function clause(group: Group, caster: Caster): string {
  const self = group.selects.length === 1 && group.selects[0]!.kind === 'self';
  const slide = group.effects.find((e) => e.kind === 'slide');
  if (slide !== undefined) return slideText(slide, group, caster);
  const dashLine = group.effects.some((e) => e.kind === 'dashThroughLine');
  const units = dashLine ? new Units('enemies on it', true) : unitsOf(group.selects, caster);
  const lead: Part[] = [];
  const parts: Part[] = [];
  const effects = group.effects;
  for (let k = 0; k < effects.length; k++) {
    const effect = effects[k]!;
    if (effect.kind === 'buff') {
      const names = [BUFF_NAMES[effect.stat].name];
      let next = effects[k + 1];
      while (next?.kind === 'buff' && next.amount === effect.amount && next.seconds === effect.seconds && BUFF_NAMES[next.stat].pct === BUFF_NAMES[effect.stat].pct) {
        names.push(BUFF_NAMES[next.stat].name);
        next = effects[++k + 1];
      }
      const { pct } = BUFF_NAMES[effect.stat];
      const forever = effect.seconds === undefined ? ' for the rest of the fight (stacks)' : '';
      parts.push(give(`+${effect.amount}${pct ? '%' : ''} ${names.join(' and ')}${forever}`, effect.seconds, self, units));
    } else if (effect.kind === 'dashAdjacentTo') lead.push({ verb: ['dashes', 'dashing'], words: () => `to ${units.get()}` });
    else if (effect.kind === 'dashThroughLine') lead.push({ verb: ['dashes', 'dashing'], words: () => `along ${lineShape(group.selects[0]!)}` });
    else parts.push(partOf(effect, self, units, caster));
  }
  if (dashLine) {
    const leadText = render(lead, 0);
    return parts.length === 0 ? leadText : `${leadText}, ${render(parts, 1)}`;
  }
  return render([...lead, ...parts], 0);
}

function slideText(slide: Extract<Effect, { kind: 'slide' }>, group: Group, caster: Caster): string {
  const near = group.selects[0]!;
  const arrow = group.effects.find((e) => e.kind === 'damage');
  const lead = `slides up to ${hexes(slide.hexes)} away from enemies`;
  if (arrow === undefined || near.kind !== 'nearSlide') return lead;
  const damage = Math.round(abilityValue('D', arrow.pct, caster.cost, caster.star, caster.abilityPower));
  const crit = arrow.canCrit === true ? ' (can crit)' : '';
  return `${lead}, loosing ${arrow.hits ?? 1} arrows at those within ${hexes(near.radius)}: ${damage} ${arrow.type} damage each${crit}`;
}

function render(parts: readonly Part[], form: 0 | 1): string {
  const texts = parts.map((part, i) => {
    const before = parts[i - 1];
    const after = parts[i + 1];
    const merged = before !== undefined && before.gift !== undefined && part.gift !== undefined && before.verb[0] === part.verb[0];
    const words = merged ? part.gift! : part.words();
    const head = merged ? '' : `${part.verb[form]}${words === '' ? '' : ' '}`;
    const lasts = part.seconds !== undefined && after?.seconds !== part.seconds ? ` for ${seconds(part.seconds)}` : '';
    return `${head}${words}${lasts}`;
  });
  if (texts.length <= 1) return texts[0] ?? '';
  const first = texts.slice(0, -1);
  return `${first.join(', ')}${first.some((t) => t.includes(' and ')) ? ',' : ''} and ${texts.at(-1)!}`;
}

function partOf(effect: Effect, self: boolean, units: Units, caster: Caster): Part {
  const value = (base: 'D' | 'S' | 'H', pct: number) => Math.round(abilityValue(base, pct, caster.cost, caster.star, caster.abilityPower));
  switch (effect.kind) {
    case 'damage': {
      const hits = effect.hits ?? 1;
      const notes = [
        effect.canCrit === true ? ' (can crit)' : '',
        effect.bonusVs === undefined ? '' : ` (${times(effect.bonusVs.pct)} against ${originsText(effect.bonusVs)})`,
      ].join('');
      const amount = `${value('D', effect.pct)} ${effect.type} damage`;
      const kill = effect.killBuff;
      const tally = kill === undefined ? '' : `; each enemy it kills gives it +${kill.amount}${BUFF_NAMES[kill.stat].pct ? '%' : ''} ${BUFF_NAMES[kill.stat].name} for the rest of the fight`;
      return hits > 1
        ? { verb: ['hits', 'hitting'], words: () => `${units.get()} ${hits} times for ${amount} each${notes}${tally}` }
        : { verb: ['deals', 'dealing'], words: () => `${amount} to ${units.get()}${notes}${tally}` };
    }
    case 'stun':
      return { verb: ['stuns', 'stunning'], words: () => units.get(), seconds: effect.seconds };
    case 'slow':
      return { verb: ['slows', 'slowing'], words: () => `${units.their('Attack Speed')} by ${effect.pct}%`, seconds: effect.seconds };
    case 'shield':
      return give(`a ${value('S', effect.pct)} shield`, effect.seconds ?? ABILITIES.shieldSeconds, self, units);
    case 'heal':
      return { verb: ['heals', 'healing'], words: () => `${self ? 'itself' : units.get()} for ${value('H', effect.pct)}` };
    case 'healFromDamage':
      return { verb: ['heals', 'healing'], words: () => `itself for ${effect.pct}% of the damage dealt` };
    case 'reduce': {
      const stats = effect.stats.map((s) => (s === 'armor' ? 'Armor' : 'Magic Resist')).join(' and ');
      const bonus = effect.bonusVs === undefined ? '' : ` (${effect.bonusVs.pct}% against ${originsText(effect.bonusVs)})`;
      return { verb: ['lowers', 'lowering'], words: () => `${units.their(stats)} by ${effect.pct}%${bonus}`, seconds: effect.seconds };
    }
    case 'untargetable':
      return self
        ? { verb: ['becomes', 'becoming'], words: () => 'untargetable', seconds: effect.seconds }
        : { verb: ['makes', 'making'], words: () => `${units.get()} untargetable`, seconds: effect.seconds };
    case 'stunImmune':
      return self
        ? { verb: ["can't be stunned", 'unable to be stunned'], words: () => '', seconds: effect.seconds }
        : { verb: ['makes', 'making'], words: () => `${units.get()} immune to stuns`, seconds: effect.seconds };
    case 'summon': {
      const name = SUMMONS[effect.unit].name;
      return { verb: ['summons', 'summoning'], words: () => `${effect.count} ${name}${effect.count === 1 ? '' : 's'}` };
    }
    case 'taunt':
      return { verb: ['taunts', 'taunting'], words: () => units.get(), seconds: effect.seconds };
    case 'silence':
      return { verb: ['silences', 'silencing'], words: () => units.get(), seconds: effect.seconds };
    case 'knockback':
      return { verb: ['knocks', 'knocking'], words: () => `${units.get()} back ${hexes(effect.hexes)}` };
    case 'swap':
      return { verb: ['swaps places with', 'swapping places with'], words: () => units.get() };
    case 'throw':
      return { verb: ['throws', 'throwing'], words: () => `${units.get()} onto the largest enemy group (a boulder if Large)` };
    case 'execute':
      return { verb: ['executes', 'executing'], words: () => `${units.get()} if left below ${effect.belowPct}% Health` };
    case 'pull':
      return { verb: ['drags', 'dragging'], words: () => `${units.get()} next to itself` };
    case 'drainMana':
      return { verb: ['drains', 'draining'], words: () => `${effect.amount} mana from ${units.get()}` };
    case 'despair':
      return { verb: ['plunges', 'plunging'], words: () => `${units.get()} into Despair (${effect.pct}% less damage dealt)`, seconds: effect.seconds };
    case 'grace':
      return give(`${seconds(effect.seconds)} of Grace: survives fatal damage and heals ${value('H', effect.pct)}`, undefined, self, units);
    case 'poison':
      return {
        verb: ['poisons', 'poisoning'],
        words: () => {
          const who = units.get();
          const wounded = units.get() === 'them' ? 'they are' : 'it is';
          return `${who} for ${seconds(effect.seconds)}: ${value('D', effect.pct)} ${effect.type} damage a second, and ${wounded} Wounded (${effect.woundedPct}% less healing)`;
        },
      };
    case 'buff':
    case 'dashAdjacentTo':
    case 'dashThroughLine':
    case 'slide':
      throw new Error(`${effect.kind} is worded by its step`);
  }
}

function give(gift: string, s: number | undefined, self: boolean, units: Units): Part {
  return self
    ? { verb: ['gains', 'gaining'], words: () => gift, seconds: s, gift }
    : { verb: ['gives', 'giving'], words: () => `${units.get()} ${gift}`, seconds: s, gift };
}

function unitsOf(selects: readonly Selector[], caster: Caster): Units {
  const phrases = selects.map((s) => selectorText(s, caster));
  if (phrases.length === 1) return new Units(phrases[0]!.text, phrases[0]!.plural);
  const ordered = [...phrases.filter((p) => p.text === 'itself'), ...phrases.filter((p) => p.text !== 'itself')];
  return new Units(ordered.map((p) => p.text).join(' and '), true);
}

function selectorText(select: Selector, caster: Caster): { readonly text: string; readonly plural: boolean } {
  const many = (text: string) => ({ text, plural: true });
  switch (select.kind) {
    case 'nearestEnemies':
      return select.count === 1 ? { text: 'the nearest enemy', plural: false } : many(`the ${select.count} nearest enemies`);
    case 'lowestHealthPctAllies':
      return select.count === 1 ? { text: 'the ally with the lowest Health %', plural: false } : many(`the ${select.count} allies with the lowest Health %`);
    case 'lowestHealthPctAllyWithin':
      return { text: `the ally with the lowest Health % within ${hexes(select.radius)}${select.self ? ', itself included,' : ''}`, plural: false };
    case 'allAllies':
      return many('all allies');
    case 'alliesWithin': {
      const origin = select.origin;
      if (origin === undefined) return many(`itself and allies within ${hexes(select.radius)}`);
      const name = `${TRAITS[origin].name} allies within ${hexes(select.radius)}`;
      return many(caster.origin === origin ? `itself and ${name}` : name);
    }
    case 'adjacentAllies':
      return many('adjacent allies');
    case 'adjacentEnemies':
      return many('adjacent enemies');
    case 'enemiesWithin':
      return many(`enemies within ${hexes(select.radius)}`);
    case 'area': {
      const around = select.around;
      if (around.kind === 'bestClusterHex') return many(`the largest group of enemies (${select.radius}-hex radius)`);
      if (around.kind === 'throwLanding') {
        return many(select.radius === 1 ? 'it and enemies beside it' : `enemies within ${hexes(select.radius)} of where it lands`);
      }
      if (around.kind === 'self') return many(`enemies within ${hexes(select.radius)}`);
      const unit = unitText(around);
      return many(select.radius === 1 && around.kind !== 'nearestAlly' ? `${unit} and enemies next to it` : `enemies within ${hexes(select.radius)} of ${unit}`);
    }
    case 'line':
      return many(`enemies in ${lineShape(select)}`);
    case 'cone':
      return many('enemies in a cone towards its target');
    case 'bounce': {
      const more = select.count - 1;
      return many(more < 1 ? 'its target' : `its target, bouncing to up to ${more} more ${more === 1 ? 'enemy' : 'enemies'}`);
    }
    case 'nearSlide':
      return many(`enemies within ${hexes(select.radius)}`);
    default:
      return { text: unitText(select), plural: false };
  }
}

function lineShape(select: Selector): string {
  if (select.kind !== 'line') return 'a line';
  return select.length === 'edge' ? 'a line to the board’s edge' : `a ${select.length}-hex line`;
}

function unitText(select: UnitSelector): string {
  switch (select.kind) {
    case 'self':
      return 'itself';
    case 'target':
      return 'its target';
    case 'farthestEnemy':
      return 'the farthest enemy';
    case 'farthestEnemyWithin':
      return `the farthest enemy within ${hexes(select.radius)}`;
    case 'lowestHealthEnemy':
      return 'the enemy with the least Health';
    case 'highestHealthEnemy':
      return 'the enemy with the most Health';
    case 'highestManaEnemy':
      return 'the enemy with the most mana';
    case 'nearestAlly':
      return 'the nearest ally';
  }
}

function originsText(bonus: BonusVs): string {
  return bonus.origins.map((o) => TRAITS[o].name).join(' and ');
}

function times(multiplierPct: number): string {
  return multiplierPct === 200 ? 'double' : multiplierPct === 300 ? 'triple' : `×${multiplierPct / 100}`;
}

function seconds(s: number): string {
  return `${s}s`;
}

function hexes(n: number): string {
  return n === 1 ? '1 hex' : `${n} hexes`;
}

function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export type AbilityPart =
  | { readonly text: string }
  | {
      readonly value: string;
      readonly stars?: readonly [string, string, string];
      readonly damage?: DamageType;
    };

const NUMBER = /\d+(?:\.\d+)?%?/g;
const DAMAGE_AFTER = /^ (physical|magic|true) damage/;

export function abilityParts(ability: AbilityDef, caster: Caster, byStar = true): AbilityPart[][] {
  const lines = describeAbility(ability, caster);
  const others = byStar ? ([1, 2, 3] as const).map((star) => describeAbility(ability, { ...caster, star })) : null;
  return lines.map((line, i) => {
    const words = line.split(NUMBER);
    const numbers = line.match(NUMBER) ?? [];
    const levels = others?.map((lines) => lines[i] ?? '');
    const per = levels?.every((l) => l.split(NUMBER).join('|') === words.join('|')) === true ? levels.map((l) => l.match(NUMBER) ?? []) : null;
    const parts: AbilityPart[] = [];
    words.forEach((text, w) => {
      if (text !== '') parts.push({ text });
      const value = numbers[w];
      if (value === undefined) return;
      const stars = per === null ? null : ([per[0]![w]!, per[1]![w]!, per[2]![w]!] as const);
      const damage = DAMAGE_AFTER.exec(words[w + 1] ?? '')?.[1] as DamageType | undefined;
      parts.push({
        value,
        ...(stars === null || (stars[0] === stars[1] && stars[1] === stars[2]) ? {} : { stars }),
        ...(damage === undefined ? {} : { damage }),
      });
    });
    return parts;
  });
}
