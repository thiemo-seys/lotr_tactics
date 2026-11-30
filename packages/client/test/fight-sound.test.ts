import { MONSTERS, UNITS, simulateCombat, type CombatEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import {
  ABILITY_FAMILIES,
  DEATH,
  FAMILY_SAMPLES,
  FIGHT_CUES,
  FightSounds,
  LARGE_SWING,
  SAMPLES,
  SAMPLE_GAIN,
  fightCue,
  isLarge,
  type FightSound,
} from '../src/fight-sound.js';
import { CUES, cueLength } from '../src/sound.js';

const heal = (fromAbility: boolean, tick = 5): CombatEvent => ({ type: 'heal', tick, source: 0, target: 1, amount: 40, fromAbility });
const shield = (fromAbility: boolean): CombatEvent => ({ type: 'shield', tick: 5, source: 0, target: 1, amount: 40, expiresTick: 50, fromAbility });
const status = (kind: Extract<CombatEvent, { type: 'status' }>['status'], fromAbility: boolean): CombatEvent => ({
  type: 'status',
  tick: 5,
  source: 0,
  target: 1,
  status: kind,
  stat: kind === 'buff' ? 'armor' : kind === 'reduce' ? 'magicResist' : null,
  value: kind === 'slow' || kind === 'reduce' || kind === 'buff' ? 20 : null,
  expiresTick: 50,
  fromAbility,
});
const STATUSES = ['stun', 'stunImmune', 'untargetable', 'slow', 'reduce', 'buff'] as const;

const spawn = (unit: number, unitId: string, team: 'A' | 'B' = 'A'): CombatEvent =>
  ({ type: 'spawn', tick: 0, unit, unitId, team, hex: { q: 0, r: 0 }, star: 1, summon: false, owner: null }) as unknown as CombatEvent;
const cast = (unit: number, ability: string, tick: number, releaseTick: number): CombatEvent => ({ type: 'cast', tick, unit, ability, releaseTick, readyTick: releaseTick + 3, aims: [] });
const damage = (source: number, kind: 'attack' | 'ability' | 'trait' | 'item', tick = 20): CombatEvent => ({
  type: 'damage',
  tick,
  source,
  target: 9,
  amount: 50,
  absorbed: 0,
  damageType: 'physical',
  crit: false,
  kind,
});
const samples = (sounds: readonly FightSound[]) => sounds.flatMap((s) => (s.kind === 'sample' ? [s.sample] : s.kind === 'stop' ? [`stop ${s.caster}`] : []));

describe('synthesised sounds in fights', () => {
  it('sound the heals, shields and statuses an ability gives, with stun immunity as a buff', () => {
    expect(fightCue(heal(true))).toBe('heal');
    expect(fightCue(shield(true))).toBe('shield');
    expect(STATUSES.map((kind) => fightCue(status(kind, true)))).toEqual(['stun', 'buff', 'untargetable', 'slow', 'reduce', 'buff']);
    for (const name of Object.values(FIGHT_CUES)) expect(CUES[name], name).toBeDefined();
  });

  it('keep silent for those from traits, items, Gifts and the One Ring', () => {
    expect(fightCue(heal(false))).toBeNull();
    expect(fightCue(shield(false))).toBeNull();
    for (const kind of STATUSES) expect(fightCue(status(kind, false)), kind).toBeNull();
  });

  it('are short and quiet, under the interface’s', () => {
    for (const name of new Set(Object.values(FIGHT_CUES))) {
      expect(cueLength(CUES[name]), name).toBeLessThanOrEqual(0.6);
      for (const tone of CUES[name].tones) expect(tone.gain, name).toBeLessThanOrEqual(12);
      expect(CUES[name].duck, name).toBeUndefined();
    }
  });
});

describe('sound families', () => {
  it('give every ability of every unit and monster a family, and every family’s files a gain', () => {
    const abilities = [...Object.values(UNITS), ...Object.values(MONSTERS)].flatMap((def) => (def.ability === undefined ? [] : [def.ability.name]));
    for (const name of abilities) expect(ABILITY_FAMILIES[name], name).toBeDefined();
    for (const name of Object.keys(ABILITY_FAMILIES)) expect(abilities, name).toContain(name);
    for (const files of Object.values(FAMILY_SAMPLES)) for (const sample of Object.values(files)) expect(SAMPLES).toContain(sample);
    for (const sample of SAMPLES) expect(SAMPLE_GAIN[sample]).toBeGreaterThan(0);
  });

  it('know the Large fighters: Treebeard, Sauron and the four big monsters, and no summon', () => {
    const large = [...Object.keys(UNITS), ...Object.keys(MONSTERS), 'orc-grunt'].filter(isLarge).sort();
    expect(large).toEqual(['balrog', 'cave-troll', 'mumak', 'sauron', 'treebeard', 'watcher']);
  });
});

describe('the sounds of a fight', () => {
  it('play an ability’s wind-up, then stop it and play its release on the release tick, and a hit as each lands', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [spawn(0, 'legolas'), cast(0, 'Volley', 1, 13)];
    expect(samples(sounds.hear(events, 1))).toEqual(['bow-windup']);
    expect(sounds.hear(events, 12)).toEqual([]);
    expect(samples(sounds.hear(events, 13))).toEqual(['stop 0', 'bow-release']);
    events.push(damage(0, 'ability', 18));
    expect(samples(sounds.hear(events, 18))).toEqual(['bow-hit']);
    events.push(damage(0, 'ability', 21));
    expect(samples(sounds.hear(events, 21))).toEqual(['bow-hit']);
  });

  it('play each sound once in a frame, however many units an ability reaches', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [cast(0, 'Fire of Orthanc', 1, 16), damage(0, 'ability'), damage(0, 'ability'), heal(true), heal(true)];
    expect(sounds.hear(events, 20)).toEqual([
      { kind: 'sample', sample: 'fire-windup', caster: 0 },
      { kind: 'sample', sample: 'fire-hit' },
      { kind: 'cue', cue: 'heal' },
      { kind: 'stop', caster: 0 },
      { kind: 'sample', sample: 'fire-release' },
    ]);
  });

  it('cut a cast short when its caster dies before the release, and break the dead into shards', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [cast(3, 'Fire of Orthanc', 1, 16)];
    sounds.hear(events, 1);
    events.push({ type: 'death', tick: 8, unit: 3 });
    expect(samples(sounds.hear(events, 8))).toEqual([DEATH, 'stop 3']);
    expect(sounds.hear(events, 16)).toEqual([]);
  });

  it('cut a cast short when a stun interrupts its wind-up', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [cast(2, 'Volley', 1, 13)];
    sounds.hear(events, 1);
    events.push({ type: 'interrupt', tick: 6, unit: 2, source: 7, castTick: 1 });
    expect(samples(sounds.hear(events, 6))).toEqual(['stop 2']);
    expect(sounds.hear(events, 13)).toEqual([]);
  });

  it('play a family without files as silent, and Ward’s shield only as its synthesised sound', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [cast(0, 'Light of the Eldar', 1, 13), cast(1, 'Loyal', 1, 13), shield(true)];
    expect(sounds.hear(events, 13)).toEqual([{ kind: 'cue', cue: 'shield' }]);
  });

  it('sound the basic attacks of Large fighters as they land or are dodged, and no others', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [spawn(0, 'gimli'), spawn(1, 'cave-troll', 'B'), spawn(2, 'treebeard')];
    sounds.hear(events, 0);
    events.push(damage(0, 'attack'), damage(0, 'item'), damage(1, 'trait'));
    expect(sounds.hear(events, 20)).toEqual([]);
    events.push(damage(1, 'attack', 30));
    expect(samples(sounds.hear(events, 30))).toEqual([LARGE_SWING]);
    events.push({ type: 'dodge', tick: 40, unit: 0, source: 2 });
    expect(samples(sounds.hear(events, 40))).toEqual([LARGE_SWING]);
  });

  it('start again with the next fight, and play nothing out of one', () => {
    const sounds = new FightSounds();
    const events: CombatEvent[] = [heal(true), status('reduce', true), status('reduce', true)];
    expect(sounds.hear(events, 5)).toEqual([
      { kind: 'cue', cue: 'heal' },
      { kind: 'cue', cue: 'reduce' },
    ]);
    expect(sounds.hear(events, 6)).toEqual([]);
    expect(sounds.hear(null, 0)).toEqual([]);
    expect(sounds.hear(events, 5)).toHaveLength(2);
  });

  it('play only what a real fight’s abilities, deaths and Large fighters make', () => {
    const { events } = simulateCombat({ seed: 3, stage: 3, teams: fightBoards('random', 'random', 3) });
    // The list grows as the fight is played, as a playback's does.
    const sounds = new FightSounds();
    const so: CombatEvent[] = [];
    const heard: FightSound[] = [];
    let next = 0;
    for (let tick = 0; tick <= events.at(-1)!.tick; tick++) {
      while (next < events.length && events[next]!.tick <= tick) so.push(events[next++]!);
      heard.push(...sounds.hear(so, tick));
    }
    const casts = events.filter((e) => e.type === 'cast');
    const deaths = events.filter((e) => e.type === 'death');
    expect(casts.length).toBeGreaterThan(0);
    expect(samples(heard).filter((s) => s === DEATH).length).toBeGreaterThan(0);
    expect(samples(heard).filter((s) => s === DEATH).length).toBeLessThanOrEqual(deaths.length);
    // Every wind-up that started is stopped, by its release or its caster's death.
    const started = heard.flatMap((s) => (s.kind === 'sample' && s.caster !== undefined ? [s.caster] : []));
    const stopped = new Set(heard.flatMap((s) => (s.kind === 'stop' ? [s.caster] : [])));
    expect(started.length).toBeGreaterThan(0);
    for (const caster of started) expect(stopped.has(caster), `wind-up of ${caster}`).toBe(true);
  });
});
