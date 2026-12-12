// Eruption (docs/viewer-spec.md section 5, Summons, Eruption): a summon an ability or a trait makes
// comes up out of the ground on its hex in a column of fire, hidden until it shows inside it, rising
// to the ground, its label showing once it has risen, glowing hot and cooling. The Eye's Nazgûl,
// which no unit makes, don't erupt. The real fight is Gothmog, Shagrat and Grishnákh against
// Beregond, Bilbo and Frodo on seed 1: the Mordor trait's grunt comes at the start, made by Shagrat,
// and Gothmog's Unleash the Orcs brings two at 251 and two more at 531. The test pins those first.

import { TICKS_PER_SECOND, createCombat, type PlacedUnit, type SpawnEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/effects.js';
import { ERUPTION_LOOKS } from '../src/eruption-looks.js';
import { Eruptions, type EruptionBody } from '../src/eruptions.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;
const { rise, heat, stagger } = ERUPTION_LOOKS;
const fresh = (): EruptionBody => ({ shown: true, label: true, depth: 0, heat: 0 });
const placed = (unitId: PlacedUnit['unitId'], col: number, row: number, star: 1 | 2 = 1): PlacedUnit => ({ unitId, star, col, row, items: [] });
const spawn = (tick: number, unit: number, owner: number | null, summon = true): SpawnEvent =>
  ({ type: 'spawn', tick, unit, unitId: 'orc-grunt', team: 'A', hex: { q: 2, r: 2 }, star: 1, summon, owner });

describe('an eruption', () => {
  it('hides the summon until it shows, raises it to the ground, then shows its label, glowing hot and cooling', () => {
    const eruptions = new Eruptions();
    eruptions.event(spawn(100, 4, 1));
    const body = fresh();
    expect(eruptions.bodyInto(body, 4, 100)).toBe(true);
    expect(body).toMatchObject({ shown: false, label: false, depth: -rise.depth });
    eruptions.bodyInto(body, 4, 100 + (rise.seconds / 2) * T);
    expect(body.shown).toBe(true);
    expect(body.label).toBe(false);
    expect(body.depth).toBeLessThan(0);
    expect(body.depth).toBeGreaterThan(-rise.depth / 2);
    expect(body.heat).toBe(heat.strength);
    eruptions.bodyInto(body, 4, 100 + (rise.seconds + heat.hold + heat.cool / 2) * T);
    expect(body).toMatchObject({ shown: true, label: true, depth: 0 });
    expect(body.heat).toBeCloseTo(heat.strength / 2);
    eruptions.bodyInto(body, 4, 100 + (rise.seconds + heat.hold + heat.cool) * T);
    expect(body.heat).toBe(0);
    const [eruption] = eruptions.list;
    expect(eruptions.bodyInto(body, 4, eruption!.end)).toBe(false);
    expect(eruptions.bodyInto(body, 3, 100)).toBe(false);
  });

  it("staggers a maker's summons of one tick, one a moment after the one before, and not another's", () => {
    const eruptions = new Eruptions();
    eruptions.event(spawn(100, 4, 1));
    eruptions.event(spawn(100, 5, 1));
    eruptions.event(spawn(100, 6, 0));
    eruptions.event(spawn(200, 7, 1));
    expect(eruptions.list.map((e) => e.start)).toEqual([100, 100 + stagger * T, 100, 200]);
  });

  it("leaves out the Eye's Nazgûl and units that aren't summons", () => {
    const eruptions = new Eruptions();
    eruptions.event({ ...spawn(100, 4, null), unitId: 'eye-nazgul' });
    eruptions.event(spawn(0, 1, null, false));
    expect(eruptions.list).toEqual([]);
  });

  it('shows the summon where it stands at once with reduced motion, still glowing', () => {
    const eruptions = new Eruptions();
    eruptions.event(spawn(100, 4, 1));
    eruptions.prune(100, true);
    const body = fresh();
    eruptions.bodyInto(body, 4, 100);
    expect(body).toMatchObject({ shown: true, label: true, depth: 0, heat: heat.strength });
  });

  it("comes for the Mordor trait's grunt and Gothmog's in a real fight", () => {
    const A = [placed('gothmog', 3, 3, 2), placed('shagrat', 2, 3), placed('grishnakh', 4, 3)];
    const B = [placed('beregond', 3, 3), placed('bilbo', 4, 3), placed('frodo', 2, 3)];
    const p = new Playback(createCombat({ seed: 1, stage: 2, teams: { A, B } }));
    p.playing = false;
    const fx = new Effects(p);
    const seen: string[] = [];
    while (!p.combat.isOver()) {
      p.step();
      fx.update();
      for (const e of fx.eruptions.list) if (!seen.includes(`${e.unit}<${e.owner}@${e.start}`)) seen.push(`${e.unit}<${e.owner}@${e.start}`);
    }
    const summons = p.combat.events.filter((e): e is SpawnEvent => e.type === 'spawn' && e.summon).map((e) => `${e.tick}:${e.unit}<${e.owner}`);
    expect(summons).toEqual(['0:6<0', '251:7<1', '251:8<1', '531:9<1', '531:10<1']);
    const s = stagger * T;
    expect(seen).toEqual(['6<0@0', '7<1@251', `8<1@${251 + s}`, '9<1@531', `10<1@${531 + s}`]);
  });
});
