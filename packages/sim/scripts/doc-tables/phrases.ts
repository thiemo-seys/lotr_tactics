// Numbers in the docs' prose that no generated table holds, checked as short phrases built from the
// data. A phrase fails if the data changes and the doc doesn't, and also if the doc is reworded: then
// change the phrase here to the new wording, keeping its numbers from the data.

import { COPIES_PER_STAR, INCOME, PLAYER, SHOP, XP } from '../../src/data/economy.js';
import { GIFT_OFFER, GIFT_ROUNDS } from '../../src/data/gifts.js';
import { COMPONENTS, ITEMS, MAX_ITEMS, type RingFamily } from '../../src/data/items.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { PVE_ROUNDS } from '../../src/data/pve.js';
import { RING } from '../../src/data/ring.js';
import { COUNCIL, MATCHMAKING, SCHEDULE, STARTING_KIT, SURVIVOR_DAMAGE } from '../../src/data/rounds.js';
import { ABILITIES, ATTACKS, MANA, MOVEMENT, OVERTIME, STAT_LIMITS, TICKS_PER_SECOND, TIMING } from '../../src/data/rules.js';
import { COST_SCALING, MAX_STAT_TWEAK_PCT, ORC_GRUNT_STATS, SHARED_STATS, STAR_PCT, TEMPLATES } from '../../src/data/templates.js';
import { FORGE, TRAITS } from '../../src/data/traits.js';
import { UNITS } from '../../src/data/units.js';
import { BOARD_COLS, BOARD_ROWS } from '../../src/hex.js';
import { and, capitalise, multiple, slash } from './format.js';
import type { Phrase } from './types.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const word = (n: number) => WORDS[n] ?? `${n}`;
const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);

const ROSTER = Object.values(UNITS);
const WINDUPS = ROSTER.map((u) => u.ability.windupSeconds);

/** The Council's round in a stage: "2-4". */
const councilAt = (stage: number) => `${stage}-${SCHEDULE.laterStages.indexOf('council') + 1}`;

/** "3 gold in each of rounds 1-1 to 1-3, 4 gold at 2-1, then 5 gold every PvP and PvE round". */
function baseIncome(): string {
  const groups: { from: string; to: string; gold: number }[] = [];
  for (const [round, gold] of Object.entries(INCOME.base)) {
    const last = groups[groups.length - 1];
    if (last && last.gold === gold) last.to = round;
    else groups.push({ from: round, to: round, gold });
  }
  const parts = groups.map((g) => (g.from === g.to ? `${g.gold} gold at ${g.from}` : `${g.gold} gold in each of rounds ${g.from} to ${g.to}`));
  return `${parts.join(', ')}, then ${INCOME.standard} gold every PvP and PvE round`;
}

/** "9 at each cost", or "7 at each of costs 1 to 4 and 8 at cost 5". */
function unitsPerCost(): string {
  const counts = [1, 2, 3, 4, 5].map((cost) => ROSTER.filter((u) => u.cost === cost).length);
  if (counts.every((c) => c === counts[0])) return `${counts[0]} at each cost`;
  if (counts.slice(0, 4).every((c) => c === counts[0])) return `${counts[0]} at each of costs 1 to 4 and ${counts[4]} at cost 5`;
  return and(counts.map((c, i) => `${c} at cost ${i + 1}`));
}

const ring = (family: RingFamily) => Object.values(ITEMS).find((i) => i.ringOfPower?.family === family)!.ringOfPower!;
const tongsRounds = Object.entries(PVE_ROUNDS).filter(([, round]) => round.loot.tongs > 0);
const tongsLoot = and(tongsRounds.map(([round]) => round));
const [dwarf2, dwarf3] = TRAITS.dwarf.levels.map((l, i) => ({ heat: l.forgeHeat, dwarves: TRAITS.dwarf.breakpoints[i] }));
const rider = TRAITS.rider.levels[0]!;
const balrog = MONSTERS.balrog.growth!;
const [firstLevel, secondLevel] = XP.automatic;

/** "Every PvE round drops item components. All but 1-1, 1-2 and 3-7 drop gold too,". */
function pveLoot(): string {
  const rounds = Object.entries(PVE_ROUNDS);
  const without = (pick: (loot: (typeof PVE_ROUNDS)[keyof typeof PVE_ROUNDS]['loot']) => number) =>
    rounds.filter(([, round]) => pick(round.loot) === 0).map(([key]) => key);
  const noComponents = without((loot) => loot.components);
  const noGold = without((loot) => loot.gold);
  const components = noComponents.length === 0 ? 'Every PvE round drops item components.' : `All PvE rounds but ${and(noComponents)} drop item components.`;
  const gold = noGold.length === 0 ? 'All drop gold too,' : `All but ${and(noGold)} drop gold too,`;
  return `${components} ${gold}`;
}

const phrase = (from: string, ...texts: string[]): Phrase[] => texts.map((text) => ({ text, from }));

export const DESIGN_PHRASES: readonly Phrase[] = [
  ...phrase(
    'UNITS in data/units.ts',
    `${ROSTER.length} units in the first set`,
    `${ROSTER.length} units across 5 cost tiers: ${unitsPerCost()}`,
    `a wind-up of ${Math.min(...WINDUPS)} to ${Math.max(...WINDUPS)} seconds`,
  ),
  ...phrase(
    'PLAYER, COPIES_PER_STAR, INCOME, SHOP and XP in data/economy.ts',
    `| Max level | ${PLAYER.maxLevel} |`,
    `${COPIES_PER_STAR[1]} copies of a 1★ make a 2★; ${COPIES_PER_STAR[2] / COPIES_PER_STAR[1]} copies of a 2★ make a 3★`,
    `Shop of ${SHOP.size} units each round`,
    `**Base income:** ${baseIncome()}. Council rounds pay nothing.`,
    `**Interest:** +1 gold for every ${INCOME.goldPerInterest} gold held, up to +${INCOME.maxInterest} at ${INCOME.goldPerInterest * INCOME.maxInterest} gold.`,
    `**Winning a PvP round:** +${INCOME.pvpWin} gold.`,
    `${SHOP.size} units per shop.`,
    `A reroll costs ${SHOP.rerollCost} gold.`,
    `Buy ${XP.buyAmount} XP for ${XP.buyCost} gold, from level ${XP.buyFromLevel} on. From stage ${XP.perRoundFromStage} on, gain ${XP.perRound} XP every PvP and PvE round; Council rounds give none.`,
    `reach ${XP.automatic.map((a) => `level ${a.level} at round ${a.stage}-${a.round}`).join(' and ')} automatically`,
    `Maximum level is ${PLAYER.maxLevel}.`,
    `A 3★ needs ${COPIES_PER_STAR[2]} copies`,
    `Every player starts with ${PLAYER.startingHp} HP.`,
  ),
  ...phrase(
    'TRAITS and FORGE in data/traits.ts',
    `the forge gains ${dwarf2!.heat} heat with ${dwarf2!.dwarves} Dwarves counted (crests included) or ${dwarf3!.heat} with ${dwarf3!.dwarves}`,
    `**Every ${FORGE.heatPerComponent} heat**`,
    `if it is within ${rider.reach} hexes with a free hex`,
    `from ${rider.fromSeconds} seconds on`,
    `the farthest enemy within ${rider.reach} hexes of it that has a free hex`,
  ),
  ...phrase(
    'ABILITIES, ATTACKS and MOVEMENT in data/rules.ts',
    `Cost factor: 1 + ${ABILITIES.costPctPerCost / 100} per cost above 1 (${[0, 1, 2, 3, 4].map((c) => multiple(100 + c * ABILITIES.costPctPerCost)).join(' / ')}).`,
    `Star factor: ${ABILITIES.starPct.map((p) => p / 100).join(' / ')} at 1★ / 2★ / 3★.`,
    `Beregond's 1.0 D at 1★ is ${ABILITIES.base.D} damage before resists`,
    `Ability shields last ${ABILITIES.shieldSeconds} seconds unless stated otherwise.`,
    `flies at ${ATTACKS.projectileHexesPerSecond} hexes a second`,
    `lands on the hexes it was aimed at ${ABILITIES.lobSeconds} s after it leaves`,
    `the unit moves at ${MOVEMENT.dashHexesPerSecond} hexes a second`,
    `come ${ABILITIES.multiHitSeconds} s apart`,
    `0.4 D true damage a second for 4 seconds, dealt every ${ABILITIES.poisonTickSeconds} s`,
    `the poison's damage comes after, every ${ABILITIES.poisonTickSeconds} s,`,
    `comes every ${ABILITIES.poisonTickSeconds} s for the poison's duration`,
    `and for ${ABILITIES.recoverySeconds} s after`,
    `All units move at one hex per ${MOVEMENT.secondsPerHex} seconds`,
    `move at ${MOVEMENT.dashHexesPerSecond} hexes a second`,
    `A melee blow lands ${ATTACKS.meleeHitSeconds} seconds`,
  ),
  ...phrase(
    'TEMPLATES, SHARED_STATS, COST_SCALING, MAX_STAT_TWEAK_PCT and STAR_PCT in data/templates.ts',
    `casts early (${TEMPLATES.support.startMana} of ${TEMPLATES.support.maxMana} mana)`,
    `Each cost step above 1 adds +${COST_SCALING.healthAndDamagePct}% Health and Attack Damage and +${COST_SCALING.armorAndMagicResist} Armor and Magic Resist.`,
    `by up to ±${MAX_STAT_TWEAK_PCT}% for character`,
    `| Ability Power | Multiplier on ability damage, shields and heals | ${SHARED_STATS.abilityPower} for every unit |`,
    `| Crit Chance | Chance for a basic attack to crit | ${SHARED_STATS.critChancePct}% |`,
    `| Crit Damage | Damage multiplier on a crit | ${SHARED_STATS.critDamagePct}% |`,
    `| Dodge | Chance to avoid a basic attack | ${SHARED_STATS.dodgePct}% |`,
    `a 2★ unit has ${STAR_PCT[1] / 100}× the Health and Attack Damage of a 1★; a 3★ has ${STAR_PCT[2] / STAR_PCT[1]}× those of a 2★. ` +
      `Ability values grow ${ABILITIES.starPct[1]! / 100}× per star level`,
  ),
  ...phrase(
    'COMPONENTS, ITEMS and MAX_ITEMS in data/items.ts',
    `${capitalise(word(COMPONENTS.length))} components instead of TFT's nine, giving ${Object.values(ITEMS).filter((i) => i.recipe).length} combined items`,
    `A unit holds up to ${MAX_ITEMS} items.`,
    `each of the Three once, ${ring('seven').copies} Rings of the Seven and ${ring('nine').copies} Rings of the Nine`,
    `the Three are ${ring('three').kin!.pct - 100}% stronger on an Elf or an Istari, and the Seven give ` +
      `${ring('seven').kin!.pct === 200 ? 'double' : `${ring('seven').kin!.pct}%`} on a Dwarf`,
  ),
  ...phrase(
    'STARTING_KIT in data/rounds.ts and PVE_ROUNDS in data/pve.ts',
    `each player starts with ${STARTING_KIT.tongs}, and every living player gets ${tongsRounds[0]?.[1].loot.tongs} more in the loot of the ${tongsLoot} PvE round`,
    `each player is given a random ${STARTING_KIT.costs.join(' or ')}-cost unit, ` +
      `${STARTING_KIT.components === 1 ? 'a random item component' : `${STARTING_KIT.components} random item components`} and ` +
      `${STARTING_KIT.tongs === 1 ? "a Smith's Tongs" : `${STARTING_KIT.tongs} Smith's Tongs`}`,
    `${pveLoot()} and ${tongsLoot} a Smith's Tongs (section 6).`,
  ),
  ...phrase(
    'BOARD_COLS and BOARD_ROWS in hex.ts, PLAYER in data/economy.ts',
    `Each half is ${BOARD_COLS} hexes wide and ${BOARD_ROWS / 2} rows deep, so the board is ${BOARD_COLS} × ${BOARD_ROWS}. Each player has a bench of ${PLAYER.benchSize}.`,
  ),
  ...phrase(
    'TICKS_PER_SECOND, TIMING, OVERTIME and MANA in data/rules.ts',
    `The simulation runs at ${TICKS_PER_SECOND} ticks per second.`,
    `A fight lasts ${TIMING.fightSeconds} seconds, then ${TIMING.overtimeSeconds} seconds of overtime. Each full second of overtime gives every ` +
      `unit +${OVERTIME.damagePctPerSecond}% damage and +${OVERTIME.attackSpeedPctPerSecond}% Attack Speed, cuts the healing and shielding units ` +
      `receive by ${OVERTIME.healShieldCutPctPerSecond}% and shortens new stuns and slows by ${OVERTIME.crowdControlCutPctPerSecond}%; both cuts ` +
      `stop at ${slash([...new Set([OVERTIME.maxHealShieldCutPct, OVERTIME.maxCrowdControlCutPct])], '', '%')}.`,
    `A unit gains ${MANA.perAttack} mana per basic attack.`,
    `Fight: ${TIMING.fightSeconds} seconds plus ${TIMING.overtimeSeconds} seconds of overtime.`,
  ),
  ...phrase(
    'SCHEDULE, COUNCIL, SURVIVOR_DAMAGE and MATCHMAKING in data/rounds.ts',
    `1-1 to 1-${SCHEDULE.firstStage.length}: PvE.`,
    `(${SCHEDULE.laterStages.length} rounds per stage)`,
    `The first Council is at ${councilAt(2)}.`,
    `except ${word(COUNCIL.ringsOfPower.options)} from ${councilAt(COUNCIL.ringsOfPower.fromStage)} on, which carry a Ring of Power`,
    `from the ${councilAt(COUNCIL.ringsOfPower.fromStage)} Council of Elrond on, ${word(COUNCIL.ringsOfPower.options)} options at each Council carry a Ring of Power`,
    `Each surviving enemy unit adds ${SURVIVOR_DAMAGE[0]} damage at 1★, ${SURVIVOR_DAMAGE[1]} at 2★ and ${SURVIVOR_DAMAGE[2]} at 3★.`,
    `from their last ${MATCHMAKING.recentOpponents} fights`,
  ),
  ...phrase(
    'GIFT_ROUNDS and GIFT_OFFER in data/gifts.ts',
    `Offered at the start of planning in ${and(Object.entries(GIFT_ROUNDS).map(([round, tier]) => `${round} (${capitalise(tier)})`))}. ` +
      `Each player gets their own offer of ${GIFT_OFFER.options} Gifts of that tier.`,
    `Choose 1 of ${GIFT_OFFER.options}. ${capitalise(word(GIFT_OFFER.rerolls))} reroll per offer`,
    `An offer holds at most ${word(GIFT_OFFER.maxCrests)} crest.`,
  ),
  ...phrase(
    'RING in data/ring.ts',
    `from the ${councilAt(RING.firstStage)} Council of Elrond on, one option is Bilbo carrying the Ring`,
    `the bearer is invisible (cannot be targeted) for the first ${RING.untargetableSeconds} seconds of each fight`,
    `Hobbit bearers gain it only ${RING.hobbitRoundsPerCorruption === 2 ? 'every other round' : `every ${RING.hobbitRoundsPerCorruption} rounds`}. ` +
      `Each point gives the bearer +${RING.damagePctPerCorruption}% damage`,
    `its drawbacks act as if Corruption were ${RING.samRelief} lower`,
    `It has ${RING.eye.health} Health and ${RING.eye.attackDamage} Attack Damage, plus ${RING.eye.healthPerCorruption} and ` +
      `${RING.eye.attackDamagePerCorruption} per point of Corruption.`,
    `once Hobbits have carried it through ${RING.destroy.hobbitFights} fights`,
    `The holder gains ${RING.destroy.gold} gold and ${RING.destroy.combinedItems === 1 ? 'a random combined item' : `${RING.destroy.combinedItems} random combined items`}`,
    `at ${RING.consumedAt} Corruption the bearer is lost`,
  ),
];

export const SIM_SPEC_PHRASES: readonly Phrase[] = [
  ...phrase('BOARD_COLS and BOARD_ROWS in hex.ts', `Odd-r offset grid, ${BOARD_COLS} columns × ${BOARD_ROWS} rows`),
  ...phrase(
    'data/rules.ts and UNITS in data/units.ts',
    `| Movement | ${ticks(MOVEMENT.secondsPerHex)} ticks per hex;`,
    `${ATTACKS.projectileHexesPerSecond} hexes per second, following their target`,
    `Land ${ticks(ATTACKS.meleeHitSeconds)} ticks (${ATTACKS.meleeHitSeconds} s) after the attack fires`,
    `${MANA.fromDamagePct}% of post-reduction damage taken, rounded down, max ${MANA.fromDamageMaxPerHit} per hit`,
    `wind-up (${Math.min(...WINDUPS)}–${Math.max(...WINDUPS)} s)`,
    `plus ${ticks(ABILITIES.recoverySeconds)} ticks (${ABILITIES.recoverySeconds} s) of recovery`,
    `Lobbed abilities land ${ticks(ABILITIES.lobSeconds)} ticks (${ABILITIES.lobSeconds} s) after they leave`,
    `An ability's hits come ${ticks(ABILITIES.multiHitSeconds)} ticks (${ABILITIES.multiHitSeconds} s) apart`,
    `\`p\` = \`ABILITIES.poisonTickSeconds\` (${ABILITIES.poisonTickSeconds} s, so ${ticks(ABILITIES.poisonTickSeconds)} ticks)`,
    `every \`p\` = \`ABILITIES.poisonTickSeconds\` (${ABILITIES.poisonTickSeconds} s), \`s / p\` of them`,
    `${MOVEMENT.dashHexesPerSecond} hexes per second (${TICKS_PER_SECOND / MOVEMENT.dashHexesPerSecond} ticks per hex)`,
    `Per full second of overtime: +${OVERTIME.damagePctPerSecond}% damage, +${OVERTIME.attackSpeedPctPerSecond}% Attack Speed, ` +
      `−${OVERTIME.healShieldCutPctPerSecond}% healing and shielding received (at most −${OVERTIME.maxHealShieldCutPct}%) and ` +
      `−${OVERTIME.crowdControlCutPctPerSecond}% to the duration of stuns and slows (at most −${OVERTIME.maxCrowdControlCutPct}%)`,
    `| Attack Speed limits | Minimum ${STAT_LIMITS.minAttackSpeed}, maximum ${STAT_LIMITS.maxAttackSpeed.toFixed(1)} |`,
    `| Dodge limit | Maximum ${STAT_LIMITS.maxDodgePct}% |`,
    `clamped to ${STAT_LIMITS.minAttackSpeed}–${STAT_LIMITS.maxAttackSpeed.toFixed(1)}`,
    `| Crit Chance | ${SHARED_STATS.critChancePct}% + bonuses, max ${STAT_LIMITS.maxCritChancePct}% |`,
    `| Dodge | ${SHARED_STATS.dodgePct}% + bonuses, max ${STAT_LIMITS.maxDodgePct}% |`,
    `Cost factor = 1 + ${ABILITIES.costPctPerCost / 100} × (cost − 1).`,
    `Star factor = \`[${ABILITIES.starPct.map((p) => p / 100).join(', ')}]\``,
    `Ability shields last ${ABILITIES.shieldSeconds} seconds unless stated otherwise`,
  ),
  ...phrase(
    'ORC_GRUNT_STATS, SHARED_STATS, COST_SCALING and STAR_PCT in data/templates.ts',
    `Health ${ORC_GRUNT_STATS.health} + ${ORC_GRUNT_STATS.healthPerStage} per stage after 1; ` +
      `Attack Damage ${ORC_GRUNT_STATS.attackDamage} + ${ORC_GRUNT_STATS.attackDamagePerStage} per stage after 1`,
    `- Health ${ORC_GRUNT_STATS.health} + ${ORC_GRUNT_STATS.healthPerStage} × (stage − 1)`,
    `- Attack Damage ${ORC_GRUNT_STATS.attackDamage} + ${ORC_GRUNT_STATS.attackDamagePerStage} × (stage − 1)`,
    `- Attack Speed ${ORC_GRUNT_STATS.attackSpeed}, range ${ORC_GRUNT_STATS.range}, Armor and Magic Resist ${ORC_GRUNT_STATS.armor}`,
    `Every unit also has Ability Power ${SHARED_STATS.abilityPower}, Crit Chance ${SHARED_STATS.critChancePct}%, ` +
      `Crit Damage ${SHARED_STATS.critDamagePct}% and Dodge ${SHARED_STATS.dodgePct}%.`,
    `template × (1 + ${COST_SCALING.healthAndDamagePct / 100} × (cost − 1))`,
    `\`[${STAR_PCT.map((p) => p / 100).join(', ')}]\``,
    `template + ${COST_SCALING.armorAndMagicResist} × (cost − 1)`,
  ),
  ...phrase(
    'RING in data/ring.ts',
    `or ${RING.samRelief} lower if Sam is placed next to the bearer`,
    `a damage amp of ${RING.damagePctPerCorruption}% per point of Corruption`,
    `the bearer becomes untargetable for ${RING.untargetableSeconds} seconds`,
    `**Burden**, from drawback level ${RING.burden.from}: the bearer's max Health is lowered by ${RING.burden.healthPctPerPoint}% per point above ${RING.burden.from - 1}`,
    `**Grip**, from drawback level ${RING.gripFrom}:`,
    `**Betrayal**, at drawback level ${RING.betrayal.at}: for the first ${RING.betrayal.seconds} seconds (ticks 1 to ${ticks(RING.betrayal.seconds)})`,
    `Health ${RING.eye.health} + ${RING.eye.healthPerCorruption} per point of Corruption, Attack Damage ${RING.eye.attackDamage} + ` +
      `${RING.eye.attackDamagePerCorruption} per point, Attack Speed ${RING.eye.attackSpeed}, Range ${RING.eye.range}, Armor and Magic Resist ${RING.eye.armor}.`,
  ),
];

export const GAME_SPEC_PHRASES: readonly Phrase[] = [
  ...phrase(
    'PLAYER, SHOP, INCOME and XP in data/economy.ts',
    `${PLAYER.startingHp} HP, 0 gold, level 1, 0 XP`,
    `| Buying XP | Allowed from level ${XP.buyFromLevel} until level ${PLAYER.maxLevel} |`,
    `**HP:** starts at ${PLAYER.startingHp}.`,
    `**Bench:** ${PLAYER.benchSize} slots.`,
    `**Shop:** ${SHOP.size} slots and a lock.`,
    `A shop roll fills ${SHOP.size} slots in order.`,
    `**Reroll:** costs ${SHOP.rerollCost} gold`,
    `**Interest:** 1 gold per ${INCOME.goldPerInterest} gold held, up to ${INCOME.maxInterest}`,
    `**Base income:** ${Object.entries(INCOME.base)
      .map(([round, gold]) => `${gold} at ${round}`)
      .join(', ')}, then ${INCOME.standard}.`,
    `The winner gets ${INCOME.pvpWin} gold.`,
    `level ${firstLevel!.level} at the start of ${firstLevel!.stage}-${firstLevel!.round} and ` +
      `level ${secondLevel!.level} at the start of ${secondLevel!.stage}-${secondLevel!.round}`,
    `**Passive XP:** ${XP.perRound} XP at the start of every PvP and PvE round from stage ${XP.perRoundFromStage} onwards`,
    `**Buying XP:** ${XP.buyAmount} XP for ${XP.buyCost} gold, from level ${XP.buyFromLevel} until level ${PLAYER.maxLevel}.`,
  ),
  ...phrase(
    'FORGE in data/traits.ts',
    `spent ${FORGE.heatPerComponent} at a time on components`,
    `while their heat is at least ${FORGE.heatPerComponent}, spends ${FORGE.heatPerComponent} heat`,
  ),
  ...phrase(
    'SCHEDULE, COUNCIL and MATCHMAKING in data/rounds.ts',
    `| Council options | ${COUNCIL.options} units from the pool`,
    `the last ${MATCHMAKING.recentOpponents} players they fought`,
    `- Stage 1: 1-1 to 1-${SCHEDULE.firstStage.length} PvE.`,
    `keeping the last ${MATCHMAKING.recentOpponents}`,
    `- **Options:** ${COUNCIL.options}, rolled`,
    `pick in groups of ${word(COUNCIL.groupSize)} in that order`,
  ),
  ...phrase(
    'GIFT_ROUNDS and GIFT_OFFER in data/gifts.ts',
    `in a Gift round (${Object.entries(GIFT_ROUNDS)
      .map(([round, tier]) => `${round} ${capitalise(tier)}`)
      .join(', ')}), each living player gets ${GIFT_OFFER.options} Gifts`,
  ),
  ...phrase(
    'RING in data/ring.ts',
    `from stage ${RING.firstStage} on (${councilAt(RING.firstStage)} is the first)`,
    `At ${RING.consumedAt} the Ring is Consumed.`,
    `Hobbit bearers have fought at least ${RING.destroy.hobbitFights} fights. The holder gains ${RING.destroy.gold} gold`,
  ),
  ...phrase('MONSTERS in data/monsters.ts', `**The Balrog** gains ${balrog.pctPerStage}% Health and Attack Damage for each stage after ${balrog.afterStage}.`),
];
