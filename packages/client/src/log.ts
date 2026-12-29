import { GIFTS, toOffset, type CombatEvent, type GiftId, type Hex, type UnitState } from '@lotr-tactics/sim';
import { displayName } from './units.js';

const STAT_NAMES = {
  attackDamagePct: 'Attack Damage',
  attackSpeedPct: 'Attack Speed',
  armor: 'Armor',
  magicResist: 'Magic Resist',
  abilityPower: 'Ability Power',
} as const;

const STACK_NAMES = { rohan: 'the tide of battle', istari: 'growing power', archer: 'the Archer trait' } as const;

export function unitName(unit: UnitState): string {
  return `${displayName(unit.unitId)} (${unit.team})`;
}

export function describe(event: CombatEvent, units: readonly UnitState[], events: readonly CombatEvent[] = []): string | null {
  const name = (id: number) => unitName(units[id]!);
  const until = (tick: number | null) => (tick === null ? 'for the rest of the fight' : `until tick ${tick}`);
  const by = (gift: GiftId | null) => (gift === null ? '' : ` (${GIFTS[gift].name})`);
  const text = ((): string | null => {
    switch (event.type) {
      case 'spawn':
        return `${name(event.unit)}${event.summon ? '' : ` ★${event.star}`} ${event.summon ? 'appears' : 'starts'} at ${hexText(event.hex)}`;
      case 'move':
        return null;
      case 'dash': {
        if (event.kind !== 'flank') return `${name(event.unit)} ${event.kind === 'leap' ? 'leaps' : event.kind === 'slide' ? 'slides' : 'dashes'} to ${hexText(event.to)}`;
        const target = flankTarget(event.unit, event.tick, units, events);
        return `${name(event.unit)} makes a flank charge to ${hexText(event.to)}${target === null ? '' : ` at ${name(target)}`}`;
      }
      case 'displace':
        switch (event.kind) {
          case 'knockback': {
            const hexes = event.path.length - 1;
            return `${name(event.source)} knocks ${name(event.unit)} back ${hexes} ${hexes === 1 ? 'hex' : 'hexes'}`;
          }
          case 'throw':
            return `${name(event.source)} throws ${name(event.unit)} to ${hexText(event.path.at(-1)!)}`;
          case 'pull':
            return `${name(event.source)} drags ${name(event.unit)} next to it, to ${hexText(event.path.at(-1)!)}`;
          case 'swap': {
            const pair = (caster: boolean) =>
              events.find((e) => e.type === 'displace' && e.kind === 'swap' && e.tick === event.tick && e.source === event.source && (e.unit === e.source) === caster);
            if (event.unit !== event.source) return pair(true) === undefined ? `${name(event.source)} swaps places with ${name(event.unit)}` : null;
            const ally = pair(false);
            return ally?.type === 'displace' ? `${name(event.source)} swaps places with ${name(ally.unit)}` : `${name(event.source)} swaps places to ${hexText(event.path.at(-1)!)}`;
          }
        }
        break;
      case 'attack':
        return `${name(event.unit)} ${event.ranged ? 'shoots at' : 'attacks'} ${name(event.target)}`;
      case 'dodge':
        return `${name(event.unit)} dodges ${name(event.source)}`;
      case 'damage': {
        const notes = [event.crit ? 'crit' : null, event.absorbed > 0 ? `${event.absorbed} absorbed` : null].filter((n) => n !== null);
        const by = event.poison ? ` from ${displayName(units[event.source]!.unitId)}'s poison` : event.kind === 'attack' ? '' : ` (${event.kind})`;
        const saved = event.savedBy === null ? '' : `, saved by ${displayName(units[event.savedBy]!.unitId)}'s Grace at 1 Health`;
        return `${name(event.source)} deals ${event.amount} ${event.damageType} damage to ${name(event.target)}${by}${notes.length > 0 ? `, ${notes.join(', ')}` : ''}${saved}`;
      }
      case 'heal':
        return `${name(event.source)} heals ${name(event.target)} for ${event.amount}${by(event.gift)}${woundedAt(event, events) ? ' (Wounded)' : ''}`;
      case 'shield':
        return `${name(event.source)} shields ${name(event.target)} for ${event.amount} ${until(event.expiresTick)}${by(event.gift)}`;
      case 'gift':
        return `Team ${event.team}'s ${GIFTS[event.gift].name} acts on ${event.units.length === 0 ? 'no unit' : event.units.map(name).join(', ')}`;
      case 'cast':
        return `${name(event.unit)} casts ${event.ability}`;
      case 'interrupt': {
        const { unit, castTick } = event;
        const cast = events.findLast((e) => e.type === 'cast' && e.unit === unit && e.tick === castTick);
        const ability = cast?.type === 'cast' ? cast.ability : 'cast';
        return `${name(unit)}'s ${ability} is interrupted by ${name(event.source)}`;
      }
      case 'status': {
        const target = name(event.target);
        switch (event.status) {
          case 'stun':
            return `${target} is stunned ${until(event.expiresTick)}`;
          case 'stunImmune':
            return `${target} can't be stunned ${until(event.expiresTick)}`;
          case 'untargetable':
            return `${target} is untargetable ${until(event.expiresTick)}`;
          case 'silence':
            return `${target} is silenced ${until(event.expiresTick)}`;
          case 'taunt':
            return `${target} is taunted by ${name(event.source)} ${until(event.expiresTick)}`;
          case 'slow':
            return `${target} is slowed by ${event.value}% ${until(event.expiresTick)}`;
          case 'reduce':
            return `${target} loses ${event.value}% ${STAT_NAMES[event.stat!]} ${until(event.expiresTick)}`;
          case 'despair':
            return `${target} falls into Despair, dealing ${event.value}% less damage, ${until(event.expiresTick)}`;
          case 'grace':
            return `${name(event.source)} gives ${target} Grace ${until(event.expiresTick)}`;
          case 'poison':
            return `${name(event.source)} poisons ${target}, ${Math.round(event.value ?? 0)} damage a second, ${until(event.expiresTick)}`;
          case 'wounded':
            return `${target} is Wounded, receiving ${event.value}% less healing, ${until(event.expiresTick)}`;
          case 'buff': {
            const percent = event.stat === 'attackDamagePct' || event.stat === 'attackSpeedPct' ? '%' : '';
            const from = event.trait === null ? '' : ` from ${STACK_NAMES[event.trait]}`;
            return `${target} gains ${event.value}${percent} ${STAT_NAMES[event.stat!]}${from} ${until(event.expiresTick)}`;
          }
        }
        break;
      }
      case 'shrug':
        return `${name(event.unit)} shrugs off ${name(event.source)}'s ${event.status} (${event.left} ${event.left === 1 ? 'shrug' : 'shrugs'} left)`;
      case 'drain':
        return `${name(event.source)} drains ${event.amount} mana from ${name(event.target)}`;
      case 'feed':
        return event.amount > 0 ? `${name(event.unit)} feeds ${name(event.target)} ${event.amount} mana` : `${name(event.unit)} feeds ${name(event.target)} no mana, as it was casting or full`;
      case 'prey':
        return `Team ${event.team}'s Nazgûl hunt ${name(event.unit)}`;
      case 'death':
        return event.executedBy === null ? `${name(event.unit)} dies` : `${name(event.executedBy)} executes ${name(event.unit)}`;
      case 'end':
        return event.outcome === 'draw' ? 'The fight is a draw' : `Team ${event.outcome} wins`;
    }
    return null;
  })();
  return text === null ? null : `[${event.tick}] ${text}`;
}

export function logClass(event: CombatEvent): string {
  if (event.type === 'dash' && event.kind === 'flank') return 'line dash flank';
  if (event.type === 'damage' && event.savedBy !== null) return 'line damage saved';
  if ((event.type === 'damage' && event.poison) || (event.type === 'status' && event.status === 'poison')) return `line ${event.type} poison`;
  return `line ${event.type}`;
}

function woundedAt(heal: Extract<CombatEvent, { type: 'heal' }>, events: readonly CombatEvent[]): boolean {
  let expires = -1;
  for (const e of events) {
    if (e === heal || e.tick > heal.tick) break;
    if (e.type === 'status' && e.status === 'wounded' && e.target === heal.target) expires = e.expiresTick ?? Infinity;
  }
  return expires > heal.tick;
}

function flankTarget(unit: number, tick: number, units: readonly UnitState[], events: readonly CombatEvent[]): number | null {
  const hit = events.find((e) => e.type === 'damage' && e.source === unit && e.kind === 'trait' && e.tick >= tick);
  return hit?.type === 'damage' ? hit.target : (units[unit]?.target ?? null);
}

function hexText(hex: Hex): string {
  const { col, row } = toOffset(hex);
  return `(${col}, ${row})`;
}
