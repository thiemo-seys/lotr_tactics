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

// The cheap checks of the definition of done for content (docs/content-checklist.md): that every
// unit, monster, summon and item has the files the client draws it with and its ability's sound,
// and that abilities and traits keep to the complexity budget. Content still waiting for a piece is
// listed in test/pending.ts, with why. Other tests check the pieces themselves: models.test.ts the
// models, portraits.test.ts the portraits, item-art.test.ts the item art, livery.test.ts the livery,
// ability-sounds.test.ts the sounds and their levels, effects.test.ts the looks of abilities and shots.

const CLIENT = new URL('../', import.meta.url);
const MONSTER_IDS = Object.keys(MONSTERS) as MonsterId[];
const SUMMON_IDS = Object.keys(SUMMONS) as SummonId[];
const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
const PICKS = JSON.parse(readFileSync(new URL('art/items/picks.json', CLIENT), 'utf8')) as Record<string, number>;

/** The files of a piece that aren't there, by their paths in packages/client. */
const missing = (...paths: string[]) => paths.filter((path) => !existsSync(new URL(path, CLIENT)));

/** A piece of content's definition of done that a file or an entry shows: who must have it, and what each lacks. */
interface Piece<Id extends string> {
  readonly what: string;
  readonly ids: readonly Id[];
  readonly pending: Pending<Id>;
  /** What the id lacks of the piece, or nothing once it has it all. */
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

// ---------------------------------------------------------------- The complexity budget (docs/content-checklist.md)

/**
 * The most an ability's text may take on its unit card, in characters as the card shows them (each
 * number that grows with the star level as its three values, "270/405/608") and in lines, one per
 * sentence the card sets as its own paragraph. 130 characters in at most 2 lines wrap to at most 5
 * lines on the compact layout's card, which fit the smallest screen, 568 × 300 (docs/game-spec.md
 * section 12, Phones and tablets): measured in Chromium, a card before a fight is 255 px tall with 4
 * lines in one paragraph and 276 px with 5 in two, in a tooltip at most 284 px tall, and 292 px
 * with 6, the Witch-king's. Gimli's 129 is the longest today that fits.
 */
const ABILITY_TEXT = { chars: 130, lines: 2 };

/** An ability's text as a unit card shows it: each line with its numbers at every star level. */
function shownText(ability: AbilityDef, caster: Caster, byStar: boolean): string[] {
  return abilityParts(ability, caster, byStar).map((line) => line.map((part) => ('text' in part ? part.text : (part.stars?.join('/') ?? part.value))).join(''));
}

/** Units and monsters with an ability, and its text. */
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

/**
 * The most ability steps and effects an ability may have: 2 steps and 3 effects, a dash or a delayed
 * step's effects among them, as Boromir's, Éowyn's, Khamûl's, Théoden's and the Witch-king's have.
 */
const ABILITY_SHAPE = { steps: 2, effects: 3 };

/** An ability's effects, those of its delayed steps included. */
function effectsOf(steps: readonly AbilityStep[]): number {
  return steps.reduce((n, step) => n + ('steps' in step ? effectsOf(step.steps) : step.effects.length), 0);
}

const ABILITIES: readonly [UnitId | MonsterId, AbilityDef][] = [
  ...UNIT_IDS.map((id): [UnitId, AbilityDef] => [id, UNITS[id].ability]),
  ...MONSTER_IDS.flatMap((id): [MonsterId, AbilityDef][] => (MONSTERS[id].ability === undefined ? [] : [[id, MONSTERS[id].ability]])),
];

/**
 * The most traits a unit may have: three, the most the compact layout's unit card shows on one line
 * as their icons (docs/game-spec.md section 12, Phones and tablets), as Boromir, Faramir, Théoden
 * and the Witch-king have.
 */
const TRAITS_PER_UNIT = 3;

/**
 * A trait's shape: at most 3 breakpoints, as every class (2/4/6) and the Hobbit and Orc origins have;
 * and its tooltip's text, in words, no longer than today's longest: its rule the Nazgûl's hunt, the
 * sentence its levels share Rohan's tide of battle, one breakpoint's numbers the Nazgûl's, and a
 * trait with one level's whole text the Istari's growing power.
 */
const TRAIT_SHAPE = { breakpoints: 3, ruleWords: 36, effectWords: 22, levelWords: 7, oneLevelWords: 20 };

const words = (text: string | null) => (text === null ? 0 : text.split(/\s+/).filter((word) => word !== '').length);

/** The roster units with a trait. */
const membersOf = (trait: TraitId) => UNIT_IDS.filter((id) => UNITS[id].origin === trait || (UNITS[id].classes as readonly TraitId[]).includes(trait));

/** A trait with members beyond its top breakpoint, or a unique one, which has one member and needs no spare. */
function hasSpare(trait: TraitId): boolean {
  const top = TRAITS[trait].breakpoints.at(-1)!;
  const members = membersOf(trait).length;
  return members === 1 || members > top;
}

/** The Nazgûl reach their top breakpoint only with a Ring of the Nine or its crest, on purpose (docs/roster-plan.md, Target traits). */
const SPARE_BY_DESIGN: readonly TraitId[] = ['nazgul'];

describe('the complexity budget (docs/content-checklist.md)', () => {
  it.each(ready([...ABILITY_TEXTS.keys()], PENDING.abilityText))(`%s's ability text fits the compact unit card: ${ABILITY_TEXT.chars} characters in ${ABILITY_TEXT.lines} lines`, (id) => {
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
