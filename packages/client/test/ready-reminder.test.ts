import { Match, type MatchView } from '@lotr-tactics/server';
import { createRng } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { FRESH_REMINDER, REMINDER, ReadyReminder, reminderWaits, restoredReminder } from '../src/ready-reminder.js';

function planningView(firstGame = true): MatchView {
  const rng = createRng(7);
  const people = Array.from({ length: 8 }, (_, seat) => seat === 0);
  const match = new Match({ seed: 7, people, connected: people, host: { now: () => 0, random: () => rng(), token: () => 'token' }, send: () => {}, firstGame });
  match.start();
  return match.view(0);
}

const QUIET_MS = REMINDER.quietSeconds * 1000;
const at = (view: MatchView, kind: MatchView['step']['kind'], round = view.round): MatchView => ({ ...view, round, step: { kind, ms: null } });

describe('the Ready reminder (game-spec 12.19)', () => {
  it(`pulses, and the mentor speaks, once planning has waited ${REMINDER.quietSeconds} seconds with nothing from the person`, () => {
    const view = planningView();
    expect([view.firstGame, view.step]).toEqual([true, { kind: 'planning', ms: null }]);
    const reminder = new ReadyReminder();
    reminder.see(view, 1000);
    reminder.tick(1000 + QUIET_MS - 1, false);
    expect([reminder.pulsing, reminder.speaking]).toEqual([false, false]);
    reminder.tick(1000 + QUIET_MS, false);
    expect([reminder.pulsing, reminder.speaking]).toEqual([true, true]);
  });

  it('counts the quiet again from the person’s last message or a lesson closing, and waits while a lesson is up', () => {
    const reminder = new ReadyReminder();
    reminder.see(planningView(), 0);
    reminder.tick(QUIET_MS, true);
    expect(reminder.pulsing).toBe(false);
    reminder.heard(QUIET_MS);
    reminder.tick(QUIET_MS + QUIET_MS - 1, false);
    expect(reminder.pulsing).toBe(false);
    reminder.tick(QUIET_MS + QUIET_MS, false);
    expect(reminder.pulsing).toBe(true);
    reminder.heard(3 * QUIET_MS);
    expect(reminder.pulsing).toBe(false);
  });

  it('keeps quiet after Got it until the next planning, while Ready still pulses', () => {
    const view = planningView();
    const reminder = new ReadyReminder();
    reminder.see(view, 0);
    reminder.tick(QUIET_MS, false);
    reminder.dismiss();
    reminder.tick(QUIET_MS + 1, false);
    expect([reminder.pulsing, reminder.speaking]).toEqual([true, false]);
    reminder.see(at(view, 'fight'), QUIET_MS + 2);
    reminder.see(at(view, 'planning', view.round + 1), QUIET_MS + 3);
    reminder.tick(QUIET_MS + 3 + QUIET_MS, false);
    expect([reminder.pulsing, reminder.speaking]).toEqual([true, true]);
  });

  it('waits only on a first game’s planning that waits for the person: not Ready, out, idle, with a Gift offer or in a normal game', () => {
    const view = planningView();
    expect(reminderWaits(view, FRESH_REMINDER)).toBe(true);
    expect(reminderWaits({ ...view, ready: [view.you] }, FRESH_REMINDER)).toBe(false);
    expect(reminderWaits({ ...view, step: { kind: 'planning', ms: 5000 } }, FRESH_REMINDER)).toBe(false);
    expect(reminderWaits({ ...view, me: { ...view.me, giftOffer: ['shire-folk'] } }, FRESH_REMINDER)).toBe(false);
    expect(reminderWaits({ ...view, me: { ...view.me, placement: 8 } }, FRESH_REMINDER)).toBe(false);
    expect(reminderWaits(at(view, 'council'), FRESH_REMINDER)).toBe(false);
    expect(reminderWaits(planningView(false), FRESH_REMINDER)).toBe(false);
  });

  it(`stops for the game once the person has pressed Ready before it in ${REMINDER.unpromptedReadies} plannings, and a planning it came in doesn't count`, () => {
    const view = planningView();
    const reminder = new ReadyReminder();
    let now = 0;
    const planning = (round: number, quiet: boolean) => {
      reminder.see(at(view, 'planning', round), now);
      now += quiet ? QUIET_MS : 1000;
      reminder.tick(now, false);
      reminder.see(at(view, 'fight', round), now);
    };
    planning(1, true);
    expect(reminder.remembered.unprompted).toBe(0);
    for (let round = 2; round < 2 + REMINDER.unpromptedReadies; round++) planning(round, false);
    expect(reminder.remembered.unprompted).toBe(REMINDER.unpromptedReadies);
    reminder.see(at(view, 'planning', 9), now);
    reminder.tick(now + QUIET_MS, false);
    expect(reminder.pulsing).toBe(false);
  });

  it('is kept with the lessons, and a saved memory that isn’t one starts afresh', () => {
    const saved = JSON.parse(JSON.stringify({ unprompted: 2, nudgedIn: '1-2', dismissedIn: null })) as unknown;
    expect(restoredReminder(saved)).toEqual({ unprompted: 2, nudgedIn: '1-2', dismissedIn: null });
    for (const broken of [null, {}, { unprompted: '2', nudgedIn: null, dismissedIn: null }, { unprompted: 1.5, nudgedIn: null, dismissedIn: null }, { unprompted: 0, nudgedIn: 3, dismissedIn: null }]) {
      expect(restoredReminder(broken)).toBeNull();
    }
  });
});
