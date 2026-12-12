import {
  ITEMS,
  TRAITS,
  addItem,
  combine,
  isComponent,
  itemStats,
  type BuffStat,
  type ComponentId,
  type ItemEffect,
  type ItemId,
  type ItemStats,
  type RingFamily,
  type RingOfPowerDef,
} from '@lotr-tactics/sim';

export function combinesInto(item: ItemId, onto: ItemId | readonly ItemId[]): ItemId | null {
  if (!isComponent(item)) return null;
  if (typeof onto === 'string') return isComponent(onto) ? combine(onto, item) : null;
  const after = addItem(onto, item);
  const lone = onto.findIndex(isComponent);
  return after === null || lone < 0 ? null : after[lone]!;
}

const STATS: readonly { key: keyof ItemStats; name: string; pct: boolean }[] = [
  { key: 'health', name: 'Health', pct: false },
  { key: 'attackDamagePct', name: 'Attack Damage', pct: true },
  { key: 'attackSpeedPct', name: 'Attack Speed', pct: true },
  { key: 'armor', name: 'Armor', pct: false },
  { key: 'magicResist', name: 'Magic Resist', pct: false },
  { key: 'abilityPower', name: 'Ability Power', pct: false },
  { key: 'critChancePct', name: 'Crit Chance', pct: true },
];

function bonus(stat: BuffStat, amount: number): string {
  const { name, pct } = STATS.find((s) => s.key === stat)!;
  return `+${amount}${pct ? '%' : ''} ${name}`;
}

function effectText(effect: ItemEffect): string {
  switch (effect.kind) {
    case 'buffOnKill':
      return `Each kill gives ${bonus(effect.stat, effect.amount)} for the rest of the fight.`;
    case 'ampVsHealthier':
      return `Deals ${effect.pct}% more damage to enemies with more max Health than the holder.`;
    case 'lowHealth': {
      const parts = [
        effect.untargetableSeconds === undefined ? null : `untargetable for ${effect.untargetableSeconds}s`,
        effect.shield === undefined ? null : `a shield of ${effect.shield.maxHealthPct}% of max Health for ${effect.shield.seconds}s`,
        `${bonus(effect.buff.stat, effect.buff.amount)} for the rest of the fight`,
      ].filter((p) => p !== null);
      return `The first time Health falls below ${effect.belowPct}%: ${parts.join(' and ')}.`;
    }
    case 'abilityCrit':
      return "The holder's abilities can crit.";
    case 'healOnDamage':
      return `Heals for ${effect.pct}% of all damage the holder deals.`;
    case 'extraAttack':
      return `Each basic attack also fires at another enemy in range, for ${effect.damagePct}% damage.`;
    case 'stackOnAttack':
      return `Each basic attack gives ${bonus(effect.stat, effect.amount)} for the rest of the fight, up to ${effect.maxStacks} times.`;
    case 'startStunImmune':
      return `Can't be stunned for the first ${effect.seconds} seconds.`;
    case 'startBuff':
      return `At combat start, the holder and adjacent allies gain ${bonus(effect.stat, effect.amount)} for the rest of the fight.`;
    case 'manaOnAttack':
      return `Each basic attack gives ${effect.amount} more mana.`;
    case 'reflect':
      return `A basic attack that hits the holder deals ${effect.pct}% of its damage back to the attacker as magic damage.`;
    case 'damageReduction':
      return `Takes ${effect.pct}% less damage${effect.critImmune ? '; crits against the holder deal normal damage' : ''}.`;
    case 'burn':
      return `Every second, deals magic damage equal to ${effect.maxHealthPct}% of the holder's max Health to adjacent enemies.`;
    case 'startShield':
      return `At combat start, the holder and adjacent allies gain a ${effect.amount} shield for ${effect.seconds} seconds.`;
    case 'regen':
      return `Regenerates ${effect.maxHealthPct}% of max Health every second.`;
    case 'startStun':
      return `At combat start, stuns the enemy farthest from the holder for ${effect.seconds}s.`;
    case 'magicResistAura':
      return `Enemies within ${effect.radius} hexes of the holder have ${effect.pct}% less Magic Resist.`;
    case 'healOnCast':
      return `After each cast, heals the ally with the lowest Health % for ${effect.amount}.`;
    case 'attackSpeedAura':
      return `The holder and allies within ${effect.radius} hexes gain +${effect.pct}% Attack Speed.`;
    case 'shieldPulse':
      return `At combat start and every ${effect.everySeconds} seconds, the holder and allies within ${effect.radius} hexes gain a ${effect.amount} shield for ${effect.seconds}s.`;
    case 'healPulse':
      return `Every ${effect.everySeconds} seconds, heals the ally with the lowest Health % for ${effect.amount}.`;
    case 'goldPerRound':
      return `After each PvP or PvE round with the holder on your board, gain ${effect.gold} gold.`;
    case 'nazgul':
      return `The holder is a Nazgûl as well as its own origin. While a player holds the One Ring, it deals ${effect.damagePctPerCorruption}% more damage per point of the One Ring's Corruption.`;
  }
}

export function statLines(stats: ItemStats): string[] {
  return STATS.flatMap(({ key, name, pct }) => {
    const value = stats[key] ?? 0;
    return value === 0 ? [] : [`+${value}${pct ? '%' : ''} ${name}`];
  });
}

export function statsText(stats: ItemStats): string {
  return statLines(stats).join(', ');
}

const FAMILY_NAMES: Readonly<Record<RingFamily, string>> = { three: 'the Three', seven: 'the Seven', nine: 'the Nine' };

function kinText(kin: NonNullable<RingOfPowerDef['kin']>): string {
  const bearers = `on ${kin.origins.map((o) => TRAITS[o].name).join(' or ')} bearers`;
  return kin.pct === 200 ? `Double ${bearers}.` : `${kin.pct - 100}% stronger ${bearers}.`;
}

export type ItemKind = 'component' | 'combined' | 'ring-of-power';

export interface ItemInfo {
  readonly name: string;
  readonly kind: ItemKind;
  readonly kindText: string;
  readonly recipe: readonly [ComponentId, ComponentId] | null;
  readonly stats: readonly string[];
  readonly effect: string | null;
  readonly kin: string | null;
}

export function itemInfo(id: ItemId): ItemInfo {
  const { name, recipe, effect, ringOfPower } = ITEMS[id];
  const kind: ItemKind = ringOfPower !== undefined ? 'ring-of-power' : recipe === null ? 'component' : 'combined';
  return {
    name,
    kind,
    kindText:
      ringOfPower !== undefined
        ? `Ring of Power: ${FAMILY_NAMES[ringOfPower.family]}`
        : recipe === null
          ? 'Component'
          : `${ITEMS[recipe[0]].name} + ${ITEMS[recipe[1]].name}`,
    recipe: recipe === null ? null : [recipe[0], recipe[1]],
    stats: statLines(itemStats(id)),
    effect: effect === null ? null : effectText(effect),
    kin: ringOfPower?.kin === undefined ? null : kinText(ringOfPower.kin),
  };
}

export function itemText(id: ItemId): string {
  const info = itemInfo(id);
  const kind = info.kind === 'component' ? 'component' : info.kindText;
  return [
    `${info.name} (${kind})`,
    ...(info.stats.length === 0 ? [] : [info.stats.join(', ')]),
    ...(info.effect === null ? [] : [info.effect]),
    ...(info.kin === null ? [] : [info.kin]),
  ].join('\n');
}

export const TONGS_NAME = "Smith's Tongs";

export function tongsLines(): readonly string[] {
  return [
    "Takes every item off a unit, Rings of Power included, back to its owner's items. The unit stays where it is.",
    'The One Ring stays on its bearer.',
    'Each use spends one.',
  ];
}
