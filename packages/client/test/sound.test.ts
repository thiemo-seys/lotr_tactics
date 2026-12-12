import { existsSync } from 'node:fs';
import type { Host } from '@lotr-tactics/server';
import type { Action, OwnedUnit, PlayerView, Star } from '@lotr-tactics/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { ServerGame } from './server-game.js';
import { DECLICK, OUTCOME_MUSIC, outcomeMusic, outcomeOrSting, trackEntry, type FileState } from '../src/outcome-music.js';
import { PlayFlow } from '../src/flow.js';
import {
  CUES,
  CROSSFADE,
  BATTLE_MUSIC,
  DEFAULT_SOUND,
  MIX,
  SETTINGS_VERSION,
  SoundWatch,
  TICK_FROM,
  actionCue,
  cue,
  cueLength,
  fadeGain,
  callToArmsFor,
  listen,
  musicFile,
  musicFor,
  note,
  readSettings,
  resumes,
  volumeGain,
  type Cue,
  type Hearing,
} from '../src/sound.js';

const unit = (id: number, star: Star): OwnedUnit => ({ id, unitId: 'sam', star, items: [] });

/** A player with these units on the bench, at this level. */
const player = (level: number, stars: Star[] = []): PlayerView =>
  ({ seat: 0, level, placement: null, bench: stars.map((star, i) => unit(i + 1, star)), board: [] }) as unknown as PlayerView;

const hearing = (changes: Partial<Hearing> = {}): Hearing => ({ step: 'planning', fight: null, me: player(3), secondsLeft: 20, ...changes });

afterEach(() => listen(null));

describe('sounds', () => {
  it('are made from tones that start, rise and die away, without being too loud together', () => {
    for (const [name, sound] of Object.entries(CUES)) {
      expect(sound.tones.length, name).toBeGreaterThan(0);
      for (const tone of sound.tones) {
        expect(tone.hz, name).toBeGreaterThan(20);
        expect(tone.hz, name).toBeLessThan(16000);
        expect(tone.attack, name).toBeGreaterThan(0);
        expect(tone.decay, name).toBeGreaterThan(0);
        expect(tone.gain, name).toBeGreaterThan(0);
        expect(tone.gain, name).toBeLessThanOrEqual(50);
      }
      // Tones that sound at once add up; the limiter catches a little more.
      const startsTogether = (at: number) => sound.tones.filter((t) => (t.at ?? 0) <= at && at < (t.at ?? 0) + t.attack + t.decay);
      for (const tone of sound.tones) {
        const total = startsTogether((tone.at ?? 0) + tone.attack).reduce((sum, t) => sum + t.gain, 0);
        expect(total, name).toBeLessThanOrEqual(100);
      }
      expect(cueLength(sound), name).toBeLessThanOrEqual(3.5);
    }
  });

  it('keep the small ones short, so they never get in the way', () => {
    for (const name of ['click', 'denied', 'tick', 'tickLast', 'coin', 'pickup', 'place'] as const) expect(cueLength(CUES[name]), name).toBeLessThanOrEqual(0.25);
  });

  it('name notes from A4 at 440 Hz', () => {
    expect(note('A4')).toBe(440);
    expect(note('A5')).toBe(880);
    expect(note('C4')).toBeCloseTo(261.63, 1);
    expect(note('F#4')).toBeCloseTo(369.99, 1);
    expect(note('Bb3')).toBeCloseTo(233.08, 1);
    expect(() => note('H2')).toThrow();
  });
});

describe('the music', () => {
  it('is calm out of fights and battle from a fight through its results', () => {
    expect((['menu', 'lobby', 'council', 'planning', 'over'] as const).map(musicFor)).toEqual(['calm', 'calm', 'calm', 'calm', 'calm']);
    expect((['fight', 'results', 'waiting'] as const).map(musicFor)).toEqual(['battle', 'battle', 'battle']);
  });

  it('plays the battle music the settings choose in fights, and the one calm track out of them', () => {
    expect(BATTLE_MUSIC.map((m) => m.id)).toEqual(['clash', 'gallop']);
    expect(musicFile('battle', DEFAULT_SOUND)).toBe('battle-clash');
    expect(musicFile('battle', { ...DEFAULT_SOUND, battle: 'gallop' })).toBe('battle-gallop');
    expect(musicFile('calm', { ...DEFAULT_SOUND, battle: 'gallop' })).toBe('calm');
  });

  it('sounds the call to arms when the calm music gives way to the person’s fight, and only then', () => {
    expect(callToArmsFor('calm', 'fight')).toBe(true);
    // Opening on a fight already playing.
    expect(callToArmsFor(null, 'fight')).toBe(false);
    // A person who is out goes from the end straight to each round's results, with no fight of their own.
    expect(musicFor('results')).toBe('battle');
    expect(callToArmsFor(musicFor('over'), 'results')).toBe(false);
    expect(callToArmsFor('calm', 'waiting')).toBe(false);
    expect(callToArmsFor('battle', 'planning')).toBe(false);
    expect(callToArmsFor(null, 'menu')).toBe(false);
  });

  it('picks the calm music up where it left off, and starts the battle music from the top', () => {
    expect(resumes('calm')).toBe(true);
    expect(resumes('battle-clash')).toBe(false);
    expect(resumes('battle-gallop')).toBe(false);
    expect(resumes('fight-start')).toBe(false);
  });

  it('plays music in place of the Victory and Defeat stings while the music can be heard, and keeps the Draw sting', () => {
    expect(OUTCOME_MUSIC).toEqual({ victory: 'victory', defeat: 'defeat' });
    expect(outcomeMusic('victory', DEFAULT_SOUND)).toBe('victory');
    expect(outcomeMusic('defeat', DEFAULT_SOUND)).toBe('defeat');
    expect(outcomeMusic('draw', DEFAULT_SOUND)).toBeNull();
    expect(outcomeMusic('champion', DEFAULT_SOUND)).toBeNull();
    // With the music off or everything muted, the stings play: the music would go unheard.
    expect(outcomeMusic('victory', { ...DEFAULT_SOUND, music: 0 })).toBeNull();
    expect(outcomeMusic('defeat', { ...DEFAULT_SOUND, muted: true })).toBeNull();
    // With only the effects off, the music still plays: it is music.
    expect(outcomeMusic('victory', { ...DEFAULT_SOUND, effects: 0 })).toBe('victory');
    // Every piece is in public/music, as the build lists it.
    for (const file of Object.values(OUTCOME_MUSIC)) expect(existsSync(new URL(`../public/music/${file}.mp3`, import.meta.url)), file).toBe(true);
    expect(resumes('victory')).toBe(false);
  });

  it('plays the music once its file has loaded, and the sting while it hasn’t', () => {
    const files = (state: FileState) => () => state;
    expect(outcomeOrSting('victory', DEFAULT_SOUND, files('ready'))).toBe('victory');
    expect(outcomeOrSting('defeat', DEFAULT_SOUND, files('ready'))).toBe('defeat');
    for (const state of ['loading', 'missing', null] as const) expect(outcomeOrSting('victory', DEFAULT_SOUND, files(state)), String(state)).toBe('sting');
    // A Draw, and every other sound, plays as its sting whatever is loaded.
    expect(outcomeOrSting('draw', DEFAULT_SOUND, files('ready'))).toBe('sting');
    expect(outcomeOrSting('coin', DEFAULT_SOUND, files('ready'))).toBe('sting');
    // With the Effects at 0 the music still plays, but no sting does.
    const noEffects = { ...DEFAULT_SOUND, effects: 0 };
    expect(outcomeOrSting('victory', noEffects, files('ready'))).toBe('victory');
    expect(outcomeOrSting('victory', noEffects, files('missing'))).toBe('none');
    expect(outcomeOrSting('draw', noEffects, files('ready'))).toBe('none');
    // With the music at 0 the sting plays; muted, nothing does.
    expect(outcomeOrSting('defeat', { ...DEFAULT_SOUND, music: 0 }, files('ready'))).toBe('sting');
    expect(outcomeOrSting('victory', { ...DEFAULT_SOUND, muted: true }, files('ready'))).toBe('none');
  });

  it('brings a track in after the call to arms on its beat, and after a Victory’s or Defeat’s music once it ends', () => {
    // Nothing before it: a crossfade from now.
    expect(trackEntry(10, null, null)).toEqual({ from: 10, length: CROSSFADE });
    // A Victory's or Defeat's music ending later: the track waits for it.
    expect(trackEntry(10, null, 16.5)).toEqual({ from: 16.5, length: CROSSFADE });
    // One already over: from now.
    expect(trackEntry(10, null, 8)).toEqual({ from: 10, length: CROSSFADE });
    // The call to arms still playing: at full volume on the battle music's first beat.
    expect(trackEntry(10, 12, null)).toEqual({ from: 12, length: DECLICK });
    // A call to arms whose entry has passed: a crossfade from now.
    expect(trackEntry(10, 9, null)).toEqual({ from: 10, length: CROSSFADE });
  });

  it('crosses tracks at an even loudness', () => {
    expect(fadeGain(0, 1, 0)).toBe(0);
    expect(fadeGain(0, 1, 1)).toBeCloseTo(1);
    expect(fadeGain(0.6, 0, 0)).toBeCloseTo(0.6);
    expect(fadeGain(0.6, 0, 1)).toBeCloseTo(0);
    for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      // The power of the two tracks together stays that of one at full volume.
      expect(fadeGain(0, 1, t) ** 2 + fadeGain(1, 0, t) ** 2).toBeCloseTo(1);
      expect(fadeGain(0, 1, t)).toBeGreaterThan(fadeGain(0, 1, t - 0.05));
    }
    expect(fadeGain(0, 1, 2)).toBeCloseTo(1);
  });
});

describe('action sounds', () => {
  it('go with each action, or a soft no if the rules refuse it', () => {
    const bench = { bench: 0 };
    const cases: [Action, Cue][] = [
      [{ type: 'buy', slot: 0 }, 'buy'],
      [{ type: 'sell', from: bench }, 'sell'],
      [{ type: 'move', from: bench, to: { col: 2, row: 1 } }, 'place'],
      [{ type: 'reroll' }, 'reroll'],
      [{ type: 'rerollGifts' }, 'reroll'],
      [{ type: 'buyXp' }, 'buyXp'],
      [{ type: 'lock', locked: true }, 'lock'],
      [{ type: 'equip', item: 0, to: bench }, 'equip'],
      [{ type: 'ring', to: bench }, 'equip'],
      [{ type: 'removeItems', from: bench }, 'unequip'],
      [{ type: 'combine', item: 0, with: 1 }, 'forge'],
      [{ type: 'gift', option: 1 }, 'gift'],
      [{ type: 'pick', option: 1 }, 'pick'],
      [{ type: 'destroyRing' }, 'doom'],
    ];
    for (const [action, name] of cases) {
      expect(actionCue(action, true)).toBe(name);
      expect(actionCue(action, false)).toBe('denied');
    }
  });

  it("give Smith's Tongs a sound of their own, not the item sound", () => {
    expect(CUES.unequip.tones).not.toEqual(CUES.equip.tones);
  });

  it('put a unit down quietly when it is dropped back where it was', () => {
    expect(actionCue({ type: 'move', from: { bench: 3 }, to: { bench: 3 } }, false)).toBe('place');
    expect(actionCue({ type: 'move', from: { col: 1, row: 2 }, to: { col: 1, row: 2 } }, false)).toBe('place');
    expect(actionCue({ type: 'move', from: { col: 1, row: 2 }, to: { col: 2, row: 2 } }, false)).toBe('denied');
  });

  it('play as the flow sends an action, or a soft no when it can’t be sent now', () => {
    const heard: Cue[] = [];
    listen((name) => heard.push(name));
    const sent: string[] = [];
    const flow = new PlayFlow({ send: (m) => sent.push(m.type), fight: () => {}, menu: () => {}, joinable: () => {}, mismatch: () => {} });
    // Out of the game nothing is sent, so the action is refused.
    flow.act({ type: 'reroll' });
    flow.show = { kind: 'council' };
    flow.act({ type: 'pick', option: 0 });
    expect(heard).toEqual(['denied', 'pick']);
    expect(sent).toEqual(['act']);
  });

  it('play a soft no in planning for an action the rules refuse, and a sound as Ready is sent', async () => {
    const time = 0;
    const host: Host = { now: () => time, random: () => 0.5, token: () => 'token' };
    const heard: Cue[] = [];
    listen((name) => heard.push(name));
    const sent: string[] = [];
    let connection: ServerGame | null = null;
    const flow = new PlayFlow({
      send: (m) => {
        sent.push(m.type === 'act' ? m.action.type : m.type);
        connection!.send(m);
      },
      fight: () => {},
      menu: () => {},
      joinable: () => {},
      mismatch: () => {},
    });
    connection = new ServerGame(5, { message: (m) => flow.receive(m, time), closed: () => {} }, host);
    await new Promise((done) => setTimeout(done, 0));
    expect(flow.show.kind).toBe('planning');
    heard.length = 0;
    // Selling from an empty bench slot is refused by the rules; it is still sent, and the game refuses it too.
    const refused: Action = { type: 'sell', from: { bench: flow.me().bench.length - 1 } };
    expect(flow.me().bench.at(-1)).toBeNull();
    expect(flow.check(refused).ok).toBe(false);
    flow.act(refused);
    const allowed: Action = { type: 'lock', locked: true };
    expect(flow.check(allowed).ok).toBe(true);
    flow.act(allowed);
    flow.ready();
    expect(heard).toEqual(['denied', 'lock', 'ready']);
    expect(sent).toEqual(['sell', 'lock', 'ready']);
    connection.close();
  });

  it('reach nothing while nothing listens', () => {
    expect(() => cue('click')).not.toThrow();
  });
});

describe('the sounds that follow the game', () => {
  it('play nothing out of a game, nor on its first frame', () => {
    const watch = new SoundWatch();
    expect(watch.hear(hearing({ step: 'menu', me: null, secondsLeft: null }))).toEqual([]);
    expect(watch.hear(hearing())).toEqual([]);
  });

  it('level up, and leave the merges’ bells to their star-ups', () => {
    const watch = new SoundWatch();
    watch.hear(hearing({ me: player(3, [1, 1]) }));
    expect(watch.hear(hearing({ me: player(4, [1, 1]) }))).toEqual(['levelUp']);
    // The bells play as the star-up swaps the model or cracks the shell (starup.ts), not as the view comes.
    expect(watch.hear(hearing({ me: player(4, [2]) }))).toEqual([]);
    watch.hear(hearing({ me: player(4, [2, 2, 2]) }));
    expect(watch.hear(hearing({ me: player(4, [3]) }))).toEqual([]);
  });

  it(`tick in each of the last ${TICK_FROM} seconds of planning or a Council, higher in the last 2`, () => {
    const watch = new SoundWatch();
    const heard: Cue[][] = [];
    for (const s of [8, 7, 6, 5, 5, 4, 3, 2, 2, 1, 0]) heard.push(watch.hear(hearing({ secondsLeft: s })));
    expect(heard.flat()).toEqual(['tick', 'tick', 'tick', 'tickLast', 'tickLast']);
    expect(watch.hear(hearing({ step: 'council', secondsLeft: 4 }))).toEqual(['tick']);
  });

  it('leave the start of the person’s fight to the music, and sound a sting as it ends, once', () => {
    const watch = new SoundWatch();
    const id = {};
    watch.hear(hearing());
    expect(watch.hear(hearing({ step: 'fight', fight: { id, outcome: 'Victory', over: false }, secondsLeft: null }))).toEqual([]);
    expect(watch.hear(hearing({ step: 'fight', fight: { id, outcome: 'Victory', over: false }, secondsLeft: null }))).toEqual([]);
    expect(watch.hear(hearing({ step: 'fight', fight: { id, outcome: 'Victory', over: true }, secondsLeft: null }))).toEqual(['victory']);
    expect(watch.hear(hearing({ step: 'fight', fight: { id, outcome: 'Victory', over: true }, secondsLeft: null }))).toEqual([]);
    expect(watch.hear(hearing({ step: 'results', secondsLeft: null }))).toEqual([]);
  });

  it('play the sting for a fight that the next step cuts short before it ends', () => {
    const watch = new SoundWatch();
    watch.hear(hearing());
    watch.hear(hearing({ step: 'fight', fight: { id: {}, outcome: 'Defeat', over: false } }));
    expect(watch.hear(hearing({ step: 'results' }))).toEqual(['defeat']);
    watch.hear(hearing({ step: 'fight', fight: { id: {}, outcome: 'Draw', over: true } }));
    expect(watch.hear(hearing({ step: 'results' }))).toEqual([]);
  });

  it('play a fanfare for 1st place and a toll for the rest as the game ends', () => {
    const won = new SoundWatch();
    won.hear(hearing());
    expect(won.hear(hearing({ step: 'over', me: { ...player(3), placement: 1 } as PlayerView, secondsLeft: null }))).toEqual(['champion']);
    const lost = new SoundWatch();
    lost.hear(hearing({ step: 'results' }));
    expect(lost.hear(hearing({ step: 'over', me: { ...player(3), placement: 5 } as PlayerView, secondsLeft: null }))).toEqual(['knockedOut']);
    expect(lost.hear(hearing({ step: 'over', me: { ...player(3), placement: 5 } as PlayerView, secondsLeft: null }))).toEqual([]);
  });

  it('play the toll once for a person who is out, though each round’s results take them out of the end and back', () => {
    const watch = new SoundWatch();
    const out = { ...player(3), placement: 6 } as PlayerView;
    watch.hear(hearing({ step: 'results' }));
    expect(watch.hear(hearing({ step: 'over', me: out, secondsLeft: null }))).toEqual(['knockedOut']);
    for (let round = 0; round < 3; round++) {
      expect(watch.hear(hearing({ step: 'results', me: out, secondsLeft: null }))).toEqual([]);
      expect(watch.hear(hearing({ step: 'over', me: out, secondsLeft: null }))).toEqual([]);
    }
    // A new game, after the menu, plays it again.
    watch.hear(hearing({ step: 'menu', me: null, secondsLeft: null }));
    watch.hear(hearing({ step: 'results' }));
    expect(watch.hear(hearing({ step: 'over', me: out, secondsLeft: null }))).toEqual(['knockedOut']);
  });
});

describe('sound settings', () => {
  it('start unmuted, with both volumes at 80 and Clash in fights', () => {
    expect(readSettings(null)).toEqual({ muted: false, music: 80, effects: 80, battle: 'clash' });
    expect(DEFAULT_SOUND).toEqual(readSettings(null));
  });

  it('read back what was saved, and the defaults for anything unreadable or out of range', () => {
    const v = SETTINGS_VERSION;
    expect(readSettings(JSON.stringify({ version: v, muted: true, music: 20, effects: 100, battle: 'gallop' }))).toEqual({ muted: true, music: 20, effects: 100, battle: 'gallop' });
    expect(readSettings(JSON.stringify({ version: v, battle: 'march' }))).toEqual(DEFAULT_SOUND);
    // Settings saved before a choice was there keep the rest and get its default.
    expect(readSettings(JSON.stringify({ version: v, muted: true, music: 20, effects: 100 }))).toEqual({ muted: true, music: 20, effects: 100, battle: 'clash' });
    expect(readSettings('not json')).toEqual(DEFAULT_SOUND);
    expect(readSettings('null')).toEqual(DEFAULT_SOUND);
    expect(readSettings(JSON.stringify({ version: v, muted: 'yes', music: 250, effects: -3 }))).toEqual({ muted: false, music: 100, effects: 0, battle: 'clash' });
    expect(readSettings(JSON.stringify({ version: v, music: 33.4 }))).toEqual({ ...DEFAULT_SOUND, music: 33 });
  });

  it('drop volumes saved before the mix, which meant something else, and keep the rest', () => {
    expect(readSettings(JSON.stringify({ muted: true, music: 50, effects: 70, abilities: 60, battle: 'gallop' }))).toEqual({ ...DEFAULT_SOUND, muted: true, battle: 'gallop' });
  });

  it('keep the music and the interface as loud at the defaults as they were before the mix', () => {
    expect(MIX.music * volumeGain(DEFAULT_SOUND.music)).toBeCloseTo(volumeGain(50), 2);
    expect(MIX.effects * volumeGain(DEFAULT_SOUND.effects)).toBeCloseTo(volumeGain(70), 2);
  });

  it('turn a volume into a gain by its square, and nothing when muted', () => {
    expect([volumeGain(0), volumeGain(50), volumeGain(100), volumeGain(100, true)]).toEqual([0, 0.25, 1, 0]);
  });
});
