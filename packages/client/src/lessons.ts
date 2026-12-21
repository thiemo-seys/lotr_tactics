import { checkAction, isComponent, ownedUnits, TRAITS, UNITS, type PlayerView, type TraitId, type UnitId } from '@lotr-tactics/sim';
import type { MatchView } from '@lotr-tactics/server';
import { isCaptain } from './captain-file.js';
import type { BookEntry } from './compendium.js';
import { carryOf, linesOf, placingOf, type PointedUnit } from './placing.js';
import { traitRows } from './traits.js';
import type { NudgeId } from './nudges.js';

export const LESSON_IDS = ['welcome', 'shop', 'board', 'begin', 'hp', 'lines', 'items', 'merging', 'traits', 'gifts', 'levels', 'stakes', 'carry', 'rerolls', 'selling', 'council', 'captains', 'one-ring'] as const;

export type LessonId = (typeof LESSON_IDS)[number];

const OPENING: ReadonlySet<LessonId> = new Set(['welcome', 'shop', 'board', 'begin', 'gifts']);

export type CardId = LessonId | NudgeId | 'stop';

export type PagePart = 'mentor' | 'players' | 'ready' | 'shop' | 'items' | 'hp' | 'gift-offer' | 'buy-xp' | 'reroll' | 'gold' | 'shop-bar' | 'council-options' | 'ring-option';

export type Pointer =
  | { readonly kind: 'page'; readonly part: PagePart }
  | { readonly kind: 'trait'; readonly trait: TraitId }
  | { readonly kind: 'seal'; readonly seat: number }
  | { readonly kind: 'units'; readonly units: readonly PointedUnit[] }
  | { readonly kind: 'hex'; readonly place: { readonly col: number; readonly row: number } };

export interface LessonSubject {
  readonly unit?: UnitId;
  readonly trait?: TraitId;
}

export interface MentorCard {
  readonly id: CardId;
  readonly points: readonly Pointer[];
  readonly subject: LessonSubject;
  readonly book: BookEntry | null;
}

export interface Lesson extends MentorCard {
  readonly id: LessonId;
}

export const STOP_CARD: MentorCard = { id: 'stop', points: [{ kind: 'page', part: 'mentor' }], subject: {}, book: null };

export interface LessonMemory {
  readonly shown: readonly LessonId[];
  readonly off: boolean;
  readonly firstPlanning: string | null;
  readonly firstCouncil: string | null;
  readonly boughtIn: string | null;
  readonly boughtXp: boolean;
  readonly planningHp: { readonly round: string; readonly hp: number } | null;
  readonly hurtIn: string | null;
  readonly recall: { readonly id: LessonId; readonly subject: LessonSubject; readonly book: BookEntry | null } | null;
}

export const FRESH_MEMORY: LessonMemory = { shown: [], off: false, firstPlanning: null, firstCouncil: null, boughtIn: null, boughtXp: false, planningHp: null, hurtIn: null, recall: null };

const FROM = {
  traits: { stage: 1, round: 3 },
  carry: { stage: 3, round: 1 },
  rerolls: { stage: 3, round: 5 },
  stakes: { stage: 4, round: 1 },
} as const;

type Moment = Omit<Lesson, 'id'> | null;

const page = (...parts: PagePart[]): Pointer[] => parts.map((part) => ({ kind: 'page', part }));
const lesson = (points: readonly Pointer[], book: BookEntry | null = null, subject: LessonSubject = {}): Moment => ({ points, subject, book });

const MOMENTS: Readonly<Record<LessonId, (view: MatchView, memory: LessonMemory) => Moment>> = {
  welcome: (view) => (planning(view) ? lesson(page('players')) : null),
  shop: (view, memory) => (planning(view) && memory.boughtIn === null && view.me.shop.some((_, slot) => checkAction(view.me, view, { type: 'buy', slot }).ok) ? lesson(page('shop')) : null),
  board: (view) => {
    const placing = planning(view) ? placingOf(view.me) : null;
    return placing === null ? null : lesson(placing.points, null, { unit: placing.unitId });
  },
  begin: (view) => (planning(view) ? lesson(page('ready')) : null),
  lines: (view) => {
    const units = planning(view) ? linesOf(view.me) : null;
    return units === null ? null : lesson([{ kind: 'units', units }]);
  },
  items: ({ me, step }) => {
    const component = me.items.find(isComponent);
    return step.kind !== 'planning' || component === undefined ? null : lesson(page('items'), { tab: 'items', id: component });
  },
  merging: (view) => {
    const pair = planning(view) ? pairOf(view.me) : null;
    return pair === null ? null : lesson([{ kind: 'units', units: pair.units }], { tab: 'rules', id: 'Units' }, { unit: pair.unitId });
  },
  traits: (view) => {
    const settled = reached(view, FROM.traits);
    const row = planning(view) ? traitRows(view.me.board, view.me.gifts).find((r) => r.level !== null || (settled && r.count > 0)) : undefined;
    return row === undefined ? null : lesson([{ kind: 'trait', trait: row.trait }], { tab: 'traits', id: row.trait }, { trait: row.trait });
  },
  hp: (view, memory) => (planning(view) && memory.hurtIn === roundOf(view) ? lesson(page('hp'), { tab: 'rules', id: 'Rounds' }) : null),
  gifts: ({ me, step }) => (step.kind === 'planning' && me.giftOffer !== null ? lesson(page('gift-offer')) : null),
  levels: (view, memory) => (planning(view) && !memory.boughtXp && checkAction(view.me, view, { type: 'buyXp' }).ok ? lesson(page('buy-xp', 'gold'), { tab: 'rules', id: 'Gold' }) : null),
  stakes: (view, memory) => (planning(view) && reached(view, FROM.stakes) && memory.hurtIn === roundOf(view) ? lesson(page('buy-xp', 'reroll')) : null),
  carry: (view) => {
    const carry = planning(view) && reached(view, FROM.carry) && view.me.items.length > 0 ? carryOf(view.me) : null;
    return carry === null ? null : lesson([{ kind: 'page', part: 'items' }, { kind: 'units', units: [carry] }], null, { unit: carry.unitId });
  },
  rerolls: (view) => {
    const pair = planning(view) && reached(view, FROM.rerolls) && checkAction(view.me, view, { type: 'reroll' }).ok ? pairOf(view.me) : null;
    return pair === null ? null : lesson(page('reroll'), null, { unit: pair.unitId });
  },
  selling: ({ me, step }) => (step.kind === 'planning' && me.bench.every((u) => u !== null) ? lesson(page('shop-bar')) : null),
  council: ({ step, council, you, stage, round }, memory) =>
    step.kind === 'council' && council !== null && roundOf({ stage, round }) === memory.firstCouncil && !council.options.some((o) => o.pickedBy === you) ? lesson(page('council-options')) : null,
  captains: (view) => {
    const captain = planning(view) ? ownedUnits(view.me).find((o) => !('bench' in o.place) && isCaptain(o.unit.unitId)) : undefined;
    if (captain === undefined) return null;
    return lesson([{ kind: 'units', units: [{ id: captain.unit.id, place: captain.place }] }], { tab: 'traits', id: 'captain' }, { unit: captain.unit.unitId, trait: 'captain' });
  },
  'one-ring': ({ step, council }) => {
    const ring = step.kind === 'council' ? council?.options.find((o) => o.ring) : undefined;
    if (ring === undefined) return null;
    return lesson(ring.pickedBy === null ? page('ring-option') : [{ kind: 'seal', seat: ring.pickedBy }]);
  },
};

export class Lessons {
  private memory: LessonMemory;
  private last: MatchView | null = null;
  private showing: Lesson | null = null;
  private recalled: MentorCard | null = null;

  constructor(memory: LessonMemory = FRESH_MEMORY) {
    this.memory = memory;
  }

  get current(): Lesson | null {
    return this.showing;
  }

  get card(): MentorCard | null {
    return this.showing ?? this.recalled;
  }

  get canCallBack(): boolean {
    return this.memory.off || this.memory.recall !== null;
  }

  get remembered(): LessonMemory {
    return this.memory;
  }

  see(view: MatchView): void {
    this.learn(view);
    this.last = view;
    this.choose();
    if (this.recalled !== null) this.recalled = this.recalling();
  }

  gotIt(): void {
    if (this.showing === null) {
      this.recalled = null;
      return;
    }
    this.showing = null;
    this.choose();
  }

  stop(): void {
    this.memory = { ...this.memory, off: true };
    this.showing = null;
    this.recalled = null;
  }

  callBack(): void {
    if (this.showing !== null) return;
    if (this.recalled !== null) {
      this.recalled = null;
      return;
    }
    if (this.memory.off) this.memory = { ...this.memory, off: false };
    this.recalled = this.recalling();
    this.choose();
  }

  private recalling(): MentorCard | null {
    const recall = this.memory.recall;
    if (recall === null) return null;
    const now = this.last === null ? null : lessonAt(recall.id, this.last, { ...this.memory, shown: [] });
    return { id: recall.id, subject: recall.subject, book: recall.book, points: now?.points ?? [] };
  }

  private choose(): void {
    const view = this.last;
    this.showing = view === null || this.showing === null ? null : lessonAt(this.showing.id, view, this.memory);
    if (view === null || this.showing !== null) return;
    for (const id of LESSON_IDS) {
      if (this.memory.shown.includes(id)) continue;
      this.showing = lessonAt(id, view, this.memory);
      if (this.showing === null) continue;
      this.memory = { ...this.memory, shown: [...this.memory.shown, id], recall: { id, subject: this.showing.subject, book: this.showing.book } };
      this.recalled = null;
      return;
    }
  }

  private learn(view: MatchView): void {
    if (!view.firstGame) return;
    const round = roundOf(view);
    const last = this.last;
    let memory = this.memory;
    if (view.step.kind === 'planning' && memory.firstPlanning === null) memory = { ...memory, firstPlanning: round };
    if (view.step.kind === 'council' && memory.firstCouncil === null) memory = { ...memory, firstCouncil: round };
    const sameRound = last !== null && roundOf(last) === round && last.step.kind === 'planning' && view.step.kind === 'planning';
    if (sameRound && memory.boughtIn !== round && bought(last.me, view.me)) memory = { ...memory, boughtIn: round };
    if (sameRound && !memory.boughtXp && boughtXp(last.me, view.me)) memory = { ...memory, boughtXp: true };
    if (view.step.kind === 'planning' && memory.planningHp?.round !== round) {
      const hurt = memory.planningHp !== null && view.me.hp < memory.planningHp.hp;
      memory = { ...memory, planningHp: { round, hp: view.me.hp }, hurtIn: hurt ? round : memory.hurtIn };
    }
    this.memory = memory;
  }
}

export function lessonAt(id: LessonId, view: MatchView, memory: LessonMemory): Lesson | null {
  if (!teaches(view, memory) || !inTurn(id, view, memory)) return null;
  const moment = MOMENTS[id](view, memory);
  return moment === null ? null : { id, ...moment };
}

export function roundOf(view: { readonly stage: number; readonly round: number }): string {
  return `${view.stage}-${view.round}`;
}

function teaches(view: MatchView, memory: LessonMemory): boolean {
  return view.firstGame && !memory.off && view.me.placement === null && (view.step.kind === 'planning' || view.step.kind === 'council');
}

function inTurn(id: LessonId, view: MatchView, memory: LessonMemory): boolean {
  if (!planning(view)) return true;
  if (view.me.giftOffer !== null) return id === 'gifts';
  const first = roundOf(view) === memory.firstPlanning;
  if (id === 'welcome' || id === 'begin') return first;
  return !first || OPENING.has(id);
}

function reached(view: MatchView, from: { readonly stage: number; readonly round: number }): boolean {
  return view.stage > from.stage || (view.stage === from.stage && view.round >= from.round);
}

function planning(view: MatchView): boolean {
  return view.step.kind === 'planning';
}

function bought(before: PlayerView, after: PlayerView): boolean {
  return after.gold < before.gold && before.shop.some((unit, slot) => unit !== null && after.shop[slot] === null);
}

function boughtXp(before: PlayerView, after: PlayerView): boolean {
  return after.gold < before.gold && (after.level > before.level || (after.level === before.level && after.xp > before.xp));
}

function pairOf(me: PlayerView): { readonly unitId: UnitId; readonly units: readonly PointedUnit[] } | null {
  const firstStars = new Map<UnitId, PointedUnit[]>();
  for (const { unit, place } of ownedUnits(me)) {
    if (unit.star !== 1) continue;
    const copies = firstStars.get(unit.unitId) ?? [];
    copies.push({ id: unit.id, place });
    if (copies.length === 2) return { unitId: unit.unitId, units: copies };
    firstStars.set(unit.unitId, copies);
  }
  return null;
}

export function restoredMemory(saved: unknown): LessonMemory | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const m = saved as Partial<Record<keyof LessonMemory, unknown>>;
  const key = (v: unknown) => v === null || typeof v === 'string';
  const hp = m.planningHp;
  const hpOk = hp === null || (typeof hp === 'object' && hp !== null && typeof (hp as { round: unknown }).round === 'string' && typeof (hp as { hp: unknown }).hp === 'number');
  if (!Array.isArray(m.shown) || !m.shown.every((id) => (LESSON_IDS as readonly unknown[]).includes(id))) return null;
  if (typeof m.off !== 'boolean' || typeof m.boughtXp !== 'boolean' || !key(m.boughtIn) || !key(m.firstPlanning) || !key(m.firstCouncil) || !key(m.hurtIn) || !hpOk || !isRecall(m.recall)) return null;
  return m as unknown as LessonMemory;
}

function isRecall(recall: unknown): boolean {
  if (recall === null) return true;
  if (typeof recall !== 'object' || recall === undefined) return false;
  const r = recall as { id?: unknown; subject?: unknown; book?: unknown };
  const subject = r.subject as { unit?: unknown; trait?: unknown } | null;
  const book = r.book as { tab?: unknown; id?: unknown } | null;
  const subjectOk = typeof subject === 'object' && subject !== null && (subject.unit === undefined || (typeof subject.unit === 'string' && Object.hasOwn(UNITS, subject.unit))) && (subject.trait === undefined || (typeof subject.trait === 'string' && Object.hasOwn(TRAITS, subject.trait)));
  const bookOk = book === null || (typeof book === 'object' && typeof book.tab === 'string' && typeof book.id === 'string');
  return (LESSON_IDS as readonly unknown[]).includes(r.id) && subjectOk && bookOk;
}
