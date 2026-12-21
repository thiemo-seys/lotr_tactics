import type { MatchView } from '@lotr-tactics/server';
import { roundOf } from './lessons.js';

export const REMINDER = { quietSeconds: 15, unpromptedReadies: 3 } as const;

export interface ReminderMemory {
  readonly unprompted: number;
  readonly nudgedIn: string | null;
  readonly dismissedIn: string | null;
}

export const FRESH_REMINDER: ReminderMemory = { unprompted: 0, nudgedIn: null, dismissedIn: null };

export function reminderWaits(view: MatchView, memory: ReminderMemory): boolean {
  return (
    view.firstGame &&
    view.step.kind === 'planning' &&
    view.step.ms === null &&
    view.me.placement === null &&
    view.me.giftOffer === null &&
    !view.ready.includes(view.you) &&
    memory.unprompted < REMINDER.unpromptedReadies
  );
}

export class ReadyReminder {
  private memory: ReminderMemory;
  private last: MatchView | null = null;
  private quietSince = 0;
  private pulse = false;

  constructor(memory: ReminderMemory = FRESH_REMINDER) {
    this.memory = memory;
  }

  get remembered(): ReminderMemory {
    return this.memory;
  }

  get pulsing(): boolean {
    return this.pulse;
  }

  get speaking(): boolean {
    return this.pulse && this.last !== null && this.memory.dismissedIn !== roundOf(this.last);
  }

  see(view: MatchView, now: number): void {
    const last = this.last;
    const planningNow = view.step.kind === 'planning';
    const sameStep = last !== null && last.step.kind === view.step.kind && roundOf(last) === roundOf(view);
    if (planningNow && !sameStep) this.quietSince = now;
    if (last !== null && last.firstGame && last.step.kind === 'planning' && last.step.ms === null && !sameStep && this.memory.nudgedIn !== roundOf(last)) {
      this.memory = { ...this.memory, unprompted: this.memory.unprompted + 1 };
    }
    this.last = view;
    this.pulse = this.pulse && reminderWaits(view, this.memory);
  }

  heard(now: number): void {
    this.quietSince = now;
    this.pulse = false;
  }

  tick(now: number, lessonShowing: boolean): void {
    const view = this.last;
    this.pulse = view !== null && !lessonShowing && reminderWaits(view, this.memory) && now - this.quietSince >= REMINDER.quietSeconds * 1000;
    if (this.pulse && view !== null && this.memory.nudgedIn !== roundOf(view)) this.memory = { ...this.memory, nudgedIn: roundOf(view) };
  }

  dismiss(): void {
    if (this.last !== null) this.memory = { ...this.memory, dismissedIn: roundOf(this.last) };
  }
}

export function restoredReminder(saved: unknown): ReminderMemory | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const m = saved as Partial<Record<keyof ReminderMemory, unknown>>;
  const key = (v: unknown) => v === null || typeof v === 'string';
  if (typeof m.unprompted !== 'number' || !Number.isSafeInteger(m.unprompted) || !key(m.nudgedIn) || !key(m.dismissedIn)) return null;
  return m as unknown as ReminderMemory;
}
