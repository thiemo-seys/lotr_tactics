import { Match, type MatchView } from '@lotr-tactics/server';
import { UNITS, createRng, type PlayerView } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { FRESH_NUDGES, NUDGE, Nudges, nudgeAt, restoredNudges } from '../src/nudges.js';

function planningView(firstGame = true): MatchView {
  const rng = createRng(7);
  const people = Array.from({ length: 8 }, (_, seat) => seat === 0);
  const match = new Match({ seed: 7, people, connected: people, host: { now: () => 0, random: () => rng(), token: () => 'token' }, send: () => {}, firstGame });
  match.start();
  return match.view(0);
}

const QUIET_MS = NUDGE.quietSeconds * 1000;
const at = (view: MatchView, kind: MatchView['step']['kind'], round = view.round): MatchView => ({ ...view, round, step: { kind, ms: null } });
const withMe = (view: MatchView, me: Partial<PlayerView>): MatchView => ({ ...view, me: { ...view.me, ...me } });
const quiet = (view: MatchView): MatchView => withMe(view, { bench: view.me.bench.map(() => null), gold: 0 });
const idOf = (view: MatchView) => nudgeAt(view, FRESH_NUDGES)?.id ?? null;

describe('the mentor\'s nudges (game-spec 12.19)', () => {
  it(`point at the next step once a waiting step has had ${NUDGE.quietSeconds} seconds with nothing from the person: in 1-1, the unit on the bench`, () => {
    const view = planningView();
    const bench = view.me.bench.findIndex((u) => u !== null);
    expect([view.firstGame, view.step, bench >= 0]).toEqual([true, { kind: 'planning', ms: null }, true]);
    const nudges = new Nudges();
    nudges.see(view, 1000);
    nudges.tick(1000 + QUIET_MS - 1, false, false);
    expect(nudges.card).toBeNull();
    nudges.tick(1000 + QUIET_MS, false, false);
    const unit = view.me.bench[bench]!;
    expect(nudges.card).toEqual({ id: 'place', subject: { unit: unit.unitId }, book: null, points: [{ kind: 'units', units: [{ id: unit.id, place: { bench } }] }, { kind: 'hex', place: { col: 3, row: 3 } }] });
    expect(nudges.pulsing).toBe(false);
  });

  it('choose, in planning, a Gift offer first, then a unit to place, then one to buy, then Ready; and in a Council turn, a pick', () => {
    const view = quiet(planningView());
    const cheapest = Math.min(...view.me.shop.filter((u) => u !== null).map((u) => UNITS[u!].cost));
    const withGold = withMe(view, { gold: cheapest });
    const benched = withMe(withGold, { bench: planningView().me.bench });
    expect([idOf(view), idOf(withGold), idOf(benched), idOf(withMe(benched, { giftOffer: ['shire-folk'] }))]).toEqual(['ready', 'buy', 'place', 'choose-gift']);
    const unit = planningView().me.bench.find((u) => u !== null)!;
    const fullBoard = withMe(withGold, { level: 1, board: withGold.me.board.map((_, i) => (i === 0 ? unit : null)) });
    expect([idOf(withMe(fullBoard, { bench: [unit, ...fullBoard.me.bench.slice(1)] })), idOf(withMe(fullBoard, { bench: fullBoard.me.bench.map(() => unit) }))]).toEqual(['buy', 'ready']);

    const council = (pickedBy: number | null, group: number[]): MatchView => ({ ...at(view, 'council'), council: { options: [{ unitId: 'sam', item: 'bow', ring: false, pickedBy }], groups: [group], group: 0 } });
    expect([idOf(council(null, [view.you, 3])), idOf(council(view.you, [view.you, 3])), idOf(council(null, [2, 3]))]).toEqual(['pick', null, null]);
  });

  it('wait only on a first game\'s step that waits for the person: not once Ready, out, idle, in a fight or in a normal game', () => {
    const view = planningView();
    expect(idOf(view)).not.toBeNull();
    expect(idOf({ ...view, ready: [view.you] })).toBeNull();
    expect(idOf({ ...view, step: { kind: 'planning', ms: 5000 } })).toBeNull();
    expect(idOf(withMe(view, { placement: 8 }))).toBeNull();
    expect(idOf(at(view, 'fight'))).toBeNull();
    expect(idOf(planningView(false))).toBeNull();
  });

  it('pulse Ready only with the Ready nudge, or with lessons off, when the mentor keeps quiet', () => {
    const ready = quiet(planningView());
    const nudges = new Nudges();
    nudges.see(ready, 0);
    nudges.tick(QUIET_MS, false, false);
    expect([nudges.card?.id, nudges.pulsing]).toEqual(['ready', true]);
    const place = new Nudges();
    place.see(planningView(), 0);
    place.tick(QUIET_MS, false, true);
    expect([place.card, place.pulsing]).toEqual([null, true]);
  });

  it('never pulse Ready in a Council turn or while a Gift offer waits, even with lessons off', () => {
    const view = quiet(planningView());
    const council: MatchView = { ...at(view, 'council'), council: { options: [{ unitId: 'sam', item: 'bow', ring: false, pickedBy: null }], groups: [[view.you, 3]], group: 0 } };
    const pulses = (waiting: MatchView) => {
      const nudges = new Nudges();
      nudges.see(waiting, 0);
      nudges.tick(QUIET_MS, false, true);
      return nudges.pulsing;
    };
    expect([idOf(council), pulses(council)]).toEqual(['pick', false]);
    const offered = withMe(view, { giftOffer: ['shire-folk'] });
    expect([idOf(offered), pulses(offered)]).toEqual(['choose-gift', false]);
    expect(pulses(view)).toBe(true);
  });

  it('count the quiet again from the person\'s last message or a lesson closing, and wait while a lesson is up', () => {
    const nudges = new Nudges();
    nudges.see(planningView(), 0);
    nudges.tick(QUIET_MS, true, false);
    expect(nudges.card).toBeNull();
    nudges.heard(QUIET_MS);
    nudges.tick(QUIET_MS + QUIET_MS - 1, false, false);
    expect(nudges.card).toBeNull();
    nudges.tick(QUIET_MS + QUIET_MS, false, false);
    expect(nudges.card).not.toBeNull();
    nudges.heard(3 * QUIET_MS);
    expect(nudges.card).toBeNull();
  });

  it('keep quiet after Got it until the next step, while Ready still pulses', () => {
    const view = quiet(planningView());
    const nudges = new Nudges();
    nudges.see(view, 0);
    nudges.tick(QUIET_MS, false, false);
    nudges.dismiss();
    nudges.tick(QUIET_MS + 1, false, false);
    expect([nudges.card, nudges.pulsing]).toEqual([null, true]);
    nudges.see(at(view, 'fight'), QUIET_MS + 2);
    nudges.see(at(view, 'planning', view.round + 1), QUIET_MS + 3);
    nudges.tick(QUIET_MS + 3 + QUIET_MS, false, false);
    expect(nudges.card?.id).toBe('ready');
  });

  it(`stop for the game once the person has pressed Ready before a nudge in ${NUDGE.unpromptedReadies} plannings, and a planning one came in doesn't count`, () => {
    const view = quiet(planningView());
    const nudges = new Nudges();
    let now = 0;
    const planning = (round: number, wait: boolean) => {
      nudges.see(at(view, 'planning', round), now);
      now += wait ? QUIET_MS : 1000;
      nudges.tick(now, false, false);
      nudges.see(at(view, 'fight', round), now);
    };
    planning(1, true);
    expect(nudges.remembered.unprompted).toBe(0);
    for (let round = 2; round < 2 + NUDGE.unpromptedReadies; round++) planning(round, false);
    expect(nudges.remembered.unprompted).toBe(NUDGE.unpromptedReadies);
    nudges.see(at(view, 'planning', 9), now);
    nudges.tick(now + QUIET_MS, false, false);
    expect([nudges.card, nudges.pulsing]).toEqual([null, false]);
  });

  it('come back at once, however quickly the person presses Ready, after a fight with room on the board they had the gold to fill', () => {
    const view = planningView();
    const benched = view.me.bench.filter((u) => u !== null).length;
    const nudges = new Nudges({ ...FRESH_NUDGES, unprompted: NUDGE.unpromptedReadies });
    const next = (from: MatchView, now: number) => {
      nudges.see(from, now);
      nudges.see(at(from, 'fight'), now + 1);
      nudges.see(at(from, 'planning', from.round + 1), now + 2);
      nudges.tick(now + 2, false, false);
    };
    expect(view.me.level - benched).toBeGreaterThan(0);
    next(view, 0);
    expect([nudges.remembered.short, nudges.card?.id, nudges.pulsing]).toEqual([true, 'place', false]);
    nudges.tick(QUIET_MS * 2, false, true);
    expect([nudges.card, nudges.pulsing]).toEqual([null, false]);
    nudges.tick(QUIET_MS * 2, false, false);
    nudges.dismiss();
    expect(nudges.card).toBeNull();

    const willFill = withMe(view, { bench: view.me.bench.map((_, i) => (i < view.me.level ? view.me.bench.find((u) => u !== null)! : null)) });
    for (const fine of [withMe(view, { gold: 0 }), willFill]) {
      next(fine, QUIET_MS * 3);
      expect([nudges.remembered.short, nudges.card]).toEqual([false, null]);
    }
  });

  it('that come back at once stop when the board is no longer short, and never point at a Gift offer', () => {
    const view = planningView();
    const memory = { ...FRESH_NUDGES, unprompted: NUDGE.unpromptedReadies, short: true };
    expect(nudgeAt(view, memory)?.id).toBe('place');
    expect(nudgeAt(withMe(view, { giftOffer: ['shire-folk'] }), memory)).toBeNull();
    const unit = view.me.bench.find((u) => u !== null)!;
    const filled = withMe(view, { bench: view.me.bench.map(() => null), board: view.me.board.map((_, i) => (i < view.me.level ? unit : null)) });
    expect(idOf(filled)).toBe('buy');
    expect(nudgeAt(filled, memory)).toBeNull();
  });

  it('are kept with the lessons, and a saved memory that isn\'t one starts afresh', () => {
    const saved = JSON.parse(JSON.stringify({ unprompted: 2, nudgedIn: '1-2', dismissedIn: null, short: false })) as unknown;
    expect(restoredNudges(saved)).toEqual({ unprompted: 2, nudgedIn: '1-2', dismissedIn: null, short: false });
    for (const broken of [null, {}, { unprompted: '2', nudgedIn: null, dismissedIn: null }, { unprompted: 1.5, nudgedIn: null, dismissedIn: null }, { unprompted: 0, nudgedIn: 3, dismissedIn: null, short: false }, { unprompted: 0, nudgedIn: null, dismissedIn: null }]) {
      expect(restoredNudges(broken)).toBeNull();
    }
  });
});
