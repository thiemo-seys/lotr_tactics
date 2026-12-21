import type { MatchView } from '@lotr-tactics/server';
import { checkAction } from '@lotr-tactics/sim';
import { boardShort, placingOf } from './placing.js';
import { roundOf, type MentorCard, type PagePart } from './lessons.js';

export const NUDGE = { quietSeconds: 15, unpromptedReadies: 3 } as const;

export const NUDGE_IDS = ['choose-gift', 'place', 'buy', 'ready', 'pick'] as const;

export type NudgeId = (typeof NUDGE_IDS)[number];

export interface NudgeMemory {
  readonly unprompted: number;
  readonly nudgedIn: string | null;
  readonly dismissedIn: string | null;
  readonly short: boolean;
}

export const FRESH_NUDGES: NudgeMemory = { unprompted: 0, nudgedIn: null, dismissedIn: null, short: false };

const pointing = (id: NudgeId, part: PagePart): MentorCard => ({ id, points: [{ kind: 'page', part }], subject: {}, book: null });

export function nudgeAt(view: MatchView, memory: NudgeMemory): MentorCard | null {
  if (!view.firstGame || view.me.placement !== null || view.step.ms !== null) return null;
  const learned = memory.unprompted >= NUDGE.unpromptedReadies;
  if (view.step.kind === 'council') {
    if (learned) return null;
    const council = view.council;
    const myTurn = council !== null && council.groups[council.group]!.includes(view.you) && !council.options.some((o) => o.pickedBy === view.you);
    return myTurn ? pointing('pick', 'council-options') : null;
  }
  if (view.step.kind !== 'planning' || view.ready.includes(view.you)) return null;
  const me = view.me;
  if (learned && (!memory.short || me.giftOffer !== null || !boardShort(view))) return null;
  if (me.giftOffer !== null) return pointing('choose-gift', 'gift-offer');
  const placing = placingOf(me);
  if (placing !== null) return { id: 'place', points: placing.points, subject: { unit: placing.unitId }, book: null };
  if (me.shop.some((_, slot) => checkAction(me, view, { type: 'buy', slot }).ok)) return pointing('buy', 'shop');
  return pointing('ready', 'ready');
}

export class Nudges {
  private memory: NudgeMemory;
  private last: MatchView | null = null;
  private candidate: MentorCard | null = null;
  private quietSince = 0;
  private due = false;
  private lessonsOff = false;
  private waited = false;

  constructor(memory: NudgeMemory = FRESH_NUDGES) {
    this.memory = memory;
  }

  get remembered(): NudgeMemory {
    return this.memory;
  }

  get pulsing(): boolean {
    return this.waited && this.due && this.memory.unprompted < NUDGE.unpromptedReadies && this.last?.step.kind === 'planning' && this.last.me.giftOffer === null && (this.candidate?.id === 'ready' || this.lessonsOff);
  }

  get card(): MentorCard | null {
    return this.due && !this.lessonsOff && this.last !== null && this.memory.dismissedIn !== stepOf(this.last) ? this.candidate : null;
  }

  see(view: MatchView, now: number): void {
    const last = this.last;
    const sameStep = last !== null && stepOf(last) === stepOf(view);
    if (!sameStep) this.quietSince = now;
    if (last !== null && last.firstGame && last.step.kind === 'planning' && last.step.ms === null && !sameStep && this.memory.nudgedIn !== roundOf(last)) {
      this.memory = { ...this.memory, unprompted: this.memory.unprompted + 1 };
    }
    if (last !== null && !sameStep && last.step.kind === 'planning') {
      const short = boardShort(last);
      if (short !== this.memory.short) this.memory = { ...this.memory, short };
    }
    this.last = view;
    const candidate = nudgeAt(view, this.memory);
    if (!sameStep || JSON.stringify(candidate) !== JSON.stringify(this.candidate)) this.candidate = candidate;
    this.due = this.due && this.candidate !== null;
  }

  heard(now: number): void {
    this.quietSince = now;
    this.due = false;
  }

  tick(now: number, lessonShowing: boolean, lessonsOff: boolean): void {
    this.lessonsOff = lessonsOff;
    this.waited = now - this.quietSince >= NUDGE.quietSeconds * 1000;
    const atOnce = this.memory.short && !lessonsOff && (this.candidate?.id === 'buy' || this.candidate?.id === 'place') && this.last !== null && boardShort(this.last);
    this.due = this.candidate !== null && !lessonShowing && (this.waited || atOnce);
    const view = this.last;
    if (this.due && view !== null && view.step.kind === 'planning' && this.memory.nudgedIn !== roundOf(view)) this.memory = { ...this.memory, nudgedIn: roundOf(view) };
  }

  dismiss(): void {
    if (this.last !== null) this.memory = { ...this.memory, dismissedIn: stepOf(this.last) };
  }
}

function stepOf(view: MatchView): string {
  return `${roundOf(view)}:${view.step.kind}`;
}

export function restoredNudges(saved: unknown): NudgeMemory | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const m = saved as Partial<Record<keyof NudgeMemory, unknown>>;
  const key = (v: unknown) => v === null || typeof v === 'string';
  if (typeof m.unprompted !== 'number' || !Number.isSafeInteger(m.unprompted) || !key(m.nudgedIn) || !key(m.dismissedIn) || typeof m.short !== 'boolean') return null;
  return m as unknown as NudgeMemory;
}
