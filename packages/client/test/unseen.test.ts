// Into the Unseen (docs/viewer-spec.md section 5, Statuses, Into the Unseen): a unit that can't be
// targeted burns away as it goes, stays only as an outline, drifting motes and a dark spot, and forms
// again as it comes back. The fight is a real one, the full board against the gaps board on seed 1,
// where Frodo (id 12) uses Slip away on 181, 383 and 546, each untargetable for 60 ticks; the test
// pins the events it relies on first. The rest use a playback of its own, for a death and the end.

import { TICKS_PER_SECOND, createCombat, type StatusEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { Effects } from '../src/effects.js';
import { Playback } from '../src/playback.js';
import { Unseens, unseenInto, type UnseenState } from '../src/unseen.js';
import { UNSEEN_LOOKS } from '../src/unseen-looks.js';

const T = TICKS_PER_SECOND;
const tail = UNSEEN_LOOKS.light.backSeconds * T;
const fresh = (): UnseenState => ({ going: -1, coming: -1, body: 1, outline: 0, shadow: 0, age: 0, left: 0 });

/** A playback with only what Unseens reads of one: deaths, by unit, and the fight's end. */
function fake(deaths: Record<number, number> = {}): { playback: Playback; end(tick: number): void } {
  const stub = { ended: null as { tick: number } | null, history: (unit: number) => ({ death: deaths[unit] ?? null }) };
  return { playback: stub as unknown as Playback, end: (tick) => (stub.ended = { tick }) };
}

const status = (tick: number, target: number, expiresTick: number | null, kind: StatusEvent['status'] = 'untargetable'): StatusEvent =>
  ({ type: 'status', tick, source: target, target, status: kind, stat: null, value: null, expiresTick, trait: null });

describe('a unit unseen', () => {
  it('burns away as it goes, fading its body to nothing, then shows only its outline and the spot under it', () => {
    const unseens = new Unseens(fake().playback);
    unseens.event(status(100, 3, 160));
    const [unseen] = unseens.list;
    expect(unseen).toMatchObject({ start: 100, back: 160, end: 160 + tail, unit: 3 });
    const s = unseenInto(fresh(), unseen!, 100, false);
    expect(s).toMatchObject({ going: 0, coming: -1, body: 1, outline: 0, shadow: 0 });
    unseenInto(s, unseen!, 100 + (UNSEEN_LOOKS.burn / 2) * T, false);
    expect(s.going).toBeCloseTo(0.5);
    expect(s.body).toBe(0);
    unseenInto(s, unseen!, 130, false);
    expect(s).toMatchObject({ going: -1, coming: -1, body: 0, outline: 1, shadow: 1 });
  });

  it('forms again from the feet up through the last UNSEEN_LOOKS.form seconds, its body back as it can be targeted again', () => {
    const unseens = new Unseens(fake().playback);
    unseens.event(status(100, 3, 160));
    const unseen = unseens.list[0]!;
    const s = unseenInto(fresh(), unseen, 160 - (UNSEEN_LOOKS.form / 2) * T, false);
    expect(s.coming).toBeCloseTo(0.5);
    expect(s.outline).toBeLessThan(0.05);
    expect(s.body).toBe(0);
    unseenInto(s, unseen, 160, false);
    expect(s).toMatchObject({ going: -1, coming: -1, body: 1, outline: 0, shadow: 0 });
    expect(unseens.opacity(3, 130)).toBe(0);
    expect(unseens.opacity(3, 160)).toBe(1);
    expect(unseens.opacity(4, 130)).toBe(1);
  });

  it('with reduced motion, neither burns nor forms: its body is gone at once and its outline steady', () => {
    const unseens = new Unseens(fake().playback);
    unseens.event(status(100, 3, 160));
    const s = unseenInto(fresh(), unseens.list[0]!, 101, true);
    expect(s).toMatchObject({ going: -1, coming: -1, body: 0, outline: 1, shadow: 1 });
    expect(unseenInto(s, unseens.list[0]!, 160, true).body).toBe(1);
  });

  it('is extended by a status that comes while it lasts, and starts afresh after', () => {
    const unseens = new Unseens(fake().playback);
    unseens.event(status(100, 3, 160));
    unseens.event(status(150, 3, 200));
    expect(unseens.list).toHaveLength(1);
    expect(unseens.list[0]).toMatchObject({ start: 100, back: 200, end: 200 + tail });
    unseens.event(status(300, 3, 330));
    expect(unseens.list).toHaveLength(2);
    unseens.event(status(300, 4, 330, 'stun'));
    expect(unseens.list).toHaveLength(2);
  });

  it('shows a window that starts as the last one comes back, rather than the one coming back', () => {
    const unseens = new Unseens(fake().playback);
    unseens.event(status(100, 3, 160));
    unseens.event(status(161, 3, 220));
    expect(unseens.list).toHaveLength(2);
    expect(unseens.at(3, 162)?.start).toBe(161);
    expect(unseens.at(3, 150)?.start).toBe(100);
  });

  it('comes back as it dies, or as the fight ends, and shows nothing for a unit dead already', () => {
    const { playback, end } = fake({ 3: 130, 5: 90 });
    const unseens = new Unseens(playback);
    unseens.event(status(100, 3, 160));
    unseens.event(status(100, 4, 160));
    unseens.event(status(100, 5, 160));
    expect(unseens.list.map((u) => u.unit)).toEqual([3, 4]);
    end(140);
    unseens.prune(120, false);
    expect(unseens.list.map((u) => [u.unit, u.back, u.end])).toEqual([
      [3, 130, 130 + tail],
      [4, 140, 140 + tail],
    ]);
    unseens.prune(140 + tail, false);
    expect(unseens.list).toEqual([]);
  });
});

describe("Frodo's Slip away", () => {
  it('takes him out of sight for each of his three untargetable stretches, and brings him back at their ends', () => {
    const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('full', 'gaps', 1) }));
    p.playing = false;
    const fx = new Effects(p);
    const seen: StatusEvent[] = [];
    const windows = new Set<string>();
    while (!p.combat.isOver() && p.combat.tick < 620) {
      const events = p.step();
      fx.update();
      seen.push(...events.filter((e): e is StatusEvent => e.type === 'status' && e.status === 'untargetable'));
      for (const u of fx.unseen.list) windows.add(`${u.unit}:${u.start}-${u.back}`);
      if (p.combat.tick === 211) expect(fx.unseen.opacity(12, 211)).toBe(0);
      if (p.combat.tick === 241) expect(fx.unseen.opacity(12, 241)).toBe(1);
    }
    expect(seen.map((e) => [e.tick, e.target, e.expiresTick])).toEqual([
      [181, 12, 241],
      [383, 12, 443],
      [546, 12, 606],
    ]);
    expect([...windows]).toEqual(['12:181-241', '12:383-443', '12:546-606']);
  });
});
