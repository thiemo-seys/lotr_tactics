import { COUNCIL, INCOME, MERGE_SIZE, PLAYERS, TRAITS, UNITS, ITEMS, type ItemId, type TraitId, type UnitId } from '@lotr-tactics/sim';
import type { CardId, LessonSubject } from './lessons.js';
import MENTOR from './mentor.json';

export const MENTOR_UNIT = MENTOR.unit as UnitId;

export const LESSON_LINES: Readonly<Record<CardId, string>> = MENTOR.lessons;

export const LINE_LIMITS = { sentences: 2, characters: 150 } as const;

export const LINE_NUMBERS: Readonly<Record<string, number>> = {
  players: PLAYERS.max,
  merge: MERGE_SIZE,
  interestGold: INCOME.goldPerInterest,
  councilGroup: COUNCIL.groupSize,
};

export function mentorName(): string {
  return UNITS[MENTOR_UNIT].name;
}

export function lessonLine(id: CardId, subject: LessonSubject = {}): string {
  return fillLine(LESSON_LINES[id], subject);
}

export function fillLine(text: string, subject: LessonSubject = {}): string {
  return text.replace(/\{([a-zA-Z-]+)(?::([a-z0-9-]+))?\}/g, (whole, kind: string, id: string | undefined) => placeholder(kind, id, subject) ?? whole);
}

function placeholder(kind: string, id: string | undefined, subject: LessonSubject): string | null {
  if (kind === 'unit') {
    const unit = id ?? subject.unit;
    return unit !== undefined && Object.hasOwn(UNITS, unit) ? UNITS[unit as UnitId].name : null;
  }
  if (kind === 'trait') {
    const trait = id ?? subject.trait;
    return trait !== undefined && Object.hasOwn(TRAITS, trait) ? TRAITS[trait as TraitId].name : null;
  }
  if (kind === 'item') return id !== undefined && Object.hasOwn(ITEMS, id) ? ITEMS[id as ItemId].name : null;
  return id === undefined && Object.hasOwn(LINE_NUMBERS, kind) ? String(LINE_NUMBERS[kind]) : null;
}

export function sentencesOf(text: string): number {
  return text.split(/[.!?](?:\s+|$)/).filter((part) => part.trim() !== '').length;
}
