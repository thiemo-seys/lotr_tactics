import { TRAITS, UNITS, UNIT_IDS, type TraitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { isCaptain } from '../src/captain-file.js';
import { bookEntryName, bookRules } from '../src/compendium.js';
import { LESSON_IDS, type CardId, type LessonSubject } from '../src/lessons.js';
import { NUDGE_IDS } from '../src/nudges.js';

const CARD_IDS: readonly CardId[] = [...LESSON_IDS, ...NUDGE_IDS, 'stop'];
import { LESSON_LINES, LINE_LIMITS, MENTOR_UNIT, fillLine, lessonLine, mentorName, sentencesOf } from '../src/mentor.js';
import { portraitUrl } from '../src/portraits.js';
import MENTOR from '../src/mentor.json';

const SUBJECTS: Readonly<Partial<Record<CardId, readonly LessonSubject[]>>> = {
  merging: UNIT_IDS.map((unit) => ({ unit })),
  carry: UNIT_IDS.map((unit) => ({ unit })),
  rerolls: UNIT_IDS.map((unit) => ({ unit })),
  board: UNIT_IDS.map((unit) => ({ unit })),
  place: UNIT_IDS.map((unit) => ({ unit })),
  traits: (Object.keys(TRAITS) as TraitId[]).map((trait) => ({ trait })),
  captains: UNIT_IDS.filter(isCaptain).map((unit) => ({ unit, trait: 'captain' as const })),
};

describe('the mentor (game-spec 12.19, ip-swap.md The mentor)', () => {
  it("names a unit with a portrait, whose name the lessons show", () => {
    expect(MENTOR.unit).toBe(MENTOR_UNIT);
    expect(Object.hasOwn(UNITS, MENTOR_UNIT)).toBe(true);
    expect(mentorName()).toBe(UNITS[MENTOR_UNIT].name);
    expect(portraitUrl(MENTOR_UNIT)).not.toBeNull();
  });

  it('has a line for each lesson, each nudge and No more lessons\' question (game-spec 12.19), and no other', () => {
    expect(Object.keys(LESSON_LINES).sort()).toEqual([...CARD_IDS].sort());
  });

  it(`keeps every line to ${LINE_LIMITS.sentences} sentences and ${LINE_LIMITS.characters} characters, with every placeholder filled, for every subject it can have`, () => {
    for (const id of CARD_IDS) {
      for (const subject of SUBJECTS[id] ?? [{}]) {
        const line = lessonLine(id, subject);
        expect(line, `${id}: ${line}`).not.toMatch(/[{}]/);
        expect(line.length, `${id}: ${line}`).toBeLessThanOrEqual(LINE_LIMITS.characters);
        expect(sentencesOf(line), `${id}: ${line}`).toBeLessThanOrEqual(LINE_LIMITS.sentences);
      }
    }
  });

  it('fills content names and numbers from the data, so a rename or a new number reaches the lines', () => {
    expect(fillLine('{unit:gandalf} and {trait:captain}', {})).toBe(`${UNITS.gandalf.name} and ${TRAITS.captain.name}`);
    expect(fillLine('{unit} of {trait}', { unit: 'sam', trait: 'hobbit' })).toBe(`${UNITS.sam.name} of ${TRAITS.hobbit.name}`);
    expect(lessonLine('captains', { unit: 'aragorn', trait: 'captain' })).toContain(UNITS.aragorn.name);
    expect(fillLine('{unknown} {unit:nobody}', {})).toBe('{unknown} {unit:nobody}');
    expect(sentencesOf('One. Two; still two! Three?')).toBe(3);
  });

  it("opens the Compendium at entries it has: each rule section a lesson names is one of the Rules'", () => {
    const titles = bookRules().map((r) => r.title);
    for (const rule of ['Units', 'Rounds', 'Gold']) {
      expect(titles).toContain(rule);
      expect(bookEntryName({ tab: 'rules', id: rule })).toBe(`Rules › ${rule}`);
    }
    expect(bookEntryName({ tab: 'traits', id: 'captain' })).toBe(TRAITS.captain.name);
    expect(bookEntryName({ tab: 'items', id: 'bow' })).toBe('Items');
  });
});
