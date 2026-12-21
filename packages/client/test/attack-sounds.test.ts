import { MONSTERS, SUMMONS, TICKS_PER_SECOND, UNITS, fromOffset, type CombatEvent, type Team } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { STUDY_SECONDS, stage } from '../art/attack-study/staging.js';
import { STUDY } from '../art/attack-study/takes.js';
import { ATTACK_SOUNDS } from '../src/attack-sounds.js';
import { ATTACK_FAMILIES, MELEE_FAMILIES, attackFamily, byFamily, type AttackFamily } from '../src/attack-families.js';
import { ATTACK_RULES, AttackWatch, type AttackFight, type AttackSounds } from '../src/attack-watch.js';
import { SHOT_LOOKS } from '../src/look.js';
import { Playback, SHOT_DELAY_TICKS } from '../src/playback.js';
import type { Tone } from '../src/sound.js';

const FIGHTERS = [...Object.keys(UNITS), ...Object.keys(MONSTERS), ...Object.keys(SUMMONS)];
const RANGED: readonly AttackFamily[] = ['arrow', 'stone', 'bolt'];

const tone = (hz: number): Tone => ({
  wave: 'sine',
  hz,
  attack: 0.002,
  decay: 0.1,
  gain: 10,
});
const families = byFamily((f) => ({
  impact: () => [tone(100 + ATTACK_FAMILIES.indexOf(f))],
  ...(RANGED.includes(f) ? { release: () => [tone(1000 + ATTACK_FAMILIES.indexOf(f))] } : {}),
}));
const SOUNDS: AttackSounds = {
  families,
  crit: (_k, impact) => [...impact, tone(5000)],
  block: () => [tone(6000)],
  dodge: () => [tone(7000)],
};

const unit = (unitId: string, team: Team, col: number, row: number) => ({
  unitId: unitId as never,
  team,
  hex: fromOffset({ col, row }),
});

function fight(time: number, speed = 1): AttackFight & { time: number } {
  return {
    combat: {
      state: {
        units: [unit('aragorn', 'A', 1, 3), unit('legolas', 'A', 5, 0), unit('warg', 'B', 1, 4), unit('cave-troll', 'B', 5, 4), unit('treebeard', 'A', 3, 3), unit('sharku', 'A', 2, 2), unit('shelob', 'B', 4, 5)],
      },
    },
    time,
    speed,
  };
}

const damage = (tick: number, source: number, target: number, over: Partial<Extract<CombatEvent, { type: 'damage' }>> = {}): CombatEvent => ({
  type: 'damage',
  tick,
  source,
  target,
  amount: 40,
  absorbed: 0,
  damageType: 'physical',
  crit: false,
  kind: 'attack',
  savedBy: null,
  poison: false,
  ...over,
});

describe('attack sounds: families (game-spec section 12.14)', () => {
  it('give every unit, monster and summon a family, a ranged one from its shot look', () => {
    for (const id of FIGHTERS) expect(ATTACK_FAMILIES).toContain(attackFamily(id as never));
    for (const [id, look] of Object.entries(SHOT_LOOKS)) expect(attackFamily(id as never)).toBe(look.kind);
    for (const id of FIGHTERS.filter((id) => !(id in SHOT_LOOKS))) expect(Object.keys(MELEE_FAMILIES)).toContain(id);
    for (const id of Object.keys(MELEE_FAMILIES)) expect(FIGHTERS).toContain(id);
  });
});

describe('attack sounds: what sounds (game-spec section 12.14)', () => {
  it('sounds a shot as it leaves, from the unit that shot it, and each hit as it lands', () => {
    const watch = new AttackWatch(SOUNDS);
    const parts = watch.hear(
      fight(10),
      [
        {
          type: 'attack',
          tick: 10,
          unit: 1,
          target: 2,
          ranged: true,
          hitTick: 20,
        },
        damage(10, 0, 2),
      ],
      'A',
    );
    expect(parts.map((p) => [p.kind, p.family])).toEqual([
      ['impact', 'blade'],
      ['release', 'arrow'],
    ]);
    expect(parts[1]!.delay).toBeCloseTo(SHOT_DELAY_TICKS / TICKS_PER_SECOND);
    expect(parts[1]!.pan).toBeGreaterThan(0);
    expect(parts[0]!.pan).toBeLessThan(0);
    expect(new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 1, 2)], 'A')[0]!.pan).toBeLessThan(0);
  });

  it('plays a crit over its impact, a hit a shield takes all of as a block, and a dodge', () => {
    const watch = new AttackWatch(SOUNDS);
    const parts = watch.hear(fight(10), [damage(10, 0, 2, { crit: true }), damage(10, 1, 3, { absorbed: 40 }), { type: 'dodge', tick: 10, unit: 2, source: 4 }], 'A');
    expect(parts.map((p) => p.kind)).toEqual(['crit', 'block', 'dodge']);
    expect(parts[0]!.tones.map((t) => t.hz)).toEqual([100 + ATTACK_FAMILIES.indexOf('blade'), 5000]);
    const partly = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 0, 2, { absorbed: 39 })], 'A');
    expect(partly.map((p) => p.kind)).toEqual(['impact']);
  });

  it('leaves out ability damage and poison', () => {
    const parts = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 0, 2, { kind: 'ability' }), damage(10, 0, 2, { poison: true }), damage(10, 0, 2, { kind: 'trait' })], 'A');
    expect(parts).toEqual([]);
  });
});

describe('attack sounds: the mix (game-spec section 12.14)', () => {
  it('merges hits of one family in one tick into one louder sound', () => {
    const parts = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 0, 2), damage(10, 0, 3), damage(10, 0, 2)], 'A');
    expect(parts).toHaveLength(1);
    expect(parts[0]!.gain).toBe(100 + 2 * ATTACK_RULES.mergeStepPct);
  });

  it('keeps hits of another family, team or size apart, and stops a merge at its ceiling', () => {
    const apart = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 2, 0), damage(10, 5, 2), damage(10, 6, 0), damage(10, 0, 2)], 'A');
    expect(apart.map((p) => [p.family, p.gain, p.pitch])).toEqual([
      ['beast', 100, 100],
      ['blade', 100, 100],
      ['beast', ATTACK_RULES.enemyPct, 100],
      ['beast', ATTACK_RULES.enemyPct, ATTACK_RULES.largePitchPct],
    ]);
    const six = new AttackWatch(SOUNDS).hear(fight(10), Array.from({ length: 6 }, () => damage(10, 0, 2)), 'A');
    expect(100 + 5 * ATTACK_RULES.mergeStepPct).toBeGreaterThan(ATTACK_RULES.mergeMaxPct);
    expect(six.map((p) => p.gain)).toEqual([ATTACK_RULES.mergeMaxPct]);
  });

  it("gives the last voice to the person's team before the other", () => {
    const watch = () => new AttackWatch(SOUNDS, { ...ATTACK_RULES, voices: 1 });
    const hits = [damage(10, 2, 0), damage(10, 0, 2)];
    expect(watch().hear(fight(10), hits, 'A').map((p) => p.family)).toEqual(['blade']);
    expect(watch().hear(fight(10), hits.toReversed(), 'B').map((p) => p.family)).toEqual(['beast']);
  });

  it('sounds at most its voices at once, the cues first, until they end', () => {
    const watch = new AttackWatch(SOUNDS, { ...ATTACK_RULES, voices: 2 });
    const f = fight(10);
    const first = watch.hear(f, [damage(10, 0, 2), damage(10, 1, 3), damage(10, 4, 2, { crit: true })], 'A');
    expect(first.map((p) => p.kind)).toEqual(['crit', 'impact']);
    f.time = 11;
    expect(watch.hear(f, [damage(11, 0, 2)], 'A')).toEqual([]);
    f.time = 10 + 0.12 * TICKS_PER_SECOND;
    expect(watch.hear(f, [damage(f.time, 0, 2)], 'A')).toHaveLength(1);
  });

  it('plays the other team’s attacks quieter, or not at all at 0', () => {
    const enemy = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 2, 0)], 'A');
    expect(enemy[0]!.gain).toBe(ATTACK_RULES.enemyPct);
    expect(new AttackWatch(SOUNDS, { ...ATTACK_RULES, enemyPct: 0 }).hear(fight(10), [damage(10, 2, 0)], 'A')).toEqual([]);
  });

  it('plays a Large attacker lower, and pans from the side the person sees', () => {
    const watch = new AttackWatch(SOUNDS);
    const [troll] = watch.hear(fight(10), [damage(10, 3, 0)], 'B');
    expect(troll!.pitch).toBe(ATTACK_RULES.largePitchPct);
    expect(troll!.gain).toBe(100);
    const [a] = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 2, 0)], 'A');
    const [b] = new AttackWatch(SOUNDS).hear(fight(10), [damage(10, 2, 0)], 'B');
    expect(b!.pan).toBe(-a!.pan);
  });

  it('turns through each family’s variations, and starts again with a new fight', () => {
    const k: number[] = [];
    const sounds = {
      ...SOUNDS,
      families: {
        ...SOUNDS.families,
        blade: { impact: (n: number) => (k.push(n), [tone(100)]) },
      },
    };
    const watch = new AttackWatch(sounds);
    const one = fight(10);
    watch.hear(one, [damage(10, 0, 2)], 'A');
    one.time = 20;
    watch.hear(one, [damage(20, 0, 2)], 'A');
    watch.hear(fight(10), [damage(10, 0, 2)], 'A');
    expect(k).toEqual([0, 1, 0]);
  });
});

describe('attack-sound study (art/attack-study/README.md, How it plays)', () => {
  it('has takes for every family and cue, ranged families sounding as the shot leaves', () => {
    expect(STUDY.filter((t) => t.kind === 'family').map((t) => t.id)).toEqual(ATTACK_FAMILIES);
    expect(STUDY.filter((t) => t.kind === 'cue').map((t) => t.id)).toEqual(['crit', 'dodge', 'block']);
    const impact = [tone(300)];
    for (const tab of STUDY) {
      const parts =
        tab.kind === 'family'
          ? tab.takes.flatMap((take) => {
              expect(take.release !== undefined).toBe(RANGED.includes(tab.id));
              return [take.impact(0), take.impact(5), take.release?.(1) ?? []];
            })
          : tab.takes.map((take) => take.play(2, impact));
      for (const t of parts.flat()) {
        expect(t.hz).toBeGreaterThan(0);
        expect(t.attack).toBeGreaterThan(0);
        expect(t.decay).toBeGreaterThan(0);
        expect(t.gain).toBeGreaterThan(0);
        expect(t.gain).toBeLessThanOrEqual(40);
      }
    }
  });

  it('stages fights that last its length, with the cue of each cue tab', () => {
    for (const tab of STUDY) {
      const combat = stage(tab.staging);
      const kinds = new Set<string>();
      while (!combat.isOver() && combat.tick < STUDY_SECONDS * TICKS_PER_SECOND) {
        for (const e of combat.step()) {
          if (e.type === 'dodge') kinds.add('dodge');
          if (e.type === 'damage' && e.kind === 'attack' && e.crit) kinds.add('crit');
          if (e.type === 'damage' && e.kind === 'attack' && e.absorbed > 0 && e.absorbed >= e.amount) kinds.add('block');
        }
      }
      expect(combat.isOver()).toBe(false);
      if (tab.kind === 'cue') expect(kinds).toContain(tab.id);
    }
  });
});

describe('attack sounds in the game (game-spec section 12.14)', () => {
  it('are the takes chosen in the attack-sound study', () => {
    const picks = ['Soft cut', 'Dull crunch', 'Low jab', 'Claw rake', 'Knot and bark', 'Whistle and thunk', 'Sling and thud', 'Glass chime', 'Doubled', 'Whiff', 'Dampened'];
    expect(STUDY.map((tab) => tab.takes[tab.chosen!]?.name)).toEqual(picks);
    const impact = [tone(300), { ...tone(2000), wave: 'noise' as const, q: 1 }];
    for (const tab of STUDY) {
      for (let k = 0; k < 5; k++) {
        if (tab.kind === 'family') {
          const take = tab.takes[tab.chosen!]!;
          const sound = ATTACK_SOUNDS.families[tab.id];
          expect(sound.impact(k), tab.id).toEqual(take.impact(k));
          expect(sound.release?.(k), tab.id).toEqual(take.release?.(k));
        } else {
          expect(ATTACK_SOUNDS[tab.id](k, impact), tab.id).toEqual(tab.takes[tab.chosen!]!.play(k, impact));
        }
      }
    }
  });

  it("sound through a fight's playback, both teams, each part as display time reaches it", () => {
    const tab = STUDY.find((t) => t.id === 'arrow')!;
    const playback = new Playback(stage(tab.staging));
    const watch = new AttackWatch(ATTACK_SOUNDS);
    const heard = new Set<string>();
    for (let frame = 0; frame < 4 * 60; frame++) {
      for (const part of watch.hear(playback, playback.advance(1 / 60), 'A')) {
        heard.add(`${part.kind}|${part.family}`);
        expect(part.delay).toBeLessThanOrEqual(SHOT_DELAY_TICKS / TICKS_PER_SECOND + 1e-9);
      }
      expect(watch.sounding).toBeLessThanOrEqual(ATTACK_RULES.voices);
    }
    expect(heard).toContain('release|arrow');
    expect(heard).toContain('impact|arrow');
    expect([...heard].some((h) => h.endsWith('|beast'))).toBe(true);
  });
});
