import { existsSync, readFileSync } from 'node:fs';
import {
  ITEMS,
  MONSTERS,
  SUMMONS,
  TRAITS,
  UNITS,
  UNIT_IDS,
  type AbilityDef,
  type AbilityStep,
  type ItemId,
  type MonsterId,
  type SummonId,
  type TraitId,
  type UnitId,
} from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { STUDY } from '../art/sound-study/takes.js';
import { abilityParts, type Caster } from '../src/abilities.js';
import { traitInfo } from '../src/traits.js';
import { PENDING, ready, type Pending } from './pending.js';

const CLIENT = new URL('../', import.meta.url);
const MONSTER_IDS = Object.keys(MONSTERS) as MonsterId[];
const SUMMON_IDS = Object.keys(SUMMONS) as SummonId[];
const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
const PICKS = JSON.parse(readFileSync(new URL('art/items/picks.json', CLIENT), 'utf8')) as Record<string, number>;

const missing = (...paths: string[]) => paths.filter((path) => !existsSync(new URL(path, CLIENT)));

interface Piece<Id extends string> {
  readonly what: string;
  readonly ids: readonly Id[];
  readonly pending: Pending<Id>;
  readonly lacks: (id: Id) => string[];
}

const piece = <Id extends string>(p: Piece<Id>): Piece<string> => p as unknown as Piece<string>;

const PIECES: readonly Piece<string>[] = [
  piece({ what: 'a portrait', ids: UNIT_IDS, pending: PENDING.portrait, lacks: (id) => missing(`public/portraits/${id}.webp`) }),
  piece({
    what: 'its 1★ model and script',
    ids: [...UNIT_IDS, ...MONSTER_IDS, ...SUMMON_IDS],
    pending: PENDING.model,
    lacks: (id) => missing(`art/units/${id}.py`, `public/models/${id}.glb`),
  }),
  piece({ what: 'its 2★ gear model and script', ids: UNIT_IDS, pending: PENDING.gearModel, lacks: (id) => missing(`art/units/${id}-2.py`, `public/models/${id}-2.glb`) }),
  piece({ what: 'its 3★ book model and script', ids: UNIT_IDS, pending: PENDING.bookModel, lacks: (id) => missing(`art/units/${id}-3.py`, `public/models/${id}-3.glb`) }),
  piece({
    what: 'an ability sound chosen in the study',
    ids: UNIT_IDS,
    pending: PENDING.abilitySound,
    lacks: (id) => (STUDY.some((unit) => unit.id === id && unit.chosen !== undefined) ? [] : [`a chosen take in art/sound-study/takes.ts`]),
  }),
  piece({
    what: 'its art',
    ids: ITEM_IDS,
    pending: PENDING.itemArt,
    lacks: (id) => [...missing(`public/items/${id}.svg`), ...(Object.hasOwn(PICKS, id) ? [] : ['a pick in art/items/picks.json'])],
  }),
];

describe('content has what the client draws it with (docs/content-checklist.md)', () => {
  for (const p of PIECES) {
    it.each(ready(p.ids, p.pending))(`%s has ${p.what}`, (id) => {
      expect(p.lacks(id), `${id} lacks these; make them, or list it in test/pending.ts with why`).toEqual([]);
    });
  }
});

const ABILITY_TEXT = { chars: 130, lines: 2 };

function shownText(ability: AbilityDef, caster: Caster, byStar: boolean): string[] {
  return abilityParts(ability, caster, byStar).map((line) => line.map((part) => ('text' in part ? part.text : (part.stars?.join('/') ?? part.value))).join(''));
}

const ABILITY_TEXTS: ReadonlyMap<UnitId | MonsterId, string[]> = new Map([
  ...UNIT_IDS.map((id): [UnitId, string[]] => {
    const def = UNITS[id];
    return [id, shownText(def.ability, { cost: def.cost, star: 1, abilityPower: 100, origin: def.origin }, true)];
  }),
  ...MONSTER_IDS.flatMap((id): [MonsterId, string[]][] => {
    const def = MONSTERS[id];
    return def.ability === undefined ? [] : [[id, shownText(def.ability, { cost: def.cost, star: 1, abilityPower: 100 }, false)]];
  }),
]);

const overTextBudget = (lines: readonly string[]) => lines.join('').length > ABILITY_TEXT.chars || lines.length > ABILITY_TEXT.lines;

const ABILITY_SHAPE = { steps: 2, effects: 3 };

function effectsOf(steps: readonly AbilityStep[]): number {
  return steps.reduce((n, step) => n + ('steps' in step ? effectsOf(step.steps) : step.effects.length), 0);
}

const ABILITIES: readonly [UnitId | MonsterId, AbilityDef][] = [
  ...UNIT_IDS.map((id): [UnitId, AbilityDef] => [id, UNITS[id].ability]),
  ...MONSTER_IDS.flatMap((id): [MonsterId, AbilityDef][] => (MONSTERS[id].ability === undefined ? [] : [[id, MONSTERS[id].ability]])),
];

const TRAITS_PER_UNIT = 3;

const TRAIT_SHAPE = { breakpoints: 3, ruleWords: 36, effectWords: 22, levelWords: 7, oneLevelWords: 20 };

const words = (text: string | null) => (text === null ? 0 : text.split(/\s+/).filter((word) => word !== '').length);

const membersOf = (trait: TraitId) => UNIT_IDS.filter((id) => UNITS[id].origin === trait || (UNITS[id].classes as readonly TraitId[]).includes(trait));

function hasSpare(trait: TraitId): boolean {
  const top = TRAITS[trait].breakpoints.at(-1)!;
  const members = membersOf(trait).length;
  return members === 1 || members > top;
}

const SPARE_BY_DESIGN: readonly TraitId[] = ['nazgul'];

describe('the complexity budget (docs/content-checklist.md)', () => {
  it.each(ready([...ABILITY_TEXTS.keys()], PENDING.abilityText))(`%s's ability text fits the unit card: ${ABILITY_TEXT.chars} characters in ${ABILITY_TEXT.lines} lines`, (id) => {
    const lines = ABILITY_TEXTS.get(id)!;
    expect(lines.join('').length, lines.join(' ')).toBeLessThanOrEqual(ABILITY_TEXT.chars);
    expect(lines.length, lines.join(' ')).toBeLessThanOrEqual(ABILITY_TEXT.lines);
  });

  it.each(ABILITIES)(`%s's ability has at most ${ABILITY_SHAPE.steps} steps and ${ABILITY_SHAPE.effects} effects`, (_, ability) => {
    expect(ability.steps.length).toBeLessThanOrEqual(ABILITY_SHAPE.steps);
    expect(effectsOf(ability.steps)).toBeLessThanOrEqual(ABILITY_SHAPE.effects);
  });

  it.each(UNIT_IDS)(`%s has at most ${TRAITS_PER_UNIT} traits`, (id) => {
    expect(1 + UNITS[id].classes.length).toBeLessThanOrEqual(TRAITS_PER_UNIT);
  });

  it.each(TRAIT_IDS)('%s keeps to the shape of a trait', (id) => {
    const info = traitInfo(id);
    expect(TRAITS[id].breakpoints.length, 'breakpoints').toBeLessThanOrEqual(TRAIT_SHAPE.breakpoints);
    expect(words(info.rule), `its rule: ${info.rule}`).toBeLessThanOrEqual(TRAIT_SHAPE.ruleWords);
    expect(words(info.effect), `what its levels give: ${info.effect}`).toBeLessThanOrEqual(TRAIT_SHAPE.effectWords);
    const limit = info.levels.length === 1 ? TRAIT_SHAPE.oneLevelWords : TRAIT_SHAPE.levelWords;
    for (const level of info.levels) expect(words(level.text), `at ${level.count}: ${level.text}`).toBeLessThanOrEqual(limit);
  });

  it.each(ready(TRAIT_IDS, PENDING.traitSpare).filter((id) => !SPARE_BY_DESIGN.includes(id)))('%s has a member beyond its top breakpoint, or is unique', (id) => {
    expect(hasSpare(id), `${membersOf(id).length} members, top breakpoint ${TRAITS[id].breakpoints.at(-1)!}`).toBe(true);
  });
});

describe('test/pending.ts', () => {
  it('lists only content that lacks its piece, so an entry goes once the piece lands', () => {
    for (const p of PIECES) {
      for (const [id, why] of Object.entries(p.pending)) {
        expect(p.ids, `PENDING lists ${id} for ${p.what}, but it is no such content`).toContain(id);
        expect(p.lacks(id), `${id} has ${p.what} now: take it off test/pending.ts`).not.toEqual([]);
        expect(why, `${id} is listed without why`).toMatch(/\w/);
      }
    }
    for (const [id, why] of Object.entries(PENDING.abilityText)) {
      expect(ABILITY_TEXTS.has(id as UnitId), `${id} has no ability`).toBe(true);
      expect(overTextBudget(ABILITY_TEXTS.get(id as UnitId)!), `${id}'s ability text fits now: take it off test/pending.ts`).toBe(true);
      expect(why).toMatch(/\w/);
    }
    for (const [id, why] of Object.entries(PENDING.traitSpare)) {
      expect(TRAIT_IDS).toContain(id);
      expect(hasSpare(id as TraitId), `${id} has a spare now: take it off test/pending.ts`).toBe(false);
      expect(why).toMatch(/\w/);
    }
  });
});
