// The tables in docs/sim-spec.md and docs/game-spec.md that are generated from packages/sim/src/data.

import { GIFTS } from '../../src/data/gifts.js';
import { ITEMS, type ItemDef } from '../../src/data/items.js';
import { MONSTERS, type MonsterDef } from '../../src/data/monsters.js';
import { PVE_ROUNDS } from '../../src/data/pve.js';
import { COUNCIL } from '../../src/data/rounds.js';
import { ATTACKS, MOVEMENT, TICKS_PER_SECOND } from '../../src/data/rules.js';
import { MELEE_TEMPLATES, TEMPLATES, type TemplateId } from '../../src/data/templates.js';
import { TRAITS, type TraitId } from '../../src/data/traits.js';
import { UNITS } from '../../src/data/units.js';
import { abilityValuesTable } from './design.js';
import { abilityTextProblems, monsterCount, numbersOf, rowNumberProblems, seconds, span, specDelivery, speed, templateName } from './format.js';
import { table, tableRows } from './markdown.js';
import { fixed, inDocOrder, type DocTable } from './types.js';

const MONSTERS_WITH_ABILITIES = Object.values(MONSTERS).filter((m): m is MonsterDef & Required<Pick<MonsterDef, 'ability'>> => !!m.ability);

// docs/sim-spec.md

function statTemplatesTable(): string {
  return table(
    ['Template', 'Health', 'Attack Damage', 'Attack Speed', 'Range', 'Armor', 'Magic Resist', 'Mana start / max', 'Attacks with'],
    (Object.keys(TEMPLATES) as TemplateId[]).map((id) => {
      const t = TEMPLATES[id];
      return [
        templateName(id),
        t.health,
        t.attackDamage,
        speed(t.attackSpeed),
        t.range,
        t.armor,
        t.magicResist,
        `${t.startMana} / ${t.maxMana}`,
        MELEE_TEMPLATES.has(id) ? 'blows' : 'projectiles',
      ];
    }),
  );
}

function monsterTimingTable(): string {
  return table(
    ['Monster', 'Ability', 'Wind-up', 'Delivery'],
    MONSTERS_WITH_ABILITIES.map((m) => [m.name, m.ability.name, seconds(m.ability.windupSeconds), specDelivery(m.ability)]),
  );
}

const abilityParameters: DocTable = {
  id: 'ability-parameters',
  from: 'UNITS in data/units.ts (the Steps column is written by hand and checked)',
  render(previous) {
    const rows = tableRows(previous);
    const kept = new Map(rows.map((row) => [row[0] ?? '', row]));
    const label = (name: string) => `**${name}**`;
    const problems: string[] = [];
    const units = inDocOrder(Object.values(UNITS), (u) => label(u.name), rows);
    return {
      text: table(
        ['Unit', 'Wind-up', 'Delivery', 'Steps'],
        units.map((unit) => {
          const steps = kept.get(label(unit.name))?.[3] ?? '';
          for (const problem of abilityTextProblems(steps, unit.ability, false)) problems.push(`the Steps cell for ${unit.name} ${problem}`);
          return [label(unit.name), seconds(unit.ability.windupSeconds), specDelivery(unit.ability), steps];
        }),
      ),
      problems,
    };
  },
};

/** The numbers a row of a hand-written table may give, and those it must. */
interface RowNumbers {
  readonly allowed: readonly number[];
  readonly required: readonly number[];
}

/**
 * A table written by hand whose rows' numbers are checked against the data: each row is found by its
 * first cell, and the rest of the row may give only the numbers `numbers` allows and must give the
 * ones it requires. Generating leaves it as it is.
 */
function checkedTable(id: string, from: string, keys: readonly string[], numbers: (key: string) => RowNumbers | null): DocTable {
  return {
    id,
    from: `${from} (the table is written by hand and its numbers checked)`,
    render(previous) {
      const problems: string[] = [];
      const rows = tableRows(previous);
      for (const row of rows) {
        const key = row[0] ?? '';
        const expected = numbers(key);
        if (!expected) {
          problems.push(`the row ${key} matches nothing in the data`);
          continue;
        }
        for (const problem of rowNumberProblems(row.slice(1).join(' | '), expected.allowed, expected.required)) problems.push(`the row for ${key} ${problem}`);
      }
      for (const key of keys) if (!rows.some((row) => row[0] === key)) problems.push(`it has no row for ${key}`);
      return { text: previous, problems };
    },
  };
}

/** Ticks that rows may give: a second's, a melee blow's, and the first ticks of something every `seconds`. */
const tickNumbers = (...everySeconds: number[]) => [
  TICKS_PER_SECOND,
  Math.round(ATTACKS.meleeHitSeconds * TICKS_PER_SECOND),
  ...everySeconds.flatMap((s) => [1, 2, 3].map((k) => k * s * TICKS_PER_SECOND)),
];

const traitIds = Object.keys(TRAITS) as TraitId[];

/** A trait's numbers may be given, but the rows say how a trait acts, so none is required. */
const traitBehaviour = checkedTable(
  'trait-behaviour',
  'TRAITS in data/traits.ts',
  traitIds.map((id) => TRAITS[id].name),
  (key) => {
    const id = traitIds.find((t) => TRAITS[t].name === key);
    if (!id) return null;
    const trait = TRAITS[id];
    const levels = numbersOf(trait.levels);
    // The Burglars' leaps and the Riders' charges move as dashes do.
    const dash = [TICKS_PER_SECOND / MOVEMENT.dashHexesPerSecond, MOVEMENT.dashRecoverySeconds, Math.round(MOVEMENT.dashRecoverySeconds * TICKS_PER_SECOND)];
    const from = id === 'rider' ? [TRAITS.rider.levels[0]!.fromSeconds] : [];
    return { allowed: [...levels, ...trait.breakpoints, ...dash, ...tickNumbers(...from)], required: [] };
  },
);

const combinedItems = Object.values(ITEMS).filter((item) => item.recipe !== null);
const ringsOfPower = Object.values(ITEMS).filter((item) => item.ringOfPower && item.effect && item.effect.kind !== 'goldPerRound');

/** An item's numbers: its own stats and its effect's, all required. */
function itemNumbers(items: readonly ItemDef[], key: string): RowNumbers | null {
  const item = items.find((i) => i.name === key);
  if (!item) return null;
  const own = [...numbersOf(item.stats), ...numbersOf(item.effect)];
  const every = item.effect && 'everySeconds' in item.effect ? [item.effect.everySeconds] : [];
  return { allowed: tickNumbers(...every), required: [...new Set(own)] };
}

const itemBehaviour = checkedTable(
  'item-behaviour',
  'ITEMS in data/items.ts',
  combinedItems.map((i) => i.name),
  (key) => itemNumbers(combinedItems, key),
);

const ringBehaviour = checkedTable(
  'ring-behaviour',
  'ITEMS in data/items.ts',
  ringsOfPower.map((i) => i.name),
  (key) => itemNumbers(ringsOfPower, key),
);

const giftList = Object.values(GIFTS);
const COMBAT_GIFTS = giftList.filter((g) => g.combat && !g.combat.crest);

/** A row names one Gift or several; their numbers may be given, but none is required, as a row can name several. */
const giftBehaviour = checkedTable('gift-behaviour', 'GIFTS in data/gifts.ts', [], (key) => {
  if (key === 'Crests') return { allowed: [], required: [] };
  const gifts = key.split(', ').map((name) => COMBAT_GIFTS.find((g) => g.name === name));
  if (gifts.some((g) => !g)) return null;
  return { allowed: [...gifts.flatMap((g) => numbersOf(g!.combat)), ...tickNumbers()], required: [] };
});

export const SIM_SPEC_TABLES: readonly DocTable[] = [
  fixed('stat-templates', 'TEMPLATES in data/templates.ts', statTemplatesTable),
  fixed('monster-timing', 'MONSTERS in data/monsters.ts', monsterTimingTable),
  fixed('ability-values', 'ABILITIES.base in data/rules.ts', abilityValuesTable),
  abilityParameters,
  traitBehaviour,
  itemBehaviour,
  giftBehaviour,
  ringBehaviour,
];

// docs/game-spec.md

function councilCostsTable(): string {
  const costs = COUNCIL.costs;
  return table(
    ['Stage', ...costs.map((_, i) => `${i + 1}${i === costs.length - 1 ? '+' : ''}`)],
    [['Unit costs', ...costs.map((c) => (Math.max(...c) - Math.min(...c) + 1 === c.length ? span(Math.min(...c), Math.max(...c)) : c.join(', ')))]],
  );
}

function pveRoundsTable(): string {
  const rounds = Object.keys(PVE_ROUNDS) as (keyof typeof PVE_ROUNDS)[];
  const lastStage = Math.max(...rounds.filter((r) => r !== 'later').map((r) => Number(r.split('-')[0])));
  return table(
    ['Round', 'Monsters', 'Loot'],
    rounds.map((round) => {
      const { monsters, loot } = PVE_ROUNDS[round];
      const counts = new Map<(typeof monsters)[number]['unitId'], number>();
      for (const m of monsters) counts.set(m.unitId, (counts.get(m.unitId) ?? 0) + 1);
      const lootParts = [
        ...(loot.components > 0 ? [`${loot.components} component${loot.components === 1 ? '' : 's'}`] : []),
        ...(loot.gold > 0 ? [`${loot.gold} gold`] : []),
        ...(loot.tongs > 0 ? [`${loot.tongs} Smith's Tongs`] : []),
      ];
      return [
        round === 'later' ? `${lastStage + 1}-7 on` : round,
        [...counts].map(([id, n]) => monsterCount(id, n)).join(', '),
        lootParts.join(', '),
      ];
    }),
  );
}

function monsterStatsTable(): string {
  return table(
    ['Monster', 'Large', 'Health', 'Attack Damage', 'Attack Speed', 'Range', 'Armor', 'Magic Resist', 'Mana'],
    Object.values(MONSTERS).map((m) => {
      const s = m.stats;
      return [
        m.name,
        m.large ? 'yes' : '',
        s.health,
        s.attackDamage,
        speed(s.attackSpeed),
        s.range,
        s.armor,
        s.magicResist,
        s.maxMana === 0 ? '—' : `${s.startMana} / ${s.maxMana}`,
      ];
    }),
  );
}

const monsterAbilities: DocTable = {
  id: 'monster-abilities',
  from: 'MONSTERS in data/monsters.ts (the Ability column is written by hand and checked)',
  render(previous) {
    const rows = tableRows(previous);
    const kept = new Map(rows.map((row) => [row[0] ?? '', row]));
    const problems: string[] = [];
    const monsters = inDocOrder(MONSTERS_WITH_ABILITIES, (m) => m.name, rows);
    return {
      text: table(
        ['Monster', 'Cost for scaling', 'Ability'],
        monsters.map((m) => {
          const ability = kept.get(m.name)?.[2] ?? `**${m.ability.name}:**`;
          for (const problem of abilityTextProblems(ability, m.ability, true)) problems.push(`the ability text for ${m.name} ${problem}`);
          return [m.name, m.cost, ability];
        }),
      ),
      problems,
    };
  },
};

export const GAME_SPEC_TABLES: readonly DocTable[] = [
  fixed('council-costs', 'COUNCIL.costs in data/rounds.ts', councilCostsTable),
  fixed('pve-rounds', 'PVE_ROUNDS in data/pve.ts', pveRoundsTable),
  fixed('monster-stats', 'MONSTERS in data/monsters.ts', monsterStatsTable),
  monsterAbilities,
];
