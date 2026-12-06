// The tables in docs/design.md that are generated from packages/sim/src/data.

import { POOL_COPIES, SHOP, STREAK_GOLD, XP } from '../../src/data/economy.js';
import { GIFT_ROUNDS, GIFTS, type GiftDef, type GiftTier } from '../../src/data/gifts.js';
import { COMPONENTS, ITEMS, type ItemDef, type ItemEffect, type RingFamily } from '../../src/data/items.js';
import { MONSTERS, type MonsterId } from '../../src/data/monsters.js';
import { PVE_ROUNDS } from '../../src/data/pve.js';
import { RING } from '../../src/data/ring.js';
import { SCHEDULE, STAGE_DAMAGE, type RoundType } from '../../src/data/rounds.js';
import { ABILITIES } from '../../src/data/rules.js';
import { MELEE_TEMPLATES, TEMPLATES, type TemplateId } from '../../src/data/templates.js';
import { FORGE, PITS, TRAITS, type ClassId, type OriginId, type TraitId, type TraitLevels } from '../../src/data/traits.js';
import { UNITS, type Cost, type UnitDef } from '../../src/data/units.js';
import { LAST_PVE_STAGE } from '../../src/game/schedule.js';
import {
  abilityTextProblems,
  and,
  article,
  buffText,
  capitalise,
  monsterName,
  seconds,
  slash,
  span,
  speed,
  statsText,
  templateName,
  timingDelivery,
  traitName,
} from './format.js';
import { table, tableRows } from './markdown.js';
import { fixed, inDocOrder, type DocTable } from './types.js';

const ROSTER = Object.values(UNITS);

// Section 4, Traits

const unitsWith = (trait: TraitId) => ROSTER.filter((u) => u.origin === trait || (u.classes as readonly string[]).includes(trait));

/** The trait's values at each breakpoint. */
const values = <K extends TraitId>(trait: K, pick: (level: Readonly<TraitLevels[K]>) => number) => TRAITS[trait].levels.map(pick);

/** A value the trait gives the same at every breakpoint, such as its shield's 8 seconds, once. */
const once = (all: readonly number[]) => slash([...new Set(all)]);

const onlyUnit = (origin: OriginId) => unitsWith(origin).map((u) => u.name).join(', ');

/** The Effect column, by trait: its wording, with the numbers from the data. */
const TRAIT_EFFECTS: { readonly [K in TraitId]: () => string } = {
  hobbit: () =>
    `Hobbits gain ${slash(values('hobbit', (l) => l.health), '+')} Health and have **stout hearts**: each Hobbit shrugs off the first ` +
    `${slash(values('hobbit', (l) => l.shrugs))} control effects an enemy puts on it in a fight. A **control effect** is a stun, ` +
    `a silence, a taunt or a displacement (a knockback, a pull or a throw; section 7, Control effects). A shrugged effect doesn't take ` +
    `hold, so a stun shrugged in a wind-up interrupts nothing; the rest of the ability, its damage, slows and the like, still lands`,
  elf: () => {
    const dodge = TRAITS.elf.levels.flatMap((l, i) => (l.dodgePct > 0 ? [`${l.dodgePct}% Dodge at ${TRAITS.elf.breakpoints[i]}`] : []));
    return `Elves gain ${slash(values('elf', (l) => l.attackSpeedPct), '+', '%')} Attack Speed${dodge.length > 0 ? `, plus ${and(dodge)}` : ''}`;
  },
  dwarf: () =>
    `Dwarves gain ${slash(values('dwarf', (l) => l.armor), '+')} Armor. **The forge of Erebor:** each round your fight starts with ` +
    `Dwarves active, the forge gains ${slash(values('dwarf', (l) => l.forgeHeat))} heat, which you keep for the rest of the game; ` +
    `every ${FORGE.heatPerComponent} heat, it makes you a random item component`,
  gondor: () => `All front-row allies gain ${resists(values('gondor', (l) => l.armor), values('gondor', (l) => l.magicResist))}`,
  rohan: () =>
    `**The tide of battle:** each time a unit falls, an ally or an enemy, Rohan units gain ` +
    `${slash(values('rohan', (l) => l.attackSpeedPctPerDeath), '+', '%')} Attack Speed for the rest of the fight (stacks). Summons falling don't count`,
  istari: () =>
    `**Growing power:** each time an Istari's ability goes off, every Istari gains ` +
    `${slash(values('istari', (l) => l.abilityPowerPerCast), '+')} Ability Power for the rest of the fight (stacks)`,
  isengard: () =>
    `**The breeding pits:** each round your fight starts with Isengard active, the pits gain ` +
    `${slash(values('isengard', (l) => l.pitsStacks))} stacks, which you keep for the rest of the game. While the trait is active, ` +
    `Isengard units deal +${PITS.ampPctPerStack}% damage and have +${PITS.healthPerStack} Health for each stack`,
  mordor: () => `${slash(values('mordor', (l) => l.grunts))} Orc grunts spawn at combat start; grunts get stronger each stage`,
  nazgul: () =>
    `**Hunters of the Ring:** at combat start the Nazgûl mark their **prey**: the enemy bearing the One Ring, or else the enemy ` +
    `holding the most items. Nazgûl go for the prey and deal it ${slash(values('nazgul', (l) => l.preyAmpPct), '+', '%')} damage, ` +
    `${slash(values('nazgul', (l) => l.ringBearerAmpPct), '+', '%')} if it bears the One Ring, and they see through the Ring's invisibility`,
  ent: () => `${onlyUnit('ent')} is Large and regenerates ${slash(values('ent', (l) => l.regenPctPerSecond), '', '%')} max Health per second`,
  'dark-lord': () =>
    `${onlyUnit('dark-lord')} is Large; your Mordor and Nazgûl units, Orc grunts included, deal ${slash(values('dark-lord', (l) => l.damageAmpPct), '+', '%')} damage`,
  guardian: () =>
    `At combat start, Guardians gain a ${slash(values('guardian', (l) => l.shield))} shield for ${once(values('guardian', (l) => l.shieldSeconds))} seconds`,
  archer: () =>
    `Archers gain ${slash(values('archer', (l) => l.attackSpeedPctPerStack), '+', '%')} Attack Speed per attack, up to ` +
    `${once(values('archer', (l) => l.maxStacks))} stacks`,
  rider: () =>
    `**The flank charge:** ${once(values('rider', (l) => l.fromSeconds))} seconds into the fight, each Rider charges the ` +
    `farthest enemy within ${once(values('rider', (l) => l.reach))} hexes of it, dealing ` +
    `${slash(values('rider', (l) => l.chargeDamage))} bonus physical damage on arrival, and makes it its target`,
  burglar: () =>
    `Burglars leap to the enemy backline at combat start, target the farthest enemy, and gain ` +
    `${slash(values('burglar', (l) => l.critDamagePct), '+', '%')} Crit Damage`,
  captain: () => `Allies in a Captain's **file** deal ${slash(values('captain', (l) => l.damageAmpPct), '+', '%')} damage`,
  sorcerer: () => `Sorcerers gain ${slash(values('sorcerer', (l) => l.abilityPower), '+')} Ability Power`,
  sage: () => `**Feeding the carry:** when a Sage's ability goes off, the non-Sage ally holding the most items gains ${slash(values('sage', (l) => l.mana))} mana, wherever it stands`,
};

function resists(armor: readonly number[], magicResist: readonly number[]): string {
  if (armor.every((a, i) => a === magicResist[i])) return `${slash(armor, '+')} Armor and Magic Resist`;
  return `${slash(armor, '+')} Armor and ${slash(magicResist, '+')} Magic Resist`;
}

function traitTable(kind: 'origin' | 'class'): string {
  const ids = (Object.keys(TRAITS) as TraitId[]).filter((id) => TRAITS[id].kind === kind);
  return table(
    [kind === 'origin' ? 'Origin' : 'Class', 'Units', 'Breakpoints', 'Effect'],
    ids.map((id) => {
      const trait = TRAITS[id];
      const unique = trait.breakpoints.length === 1 && trait.breakpoints[0] === 1;
      return [unique ? `${trait.name} (unique)` : trait.name, unitsWith(id).length, trait.breakpoints.join('/'), TRAIT_EFFECTS[id]()];
    }),
  );
}

// Section 5, Units

function unitTable(cost: Cost): DocTable {
  return {
    id: `units-${cost}`,
    from: 'UNITS in data/units.ts (the Ability column is written by hand and checked)',
    render(previous) {
      const previousRows = tableRows(previous);
      const kept = new Map(previousRows.map((row) => [row[0] ?? '', row]));
      const units = inDocOrder(
        ROSTER.filter((u) => u.cost === cost),
        (u) => u.name,
        previousRows,
      );
      const problems: string[] = [];
      const rows = units.map((unit: UnitDef) => {
        const ability = kept.get(unit.name)?.[5] ?? `**${unit.ability.name}:**`;
        for (const problem of abilityTextProblems(ability, unit.ability, true)) problems.push(`the ability text for ${unit.name} ${problem}`);
        return [
          unit.name,
          traitName(unit.origin),
          unit.classes.map((c: ClassId) => traitName(c)).join(', '),
          templateName(unit.template),
          unit.range ?? TEMPLATES[unit.template].range,
          ability,
        ];
      });
      return { text: table(['Unit', 'Origin', 'Class', 'Template', 'Range', 'Ability'], rows), problems };
    },
  };
}

const ABILITY_TOKENS = { D: 'Damage', S: 'Shield', H: 'Heal' } as const;

export function abilityValuesTable(): string {
  return table(
    ['Token', 'Meaning', 'Base'],
    (Object.keys(ABILITY_TOKENS) as (keyof typeof ABILITY_TOKENS)[]).map((token) => [token, ABILITY_TOKENS[token], ABILITIES.base[token]]),
  );
}

/** The order of the rows for one wind-up. */
const DELIVERY_ORDER = ['dash', 'charge', 'pull', 'strike', 'projectile', 'lob'];

function abilityTimingTable(): string {
  const groups = new Map<string, { windup: number; delivery: string; abilities: string[] }>();
  for (const unit of ROSTER) {
    const delivery = timingDelivery(unit.ability);
    const key = `${unit.ability.windupSeconds} ${delivery}`;
    const group = groups.get(key) ?? { windup: unit.ability.windupSeconds, delivery, abilities: [] };
    group.abilities.push(`${unit.ability.name} (${unit.name})`);
    groups.set(key, group);
  }
  const rows = [...groups.values()].sort(
    (a, b) => a.windup - b.windup || DELIVERY_ORDER.indexOf(a.delivery) - DELIVERY_ORDER.indexOf(b.delivery),
  );
  return table(
    ['Wind-up', 'Delivery', 'Abilities'],
    rows.map((g) => [seconds(g.windup), g.delivery, g.abilities.join(', ')]),
  );
}

function statTemplatesTable(): string {
  return table(
    ['Template', 'Health', 'Attack Damage', 'Attack Speed', 'Range', 'Armor / Magic Resist', 'Mana (start/max)', 'Attacks with'],
    (Object.keys(TEMPLATES) as TemplateId[]).map((id) => {
      const t = TEMPLATES[id];
      return [
        templateName(id),
        t.health,
        t.attackDamage,
        speed(t.attackSpeed),
        t.range,
        t.armor === t.magicResist ? t.armor : `${t.armor} / ${t.magicResist}`,
        `${t.startMana}/${t.maxMana}`,
        MELEE_TEMPLATES.has(id) ? 'blows' : 'projectiles',
      ];
    }),
  );
}

// Section 6, Items

function componentsTable(): string {
  return table(
    ['Component', 'Stat'],
    COMPONENTS.map((id) => [ITEMS[id].name, statsText(ITEMS[id].stats)]),
  );
}

/** What a combined item or a Ring of Power does, in the words of the item tables. */
function itemEffectText(effect: ItemEffect, item: ItemDef): string {
  const kin = item.ringOfPower?.kin;
  const names = kin?.origins.map((o) => traitName(o)) ?? [];
  /** "(+30% on an Elf or Istari)": the value on a holder of the ring's kin. */
  const onKin = (value: number, prefix = '', suffix = '') =>
    kin ? ` (${prefix}${(value * kin.pct) / 100}${suffix} on ${article(names[0]!)} ${names.join(' or ')})` : '';
  switch (effect.kind) {
    case 'buffOnKill':
      return `Each kill gives ${buffText(effect.stat, effect.amount)} for the rest of the fight`;
    case 'ampVsHealthier':
      return `Deals ${effect.pct}% more damage to enemies with more max Health than the holder`;
    case 'lowHealth': {
      const parts = [
        ...(effect.untargetableSeconds ? [`untargetable for ${effect.untargetableSeconds}s`] : []),
        ...(effect.shield ? [`a shield of ${effect.shield.maxHealthPct}% of max Health for ${effect.shield.seconds}s`] : []),
        `${buffText(effect.buff.stat, effect.buff.amount)} for the rest of the fight`,
      ];
      return `The first time Health falls below ${effect.belowPct}%: ${and(parts)}`;
    }
    case 'abilityCrit':
      return "the holder's abilities can crit";
    case 'healOnDamage':
      return `Heals for ${effect.pct}% of all damage the holder deals`;
    case 'extraAttack':
      return `Each basic attack also fires at another enemy in range, for ${effect.damagePct}% damage`;
    case 'stackOnAttack':
      return `Each basic attack gives ${buffText(effect.stat, effect.amount)} for the rest of the fight, up to ${effect.maxStacks} times`;
    case 'startStunImmune':
      return `Can't be stunned for the first ${effect.seconds} seconds`;
    case 'startBuff':
      return `At combat start, the holder and adjacent allies gain ${buffText(effect.stat, effect.amount)} for the rest of the fight`;
    case 'manaOnAttack':
      return `Each basic attack gives ${effect.amount} more mana`;
    case 'reflect':
      return `A basic attack that hits the holder deals ${effect.pct}% of its damage back to the attacker as magic damage`;
    case 'damageReduction':
      return `Takes ${effect.pct}% less damage${effect.critImmune ? '; crits against the holder deal normal damage' : ''}`;
    case 'burn':
      return `Every second, deals magic damage equal to ${effect.maxHealthPct}% of the holder's max Health to adjacent enemies`;
    case 'startShield':
      return `At combat start, the holder and adjacent allies gain a ${effect.amount} shield for ${effect.seconds} seconds`;
    case 'regen':
      return `Regenerates ${effect.maxHealthPct}% of max Health every second`;
    case 'startStun':
      return `At combat start, stuns the enemy farthest from the holder for ${effect.seconds}s`;
    case 'magicResistAura':
      return `Enemies within ${effect.radius} hexes of the holder have ${effect.pct}% less Magic Resist`;
    case 'healOnCast':
      return `After each cast, heals the ally with the lowest Health % for ${effect.amount}`;
    case 'attackSpeedAura':
      return `The bearer and allies within ${effect.radius} hexes gain +${effect.pct}% Attack Speed${onKin(effect.pct, '+', '%')}`;
    case 'shieldPulse':
      return (
        `At combat start and every ${effect.everySeconds} seconds, the bearer and allies within ${effect.radius} hexes gain a ` +
        `${effect.amount} shield for ${effect.seconds} seconds${onKin(effect.amount)}`
      );
    case 'healPulse':
      return `Every ${effect.everySeconds} seconds, the ally with the lowest Health % heals ${effect.amount}${onKin(effect.amount)}`;
    case 'goldPerRound':
      return `After each PvP or PvE round, gain ${effect.gold} gold if the bearer is on your board${onKin(effect.gold)}`;
    case 'nazgul':
      return (
        "The bearer is a Nazgûl as well as its own origin: it counts towards the Nazgûl trait and gets everything Nazgûl get, from the trait's " +
        "hunt (it hunts the prey with the Nazgûl) to Sauron's bonus, Éowyn's double damage and Merry's Barrow-blade. While a player holds " +
        `the One Ring, the bearer also deals ${effect.damagePctPerCorruption}% more damage per point of the One Ring's Corruption`
      );
  }
}

function combinedItemsTable(): string {
  const combined = Object.values(ITEMS).filter((item) => item.recipe !== null);
  return table(
    ['Recipe', 'Item', 'Effect'],
    combined.map((item) => {
      const [a, b] = item.recipe!;
      const parts = [statsText(item.stats), item.effect ? itemEffectText(item.effect, item) : ''].filter((p) => p !== '');
      return [`${ITEMS[a].name} + ${ITEMS[b].name}`, item.name, capitalise(parts.join('; '))];
    }),
  );
}

// Section 8, Economy

function streakTable(): string {
  return table(
    ['Streak', 'Bonus gold'],
    STREAK_GOLD.map((s, i) => {
      const next = STREAK_GOLD[i + 1];
      const streak = next === undefined ? `${s.from} or more` : span(s.from, next.from - 1);
      return [streak, `+${s.gold}`];
    }),
  );
}

function levelsTable(): string {
  const levels = SHOP.odds.map((odds, i) => ({
    from: i + 1,
    to: i + 1,
    xp: XP.toLevel[i + 1],
    odds: odds.map((o) => (o === 0 ? '' : `${o}%`)),
  }));
  // Levels reached without XP that roll the same shops share a row, as levels 1 and 2 do.
  const rows: typeof levels = [];
  for (const level of levels) {
    const last = rows[rows.length - 1];
    if (last && last.xp === undefined && level.xp === undefined && last.odds.join() === level.odds.join()) last.to = level.to;
    else rows.push(level);
  }
  return table(
    ['Level', 'XP to reach', '1-cost', '2-cost', '3-cost', '4-cost', '5-cost'],
    rows.map((r) => [span(r.from, r.to), r.xp ?? '—', ...r.odds]),
  );
}

function poolTable(): string {
  const costs = Object.keys(POOL_COPIES).map(Number) as Cost[];
  return table(['Cost', ...costs.map(String)], [['Copies', ...costs.map((c) => POOL_COPIES[c])]]);
}

// Section 9, Round structure

const ROUND_TYPES: Readonly<Record<RoundType, string>> = { pvp: 'PvP', pve: 'PvE', council: 'Council of Elrond' };

function stagesTable(): string {
  return table(
    ['Round', 'Type'],
    SCHEDULE.laterStages.map((type, i) => [`x-${i + 1}`, ROUND_TYPES[type]]),
  );
}

const TIERS: readonly GiftTier[] = ['silver', 'gold', 'mithril'];

function giftText(gift: GiftDef): string {
  const parts: string[] = [];
  const e = gift.economy ?? {};
  const c = gift.combat ?? {};
  if (e.gold) parts.push(`Gain ${e.gold} gold`);
  if (e.freeRerollsPerRound) parts.push(e.freeRerollsPerRound === 1 ? 'Your first reroll each round is free' : `Your first ${e.freeRerollsPerRound} rerolls each round are free`);
  if (e.components) parts.push(e.components === 1 ? 'Gain a random item component' : `Gain ${e.components} random item components`);
  if (e.xpPerRound) parts.push(`Gain ${e.xpPerRound} more XP every PvP and PvE round`);
  if (e.maxInterest) parts.push(`Interest can reach ${e.maxInterest} gold more`);
  if (e.combinedItems) parts.push(e.combinedItems === 1 ? 'Gain a random combined item' : `Gain ${e.combinedItems} random combined items`);
  if (e.units) {
    const count = ['a', 'two', 'three'][e.units.count - 1] ?? `${e.units.count}`;
    parts.push(`Gain ${count} random ${e.units.cost}-cost unit${e.units.count === 1 ? '' : 's'}`);
  }
  if (e.shopLevels) parts.push(`Your shop rolls with the odds of ${e.shopLevels === 1 ? 'one level' : `${e.shopLevels} levels`} higher`);
  const units = c.who === 'front' ? 'Your front-row units' : c.who === 'back' ? 'Your back-row units' : 'Your units';
  if (c.stats && c.startMana) parts.push(`${units} gain ${statsText(c.stats)} and start each fight with ${c.startMana} more mana`);
  else if (c.stats) parts.push(`${units} gain ${statsText(c.stats)}`);
  else if (c.startMana) parts.push(`${units} start each fight with ${c.startMana} more mana`);
  if (c.regenPct) parts.push(`${units} regenerate ${c.regenPct}% of max Health every second`);
  if (c.damageAmpPct) parts.push(`${units} and your summons deal ${c.damageAmpPct}% more damage`);
  if (c.damageAmpPctPerOrigin) parts.push(`${units} and your summons deal ${c.damageAmpPctPerOrigin}% more damage for each different origin among your units`);
  if (c.startShield) parts.push(`At combat start, your units gain a ${c.startShield.amount} shield for ${c.startShield.seconds} seconds`);
  if (c.stunEnemiesSeconds) parts.push(`At combat start, all enemies are stunned for ${c.stunEnemiesSeconds} seconds`);
  if (c.crest) parts.push(`Crest: ${traitName(c.crest)}`);
  return parts.join('; ');
}

function giftsTables(): string {
  const roundOf = (tier: GiftTier) => Object.keys(GIFT_ROUNDS).find((round) => GIFT_ROUNDS[round] === tier) ?? '';
  return TIERS.map(
    (tier) =>
      `**${capitalise(tier)} (${roundOf(tier)})**\n\n` +
      table(
        ['Gift', 'Effect'],
        Object.values(GIFTS)
          .filter((g) => g.tier === tier)
          .map((g) => [g.name, giftText(g)]),
      ),
  ).join('\n\n');
}

function corruptionTable(): string {
  const damage = (from: number, to: number) =>
    from === to ? `+${from * RING.damagePctPerCorruption}%` : `+${from * RING.damagePctPerCorruption}% to +${to * RING.damagePctPerCorruption}%`;
  const tiers: [number, number, string, string][] = [
    [1, RING.burden.from - 1, 'Boon', 'None'],
    [
      RING.burden.from,
      RING.gripFrom - 1,
      'Burden',
      `Stretched thin: −${RING.burden.healthPctPerPoint}% max Health per point above ${RING.burden.from - 1}`,
    ],
    [RING.gripFrom, RING.betrayal.at - 1, 'Grip', `"Mine!": allies' heals and shields don't reach the bearer`],
    [
      RING.betrayal.at,
      RING.consumedAt - 1,
      'Betrayal',
      `Attacks its nearest ally, and can't cast, for the first ${RING.betrayal.seconds} seconds of each fight`,
    ],
  ];
  return table(['Corruption', 'Tier', 'Damage', 'Drawback added'], [
    ...tiers.map(([from, to, tier, drawback]) => [span(from, to), tier, damage(from, to), drawback]),
    [RING.consumedAt, 'Consumed', '—', 'The bearer is lost; the Ring returns to the next Council'],
  ]);
}

const FAMILIES: Readonly<Record<RingFamily, string>> = { three: 'The Three', seven: 'The Seven', nine: 'The Nine' };

/** The Three's names in the docs; the data has only the first word. */
const RING_TITLES: Readonly<Record<string, string>> = { Narya: 'the Ring of Fire', Nenya: 'the Ring of Adamant', Vilya: 'the Ring of Air' };

function ringsTable(): string {
  return table(
    ['Ring', 'Family', 'Effect'],
    Object.values(ITEMS)
      .filter((item) => item.ringOfPower)
      .map((item) => [
        RING_TITLES[item.name] ? `${item.name}, ${RING_TITLES[item.name]}` : item.name,
        FAMILIES[item.ringOfPower!.family],
        itemEffectText(item.effect!, item),
      ]),
  );
}

type PveKey = keyof typeof PVE_ROUNDS;

/** Said of a monster the first time the table names it. */
const FIRST_MENTION: Readonly<Partial<Record<MonsterId, string>>> = { 'goblin-archer': 'goblins with bows' };

function pveTable(): string {
  const rounds = Object.keys(PVE_ROUNDS) as PveKey[];
  const stageOf = (round: PveKey) => (round === 'later' ? LAST_PVE_STAGE + 1 : Number(round.split('-')[0]));
  /** The kinds of monster in a round, in the order they are placed: a Large one first is the round's boss. */
  const kinds = (round: PveKey) => [...new Set(PVE_ROUNDS[round].monsters.map((m) => m.unitId))];
  /** The most of a kind of monster in any of the rounds. */
  const most = (group: readonly PveKey[], id: MonsterId) =>
    Math.max(...group.map((round) => PVE_ROUNDS[round].monsters.filter((m) => m.unitId === id).length));
  // A stage's rounds against the same kinds of monster share a row, as 1-2 and 1-3 do.
  const sameRow = (a: PveKey, b: PveKey) => a !== 'later' && b !== 'later' && stageOf(a) === stageOf(b) && kinds(a).join() === kinds(b).join();
  const rows: PveKey[][] = [];
  for (const round of rounds) {
    const last = rows[rows.length - 1];
    if (last && sameRow(last[0]!, round)) last.push(round);
    else rows.push([round]);
  }
  const named = new Set<MonsterId>();
  const name = (group: readonly PveKey[], id: MonsterId, inList: boolean) => {
    const plain = monsterName(id, most(group, id));
    // Common nouns go lower case inside a list; names such as Warg and Moria keep their capitals.
    const text = inList && id === 'goblin-archer' ? plain.toLowerCase() : plain;
    const note = !named.has(id) && FIRST_MENTION[id] ? ` (${FIRST_MENTION[id]})` : '';
    named.add(id);
    return text + note;
  };
  const enemies = (group: readonly PveKey[]) => {
    const [first, ...rest] = kinds(group[0]!);
    if (!MONSTERS[first!].large) return and([first!, ...rest].map((id, i) => name(group, id, i > 0)));
    const boss = name(group, first!, false) + (MONSTERS[first!].growth ? ', stronger each time' : '');
    return rest.length === 0 ? boss : `${boss}, with ${and(rest.map((id) => name(group, id, true)))}`;
  };
  const label = (group: readonly PveKey[]) => {
    const first = group[0]!;
    if (first === 'later') return `${stageOf(first)}-7 onwards`;
    const wholeStage = rounds.filter((r) => r !== 'later' && stageOf(r) === stageOf(first)).length === group.length;
    if (wholeStage && group.length > 1) return `Stage ${stageOf(first)}`;
    return group.length > 2 ? `${first} to ${group[group.length - 1]}` : group.join(', ');
  };
  return table(
    ['Round', 'Enemies'],
    rows.map((group) => [label(group), enemies(group)]),
  );
}

function stageDamageTable(): string {
  return table(
    ['Stage', ...STAGE_DAMAGE.map((_, i) => `${i + 1}${i === STAGE_DAMAGE.length - 1 ? '+' : ''}`)],
    [['Stage damage', ...STAGE_DAMAGE]],
  );
}

export const DESIGN_TABLES: readonly DocTable[] = [
  fixed('origins', 'TRAITS in data/traits.ts', () => traitTable('origin')),
  fixed('classes', 'TRAITS in data/traits.ts', () => traitTable('class')),
  ...([1, 2, 3, 4, 5] as const).map(unitTable),
  fixed('ability-values', 'ABILITIES.base in data/rules.ts', abilityValuesTable),
  fixed('ability-timing', 'UNITS in data/units.ts', abilityTimingTable),
  fixed('stat-templates', 'TEMPLATES in data/templates.ts', statTemplatesTable),
  fixed('components', 'ITEMS in data/items.ts', componentsTable),
  fixed('combined-items', 'ITEMS in data/items.ts', combinedItemsTable),
  fixed('streak-gold', 'STREAK_GOLD in data/economy.ts', streakTable),
  fixed('levels', 'SHOP.odds and XP.toLevel in data/economy.ts', levelsTable),
  fixed('pool', 'POOL_COPIES in data/economy.ts', poolTable),
  fixed('stages', 'SCHEDULE in data/rounds.ts', stagesTable),
  fixed('gifts', 'GIFTS and GIFT_ROUNDS in data/gifts.ts', giftsTables),
  fixed('corruption', 'RING in data/ring.ts', corruptionTable),
  fixed('rings-of-power', 'ITEMS in data/items.ts', ringsTable),
  fixed('pve-rounds', 'PVE_ROUNDS in data/pve.ts', pveTable),
  fixed('stage-damage', 'STAGE_DAMAGE in data/rounds.ts', stageDamageTable),
];

