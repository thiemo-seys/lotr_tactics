// The ability-sound study's sounds (README.md): every unit, in rounds, with takes built only from the
// tones and noise bands of src/sound.ts. A take has three parts, each timed from its own moment of
// the cast: the wind-up starting, each hit's release, and each hit's impact.

import type { PlacedUnit, UnitId } from '@lotr-tactics/sim';
import { note, type Tone } from '../../src/sound.js';

export interface Take {
  readonly name: string;
  readonly idea: string;
  /** From the cast, through the wind-up. */
  readonly cast: readonly Tone[];
  /**
   * From the release of hit `k`; `travel` is that hit's time to its impact, in seconds, or for a single
   * release with several impacts, such as a charge, the time to the last.
   */
  readonly release?: (k: number, travel: number) => readonly Tone[];
  /** From the impact of hit `k`. */
  readonly impact: (k: number) => readonly Tone[];
}

export interface StudyUnit {
  readonly id: UnitId;
  /** Its ability's colour in the game's effects (src/look.ts). */
  readonly colour: string;
  readonly does: string;
  readonly chips: readonly string[];
  /** The staged fight: the caster first, at full mana, then the rest of each team. */
  readonly teams: { readonly A: readonly PlacedUnit[]; readonly B: readonly PlacedUnit[] };
  /** Models the staging needs that aren't placed in it, such as its summons'. */
  readonly extraModels?: readonly string[];
  /** Units of team A that start at this share of their health, so a heal has something to do. */
  readonly hurt?: { readonly units: readonly UnitId[]; readonly pct: number };
  /** Units of team B that start at this share of their health, so a blow can kill one. */
  readonly weakened?: { readonly units: readonly PlacedUnit['unitId'][]; readonly pct: number };
  readonly takes: readonly Take[];
  /** The take chosen for it, by its index in `takes`, once one has been (README.md, Chosen). */
  readonly chosen?: number;
  /**
   * For a unit whose ability has changed since its take was chosen, what the ability was: its round
   * picks again, with the chosen take first, as the current one (README.md, The seventh round).
   */
  readonly changed?: string;
}

// ---- Helpers, as in src/sound.ts

type Wave = Tone['wave'];

function T(wave: Exclude<Wave, 'noise'>, hz: number, to: number | null, at: number, attack: number, decay: number, gain: number, lowpass?: number): Tone {
  return { wave, hz, ...(to === null ? {} : { to }), at, attack, decay, gain, ...(lowpass === undefined ? {} : { lowpass }) };
}

function N(hz: number, to: number | null, q: number, at: number, attack: number, decay: number, gain: number): Tone {
  return { wave: 'noise', hz, ...(to === null ? {} : { to }), q, at, attack, decay, gain };
}

function bell(name: string, at: number, gain: number, decay: number): Tone[] {
  const hz = note(name);
  return [T('sine', hz, null, at, 0.004, decay, gain), T('sine', hz * 2, null, at, 0.004, decay * 0.6, gain * 0.4), T('sine', hz * 3.01, null, at, 0.004, decay * 0.35, gain * 0.2)];
}

const pluck = (name: string, at: number, gain: number, decay: number): Tone => T('triangle', note(name), null, at, 0.006, decay, gain);
const brass = (name: string, at: number, gain: number, decay: number, lowpass = 1400): Tone => T('sawtooth', note(name), null, at, 0.05, decay, gain, lowpass);
const drum = (at: number, gain: number): Tone[] => [T('sine', 90, 45, at, 0.003, 0.35, gain), N(180, null, 0.7, at, 0.002, 0.12, gain * 0.6)];

/** Short crackles, spread by a seeded generator so a take sounds the same each time. */
function crackle(seed: number, from: number, to: number, count: number, gain: number, hz = 2400): Tone[] {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => N(hz * (0.7 + r() * 0.8), null, 4, from + r() * (to - from), 0.001, 0.015 + r() * 0.03, gain * (0.5 + r() * 0.5)));
}

const at = (unitId: PlacedUnit['unitId'], col: number, row: number): PlacedUnit => ({ unitId, star: 1, col, row, items: [] });

// ---- The units

export const STUDY: readonly StudyUnit[] = [
  {
    id: 'gandalf',
    chosen: 0,
    colour: '#9fd0ff',
    does: 'Strikes the ground: magic damage to every enemy within 2 hexes of his target, who are stunned for 2 s.',
    chips: ['wind-up 0.6 s', 'strike', 'area, stun'],
    teams: { A: [at('gandalf', 3, 1), at('gimli', 3, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3), at('goblin', 3, 2)] },
    takes: [
      {
        name: 'Staff on stone',
        idea: 'A swell of air and hum, then the staff: a deep drop, a crack, and two bells of white light ringing out.',
        cast: [N(300, 2200, 1.5, 0, 0.5, 0.1, 14), T('sine', 55, 82, 0, 0.55, 0.05, 18)],
        impact: () => [T('sine', 95, 32, 0, 0.003, 0.9, 42), N(1400, null, 0.6, 0, 0.002, 0.18, 30), N(300, 120, 0.7, 0, 0.01, 1.1, 18), ...bell('A5', 0.02, 9, 1.4), ...bell('E6', 0.05, 7, 1.2)],
      },
      {
        name: 'Bridge breaks',
        idea: 'All weight: a low brass rise, then a rumble that rolls on under stone cracking apart.',
        cast: [T('sawtooth', 73, 98, 0, 0.5, 0.15, 12, 500), N(150, null, 0.8, 0, 0.5, 0.1, 10)],
        impact: () => [T('sine', 70, 28, 0, 0.005, 1.5, 40), N(120, null, 0.6, 0, 0.02, 1.6, 30), N(700, null, 1, 0, 0.001, 0.25, 24), ...[0, 0.06, 0.15, 0.29, 0.47].map((t, i) => N(2600, null, 2, t, 0.001, 0.05, 22 - i * 3))],
      },
      {
        name: 'White flare',
        idea: 'Magic before muscle: a glassy fifth sweeps up, and a bright D major chord bursts with a rush of air.',
        cast: [T('sine', 392, 1568, 0, 0.5, 0.1, 10), T('sine', 588, 2352, 0, 0.5, 0.1, 6), N(6000, null, 2, 0, 0.55, 0.05, 6)],
        impact: () => [...bell('D5', 0, 10, 1.4), ...bell('A5', 0.01, 9, 1.4), ...bell('D6', 0.02, 8, 1.3), ...bell('F#6', 0.03, 6, 1.2), N(8000, 3000, 1, 0, 0.005, 0.6, 14), T('sine', 120, 50, 0, 0.003, 0.3, 26)],
      },
      {
        name: 'Thunderclap',
        idea: 'A held breath, then one broadband clap and thunder that rolls down in pitch for a second and a half.',
        cast: [N(500, 3200, 1.2, 0.1, 0.45, 0.05, 12)],
        impact: () => [N(1800, null, 0.3, 0, 0.001, 0.09, 46), N(500, 140, 0.5, 0.03, 0.05, 1.6, 26), T('sine', 62, 30, 0, 0.003, 0.8, 36), N(3500, null, 1, 0.2, 0.1, 0.5, 6)],
      },
      {
        name: 'Choir of power',
        idea: 'Two low voices gather; on the strike a brass chord and drum hold for as long as the stun does.',
        cast: [T('sawtooth', note('D3'), null, 0, 0.5, 0.1, 8, 700), T('sawtooth', note('A3'), null, 0, 0.5, 0.1, 6, 800)],
        impact: () => [brass('D3', 0, 10, 1.9, 1600), brass('A3', 0, 8, 1.9, 1600), brass('D4', 0, 7, 1.8, 1600), brass('F#4', 0, 6, 1.7, 1600), ...drum(0, 34)],
      },
    ],
  },
  {
    id: 'legolas',
    chosen: 0,
    colour: '#e8f0ff',
    does: 'Five arrows at his target, loosed 0.1 s apart, each its own projectile that can crit.',
    chips: ['5 hits', 'wind-up 0.4 s', 'projectile', '12 hexes/s'],
    teams: { A: [at('legolas', 3, 0), at('gimli', 3, 3)], B: [at('goblin', 3, 2), at('goblin', 2, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Bowstring rhythm',
        idea: 'The bow creaks as he draws, then five twangs, each answered by a thunk as it lands.',
        cast: [T('sawtooth', 80, 150, 0, 0.3, 0.08, 7, 500), N(2500, null, 4, 0, 0.3, 0.05, 4)],
        release: () => [T('triangle', 260, 200, 0, 0.002, 0.09, 14), N(3200, null, 3, 0, 0.001, 0.04, 10)],
        impact: () => [T('sine', 320, 120, 0, 0.002, 0.07, 18), N(1400, null, 2, 0, 0.001, 0.04, 12)],
      },
      {
        name: 'Whistling arrows',
        idea: 'Each arrow whistles for exactly its flight, sliding down as it goes, so distance can be heard.',
        cast: [N(1500, 900, 1, 0, 0.2, 0.2, 6)],
        release: (_k, t) => [T('sine', 2600, 1900, 0, 0.01, Math.max(t, 0.06), 5), N(5000, null, 3, 0, 0.005, Math.max(t, 0.06), 5)],
        impact: () => [N(900, null, 3, 0, 0.001, 0.05, 14), T('sine', 260, 140, 0, 0.002, 0.05, 12)],
      },
      {
        name: 'Elven chime',
        idea: 'Each loosing plucks the next note of a rising pentatonic run, E to E: an elf, not a soldier.',
        cast: [T('sine', note('E6'), null, 0, 0.3, 0.1, 3), N(7000, null, 1, 0, 0.3, 0.1, 4)],
        release: (k) => {
          const n = ['E5', 'F#5', 'A5', 'B5', 'E6'][k] ?? 'E6';
          return [pluck(n, 0, 11, 0.35), T('sine', note(n) * 2, null, 0, 0.004, 0.15, 3)];
        },
        impact: () => [N(2500, null, 3, 0, 0.001, 0.03, 8)],
      },
      {
        name: 'Air cuts',
        idea: 'No pitch at all: a click as he nocks, five short whooshes and five dry knocks. Easy to hear often.',
        cast: [N(3000, null, 4, 0.25, 0.002, 0.03, 8)],
        release: () => [N(6500, 2500, 1.8, 0, 0.005, 0.1, 12)],
        impact: () => [N(800, null, 5, 0, 0.001, 0.06, 18), T('sine', 520, 240, 0, 0.001, 0.05, 10)],
      },
      {
        name: 'Rising flurry',
        idea: 'Each twang a whole step higher and a little louder, and the fifth arrow lands with a heavier blow.',
        cast: [N(3000, null, 4, 0.1, 0.002, 0.03, 8), T('sawtooth', 90, 130, 0.1, 0.25, 0.05, 6, 500)],
        release: (k) => {
          const hz = 196 * 2 ** ((2 * k) / 12);
          return [T('triangle', hz, hz * 0.85, 0, 0.002, 0.1, 10 + 2 * k), N(3200, null, 3, 0, 0.001, 0.04, 8 + k)];
        },
        impact: (k) =>
          k < 4 ? [T('sine', 320, 130, 0, 0.002, 0.07, 13), N(1400, null, 2, 0, 0.001, 0.04, 10)] : [T('sine', 200, 60, 0, 0.002, 0.2, 26), N(1200, null, 1, 0, 0.001, 0.12, 18)],
      },
    ],
  },
  {
    id: 'elrond',
    chosen: 1,
    colour: '#9cf0b0',
    does: 'Heals the two allies with the lowest share of their health, and raises their magic resist by 30 for 4 s.',
    chips: ['wind-up 0.5 s', 'heal 2 allies', 'buff'],
    teams: { A: [at('elrond', 3, 0), at('gimli', 2, 3), at('boromir', 4, 3)], B: [at('goblin', 2, 3), at('goblin', 4, 3)] },
    hurt: { units: ['gimli', 'boromir'], pct: 45 },
    takes: [
      {
        name: 'Harp blessing',
        idea: 'A harp runs up an A major chord through the wind-up and the healing rings out as bells and air.',
        cast: ['A4', 'C#5', 'E5', 'A5', 'C#6'].map((n, i) => pluck(n, i * 0.08, 10, 0.7)),
        impact: () => [...bell('A5', 0, 8, 1.2), ...bell('E6', 0.1, 6, 1), N(7000, null, 1, 0, 0.2, 0.8, 5)],
      },
      {
        name: 'Rivendell waters',
        idea: 'Running water: a rising stream with bubbles in it, settling into a still, warm chord.',
        cast: [
          N(700, 1800, 1.5, 0, 0.25, 0.5, 10),
          ...[0.05, 0.13, 0.19, 0.28, 0.36, 0.42].map((t, i) => {
            const hz = [760, 1180, 940, 1420, 820, 1260][i] ?? 900;
            return T('sine', hz, hz * 1.4, t, 0.004, 0.04, 6);
          }),
        ],
        impact: () => [T('triangle', note('A3'), null, 0, 0.15, 1.2, 9), T('triangle', note('E4'), null, 0, 0.15, 1.2, 8), T('triangle', note('C#5'), null, 0, 0.15, 1.2, 7), N(2000, null, 2, 0, 0.1, 0.6, 5)],
      },
      {
        name: 'Choral swell',
        idea: 'A soft "ah" of four voices that gathers over the wind-up and blooms as the heal lands.',
        cast: [...['D4', 'F#4', 'A4'].map((n) => T('triangle', note(n), null, 0, 0.45, 0.1, 7)), T('sine', note('D5'), null, 0, 0.45, 0.1, 4)],
        impact: () => [...['D4', 'F#4', 'A4', 'D5'].map((n, i) => T('triangle', note(n), null, 0, 0.02, 1.3, [9, 8, 8, 6][i] ?? 6)), ...bell('D6', 0, 5, 1)],
      },
      {
        name: 'Kingsfoil chime',
        idea: 'A low hum, then one bell for each ally healed, so the sound says how many it reached.',
        cast: [T('sine', 220, null, 0, 0.45, 0.3, 8), T('sine', 330, null, 0, 0.45, 0.3, 5)],
        impact: () => [...bell('E6', 0, 9, 1), ...bell('B6', 0.14, 8, 1.1), N(9000, null, 1, 0, 0.05, 0.4, 4)],
      },
      {
        name: 'Woven ward',
        idea: 'The magic-resist ward: notes trill faster and louder as it is woven, then a steady hum holds.',
        cast: Array.from({ length: 9 }, (_, i) => T('sine', note(['A5', 'C#6', 'E6'][i % 3] ?? 'A5'), null, i * 0.05, 0.004, 0.06, 3 + i * 0.6)),
        impact: () => [T('sine', 220, null, 0, 0.05, 1.2, 12), T('sine', 440, null, 0, 0.05, 1, 6), T('sine', 660, null, 0, 0.05, 0.8, 3), ...bell('E6', 0, 6, 0.9)],
      },
    ],
  },
  {
    id: 'frodo',
    chosen: 0,
    colour: '#d8e4ff',
    does: 'Turns untargetable for 2 s, then strikes his target for 150% of his attack damage, 1.5 times that against Orcs. The strike is a delayed step, 2 s after the release.',
    chips: ['wind-up 0.4 s', 'untargetable 2 s', 'delayed strike', 'more vs Orcs'],
    teams: { A: [at('frodo', 3, 3), at('sam', 2, 3)], B: [at('goblin', 3, 3), at('goblin', 2, 3)] },
    takes: [
      {
        name: 'Ring slips on',
        idea: 'A tiny metallic ting, then the wraith-world: two beating low drones and wind, cut by a quick stab.',
        cast: [T('sine', 3520, null, 0.2, 0.002, 0.25, 7), T('sine', 5280, null, 0.2, 0.002, 0.15, 4)],
        release: () => [T('sine', 110, 55, 0, 0.3, 1.7, 16), T('sawtooth', 55, null, 0, 0.4, 1.6, 7, 300), T('sawtooth', 56.5, null, 0, 0.4, 1.6, 7, 300), N(400, 250, 3, 0, 0.5, 1.4, 10)],
        impact: () => [N(4000, null, 1.5, 0, 0.002, 0.07, 16), T('sine', 700, 220, 0, 0.002, 0.09, 18), N(1200, null, 1, 0, 0.001, 0.06, 14)],
      },
      {
        name: 'Vanish puff',
        idea: 'Light and hobbit-sized: a puff and a falling note out, a whoosh and a rising note back in.',
        cast: [N(2000, null, 2, 0.15, 0.2, 0.05, 5)],
        release: () => [N(1400, 300, 0.8, 0, 0.01, 0.3, 18), T('triangle', 784, 392, 0, 0.005, 0.25, 10)],
        impact: () => [N(400, 3000, 1, 0, 0.005, 0.08, 12), T('triangle', 392, 784, 0, 0.003, 0.1, 9), T('sine', 2637, null, 0, 0.001, 0.08, 6), T('sine', 300, 120, 0, 0.002, 0.06, 14)],
      },
      {
        name: 'The unseen world',
        idea: 'A thin high whine, like pressure in the ears, over a dark drone; the stab cuts it off.',
        cast: [T('sine', 1800, null, 0, 0.38, 0.05, 3)],
        release: () => [T('sine', 1900, 1700, 0, 0.4, 1.6, 6), T('sine', 2850, 2600, 0, 0.6, 1.4, 3), T('sawtooth', 49, null, 0, 0.5, 1.5, 8, 250), N(250, null, 2, 0, 0.5, 1.4, 8)],
        impact: () => [N(2000, null, 0.5, 0, 0.001, 0.08, 24), T('sine', 400, 100, 0, 0.002, 0.12, 22)],
      },
      {
        name: 'Heartbeat',
        idea: 'A gasp, three heartbeats while he is hidden, and Sting rings as he strikes.',
        cast: [N(600, 2200, 1, 0, 0.35, 0.05, 8)],
        release: () => [0.25, 0.4, 0.95, 1.1, 1.6, 1.75].map((t, i) => T('sine', 75, 50, t, 0.003, 0.12, i % 2 === 1 ? 12 : 18)),
        impact: () => [T('sine', 2637, null, 0, 0.002, 0.35, 8), T('sine', 3951, null, 0, 0.002, 0.2, 5), N(6000, null, 2, 0, 0.001, 0.05, 14), T('sine', 250, 100, 0, 0.002, 0.08, 16)],
      },
      {
        name: "Sting's glint",
        idea: 'Minimal and clear: a shimmer falls away as he fades, and the blade shines with a bright shing.',
        cast: [N(5000, null, 3, 0.3, 0.002, 0.03, 5)],
        release: () => [T('sine', 2000, 600, 0, 0.01, 0.35, 7), N(3000, 800, 1.5, 0, 0.01, 0.3, 6)],
        impact: () => [N(7000, null, 2, 0, 0.001, 0.12, 16), ...bell('G7', 0, 6, 0.4), T('sine', 280, 110, 0, 0.002, 0.07, 16)],
      },
    ],
  },
  {
    id: 'saruman',
    chosen: 0,
    colour: '#ff7a2a',
    does: 'Lobs fire at the farthest enemy: true damage to it and every enemy next to it. A lob always lands 0.75 s after it leaves.',
    chips: ['wind-up 0.5 s', 'lob 0.75 s', 'area', 'true damage'],
    teams: { A: [at('saruman', 3, 0), at('gimli', 3, 3)], B: [at('goblin', 3, 3), at('goblin', 2, 0), at('goblin', 3, 0), at('goblin', 4, 0), at('goblin', 3, 1)] },
    takes: [
      {
        name: 'Fireball arc',
        idea: 'Fire crackles up in his hand, launches with a whoosh, roars lower as it falls, and bursts into embers.',
        cast: [N(300, 1500, 1, 0, 0.45, 0.05, 14), ...crackle(7, 0.05, 0.45, 6, 7)],
        release: (_k, t) => [N(600, 1600, 0.8, 0, 0.01, 0.2, 18), N(1200, 450, 1.2, 0, 0.05, Math.max(t - 0.05, 0.05), 12)],
        impact: () => [T('sine', 85, 30, 0, 0.003, 1, 40), N(700, 200, 0.5, 0, 0.002, 0.9, 30), ...crackle(11, 0.1, 0.9, 8, 6)],
      },
      {
        name: 'Blasting-fire',
        idea: 'The powder of Orthanc: a fuse hisses all through the flight, then a crack, a long boom and falling rubble.',
        cast: [N(5000, null, 6, 0.1, 0.1, 0.3, 6)],
        release: (_k, t) => [N(5500, null, 6, 0, 0.01, Math.max(t, 0.05), 7), T('sine', 160, 90, 0, 0.003, 0.1, 14)],
        impact: () => [N(1500, null, 0.3, 0, 0.001, 0.08, 44), T('sine', 60, 25, 0, 0.003, 1.4, 44), N(180, null, 0.6, 0, 0.02, 1.4, 30), ...[0.2, 0.33, 0.41, 0.55, 0.7].map((t, i) => N(3000, null, 3, t, 0.001, 0.04, 10 - i))],
      },
      {
        name: 'Dark incantation',
        idea: 'Two voices a half step apart chant, a tritone stings the throw, and a falling whistle ends in a dissonant boom.',
        cast: [T('sawtooth', note('A2'), null, 0, 0.3, 0.25, 9, 500), T('sawtooth', note('Bb2'), null, 0, 0.3, 0.25, 9, 500)],
        release: (_k, t) => [brass('E3', 0, 9, 0.4, 1200), brass('Bb3', 0, 9, 0.4, 1200), T('sine', 1500, 300, 0, 0.02, Math.max(t, 0.05), 7)],
        impact: () => [T('sine', 90, 35, 0, 0.003, 0.7, 36), N(500, null, 0.6, 0, 0.002, 0.5, 22), ...bell('A4', 0, 7, 1), ...bell('Eb5', 0, 6, 0.9)],
      },
      {
        name: 'Comet',
        idea: 'A sizzle grows, a bright hiss throws it, it falls with a sinking whoosh and the embers hiss on after it lands.',
        cast: [N(3000, 6000, 2, 0, 0.4, 0.1, 7)],
        release: (_k, t) => [N(4500, null, 1.5, 0, 0.005, 0.12, 14), T('sine', 900, 200, 0, 0.02, Math.max(t, 0.05), 10), N(2500, 600, 1.2, 0, 0.05, Math.max(t, 0.05), 10)],
        impact: () => [T('sine', 110, 40, 0, 0.003, 0.45, 30), N(900, null, 0.7, 0, 0.002, 0.3, 24), N(6000, null, 1, 0, 0.05, 1.2, 8), ...crackle(23, 0.1, 1.1, 10, 5)],
      },
      {
        name: 'Fwoomp',
        idea: 'Short and punchy: one soft fwoomp as it leaves, a silent flight, and a tight crack and thump with a little sizzle.',
        cast: [N(250, null, 1, 0, 0.4, 0.08, 6)],
        release: () => [N(400, null, 1, 0, 0.04, 0.2, 20), T('sine', 140, 280, 0, 0.02, 0.15, 14)],
        impact: () => [N(2500, null, 0.8, 0, 0.001, 0.05, 26), T('sine', 120, 45, 0, 0.003, 0.25, 32), N(4000, null, 1, 0, 0.02, 0.3, 7)],
      },
    ],
  },

  // ---- The second round

  {
    id: 'boromir',
    chosen: 4,
    colour: '#ffc94d',
    does: 'Sounds the horn: armor and magic resist up by 25 for 5 s for allies within 2 hexes, and a shield for himself.',
    chips: ['wind-up 0.4 s', 'buff allies', 'shield'],
    teams: { A: [at('boromir', 3, 3), at('gimli', 2, 3), at('sam', 4, 3), at('legolas', 3, 1)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Great horn',
        idea: 'A deep breath, then the horn: a long call that bends up into its note, its fifth above, and a drum.',
        cast: [N(400, 900, 1, 0, 0.35, 0.08, 10)],
        impact: () => [T('sawtooth', 130, 147, 0, 0.08, 1.4, 16, 1100), brass('A3', 0.05, 8, 1.2, 1200), T('sawtooth', 147, null, 0.45, 0.06, 0.9, 6, 700), ...drum(0, 28)],
      },
      {
        name: 'Echo off the stone',
        idea: 'One horn note, then its echoes coming back three times, each softer and duller, as off the walls of Amon Hen.',
        cast: [N(500, 1000, 1.2, 0, 0.35, 0.06, 8)],
        impact: () => [brass('A2', 0, 16, 0.7, 1300), brass('E3', 0, 8, 0.6, 1300), ...[0.32, 0.64, 0.96].map((t, i) => brass('A2', t, 10 - i * 3, 0.55, 900 - i * 200))],
      },
      {
        name: 'Call and shield',
        idea: 'A two-note call, low then a fifth up, and a ringing clang of metal as his shield comes up.',
        cast: [N(450, 950, 1, 0, 0.35, 0.06, 8)],
        impact: () => [brass('D3', 0, 14, 0.35, 1200), brass('A3', 0.28, 14, 0.9, 1300), T('sine', 1210, null, 0.3, 0.002, 0.6, 9), T('sine', 1870, null, 0.3, 0.002, 0.4, 6), T('sine', 2630, null, 0.3, 0.002, 0.25, 4), N(3000, null, 1, 0.3, 0.001, 0.04, 14)],
      },
      {
        name: 'Shield wall',
        idea: 'Less horn, more armour: a short blast, then a clank of plate for each ally braced, over a low thud.',
        cast: [N(350, 800, 1, 0, 0.3, 0.08, 7)],
        impact: () => [brass('D3', 0, 12, 0.3, 1000), T('sine', 110, 50, 0, 0.003, 0.3, 30), ...[0.12, 0.22, 0.34].flatMap((t, i) => [N(2400 + i * 300, null, 3, t, 0.001, 0.06, 16), T('sine', 900 + i * 150, null, t, 0.002, 0.15, 6)])],
      },
      {
        name: 'Cloven horn',
        idea: 'A raw, buzzing horn with a crack in it, two pitches beating against each other, and the breath behind it.',
        cast: [N(600, 1300, 2, 0, 0.35, 0.06, 9)],
        impact: () => [T('square', 147, null, 0, 0.06, 1.1, 10, 900), T('square', 150, null, 0, 0.06, 1.1, 9, 900), T('sawtooth', 74, null, 0, 0.08, 1, 8, 500), N(900, 500, 2, 0, 0.05, 0.9, 8)],
      },
    ],
  },
  {
    id: 'theoden',
    chosen: 2,
    colour: '#ffd34d',
    does: 'Charges through the 3 hexes in a line through his target, striking and stunning for 1 s each enemy he reaches.',
    chips: ['wind-up 0.35 s', 'charge', 'stun'],
    teams: { A: [at('theoden', 3, 3), at('gimli', 1, 3), at('legolas', 5, 0)], B: [at('goblin', 3, 2), at('goblin', 2, 2), at('goblin', 3, 1)] },
    takes: [
      {
        name: 'Gallop',
        idea: 'A short horn blast, then hoofbeats for the whole charge, and a crash as each enemy is ridden down.',
        cast: [N(500, 1100, 1, 0, 0.3, 0.05, 8)],
        release: (_k, t) => [brass('G3', 0, 12, 0.35, 1400), ...Array.from({ length: Math.max(2, Math.round(t / 0.11)) }, (_, i) => T('sine', 120, 60, i * 0.11 + (i % 2) * 0.03, 0.002, 0.07, 18))],
        impact: () => [N(1200, null, 0.6, 0, 0.001, 0.12, 30), T('sine', 150, 60, 0, 0.002, 0.2, 30)],
      },
      {
        name: 'War cry',
        idea: 'The shout itself, a rough chord of voices rising, then heavy thuds as the charge hits home.',
        cast: [T('sawtooth', note('A2'), note('C3'), 0, 0.2, 0.25, 9, 1000), T('sawtooth', note('E3'), note('G3'), 0, 0.2, 0.25, 7, 1100)],
        release: (_k, t) => [N(600, 1200, 1, 0, 0.05, Math.max(t, 0.1), 8)],
        impact: () => [T('sine', 110, 45, 0, 0.002, 0.25, 34), N(700, null, 0.8, 0, 0.001, 0.08, 22)],
      },
      {
        name: 'Horns of the Mark',
        idea: 'Two horns blare as he sets off and hold through the charge; each blow crashes, with a small ring for the stun.',
        cast: [N(450, 1000, 1, 0, 0.3, 0.05, 7)],
        release: (_k, t) => [brass('E3', 0, 12, Math.max(t, 0.3) + 0.2, 1500), brass('B3', 0, 9, Math.max(t, 0.3) + 0.2, 1500)],
        impact: () => [N(1300, null, 0.6, 0, 0.001, 0.1, 26), T('sine', 140, 55, 0, 0.002, 0.2, 26), ...bell('E6', 0.04, 4, 0.5)],
      },
      {
        name: 'Thunder of hooves',
        idea: 'A low rumble that swells as the riders gather speed, broken by a crash at each enemy.',
        cast: [N(160, null, 0.8, 0, 0.3, 0.1, 12)],
        release: (_k, t) => [N(150, 220, 0.6, 0, Math.max(t, 0.1) * 0.8, 0.4, 28), T('sine', 55, null, 0, Math.max(t, 0.1) * 0.8, 0.4, 18)],
        impact: () => [N(1000, null, 0.5, 0, 0.001, 0.14, 30), T('sine', 130, 50, 0, 0.002, 0.22, 28)],
      },
      {
        name: 'Spear and crash',
        idea: 'Plain and quick: a rush of air for the charge, and a crunch with a clink of metal for each blow.',
        cast: [N(3000, null, 4, 0.2, 0.002, 0.03, 6)],
        release: (_k, t) => [N(800, 2500, 1, 0, 0.03, Math.max(t, 0.1), 12)],
        impact: () => [N(900, null, 1, 0, 0.001, 0.07, 26), T('sine', 180, 60, 0, 0.002, 0.12, 26), T('sine', 2400, null, 0, 0.001, 0.08, 6)],
      },
    ],
  },
  {
    id: 'gothmog',
    chosen: 0,
    colour: '#e06a2a',
    does: 'Summons two Orc grunts beside him, then raises the attack damage of the Orcs within 2 hexes by 25% for 5 s.',
    chips: ['wind-up 0.4 s', 'summon 2', 'buff Orcs'],
    teams: { A: [at('gothmog', 3, 2), at('ugluk', 3, 3), at('gorbag', 2, 1)], B: [at('beregond', 3, 3), at('gimli', 2, 3), at('legolas', 4, 1)] },
    extraModels: ['orc-grunt'],
    takes: [
      {
        name: 'War drums',
        idea: 'Two drum beats through the wind-up, three heavy ones as the Orcs appear, and a growling rise for the buff.',
        cast: [...drum(0, 22), ...drum(0.2, 24)],
        impact: () => [...drum(0, 34), ...drum(0.14, 30), ...drum(0.28, 34), T('sawtooth', 55, 82, 0.05, 0.3, 0.6, 9, 300)],
      },
      {
        name: 'Orc horn',
        idea: 'A low horn a half step out of tune with itself, and two thumps of the ground as the grunts come up.',
        cast: [brass('Bb2', 0, 9, 0.45, 700), brass('B2', 0, 8, 0.45, 700)],
        impact: () => [N(300, null, 0.8, 0, 0.002, 0.2, 26), T('sine', 100, 40, 0, 0.002, 0.25, 30), N(300, null, 0.8, 0.12, 0.002, 0.2, 24), T('sine', 95, 40, 0.12, 0.002, 0.25, 28)],
      },
      {
        name: 'Whip crack',
        idea: 'A swish and a whip crack to drive them on, then a gruff "hrah!" from the ranks and a drum.',
        cast: [N(800, 4000, 1, 0.1, 0.18, 0.02, 10), N(3000, null, 0.5, 0.3, 0.001, 0.03, 30)],
        impact: () => [N(500, 380, 2, 0, 0.02, 0.18, 22), N(900, 700, 3, 0, 0.02, 0.15, 12), N(500, 380, 2, 0.16, 0.02, 0.16, 18), ...drum(0, 26)],
      },
      {
        name: 'Earth splits',
        idea: 'A rumble rising from below, a crack, two bursts of dirt for the grunts and a dark tritone underneath.',
        cast: [N(120, 260, 0.7, 0, 0.38, 0.05, 18)],
        impact: () => [N(2200, null, 0.5, 0, 0.001, 0.05, 30), N(500, null, 0.8, 0.05, 0.002, 0.25, 22), N(500, null, 0.8, 0.17, 0.002, 0.25, 20), T('sawtooth', note('C2'), null, 0, 0.05, 1, 9, 400), T('sawtooth', note('Gb2'), null, 0, 0.05, 1, 8, 400)],
      },
      {
        name: 'Iron and anger',
        idea: 'A blade scraping on stone through the wind-up, an anvil clang as they come, and a growl.',
        cast: [N(2500, 1200, 6, 0, 0.05, 0.35, 10)],
        impact: () => [T('sine', 520, null, 0, 0.002, 0.7, 12), T('sine', 1340, null, 0, 0.002, 0.45, 8), T('sine', 2210, null, 0, 0.002, 0.3, 5), ...drum(0, 26), T('sawtooth', 60, 75, 0.05, 0.2, 0.5, 8, 300)],
      },
    ],
  },
  {
    id: 'galadriel',
    chosen: 0,
    colour: '#e8f4ff',
    does: 'Shields every ally for 50, and deals magic damage to every enemy within 3 hexes.',
    chips: ['wind-up 0.6 s', 'shield all', 'area'],
    teams: { A: [at('galadriel', 3, 1), at('gimli', 2, 3), at('boromir', 4, 3), at('legolas', 5, 0)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3), at('goblin', 3, 1)] },
    takes: [
      {
        name: 'Phial light',
        idea: 'Crystal notes come faster and faster through the wind-up, and burst into a bright E major chord and a flash of air.',
        cast: [...[0, 0.16, 0.28, 0.37, 0.44, 0.5, 0.55].map((t, i) => T('sine', note(['E6', 'B6', 'G#6', 'E7', 'B6', 'E7', 'G#7'][i] ?? 'E6'), null, t, 0.003, 0.2, 4 + i * 0.6)), N(8000, null, 1, 0, 0.55, 0.05, 4)],
        impact: () => [...bell('E5', 0, 9, 1.6), ...bell('B5', 0.01, 8, 1.5), ...bell('E6', 0.02, 7, 1.4), ...bell('G#6', 0.03, 6, 1.3), N(9000, 4000, 1, 0, 0.005, 0.7, 12), T('sine', 82, 41, 0, 0.003, 0.5, 20)],
      },
      {
        name: 'Mirror water',
        idea: 'Drops falling into still water through the wind-up, then a wide calm wash and a ping of glass.',
        cast: [0.05, 0.22, 0.36, 0.48].map((t, i) => T('sine', [1400, 1100, 1250, 950][i] ?? 1000, ([1400, 1100, 1250, 950][i] ?? 1000) * 0.6, t, 0.002, 0.12, 8)),
        impact: () => [T('triangle', note('E4'), null, 0, 0.08, 1.6, 8), T('triangle', note('B4'), null, 0, 0.08, 1.5, 7), T('sine', note('G#5'), null, 0, 0.08, 1.4, 5), T('sine', 3320, null, 0.02, 0.002, 0.8, 6), N(2500, null, 1.5, 0, 0.15, 1, 6)],
      },
      {
        name: 'Terrible and fair',
        idea: 'Beauty with a threat in it: a pure rising tone, then a bright chord over a dark low drone and a clashing shimmer.',
        cast: [T('sine', 660, 1320, 0, 0.5, 0.15, 8), T('sawtooth', note('D2'), null, 0.2, 0.35, 0.1, 6, 300)],
        impact: () => [...bell('D5', 0, 8, 1.4), ...bell('A5', 0.01, 7, 1.3), ...bell('F#6', 0.02, 6, 1.2), T('sawtooth', note('D2'), null, 0, 0.05, 1.5, 10, 350), T('sine', note('G#6'), null, 0.1, 0.1, 1, 3), N(6000, null, 2, 0, 0.1, 0.9, 5)],
      },
      {
        name: 'Choir of Lórien',
        idea: 'High voices gather on an E major chord and open out as the light goes out from her.',
        cast: ['E5', 'G#5', 'B5'].map((n) => T('triangle', note(n), null, 0, 0.55, 0.1, 6)),
        impact: () => [...['E5', 'G#5', 'B5', 'E6'].map((n, i) => T('triangle', note(n), null, 0, 0.03, 1.6, [9, 8, 8, 6][i] ?? 6)), N(7000, null, 1, 0, 0.2, 1, 5)],
      },
      {
        name: 'Starlight pulse',
        idea: 'Short and clear: one pulse outwards, a rush of air and a rising zing, and a spark for each enemy struck.',
        cast: [T('sine', 1500, null, 0.3, 0.25, 0.05, 4)],
        impact: () => [N(2000, 8000, 0.8, 0, 0.005, 0.5, 14), T('sine', 1500, 3000, 0, 0.005, 0.35, 9), ...[0.05, 0.09, 0.14, 0.18].map((t) => T('sine', 4186, null, t, 0.001, 0.1, 5))],
      },
    ],
  },
  {
    id: 'witch-king',
    chosen: 2,
    colour: '#9ae06a',
    does: 'Rides to the enemy with the most health and strikes every enemy beside him: magic damage, and slowed by 30% for 3 s.',
    chips: ['wind-up 0.35 s', 'dash', 'area, slow'],
    teams: { A: [at('witch-king', 3, 2), at('gimli', 3, 3)], B: [at('goblin', 3, 3), at('cave-troll', 3, 1), at('goblin', 2, 1), at('goblin', 4, 1)] },
    takes: [
      {
        name: 'Nazgûl shriek',
        idea: 'A rising shriek through the wind-up, a dark rush as he rides, and a heavy mace blow with a sickly, out-of-tune ring.',
        cast: [T('sawtooth', 1400, 2200, 0, 0.1, 0.3, 7, 3200), N(3000, 4500, 3, 0, 0.1, 0.3, 8)],
        release: (_k, t) => [N(400, 900, 1, 0, 0.05, Math.max(t, 0.1), 10)],
        impact: () => [T('sine', 90, 35, 0, 0.003, 0.4, 36), N(800, null, 0.7, 0, 0.001, 0.1, 22), T('sine', 330, null, 0.02, 0.01, 0.9, 6), T('sine', 349, null, 0.02, 0.01, 0.9, 6)],
      },
      {
        name: 'Morgul cold',
        idea: 'A hiss of cold wind as he rides, and on the blow a glassy cluster of close notes that hangs like frost.',
        cast: [N(6000, 3000, 2, 0, 0.3, 0.1, 6)],
        release: (_k, t) => [N(2500, 1500, 1.5, 0, 0.05, Math.max(t, 0.1), 8)],
        impact: () => [T('sine', 1975, null, 0, 0.003, 1.2, 6), T('sine', 2093, null, 0, 0.003, 1.2, 6), T('sine', 2217, null, 0, 0.003, 1.1, 5), T('sine', 100, 40, 0, 0.003, 0.3, 28), N(1200, null, 0.8, 0, 0.001, 0.06, 16)],
      },
      {
        name: 'Iron mace',
        idea: 'All weight: two hoofbeats as he closes, then a crushing low blow, a clank of iron and a crunch.',
        cast: [N(300, 700, 1, 0.1, 0.2, 0.05, 6)],
        release: (_k, t) => [0, Math.max(t, 0.1) * 0.5].map((at2) => T('sine', 110, 55, at2, 0.002, 0.08, 18)),
        impact: () => [T('sine', 70, 25, 0, 0.003, 0.6, 44), N(600, null, 0.6, 0, 0.001, 0.14, 30), T('sine', 640, null, 0, 0.002, 0.3, 8), T('sine', 1710, null, 0, 0.002, 0.2, 5), N(2500, null, 2, 0.04, 0.001, 0.06, 12)],
      },
      {
        name: 'Black breath',
        idea: 'A long, cold breath in through the wind-up, out on the blow, with a falling tone for the slow it leaves.',
        cast: [N(300, 700, 2, 0, 0.3, 0.1, 12)],
        release: (_k, t) => [N(500, 300, 2, 0, 0.05, Math.max(t, 0.1), 6)],
        impact: () => [N(900, 200, 1, 0, 0.01, 0.8, 18), T('sine', 95, 40, 0, 0.003, 0.35, 32), T('sine', 400, 150, 0.05, 0.01, 0.9, 8)],
      },
      {
        name: 'Fell voice',
        idea: 'A diminished chord of low voices swells as he winds up; the blow lands with it cut short and a shriek trailing off.',
        cast: [T('sawtooth', note('D2'), null, 0, 0.3, 0.1, 7, 600), T('sawtooth', note('F2'), null, 0, 0.3, 0.1, 6, 600), T('sawtooth', note('Ab2'), null, 0, 0.3, 0.1, 6, 600)],
        release: (_k, t) => [N(600, null, 1, 0, 0.05, Math.max(t, 0.1), 6)],
        impact: () => [T('sine', 85, 35, 0, 0.003, 0.4, 34), brass('D3', 0, 8, 0.4, 900), brass('Ab3', 0, 7, 0.4, 900), T('sawtooth', 2000, 1200, 0.08, 0.02, 0.6, 4, 3000)],
      },
    ],
  },
  // ---- The third round

  {
    id: 'pippin',
    chosen: 4,
    colour: '#e8c890',
    does: 'Throws a stone that bounces from enemy to enemy, three in all, up to 3 hexes a hop.',
    chips: ['wind-up 0.4 s', 'projectile', 'bounces'],
    teams: { A: [at('pippin', 3, 1)], B: [at('goblin', 0, 0), at('goblin', 1, 0), at('goblin', 2, 0)] },
    takes: [
      {
        name: 'Skipping stone',
        idea: 'A flick of the wrist, then a knock for each bounce, each higher and lighter, like a stone skipping over water.',
        cast: [N(1200, 2400, 2, 0.25, 0.1, 0.06, 5)],
        release: () => [N(1800, 900, 2, 0, 0.005, 0.12, 8)],
        impact: (k) => [T('sine', 520 * (1 + k * 0.33), null, 0, 0.002, 0.08, 14 - k * 2), N(2500 + k * 600, null, 3, 0, 0.001, 0.03, 10 - k * 2)],
      },
      {
        name: 'Hobbit whistle',
        idea: 'A cheeky two-note whistle as he takes aim, then a hollow wooden thock on each goblin.',
        cast: [T('sine', 1568, null, 0.02, 0.02, 0.12, 6), T('sine', 2093, null, 0.16, 0.02, 0.18, 6)],
        release: () => [N(1500, 700, 1.5, 0, 0.005, 0.1, 6)],
        impact: (k) => [T('triangle', 330 - k * 25, 260 - k * 25, 0, 0.002, 0.07, 18), N(900, null, 4, 0, 0.001, 0.025, 12)],
      },
      {
        name: 'Bonk',
        idea: 'Played for laughs: a springy boing on each head, falling in pitch, the last one wobbling.',
        cast: [T('sine', 600, 900, 0.1, 0.02, 0.25, 3)],
        release: () => [N(2000, 1000, 2, 0, 0.005, 0.08, 6)],
        impact: (k) => [T('sine', 700 - k * 80, 300 - k * 40, 0, 0.002, 0.22 + k * 0.1, 12), T('triangle', 1400 - k * 160, 600, 0, 0.002, 0.1, 5), N(1500, null, 2, 0, 0.001, 0.02, 10)],
      },
      {
        name: 'Helmet clonks',
        idea: 'Each stone rings off an iron helmet: a small dull clank, each pitched a little differently.',
        cast: [N(900, 1800, 1.5, 0.2, 0.15, 0.05, 4)],
        release: () => [N(1600, 800, 2, 0, 0.005, 0.1, 6)],
        impact: (k) => {
          const f = [1, 1.12, 0.94][k % 3]!;
          return [T('sine', 820 * f, null, 0, 0.002, 0.25, 7), T('sine', 2130 * f, null, 0, 0.002, 0.15, 5), T('sine', 3370 * f, null, 0, 0.002, 0.08, 3), N(3000, null, 2, 0, 0.001, 0.02, 12)];
        },
      },
      {
        name: 'Sling whirr',
        idea: 'The sling whirls round faster through the wind-up, snaps as it lets go, and the stone thuds home on each.',
        cast: [0, 0.14, 0.25, 0.33].map((t, i) => N(700 + i * 150, null, 2, t, 0.02, 0.06, 4 + i)),
        release: () => [N(2500, 1200, 3, 0, 0.001, 0.05, 12), N(1200, 600, 1.5, 0.02, 0.005, 0.12, 5)],
        impact: (k) => [T('sine', 160, 90, 0, 0.002, 0.12, 16 - k * 2), N(600, null, 1.5, 0, 0.001, 0.04, 10)],
      },
    ],
  },
  {
    id: 'lurtz',
    chosen: 0,
    colour: '#ff7a3c',
    does: 'Looses an arrow that flies through its target to the edge of the board, striking every enemy on the line.',
    chips: ['wind-up 0.4 s', 'projectile', 'pierces a line'],
    teams: { A: [at('lurtz', 3, 0)], B: [at('goblin', 0, 0), at('goblin', 2, 0), at('goblin', 2, 3)] },
    takes: [
      {
        name: 'Uruk longbow',
        idea: 'The creak of a heavy bow drawn through the wind-up, a deep twang, and a thunk in each enemy.',
        cast: [T('sawtooth', 70, 95, 0, 0.3, 0.1, 6, 500), N(400, 700, 4, 0, 0.3, 0.1, 5)],
        release: () => [T('triangle', 110, 98, 0, 0.002, 0.35, 16), N(1200, null, 2, 0, 0.001, 0.04, 10)],
        impact: () => [T('sine', 150, 70, 0, 0.002, 0.15, 20), N(700, null, 1.5, 0, 0.001, 0.05, 12)],
      },
      {
        name: 'Through and through',
        idea: 'One rush of air for the arrow\'s whole flight, and a punch for each enemy it passes, each a little lower as it slows.',
        cast: [N(500, 800, 2, 0.25, 0.1, 0.05, 4)],
        release: (_k, t) => [N(1800, 1100, 1.2, 0, 0.01, Math.max(t, 0.1) + 0.15, 9)],
        impact: (k) => [T('sine', 190 - k * 25, 80, 0, 0.002, 0.14, 22 - k * 3), N(1000 - k * 150, null, 1.2, 0, 0.001, 0.05, 14)],
      },
      {
        name: 'Iron-tipped',
        idea: 'A barbed iron head: a hard twang, and a bright shink of metal each time it punches through.',
        cast: [N(300, 600, 2, 0.15, 0.2, 0.05, 4)],
        release: () => [T('triangle', 196, 180, 0, 0.002, 0.25, 12), N(2000, null, 3, 0, 0.001, 0.03, 8)],
        impact: (k) => [N(5000, 3500, 4, 0, 0.001, 0.08, 12), T('sine', 2600 + k * 200, null, 0, 0.002, 0.18, 5), T('sine', 140, 70, 0, 0.002, 0.1, 14)],
      },
      {
        name: 'War grunt',
        idea: 'A low growl from the Uruk as he draws, a grunt as he looses, and heavy thuds down the line.',
        cast: [T('sawtooth', 82, 92, 0, 0.15, 0.25, 8, 400), N(300, null, 1, 0, 0.15, 0.25, 5)],
        release: () => [T('sawtooth', 110, 70, 0, 0.01, 0.15, 10, 500), T('triangle', 130, 118, 0, 0.002, 0.25, 10)],
        impact: () => [T('sine', 120, 55, 0, 0.002, 0.2, 24), N(500, null, 1, 0, 0.001, 0.06, 12)],
      },
      {
        name: 'Engine of Isengard',
        idea: 'Like a machine of Orthanc: a ratchet clicking through the wind-up, a hard snap, and a clank on each hit.',
        cast: [0.04, 0.1, 0.16, 0.22, 0.28, 0.34].map((t) => N(3000, null, 5, t, 0.001, 0.015, 10)),
        release: () => [N(1500, null, 2, 0, 0.001, 0.04, 16), T('square', 90, 60, 0, 0.002, 0.12, 6, 600)],
        impact: (k) => [T('sine', 700 + k * 60, null, 0, 0.002, 0.2, 6), T('sine', 1830 + k * 80, null, 0, 0.002, 0.12, 4), T('sine', 130, 60, 0, 0.002, 0.12, 16)],
      },
    ],
  },
  {
    id: 'gollum',
    chosen: 0,
    colour: '#f0c040',
    does: 'Bites and claws his target three times, healing himself by half the damage dealt.',
    chips: ['wind-up 0.4 s', 'three hits', 'heals himself'],
    teams: { A: [at('gollum', 3, 3)], B: [at('ugluk', 3, 3)] },
    hurt: { units: ['gollum'], pct: 45 },
    takes: [
      {
        name: 'Gollum, gollum',
        idea: 'Two wet gulps in his throat through the wind-up, a scratch for each blow, and a swallow as he heals.',
        cast: [0.05, 0.22].map((t) => N(250, 140, 6, t, 0.005, 0.09, 16)),
        impact: (k) => [N(3500, 2000, 2, 0, 0.001, 0.06, 10), T('sine', 160, 90, 0, 0.002, 0.07, 12), ...(k === 2 ? [N(220, 120, 5, 0.12, 0.01, 0.18, 14), T('sine', 300, 180, 0.12, 0.01, 0.16, 6)] : [])],
      },
      {
        name: 'Precious',
        idea: 'Three quick blows, and with each a faint golden glint, a ring\'s chime that grows as he heals.',
        cast: [T('sine', 2637, null, 0.1, 0.2, 0.2, 2), T('sine', 3136, null, 0.1, 0.2, 0.2, 2)],
        impact: (k) => [N(2500, null, 1.5, 0, 0.001, 0.04, 12), T('sine', 140, 80, 0, 0.002, 0.08, 12), ...bell(['E6', 'G#6', 'B6'][k]!, 0.03, 3 + k * 2, 0.5 + k * 0.3)],
      },
      {
        name: 'Bite and gulp',
        idea: 'Wet, snapping bites, and a long gulp falling away after the last.',
        cast: [N(600, 300, 2, 0.15, 0.2, 0.05, 6)],
        impact: (k) => [N(1400 - k * 150, 600, 2.5, 0, 0.001, 0.07, 16), T('sine', 220, 120, 0, 0.002, 0.06, 10), ...(k === 2 ? [T('sine', 260, 110, 0.12, 0.02, 0.3, 9), N(300, 150, 4, 0.12, 0.02, 0.25, 8)] : [])],
      },
      {
        name: 'Hiss',
        idea: 'A long sibilant hiss as he crouches, and three sharp slashes.',
        cast: [N(6500, 5000, 3, 0, 0.15, 0.3, 9)],
        impact: (k) => [N(4500, 1800, 2, 0, 0.001, 0.07, 14), T('sine', 150 + k * 10, 80, 0, 0.002, 0.07, 10)],
      },
      {
        name: 'Scrabbling',
        idea: 'Frantic claws scrabbling on stone through the wind-up, then three slaps, skin on armour.',
        cast: crackle(7, 0, 0.38, 14, 8, 3200),
        impact: () => [N(1100, null, 1, 0, 0.001, 0.05, 18), T('sine', 180, 100, 0, 0.002, 0.06, 12), ...crackle(11, 0.02, 0.09, 3, 6, 3000)],
      },
    ],
  },
  {
    id: 'sauron',
    chosen: 1,
    colour: '#ff5a1e',
    does: 'Sweeps his mace through a cone in front of him: damage, and a 1 s stun on everyone it strikes. A Large unit.',
    chips: ['wind-up 0.5 s', 'cone', 'stun', 'Large'],
    teams: { A: [at('sauron', 3, 2)], B: [at('goblin', 3, 2), at('goblin', 4, 2), at('goblin', 3, 3)] },
    takes: [
      {
        name: 'Mace of the Dark Lord',
        idea: 'A huge, slow whoosh across the cone, a crushing blow with a deep sub thud, and the debris settling.',
        cast: [N(200, 700, 0.8, 0.1, 0.4, 0.05, 14)],
        impact: () => [T('sine', 60, 25, 0, 0.003, 0.9, 50), N(500, null, 0.6, 0, 0.001, 0.2, 34), N(1200, null, 0.8, 0.05, 0.01, 0.5, 10), ...crackle(5, 0.1, 0.7, 10, 6, 1800)],
      },
      {
        name: 'The Eye',
        idea: 'A dark drone of fire rising through the wind-up, and a roar of flame as the mace comes round.',
        cast: [T('sawtooth', 55, 70, 0, 0.45, 0.1, 10, 300), N(400, 900, 1, 0, 0.45, 0.1, 10)],
        impact: () => [N(700, 250, 0.7, 0, 0.005, 1, 28), T('sine', 70, 30, 0, 0.003, 0.7, 40), ...crackle(9, 0.05, 0.8, 12, 7, 2200)],
      },
      {
        name: 'Voice of the Ring',
        idea: 'Whispers circling high in the wind-up, cut off by the blow, and a cold ringing after.',
        cast: [0, 0.12, 0.24, 0.34].map((t, i) => N(3500 + i * 500, 5000 - i * 300, 6, t, 0.05, 0.12, 5)),
        impact: () => [T('sine', 65, 28, 0, 0.003, 0.7, 44), N(600, null, 0.7, 0, 0.001, 0.15, 28), T('sine', 1244, null, 0.05, 0.01, 1.4, 4), T('sine', 1318, null, 0.05, 0.01, 1.4, 4)],
      },
      {
        name: 'Earthshaker',
        idea: 'The blow shakes the ground: a sub-bass boom with a long rumble and stones shaken loose.',
        cast: [T('sine', 40, 55, 0, 0.45, 0.05, 14)],
        impact: () => [T('sine', 55, 22, 0, 0.003, 1.4, 56), N(150, null, 0.6, 0, 0.01, 1.2, 22), N(700, null, 0.7, 0, 0.001, 0.12, 30), ...crackle(3, 0.15, 1.1, 14, 6, 1500)],
      },
      {
        name: 'Barad-dûr',
        idea: 'A dissonant low brass chord rising through the wind-up, and an anvil clang of black iron on the blow.',
        cast: [T('sawtooth', note('C2'), null, 0, 0.4, 0.15, 7, 700), T('sawtooth', note('F#2'), null, 0, 0.4, 0.15, 6, 700), T('sawtooth', note('B2'), null, 0, 0.4, 0.15, 5, 700)],
        impact: () => [T('sine', 60, 25, 0, 0.003, 0.8, 46), N(600, null, 0.6, 0, 0.001, 0.15, 30), T('sine', 520, null, 0, 0.002, 0.9, 8), T('sine', 1390, null, 0, 0.002, 0.6, 5), T('sine', 2310, null, 0, 0.002, 0.3, 3), brass('C2', 0.02, 8, 0.8, 600), brass('F#2', 0.02, 7, 0.8, 600)],
      },
    ],
  },
  // ---- The fourth round

  {
    id: 'haldir',
    chosen: 4,
    colour: '#d4ecb0',
    does: 'Looses three arrows at once, one at each of the three nearest enemies.',
    chips: ['wind-up 0.4 s', 'projectiles', 'three targets'],
    teams: { A: [at('haldir', 3, 0)], B: [at('goblin', 2, 3), at('goblin', 3, 2), at('goblin', 4, 1)] },
    takes: [
      {
        name: 'Galadhrim volley',
        idea: 'Three bowstrings at once, a chord of plucks, a soft whistle of flight, and a thunk for each arrow.',
        cast: [N(700, 1100, 3, 0.15, 0.2, 0.05, 4)],
        release: (_k, t) => [pluck('E3', 0, 10, 0.3), pluck('B3', 0.012, 8, 0.28), pluck('E4', 0.024, 7, 0.25), N(2200, 1600, 3, 0.02, 0.02, Math.max(t, 0.1), 4)],
        impact: (k) => [T('sine', 170 - k * 12, 80, 0, 0.002, 0.1, 16), N(900, null, 2, 0, 0.001, 0.04, 9)],
      },
      {
        name: 'Leaf on the wind',
        idea: 'Airy and light: breathy glides for the arrows in flight, and a soft pluck as each one lands.',
        cast: [N(1500, 2500, 1.5, 0.1, 0.25, 0.05, 4)],
        release: (_k, t) => [0, 0.03, 0.06].map((d, i) => T('sine', 1320 + i * 220, 990 + i * 220, d, 0.03, Math.max(t, 0.15), 3)),
        impact: (k) => [pluck(['A4', 'C#5', 'E5'][k % 3]!, 0, 7, 0.4), N(1200, null, 2, 0, 0.001, 0.03, 7)],
      },
      {
        name: 'Elven horn',
        idea: 'A soft, high horn call through the wind-up, as the Elves came to Helm\'s Deep, then the volley.',
        cast: [T('sawtooth', note('E4'), null, 0, 0.12, 0.35, 5, 1800), T('sawtooth', note('B4'), null, 0.08, 0.12, 0.3, 4, 2000)],
        release: () => [pluck('E3', 0, 9, 0.25), N(2000, 1200, 2, 0, 0.005, 0.15, 5)],
        impact: () => [T('sine', 160, 80, 0, 0.002, 0.1, 15), N(800, null, 2, 0, 0.001, 0.04, 8)],
      },
      {
        name: 'Silver chime',
        idea: 'Each arrow lands with a note of a silver chord, so the three together ring out as one arpeggio.',
        cast: [T('sine', 2637, null, 0.15, 0.2, 0.1, 2)],
        release: () => [pluck('E3', 0, 8, 0.25), N(2500, 1500, 2, 0, 0.005, 0.12, 4)],
        impact: (k) => [...bell(['E5', 'G#5', 'B5'][k % 3]!, 0, 6, 0.9), T('sine', 160, 80, 0, 0.002, 0.08, 10)],
      },
      {
        name: 'Silent marksmen',
        idea: 'Almost all breath: a quiet draw, a tight snap, and three muffled hits.',
        cast: [N(500, 800, 2, 0.1, 0.3, 0.03, 3)],
        release: () => [N(1800, null, 4, 0, 0.001, 0.03, 10), T('triangle', 220, 200, 0, 0.002, 0.08, 5)],
        impact: () => [T('sine', 140, 70, 0, 0.002, 0.08, 12), N(500, null, 1.5, 0, 0.001, 0.04, 7)],
      },
    ],
  },
  {
    id: 'treebeard',
    chosen: 0,
    colour: '#b8a070',
    does: 'Hurls a boulder onto the thickest cluster of enemies: damage, and a 1.5 s stun on everyone it lands on. A Large unit.',
    chips: ['wind-up 0.5 s', 'lob', 'area, stun', 'Large'],
    teams: { A: [at('treebeard', 3, 1), at('gimli', 2, 3), at('beregond', 3, 3), at('sam', 4, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Creaking wood',
        idea: 'A long, slow creak of old wood as he heaves, and a boulder\'s crash into the ground.',
        cast: [T('sawtooth', 60, 85, 0, 0.45, 0.1, 8, 400), ...crackle(4, 0.05, 0.45, 8, 5, 900)],
        release: (_k, t) => [N(250, 150, 1, 0, 0.1, Math.max(t, 0.1), 7)],
        impact: () => [T('sine', 60, 25, 0, 0.003, 0.9, 50), N(500, null, 0.6, 0, 0.001, 0.2, 32), ...crackle(6, 0.05, 0.6, 10, 7, 1600)],
      },
      {
        name: 'Hoom, hom',
        idea: 'A deep, slow "hoom" as he lifts, no hurry in it, and the crash.',
        cast: [T('sawtooth', 73, 65, 0, 0.2, 0.4, 10, 350), T('sine', 146, 130, 0, 0.2, 0.4, 6)],
        release: (_k, t) => [N(300, 200, 1, 0, 0.1, Math.max(t, 0.1), 5)],
        impact: () => [T('sine', 58, 25, 0, 0.003, 0.8, 48), N(500, null, 0.6, 0, 0.001, 0.18, 30), ...crackle(2, 0.05, 0.5, 8, 6, 1400)],
      },
      {
        name: 'Rolling thunder',
        idea: 'The boulder roars through the air like a storm coming on, and lands with a huge crack and a long rumble.',
        cast: [N(200, 400, 0.8, 0.2, 0.3, 0.05, 8)],
        release: (_k, t) => [N(180, 450, 0.8, 0, Math.max(t, 0.1) * 0.8, 0.15, 16)],
        impact: () => [N(1500, 300, 0.5, 0, 0.002, 0.3, 30), T('sine', 55, 22, 0, 0.003, 1.3, 52), N(120, null, 0.6, 0.05, 0.05, 1.2, 20)],
      },
      {
        name: 'Old forest',
        idea: 'Leaves rustle as he moves, a wooden knock as the boulder leaves his hand, and a deep thud.',
        cast: crackle(8, 0, 0.48, 18, 6, 4000),
        release: () => [T('sine', 240, 160, 0, 0.002, 0.15, 14), N(700, null, 3, 0, 0.001, 0.04, 8)],
        impact: () => [T('sine', 62, 28, 0, 0.003, 0.7, 46), N(450, null, 0.6, 0, 0.001, 0.16, 28), ...crackle(12, 0.05, 0.5, 10, 4, 4000)],
      },
      {
        name: 'Mountain stone',
        idea: 'Stone grinding as he wrenches it up, and a crunch on landing with a ringing in the ears for the stun.',
        cast: [N(350, 250, 2, 0, 0.4, 0.1, 10), T('sawtooth', 48, 40, 0, 0.4, 0.1, 6, 300)],
        release: (_k, t) => [N(300, 180, 1, 0, 0.05, Math.max(t, 0.1), 5)],
        impact: () => [T('sine', 60, 25, 0, 0.003, 0.8, 46), N(900, 400, 0.7, 0, 0.001, 0.25, 30), T('sine', 2900, null, 0.1, 0.05, 1.3, 3), T('sine', 2935, null, 0.1, 0.05, 1.3, 3)],
      },
    ],
  },
  {
    id: 'khamul',
    chosen: 1,
    colour: '#8fdcb0',
    does: 'Rides through a line of 3 hexes, striking each enemy on it with magic damage and slowing it by 25% for 3 s.',
    chips: ['wind-up 0.35 s', 'charge', 'slow'],
    teams: { A: [at('khamul', 3, 3)], B: [at('goblin', 3, 2), at('goblin', 2, 2), at('goblin', 3, 1)] },
    takes: [
      {
        name: 'Wraith gallop',
        idea: 'Muffled, ghostly hoofbeats for the ride, and a cold slash on each enemy.',
        cast: [N(400, 900, 1.5, 0.05, 0.25, 0.05, 6)],
        release: (_k, t) => Array.from({ length: Math.max(2, Math.round(Math.max(t, 0.1) / 0.09)) }, (_, i) => T('sine', 95, 55, i * 0.09, 0.002, 0.07, 12, 300)),
        impact: (k) => [N(4000, 1800, 2, 0, 0.001, 0.12, 14), T('sine', 1900 - k * 150, 1300, 0, 0.003, 0.3, 4)],
      },
      {
        name: 'Shadow rush',
        idea: 'A dark wind for the ride, and each blow a hollow swell that hits as it cuts off, like a sound played backwards.',
        cast: [N(300, 600, 1, 0, 0.3, 0.05, 7)],
        release: (_k, t) => [N(500, 300, 0.8, 0, 0.05, Math.max(t, 0.1) + 0.1, 10)],
        impact: () => [N(700, null, 1.2, 0, 0.12, 0.02, 16), T('sine', 80, null, 0, 0.12, 0.03, 18)],
      },
      {
        name: 'Easterling',
        idea: 'Khamûl was a king in the East: a dark gong through the wind-up, and a ring of steel on each blow.',
        cast: [T('sine', 110, 104, 0, 0.01, 0.9, 10), T('sine', 262, 250, 0, 0.01, 0.7, 5), T('sine', 401, 390, 0, 0.01, 0.5, 3)],
        release: (_k, t) => [N(600, null, 1, 0, 0.05, Math.max(t, 0.1), 6)],
        impact: (k) => [T('sine', 1240 + k * 90, null, 0, 0.002, 0.35, 7), T('sine', 3100 + k * 150, null, 0, 0.002, 0.2, 4), T('sine', 120, 60, 0, 0.002, 0.15, 18)],
      },
      {
        name: 'Fading cry',
        idea: 'A Nazgûl cry falling away as he rides, and dull blows under it.',
        cast: [T('sawtooth', 1600, 2000, 0.1, 0.2, 0.1, 5, 3000), N(2800, 3800, 3, 0.1, 0.2, 0.1, 6)],
        release: (_k, t) => [T('sawtooth', 2000, 900, 0, 0.01, Math.max(t, 0.1) + 0.3, 6, 3000), N(3500, 1500, 3, 0, 0.01, Math.max(t, 0.1) + 0.3, 5)],
        impact: () => [T('sine', 100, 50, 0, 0.002, 0.2, 24), N(700, null, 1, 0, 0.001, 0.06, 14)],
      },
      {
        name: 'Cold breath',
        idea: 'A hiss of frost as he passes, and on each enemy a falling glassy note for the slow.',
        cast: [N(5500, 4000, 2, 0.05, 0.25, 0.05, 5)],
        release: (_k, t) => [N(4500, 2500, 1.5, 0, 0.02, Math.max(t, 0.1), 8)],
        impact: (k) => [T('sine', 2200 - k * 200, 1100 - k * 100, 0, 0.003, 0.6, 6), T('sine', 2260 - k * 200, 1130 - k * 100, 0, 0.003, 0.6, 5), T('sine', 120, 60, 0, 0.002, 0.12, 16)],
      },
    ],
  },
  {
    id: 'bilbo',
    chosen: 4,
    colour: '#c8a8ff',
    does: 'Stuns his target for 2 s, then strikes it.',
    chips: ['wind-up 0.4 s', 'strike', 'stun'],
    teams: { A: [at('bilbo', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Riddle game',
        idea: 'A playful, questioning three-note phrase through the wind-up, then a thud and a dizzy wobble for the stun.',
        cast: [pluck('G4', 0.02, 7, 0.2), pluck('C5', 0.14, 7, 0.2), T('triangle', note('D5'), note('F5'), 0.26, 0.01, 0.2, 7)],
        impact: () => [T('sine', 140, 70, 0, 0.002, 0.15, 22), N(1000, null, 1, 0, 0.001, 0.05, 12), ...[0, 1, 2, 3].map((i) => T('sine', i % 2 ? 700 : 900, i % 2 ? 900 : 700, 0.1 + i * 0.12, 0.02, 0.12, 4))],
      },
      {
        name: 'Sting',
        idea: 'The little blade\'s glint as it comes out, a quick stab, and a cold blue ring.',
        cast: [N(7000, 5000, 4, 0.15, 0.15, 0.1, 5), T('sine', 3520, null, 0.2, 0.01, 0.2, 2)],
        impact: () => [N(3500, 2000, 2, 0, 0.001, 0.06, 14), T('sine', 150, 80, 0, 0.002, 0.1, 16), ...bell('B5', 0.02, 5, 1.1)],
      },
      {
        name: 'Puzzled',
        idea: 'His target goes dizzy: a tap, then a slow, wobbling slide of tones going round and round.',
        cast: [T('sine', 600, 800, 0.1, 0.2, 0.1, 3)],
        impact: () => [T('sine', 160, 80, 0, 0.002, 0.1, 18), ...[0, 1, 2, 3, 4, 5].map((i) => T('triangle', i % 2 ? 520 : 600, i % 2 ? 600 : 520, i * 0.15, 0.03, 0.15, 5 - i * 0.6))],
      },
      {
        name: 'Dark cave',
        idea: 'Drips echoing in the dark through the wind-up, then a blow that echoes too.',
        cast: [0.04, 0.2, 0.34].map((t, i) => T('sine', 1400 + i * 300, 2200 + i * 300, t, 0.002, 0.06, 5)),
        impact: () => [T('sine', 140, 70, 0, 0.002, 0.15, 20), N(900, null, 1, 0, 0.001, 0.05, 12), ...[0.18, 0.36].map((t, i) => T('sine', 140, 70, t, 0.002, 0.15, 8 - i * 3))],
      },
      {
        name: 'Clever trick',
        idea: 'A sly pop and a twinkle, as if he has fooled the enemy, then a quick hit.',
        cast: [T('sine', 1200, 300, 0.25, 0.005, 0.08, 6), N(2500, null, 3, 0.25, 0.001, 0.03, 6)],
        impact: () => [T('sine', 150, 75, 0, 0.002, 0.1, 18), N(1200, null, 1.5, 0, 0.001, 0.04, 10), ...[0.06, 0.12, 0.18].map((t, i) => T('sine', [2093, 2637, 3136][i]!, null, t, 0.002, 0.15, 3))],
      },
    ],
  },
  // ---- The fifth round

  {
    id: 'faramir',
    chosen: 3,
    colour: '#ffd56a',
    does: 'Shoots the enemy farthest from him, wherever it stands, for 150% of his attack damage.',
    chips: ['wind-up 0.4 s', 'projectile', 'farthest enemy'],
    teams: { A: [at('faramir', 3, 0), at('gimli', 3, 3)], B: [at('goblin', 3, 3), at('goblin', 2, 2), at('goblin', 5, 0)] },
    takes: [
      {
        name: 'Long shot',
        idea: 'A held breath as he aims, a clean twang, a long whistle across the board, and a distant thunk.',
        cast: [N(600, 400, 2, 0, 0.2, 0.2, 4)],
        release: (_k, t) => [pluck('D3', 0, 11, 0.3), T('sine', 2400, 1900, 0.02, 0.05, Math.max(t, 0.1), 3), N(2600, 2000, 3, 0.02, 0.05, Math.max(t, 0.1), 3)],
        impact: () => [T('sine', 160, 80, 0, 0.002, 0.12, 16), N(800, null, 2, 0, 0.001, 0.04, 9)],
      },
      {
        name: 'Ranger\'s signal',
        idea: 'A soft bird-call, a ranger\'s signal in the woods of Ithilien, then the shot.',
        cast: [0, 0.1].flatMap((t) => [T('sine', 2200, 2900, t + 0.05, 0.01, 0.07, 4), T('sine', 2900, 2400, t + 0.12, 0.01, 0.05, 3)]),
        release: () => [pluck('D3', 0, 10, 0.28), N(2000, 1200, 2, 0, 0.005, 0.12, 5)],
        impact: () => [T('sine', 160, 80, 0, 0.002, 0.12, 15), N(800, null, 2, 0, 0.001, 0.04, 8)],
      },
      {
        name: 'Captain of Gondor',
        idea: 'A short trumpet note of Gondor in the wind-up, and a heavy, weighty shot.',
        cast: [brass('D4', 0.08, 6, 0.35, 1800)],
        release: () => [T('triangle', 147, 135, 0, 0.002, 0.3, 13), N(1500, null, 2, 0, 0.001, 0.04, 8)],
        impact: () => [T('sine', 130, 60, 0, 0.002, 0.2, 22), N(700, null, 1.5, 0, 0.001, 0.06, 12)],
      },
      {
        name: 'Steady aim',
        idea: 'A slow heartbeat under the aim, two low thumps, then the twang and the hit.',
        cast: [T('sine', 60, 45, 0.04, 0.005, 0.12, 14), T('sine', 55, 42, 0.2, 0.005, 0.12, 11)],
        release: () => [pluck('D3', 0, 11, 0.3)],
        impact: () => [T('sine', 150, 75, 0, 0.002, 0.12, 16), N(800, null, 2, 0, 0.001, 0.04, 9)],
      },
      {
        name: 'Fletching hiss',
        idea: 'A thin hiss of feathers rising for the whole flight, cut off by a sharp crack on impact.',
        cast: [N(900, 1200, 3, 0.2, 0.15, 0.05, 3)],
        release: (_k, t) => [N(4000, 7000, 4, 0, Math.max(t, 0.1), 0.02, 7)],
        impact: () => [N(2500, null, 1.5, 0, 0.001, 0.03, 16), T('sine', 180, 90, 0, 0.002, 0.08, 14)],
      },
    ],
  },
  {
    id: 'radagast',
    chosen: 4,
    colour: '#b6d97a',
    does: 'Sends a flock of birds onto his target and the hexes round it: magic damage, and slowed by 25% for 3 s.',
    chips: ['wind-up 0.5 s', 'lob', 'area, slow'],
    teams: { A: [at('radagast', 3, 0), at('gimli', 2, 3), at('beregond', 3, 3), at('sam', 4, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Birds take wing',
        idea: 'Wings beating for the flight, and a burst of chirps as the flock comes down.',
        cast: [N(1200, 1800, 2, 0.1, 0.3, 0.1, 4)],
        release: (_k, t) => Array.from({ length: Math.max(3, Math.round(Math.max(t, 0.1) / 0.06)) }, (_, i) => N(900 + (i % 3) * 200, null, 2, i * 0.06, 0.005, 0.04, 6)),
        impact: () => [0, 0.05, 0.11, 0.16, 0.22].map((d, i) => T('sine', 3000 + i * 250, 4200 + i * 200, d, 0.002, 0.05, 4)),
      },
      {
        name: 'Brown Wizard',
        idea: 'A woody little pipe tune in the wind-up, and a soft, earthy burst of magic as the birds land.',
        cast: [pluck('G5', 0, 5, 0.15), pluck('A5', 0.12, 5, 0.15), pluck('D6', 0.24, 5, 0.3)],
        release: () => [N(1500, 800, 2, 0, 0.01, 0.2, 5)],
        impact: () => [N(600, 1200, 1, 0, 0.005, 0.4, 12), T('triangle', note('D5'), note('G4'), 0, 0.005, 0.5, 5)],
      },
      {
        name: 'Swarm',
        idea: 'A buzzing cloud, two tones beating against each other through the flight, ending in a scatter of pecks.',
        cast: [T('sawtooth', 220, 240, 0.15, 0.3, 0.05, 3, 1500)],
        release: (_k, t) => [T('sawtooth', 240, null, 0, 0.05, Math.max(t, 0.1), 5, 1800), T('sawtooth', 247, null, 0, 0.05, Math.max(t, 0.1), 5, 1800)],
        impact: () => crackle(13, 0, 0.3, 12, 7, 3500),
      },
      {
        name: 'Forest song',
        idea: 'Birdsong trilling through the wind-up, a hush as they fly, and a slow falling tone for the slow.',
        cast: [0, 0.08, 0.16, 0.24, 0.32].map((d, i) => T('sine', i % 2 ? 3400 : 2900, i % 2 ? 2900 : 3400, d, 0.005, 0.06, 4)),
        release: (_k, t) => [N(2000, 1400, 1, 0, 0.1, Math.max(t, 0.1), 4)],
        impact: () => [N(800, null, 1, 0, 0.005, 0.2, 10), T('sine', 700, 300, 0.05, 0.01, 0.9, 6)],
      },
      {
        name: 'Earthy puff',
        idea: 'Muffled and soft, like moss and mushrooms: a puff of spores, a thump, and a sinking tone.',
        cast: [N(400, 700, 1, 0.1, 0.35, 0.05, 5)],
        release: () => [N(500, 300, 1.5, 0, 0.01, 0.15, 6)],
        impact: () => [N(350, 200, 0.8, 0, 0.005, 0.35, 16), T('sine', 120, 60, 0, 0.002, 0.2, 18), T('triangle', 330, 165, 0.05, 0.02, 0.8, 5)],
      },
    ],
  },
  {
    id: 'ringwraith',
    chosen: 3,
    colour: '#9fe6c0',
    does: 'Breathes a bolt of the Black Breath at his target: magic damage, and stunned for 1.5 s.',
    chips: ['wind-up 0.5 s', 'projectile', 'stun'],
    teams: { A: [at('ringwraith', 3, 1), at('gimli', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Shriek and shadow',
        idea: 'A short shriek in the wind-up, a dark whoosh as the bolt flies, and a thud with a ringing for the stun.',
        cast: [T('sawtooth', 1500, 2200, 0.2, 0.15, 0.15, 5, 3000), N(3000, 4000, 3, 0.2, 0.15, 0.15, 5)],
        release: (_k, t) => [N(500, 900, 1, 0, 0.02, Math.max(t, 0.1), 9)],
        impact: () => [T('sine', 100, 50, 0, 0.002, 0.25, 26), N(800, null, 1, 0, 0.001, 0.06, 14), T('sine', 2700, null, 0.05, 0.02, 1.2, 3), T('sine', 2740, null, 0.05, 0.02, 1.2, 3)],
      },
      {
        name: 'Black breath',
        idea: 'A long breath out gusting forward with the bolt, and a cold gasp as it lands.',
        cast: [N(400, 800, 2, 0, 0.45, 0.05, 9)],
        release: (_k, t) => [N(800, 400, 1.5, 0, 0.01, Math.max(t, 0.1) + 0.1, 12)],
        impact: () => [N(1800, 900, 2, 0, 0.002, 0.3, 14), T('sine', 110, 55, 0, 0.002, 0.2, 20)],
      },
      {
        name: 'Morgul bolt',
        idea: 'A sickly, out-of-tune tone that travels with the bolt, and a clash of sour bells as it strikes.',
        cast: [T('sine', 220, 233, 0, 0.45, 0.05, 6), T('sine', 226, 238, 0, 0.45, 0.05, 6)],
        release: (_k, t) => [T('sine', 466, 440, 0, 0.01, Math.max(t, 0.1), 5), T('sine', 480, 452, 0, 0.01, Math.max(t, 0.1), 5)],
        impact: () => [...bell('Bb5', 0, 5, 0.8), ...bell('E6', 0, 4, 0.7), T('sine', 110, 55, 0, 0.002, 0.2, 20)],
      },
      {
        name: 'Dread',
        idea: 'A low pulse swelling through the wind-up, cut off on impact with a deep thud.',
        cast: [T('sine', 55, 70, 0, 0.48, 0.02, 16), T('sawtooth', 55, 70, 0, 0.48, 0.02, 4, 250)],
        release: (_k, t) => [T('sine', 70, 70, 0, 0.01, Math.max(t, 0.1), 10)],
        impact: () => [T('sine', 75, 30, 0, 0.002, 0.5, 34), N(500, null, 0.8, 0, 0.001, 0.1, 18)],
      },
      {
        name: 'Whispers',
        idea: 'Whispering voices chasing the bolt, and a hiss as it lands.',
        cast: [0, 0.15, 0.3].map((t, i) => N(3000 + i * 700, 4000 - i * 300, 6, t, 0.05, 0.1, 4)),
        release: (_k, t) => [0, 0.06, 0.12].map((d, i) => N(3500 + i * 600, 2800, 6, d, 0.02, Math.max(t, 0.1), 4)),
        impact: () => [N(6000, 3000, 2, 0, 0.002, 0.4, 10), T('sine', 110, 55, 0, 0.002, 0.2, 18)],
      },
    ],
  },
  {
    id: 'grishnakh',
    chosen: 2,
    colour: '#a6c75a',
    does: 'Darts to the enemy with the least health and stabs it for 140% of his attack damage.',
    chips: ['wind-up 0.35 s', 'dash', 'weakest enemy'],
    teams: { A: [at('grishnakh', 3, 3), at('gimli', 2, 3)], B: [at('ugluk', 2, 3), at('goblin', 5, 1)] },
    takes: [
      {
        name: 'Scuttle',
        idea: 'Quick, light footsteps for the dash, and a stab.',
        cast: [N(1200, 1800, 2, 0.15, 0.15, 0.05, 3)],
        release: (_k, t) => Array.from({ length: Math.max(3, Math.round(Math.max(t, 0.1) / 0.07)) }, (_, i) => N(1800 + (i % 2) * 400, null, 4, i * 0.07, 0.001, 0.02, 7)),
        impact: () => [N(3000, 1500, 2, 0, 0.001, 0.06, 14), T('sine', 170, 80, 0, 0.002, 0.08, 14)],
      },
      {
        name: 'Snicker',
        idea: 'A nasty little snicker in the wind-up, and a stab.',
        cast: [0.05, 0.13, 0.21].map((t, i) => T('sawtooth', 300 + i * 30, 260 + i * 30, t, 0.005, 0.06, 6, 1400)),
        release: (_k, t) => [N(1500, 800, 1.5, 0, 0.01, Math.max(t, 0.1), 4)],
        impact: () => [N(3000, 1500, 2, 0, 0.001, 0.06, 14), T('sine', 170, 80, 0, 0.002, 0.08, 14)],
      },
      {
        name: 'Knife in the dark',
        idea: 'A blade drawn with a thin shing, silence as he goes, and a sharp stab.',
        cast: [N(6000, 4500, 4, 0.1, 0.12, 0.15, 5)],
        impact: () => [N(4000, 2000, 3, 0, 0.001, 0.05, 16), T('sine', 2600, null, 0, 0.002, 0.25, 3), T('sine', 160, 80, 0, 0.002, 0.08, 14)],
      },
      {
        name: 'Whoosh and gut',
        idea: 'A fast whoosh for the dash, and a wet, low thrust.',
        cast: [N(700, 1000, 2, 0.2, 0.1, 0.05, 3)],
        release: (_k, t) => [N(600, 1600, 1, 0, Math.max(t, 0.1) * 0.8, 0.08, 10)],
        impact: () => [N(900, 400, 2.5, 0, 0.001, 0.1, 16), T('sine', 140, 70, 0, 0.002, 0.1, 16)],
      },
      {
        name: 'Ambush',
        idea: 'Almost nothing until he strikes, then a sudden sting: a stab and a sharp, rising stab of strings.',
        cast: [N(400, null, 2, 0.1, 0.25, 0.05, 2)],
        impact: () => [N(3500, 1800, 2, 0, 0.001, 0.06, 14), T('sawtooth', 880, 1050, 0, 0.005, 0.25, 5, 3500), T('sawtooth', 932, 1110, 0, 0.005, 0.25, 4, 3500), T('sine', 160, 80, 0, 0.002, 0.08, 14)],
      },
    ],
  },
  {
    id: 'merry',
    chosen: 2,
    colour: '#bfe0ff',
    does: 'Strikes his target with his barrow-blade, and its armour and magic resist are down by 30% for 4 s, by 60% on a Nazgûl.',
    chips: ['wind-up 0.4 s', 'strike', 'lowers resists'],
    teams: { A: [at('merry', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Westernesse blade',
        idea: 'An old blade rings as it strikes, and the armour it weakens crumbles away with a falling rattle.',
        cast: [T('sine', 1760, null, 0.2, 0.15, 0.1, 2)],
        impact: () => [N(1200, null, 1, 0, 0.001, 0.05, 14), T('sine', 150, 75, 0, 0.002, 0.1, 14), ...bell('A5', 0, 5, 0.8), ...crackle(17, 0.08, 0.45, 8, 4, 1800), T('triangle', 500, 250, 0.1, 0.02, 0.4, 3)],
      },
      {
        name: 'Barrow chill',
        idea: 'A cold, ghostly hum as he raises the blade from the barrow-downs, a strike, and a hollow ring.',
        cast: [T('sine', 330, 311, 0, 0.35, 0.1, 4), T('sine', 335, 316, 0, 0.35, 0.1, 4)],
        impact: () => [N(1200, null, 1, 0, 0.001, 0.05, 14), T('sine', 150, 75, 0, 0.002, 0.1, 14), T('sine', 440, null, 0.02, 0.005, 0.7, 5), T('sine', 1100, null, 0.02, 0.005, 0.4, 3)],
      },
      {
        name: 'Armour cracks',
        idea: 'A strike, and the target\'s armour cracking open, a quick snap of breaking plates.',
        cast: [N(1000, 1600, 2, 0.2, 0.15, 0.05, 3)],
        impact: () => [N(1200, null, 1, 0, 0.001, 0.05, 14), T('sine', 150, 75, 0, 0.002, 0.1, 14), ...crackle(21, 0.04, 0.16, 7, 10, 2600), T('sine', 900, 600, 0.05, 0.002, 0.1, 4)],
      },
      {
        name: 'Hobbit\'s courage',
        idea: 'A brave little two-note call as he charges in, and a stab.',
        cast: [pluck('C5', 0.05, 6, 0.15), pluck('G5', 0.18, 7, 0.25)],
        impact: () => [N(2500, 1300, 2, 0, 0.001, 0.05, 14), T('sine', 160, 80, 0, 0.002, 0.08, 14)],
      },
      {
        name: 'Rune glow',
        idea: 'A shimmer of high tones as the blade\'s runes glow, then a cut that rings and fades.',
        cast: [T('sine', 2637, null, 0.05, 0.3, 0.05, 2), T('sine', 3951, null, 0.05, 0.3, 0.05, 2), T('sine', 2649, null, 0.05, 0.3, 0.05, 2)],
        impact: () => [N(2000, 1000, 1.5, 0, 0.001, 0.05, 14), T('sine', 150, 75, 0, 0.002, 0.1, 14), ...bell('E6', 0, 4, 0.9), T('sine', 3951, null, 0, 0.01, 0.6, 2)],
      },
    ],
  },
  // ---- The sixth round: three takes each, the first built on the pick for the nearest ability

  {
    id: 'sam',
    chosen: 0,
    colour: '#ffd98a',
    does: 'Shields himself and the ally nearest him.',
    chips: ['wind-up 0.4 s', 'shield', 'nearest ally'],
    teams: { A: [at('sam', 3, 3), at('frodo', 2, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3)] },
    takes: [
      {
        name: 'Faithful twinkle',
        idea: 'Built on Bilbo\'s Clever trick: the same pop, softer, then a twinkle for each of the two shields.',
        cast: [T('sine', 900, 300, 0.25, 0.005, 0.08, 4), N(2000, null, 3, 0.25, 0.001, 0.03, 4)],
        impact: () => [T('sine', 2093, null, 0, 0.002, 0.25, 4), T('sine', 2637, null, 0.05, 0.002, 0.25, 4), T('sine', 2637, null, 0.14, 0.002, 0.25, 4), T('sine', 3136, null, 0.19, 0.002, 0.35, 4)],
      },
      {
        name: 'Pots and pans',
        idea: 'His cooking gear clatters as he braces, and a warm clank of a pan for each shield.',
        cast: crackle(23, 0.1, 0.38, 7, 5, 2200),
        impact: () => [0, 0.12].flatMap((t) => [T('sine', 760, null, t, 0.002, 0.3, 6), T('sine', 1830, null, t, 0.002, 0.18, 3), N(2500, null, 2, t, 0.001, 0.03, 8)]),
      },
      {
        name: 'Shire warmth',
        idea: 'A warm, simple major third swelling up, like a fire lit at home.',
        cast: [T('triangle', note('C4'), null, 0.1, 0.25, 0.1, 3)],
        impact: () => [T('triangle', note('C5'), null, 0, 0.08, 0.7, 6), T('triangle', note('E5'), null, 0.06, 0.08, 0.7, 5), T('sine', note('G5'), null, 0.12, 0.08, 0.6, 3)],
      },
    ],
  },
  {
    id: 'eowyn',
    chosen: 2,
    colour: '#fff0c0',
    does: 'Strikes her target for 130% of her attack damage, doubled against the Nazgûl, and her armor and magic resist are up by 30 for 4 s. Staged against the Witch-king.',
    chips: ['wind-up 0.4 s', 'strike', 'more vs Nazgûl', 'armor, magic resist'],
    teams: { A: [at('eowyn', 3, 3)], B: [at('witch-king', 3, 3)] },
    takes: [
      {
        name: 'No living man',
        idea: 'Built on Aragorn\'s Flame of the West: the shield takes the blow, then the blade rings and a horn chord rises, in E for Rohan.',
        cast: [T('sine', 1760, 2200, 0.1, 0.25, 0.05, 3)],
        impact: () => [T('sine', 140, 60, 0, 0.002, 0.15, 18), N(1000, null, 0.8, 0.04, 0.001, 0.08, 22), ...bell('B5', 0.04, 7, 1.1), brass('E3', 0.1, 7, 0.9), brass('G#3', 0.2, 6, 0.8), brass('B3', 0.3, 7, 0.9)],
      },
      {
        name: 'Shieldmaiden\'s cry',
        idea: 'A clear, high cry rising through the wind-up, and a hard cut.',
        cast: [T('sawtooth', 660, 880, 0.1, 0.2, 0.15, 5, 2500), T('sine', 1320, 1760, 0.1, 0.2, 0.15, 3)],
        impact: () => [N(1600, 700, 1.2, 0, 0.002, 0.1, 20), T('sine', 140, 70, 0, 0.002, 0.15, 20)],
      },
      {
        name: 'Rohan steel',
        idea: 'A bang of the shield, a quick cut, and a bright white ring as it bites the Nazgûl.',
        cast: [N(900, 1500, 1.5, 0.2, 0.15, 0.05, 4)],
        impact: () => [T('sine', 130, 60, 0, 0.002, 0.15, 18), N(1500, null, 2, 0, 0.001, 0.04, 14), N(3000, 1500, 1.5, 0.06, 0.002, 0.08, 16), T('sine', 2093, null, 0.08, 0.005, 1, 5), T('sine', 3136, null, 0.08, 0.005, 0.7, 3)],
      },
    ],
  },
  {
    id: 'ugluk',
    chosen: 0,
    colour: '#d04a2a',
    does: 'Shields himself and can\'t be stunned for 4 s.',
    chips: ['wind-up 0.4 s', 'shield', 'stun immune'],
    teams: { A: [at('ugluk', 3, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3)] },
    takes: [
      {
        name: 'Bred for war',
        idea: 'Built on Gothmog\'s War drums: two beats as he winds up, one big one, and a growl.',
        cast: [...drum(0, 18), ...drum(0.2, 20)],
        impact: () => [...drum(0, 32), T('sawtooth', 55, 82, 0.05, 0.3, 0.5, 8, 300)],
      },
      {
        name: 'Iron hide',
        idea: 'A plate thuds into place and a grinding tone rises as he hardens.',
        cast: [N(400, 800, 1, 0.1, 0.25, 0.05, 4)],
        impact: () => [T('sine', 110, 55, 0, 0.002, 0.2, 22), N(900, null, 2, 0, 0.001, 0.05, 12), T('sawtooth', 70, 110, 0.05, 0.3, 0.3, 6, 500)],
      },
      {
        name: 'Uruk roar',
        idea: 'A bestial roar, rough and low, thrown at the enemy.',
        cast: [N(300, 500, 1, 0.1, 0.25, 0.05, 5)],
        impact: () => [T('sawtooth', 90, 70, 0, 0.05, 0.6, 12, 600), T('sawtooth', 93, 72, 0, 0.05, 0.6, 10, 600), N(700, 400, 1, 0, 0.05, 0.6, 10)],
      },
    ],
  },
  {
    id: 'beregond',
    chosen: 1,
    colour: '#dfe6f0',
    does: 'Bashes his target with his shield for 100% of his attack damage and stuns it for 1 s.',
    chips: ['wind-up 0.4 s', 'strike', 'stun'],
    teams: { A: [at('beregond', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Shield on stone',
        idea: 'Built on Gandalf\'s Staff on stone, smaller: a heavy bash and one bell ringing for the stun.',
        cast: [N(300, 1500, 1.5, 0.05, 0.35, 0.05, 7)],
        impact: () => [T('sine', 110, 45, 0, 0.003, 0.4, 26), N(1400, null, 0.6, 0, 0.002, 0.12, 18), ...bell('A5', 0.02, 5, 1)],
      },
      {
        name: 'Tower guard',
        idea: 'A bright clang of the shield of the Citadel guard, and a ring that wobbles off.',
        cast: [N(1000, 1700, 1.5, 0.2, 0.15, 0.05, 3)],
        impact: () => [T('sine', 950, null, 0, 0.002, 0.45, 8), T('sine', 2470, null, 0, 0.002, 0.3, 4), T('sine', 120, 60, 0, 0.002, 0.15, 18), N(2800, null, 2, 0, 0.001, 0.04, 12)],
      },
      {
        name: 'Bash and daze',
        idea: 'A thud, then a slow, woozy wobble as the target is dazed.',
        cast: [N(500, 900, 1.5, 0.2, 0.15, 0.05, 3)],
        impact: () => [T('sine', 120, 55, 0, 0.002, 0.25, 24), N(800, null, 1, 0, 0.001, 0.06, 14), ...[0, 1, 2, 3].map((i) => T('sine', i % 2 ? 480 : 560, i % 2 ? 560 : 480, 0.08 + i * 0.13, 0.03, 0.13, 4))],
      },
    ],
  },
  {
    id: 'gamling',
    chosen: 0,
    colour: '#ffd34d',
    does: 'Sounds the horn: allies within 2 hexes attack 30% faster for 4 s.',
    chips: ['wind-up 0.4 s', 'buff allies', 'attack speed'],
    teams: { A: [at('gamling', 3, 3), at('gimli', 2, 3), at('sam', 4, 3), at('legolas', 3, 1)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Horn of the Hornburg',
        idea: 'Built on Boromir\'s Cloven horn: the same buzzing, beating horn, a fifth higher and ringing back off the walls.',
        cast: [N(600, 1300, 2, 0, 0.35, 0.06, 8)],
        impact: () => [T('square', 220, null, 0, 0.06, 0.9, 9, 1100), T('square', 224, null, 0, 0.06, 0.9, 8, 1100), T('sawtooth', 110, null, 0, 0.08, 0.8, 7, 600), T('square', 220, null, 0.45, 0.06, 0.6, 4, 700), T('square', 224, null, 0.45, 0.06, 0.6, 3, 700)],
      },
      {
        name: 'Quickening',
        idea: 'A horn call, and a drum under it that speeds up, for the faster attacks.',
        cast: [N(500, 1100, 1.5, 0, 0.35, 0.05, 6)],
        impact: () => [brass('D3', 0, 10, 0.8, 1300), ...[0, 0.2, 0.36, 0.49, 0.6, 0.69].map((t) => T('sine', 100, 55, t, 0.002, 0.1, 14))],
      },
      {
        name: 'Deeping Wall',
        idea: 'One long horn note, and stone echoes coming back from the Deeping Wall.',
        cast: [N(450, 1000, 1, 0, 0.35, 0.05, 6)],
        impact: () => [brass('G2', 0, 12, 0.9, 1200), ...[0.4, 0.75].map((t, i) => brass('G2', t, 6 - i * 2, 0.6, 700 - i * 200))],
      },
    ],
  },
  {
    id: 'sharku',
    chosen: 0,
    colour: '#e0573e',
    does: 'His warg bites his target for 100% of his attack damage and slows it by 30% for 3 s.',
    chips: ['wind-up 0.4 s', 'strike', 'slow'],
    teams: { A: [at('sharku', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Warg pounce',
        idea: 'Built on the Witch-king\'s Iron mace: two heavy paw thuds through the wind-up, and a crushing bite.',
        cast: [0.15, 0.3].map((t) => T('sine', 100, 50, t, 0.002, 0.08, 14)),
        impact: () => [T('sine', 80, 30, 0, 0.003, 0.35, 28), N(900, 500, 2, 0, 0.001, 0.1, 18), N(2400, null, 2, 0.03, 0.001, 0.05, 8)],
      },
      {
        name: 'Snarl',
        idea: 'A low snarl swelling through the wind-up, and a snap of jaws.',
        cast: [T('sawtooth', 75, 85, 0, 0.35, 0.05, 8, 450), T('sawtooth', 78, 88, 0, 0.35, 0.05, 6, 450)],
        impact: () => [N(1500, 700, 2.5, 0, 0.001, 0.07, 18), T('sine', 160, 80, 0, 0.002, 0.08, 14)],
      },
      {
        name: 'Howl',
        idea: 'A short howl as the warg leaps, and a bite.',
        cast: [T('sine', 400, 650, 0, 0.15, 0.25, 6), T('sawtooth', 400, 650, 0, 0.15, 0.25, 2, 1200)],
        impact: () => [N(1200, 600, 2.5, 0, 0.001, 0.08, 16), T('sine', 150, 75, 0, 0.002, 0.1, 14)],
      },
    ],
  },
  {
    id: 'gorbag',
    chosen: 1,
    colour: '#e08a3c',
    does: 'Looses three arrows at his target, 0.1 s apart, each for 40% of his attack damage.',
    chips: ['wind-up 0.4 s', 'projectiles', 'three hits'],
    teams: { A: [at('gorbag', 3, 1), at('gimli', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Orc bows',
        idea: 'Built on Lurtz\'s Uruk longbow: a lighter creak, three rough twangs and three thunks.',
        cast: [T('sawtooth', 85, 110, 0.05, 0.3, 0.05, 4, 500), N(450, 750, 4, 0.05, 0.3, 0.05, 3)],
        release: (k) => [T('triangle', 130 + k * 6, 118, 0, 0.002, 0.2, 10), N(1300, null, 2, 0, 0.001, 0.03, 7)],
        impact: () => [T('sine', 160, 75, 0, 0.002, 0.1, 13), N(750, null, 1.5, 0, 0.001, 0.04, 8)],
      },
      {
        name: 'Crude shafts',
        idea: 'Badly made arrows rattling through the air, and dull thuds.',
        cast: [N(600, 900, 2, 0.15, 0.2, 0.05, 3)],
        release: (k, t) => crackle(37 + k, 0, Math.max(t, 0.1), 4, 4, 2600),
        impact: () => [T('sine', 140, 70, 0, 0.002, 0.08, 12), N(500, null, 1.5, 0, 0.001, 0.04, 7)],
      },
      {
        name: 'Cirith Ungol',
        idea: 'A harsh honk of an Orc horn, then quick, snapping shots.',
        cast: [T('square', 175, 165, 0.05, 0.05, 0.3, 5, 900), T('square', 185, 172, 0.05, 0.05, 0.3, 4, 900)],
        release: () => [N(2500, null, 4, 0, 0.001, 0.02, 9)],
        impact: () => [T('sine', 150, 75, 0, 0.002, 0.08, 12), N(800, null, 2, 0, 0.001, 0.03, 7)],
      },
    ],
  },
  {
    id: 'eomer',
    chosen: 0,
    colour: '#d8e070',
    does: 'Thrusts his spear through a line of 4 hexes, striking every enemy on it for 100% of his attack damage.',
    chips: ['wind-up 0.4 s', 'strike', 'line'],
    teams: { A: [at('eomer', 3, 3)], B: [at('goblin', 3, 3), at('goblin', 3, 2), at('goblin', 3, 1)] },
    takes: [
      {
        name: 'Horns and spear',
        idea: 'Built on Théoden\'s Horns of the Mark: the same two horns, short, and a spear crack through the line.',
        cast: [N(450, 1000, 1, 0, 0.3, 0.05, 6)],
        impact: () => [brass('E3', 0, 10, 0.5, 1500), brass('B3', 0, 8, 0.5, 1500), N(1600, 700, 1, 0, 0.002, 0.12, 24), T('sine', 140, 55, 0, 0.002, 0.2, 22), N(1300, null, 0.6, 0.06, 0.001, 0.08, 14)],
      },
      {
        name: 'Riders of Rohan',
        idea: 'Hoofbeats through the wind-up, and a thrust that punches through.',
        cast: [0.05, 0.14, 0.23, 0.32].map((t) => T('sine', 110, 55, t, 0.002, 0.07, 12)),
        impact: () => [N(1800, 600, 1, 0, 0.002, 0.14, 22), T('sine', 130, 55, 0, 0.002, 0.2, 22)],
      },
      {
        name: 'Third Marshal',
        idea: 'A rough war cry, and the spear landing like a lance on both enemies.',
        cast: [T('sawtooth', 180, 240, 0.1, 0.2, 0.1, 6, 900), N(800, 1200, 1.5, 0.1, 0.2, 0.1, 4)],
        impact: () => [T('sine', 110, 45, 0, 0.003, 0.3, 26), N(900, null, 0.7, 0, 0.001, 0.08, 22), N(900, null, 0.7, 0.05, 0.001, 0.06, 14)],
      },
    ],
  },
  // ---- The seventh round: the five whose abilities slice A1 of docs/roster-plan.md changed, each with
  // its current pick first, made for the old ability, and four takes for the ability as it is now

  {
    id: 'hama',
    chosen: 0,
    colour: '#ffc94d',
    does: 'His armor is up by 40 for 5 s, then he strikes his target for 80% of his attack damage.',
    chips: ['wind-up 0.4 s', 'armor', 'strike'],
    teams: { A: [at('hama', 3, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3)] },
    takes: [
      {
        name: 'Horn at the door',
        idea: 'The current pick, made for the old ability, a shield and armor: Théoden\'s two horns, short, and a crash and a small ring as the shield comes up.',
        cast: [N(450, 1000, 1, 0, 0.3, 0.05, 5)],
        impact: () => [brass('E3', 0, 9, 0.35, 1500), brass('B3', 0, 7, 0.35, 1500), N(1300, null, 0.6, 0, 0.001, 0.08, 16), T('sine', 140, 55, 0, 0.002, 0.15, 16), ...bell('E6', 0.04, 3, 0.4)],
      },
      {
        name: 'Horns and blade',
        idea: 'Built on Théoden\'s Horns of the Mark, as the current pick is: mail rattles as he braces, then the two horns, short, and a blow like each of Théoden\'s, without the stun\'s ring.',
        cast: [N(450, 1000, 1, 0, 0.3, 0.05, 5), ...crackle(41, 0.22, 0.38, 6, 4, 5000)],
        impact: () => [brass('E3', 0, 9, 0.4, 1500), brass('B3', 0, 7, 0.4, 1500), N(1300, null, 0.6, 0, 0.001, 0.1, 24), T('sine', 140, 55, 0, 0.002, 0.2, 24)],
      },
      {
        name: 'Braced at the door',
        idea: 'He sets his feet and his mail settles with a clank at the end of the wind-up, then a short, hard cut.',
        cast: [T('sawtooth', 90, 120, 0.05, 0.25, 0.05, 4, 450), T('sine', 840, null, 0.3, 0.002, 0.25, 4), N(2600, null, 3, 0.3, 0.001, 0.04, 7)],
        impact: () => [N(1600, 700, 1.2, 0, 0.002, 0.1, 20), T('sine', 140, 70, 0, 0.002, 0.15, 22), ...crackle(43, 0.03, 0.25, 7, 4, 5000)],
      },
      {
        name: 'Doorward\'s challenge',
        idea: 'One horn call rising through the wind-up, his challenge at the door, and a heavy blow that answers it.',
        cast: [T('sawtooth', note('B2'), note('E3'), 0.05, 0.08, 0.3, 7, 1200), T('sawtooth', note('E3'), note('B3'), 0.05, 0.08, 0.3, 5, 1400)],
        impact: () => [T('sine', 110, 45, 0, 0.003, 0.3, 28), N(900, null, 0.7, 0, 0.001, 0.08, 22), brass('E3', 0.02, 6, 0.5, 1200)],
      },
      {
        name: 'Sword of Meduseld',
        idea: 'Steel drawn through the wind-up, and a cut that rings out in E, for Rohan.',
        cast: [N(5000, 3500, 3, 0.1, 0.2, 0.1, 5)],
        impact: () => [N(1000, null, 0.8, 0, 0.001, 0.08, 22), T('sine', 130, 60, 0, 0.002, 0.18, 22), ...bell('E5', 0.01, 5, 0.8), ...bell('B5', 0.01, 3, 0.6)],
      },
    ],
  },
  {
    id: 'balin',
    chosen: 0,
    colour: '#9fc0ff',
    does: 'Strikes his target for 100% of his attack damage, then Dwarves within 2 hexes, himself among them, attack 30% faster for 4 s. Staged with Gimli and Dáin beside him.',
    chips: ['wind-up 0.4 s', 'strike', 'buff Dwarves', 'attack speed'],
    teams: { A: [at('balin', 3, 3), at('gimli', 2, 3), at('dain', 4, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Old lord\'s call',
        idea: 'The current pick, made for the old ability, shields on him and the allies beside him: a low, slow chant of dwarf voices on open fifths.',
        cast: [T('sawtooth', note('D2'), null, 0, 0.3, 0.15, 6, 500), T('sawtooth', note('A2'), null, 0, 0.3, 0.15, 5, 500)],
        impact: () => [T('sawtooth', note('D2'), null, 0, 0.05, 0.9, 7, 600), T('sawtooth', note('A2'), null, 0, 0.05, 0.9, 6, 600), T('sawtooth', note('D3'), null, 0, 0.05, 0.9, 5, 700), T('sine', 120, 60, 0, 0.002, 0.2, 14)],
      },
      {
        name: 'Call to the axes',
        idea: 'Built on the current pick: the same chant through the wind-up, a heavy chop, and the chant coming back as three quick shouts for the faster axes.',
        cast: [T('sawtooth', note('D2'), null, 0, 0.3, 0.15, 6, 500), T('sawtooth', note('A2'), null, 0, 0.3, 0.15, 5, 500)],
        impact: () => [T('sine', 110, 45, 0, 0.003, 0.25, 28), N(800, null, 0.8, 0, 0.001, 0.08, 20), ...[0.12, 0.26, 0.37].flatMap((t) => [T('sawtooth', note('D3'), null, t, 0.02, 0.12, 6, 700), T('sawtooth', note('A3'), null, t, 0.02, 0.12, 5, 800)])],
      },
      {
        name: 'Horn of Moria',
        idea: 'Built on Gamling\'s Horn of the Hornburg, which gives allies Attack Speed too: a blow, then the same buzzing, beating horn, a fifth lower, for the Dwarves.',
        cast: [N(500, 1100, 2, 0, 0.35, 0.06, 7)],
        impact: () => [T('sine', 110, 45, 0, 0.003, 0.25, 26), N(800, null, 0.8, 0, 0.001, 0.08, 20), T('square', 147, null, 0.05, 0.06, 0.9, 9, 900), T('square', 150, null, 0.05, 0.06, 0.9, 8, 900), T('sawtooth', 73, null, 0.05, 0.08, 0.8, 7, 500), T('square', 147, null, 0.5, 0.06, 0.6, 4, 600), T('square', 150, null, 0.5, 0.06, 0.6, 3, 600)],
      },
      {
        name: 'Hammers quicken',
        idea: 'The forge\'s bellows and an anvil for the blow, as Gimli\'s, then small hammers on anvils falling faster and faster.',
        cast: [N(300, 600, 1, 0, 0.35, 0.05, 6)],
        impact: () => [T('sine', 1050, null, 0, 0.002, 0.45, 8), T('sine', 2620, null, 0, 0.002, 0.25, 4), T('sine', 120, 60, 0, 0.002, 0.2, 24), ...[0.2, 0.36, 0.49, 0.59, 0.67, 0.73].map((t, i) => T('sine', 1400 + i * 60, null, t, 0.002, 0.12, 5))],
      },
      {
        name: 'Drums of Khazad-dûm',
        idea: 'Two slow drum beats through the wind-up; the blow, and the drums break into a quicker beat.',
        cast: [...drum(0.05, 14), ...drum(0.3, 14)],
        impact: () => [T('sine', 110, 45, 0, 0.003, 0.25, 26), N(800, null, 0.8, 0, 0.001, 0.08, 18), ...[0.18, 0.3, 0.4, 0.49, 0.57].flatMap((t, i) => drum(t, 16 - i))],
      },
    ],
  },
  {
    id: 'dain',
    chosen: 0,
    colour: '#ff8a3c',
    does: 'Slams the ground, striking every enemy beside him for 90% of his attack damage, and they attack 40% slower for 3 s.',
    chips: ['wind-up 0.4 s', 'area round him', 'slow'],
    teams: { A: [at('dain', 3, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Mattock',
        idea: 'The current pick, made for the old ability, which stunned: a miner\'s heavy dig, a crunch of rock, and a stone ringing for the stun.',
        cast: [N(400, 800, 1.5, 0.1, 0.25, 0.05, 5)],
        impact: () => [T('sine', 95, 40, 0, 0.002, 0.3, 30), ...crackle(31, 0, 0.12, 8, 12, 1800), T('sine', 1300, null, 0.05, 0.005, 0.9, 4), T('sine', 1950, null, 0.05, 0.005, 0.6, 3)],
      },
      {
        name: 'Mattock in the mire',
        idea: 'Built on the current pick: the same dig and crunch of rock, and in place of the stun\'s ringing stone a sinking tone for the slow, as Radagast\'s Earthy puff has.',
        cast: [N(400, 800, 1.5, 0.1, 0.25, 0.05, 5)],
        impact: () => [T('sine', 95, 40, 0, 0.002, 0.3, 30), ...crackle(31, 0, 0.12, 8, 12, 1800), T('triangle', 330, 165, 0.05, 0.02, 0.8, 5)],
      },
      {
        name: 'Sinking anvil',
        idea: 'Built on Gimli\'s Forge and anvil, the other blow on every enemy beside him: a bigger anvil and a deeper blow, and the ring sinks as the enemies slow.',
        cast: [N(250, 500, 1, 0, 0.35, 0.05, 8)],
        impact: () => [T('sine', 880, 600, 0, 0.002, 0.9, 9), T('sine', 2200, 1500, 0, 0.002, 0.5, 4), T('sine', 90, 40, 0, 0.002, 0.35, 32), N(700, null, 0.7, 0, 0.001, 0.1, 20)],
      },
      {
        name: 'Heavy going',
        idea: 'A crunch, then a low grind dragging down in pitch, as the enemies wade through it.',
        cast: [N(400, 800, 1.5, 0.1, 0.25, 0.05, 5)],
        impact: () => [T('sine', 100, 45, 0, 0.002, 0.3, 30), N(700, null, 0.7, 0, 0.001, 0.1, 22), T('sawtooth', 160, 80, 0.04, 0.05, 1, 6, 400), N(300, 150, 1, 0.04, 0.05, 0.8, 8)],
      },
      {
        name: 'Ironfoot',
        idea: 'Dáin Ironfoot stamps an iron-shod boot on stone in the wind-up, a blow rings, and a wobble falls slowly away.',
        cast: [T('sine', 110, 55, 0.2, 0.002, 0.12, 14), N(2200, null, 3, 0.2, 0.001, 0.04, 8)],
        impact: () => [T('sine', 90, 40, 0, 0.002, 0.3, 30), N(900, null, 0.8, 0, 0.001, 0.08, 20), T('sine', 1240, null, 0, 0.002, 0.3, 5), ...[0, 1, 2].map((i) => T('sine', 520 - i * 90, 430 - i * 90, 0.1 + i * 0.18, 0.03, 0.17, 4))],
      },
    ],
  },
  {
    id: 'gimli',
    chosen: 0,
    colour: '#ffa040',
    does: 'Swings his axe round, striking every enemy beside him for 90% of his attack damage; each enemy it kills gives him 15% more attack damage for the rest of the fight. Staged with a goblin archer beside him at half its health, so the blow kills it.',
    chips: ['wind-up 0.4 s', 'area round him', 'kills raise his AD'],
    teams: { A: [at('gimli', 3, 3)], B: [at('goblin', 2, 3), at('goblin-archer', 3, 3), at('goblin', 4, 3)] },
    weakened: { units: ['goblin-archer'], pct: 50 },
    takes: [
      {
        name: 'Forge and anvil',
        idea: 'The current pick, made for the old ability, which shielded him: each blow an anvil strike, and the shield with the whoosh of the forge\'s bellows.',
        cast: [N(300, 600, 1, 0, 0.35, 0.05, 6)],
        impact: () => [T('sine', 1050, null, 0, 0.002, 0.5, 9), T('sine', 2620, null, 0, 0.002, 0.3, 5), T('sine', 4100, null, 0, 0.002, 0.15, 3), T('sine', 120, 60, 0, 0.002, 0.2, 24), N(400, 900, 1, 0.15, 0.1, 0.35, 9)],
      },
      {
        name: 'Anvil and tally',
        idea: 'Built on the current pick: the same bellows and anvil strike, with no shield to whoosh, and two quick low notes after it, a dwarf counting his tally.',
        cast: [N(300, 600, 1, 0, 0.35, 0.05, 6)],
        impact: () => [T('sine', 1050, null, 0, 0.002, 0.5, 9), T('sine', 2620, null, 0, 0.002, 0.3, 5), T('sine', 4100, null, 0, 0.002, 0.15, 3), T('sine', 120, 60, 0, 0.002, 0.2, 24), pluck('D3', 0.18, 8, 0.2), pluck('A3', 0.3, 8, 0.35)],
      },
      {
        name: 'Axe round',
        idea: 'Whooshes of the axe coming round through the wind-up, then the current pick\'s anvil strike, on its own.',
        cast: [0.1, 0.22, 0.32].map((t, i) => N(500 + i * 200, 1200 + i * 200, 1.5, t, 0.04, 0.08, 5 + i * 2)),
        impact: () => [T('sine', 1050, null, 0, 0.002, 0.5, 9), T('sine', 2620, null, 0, 0.002, 0.3, 5), T('sine', 4100, null, 0, 0.002, 0.15, 3), T('sine', 120, 60, 0, 0.002, 0.2, 26), N(900, null, 0.8, 0, 0.001, 0.08, 16)],
      },
      {
        name: 'Baruk Khazâd!',
        idea: 'The Dwarves\' war cry, gruff and rising through the wind-up, and a heavy chop that rings.',
        cast: [T('sawtooth', 110, 165, 0.05, 0.25, 0.1, 8, 700), T('sawtooth', 165, 247, 0.05, 0.25, 0.1, 5, 900), N(600, null, 1.5, 0.05, 0.25, 0.1, 4)],
        impact: () => [T('sine', 100, 45, 0, 0.002, 0.3, 30), N(700, null, 0.7, 0, 0.001, 0.1, 22), T('sine', 1050, null, 0.02, 0.002, 0.4, 6), T('sine', 2620, null, 0.02, 0.002, 0.25, 3)],
      },
      {
        name: 'Notch in the haft',
        idea: 'The anvil strike, and the bright tick of a notch cut in the haft for his count, with a little rising gloat.',
        cast: [N(300, 600, 1, 0, 0.35, 0.05, 6)],
        impact: () => [T('sine', 1050, null, 0, 0.002, 0.5, 9), T('sine', 2620, null, 0, 0.002, 0.3, 5), T('sine', 120, 60, 0, 0.002, 0.2, 24), T('sine', 3200, null, 0.25, 0.001, 0.05, 6), N(4000, null, 4, 0.25, 0.001, 0.02, 8), T('triangle', note('A4'), note('D5'), 0.3, 0.01, 0.25, 5)],
      },
    ],
  },
  {
    id: 'aragorn',
    chosen: 0,
    colour: '#cfe6ff',
    does: 'Strikes his target with Andúril for 140% of his attack damage, then heals the two allies with the lowest share of their health. Staged with two allies at 45% of their health.',
    chips: ['wind-up 0.4 s', 'strike', 'heal 2 allies'],
    teams: { A: [at('aragorn', 3, 3), at('gimli', 2, 3), at('boromir', 4, 3)], B: [at('ugluk', 3, 3), at('goblin', 2, 3)] },
    hurt: { units: ['gimli', 'boromir'], pct: 45 },
    takes: [
      {
        name: 'Flame of the West',
        idea: 'The current pick, made for the old ability, a buff on the allies around him: the blade rings bright and clear, and a rising brass chord lifts them.',
        cast: [T('sine', 1760, 2200, 0.1, 0.25, 0.05, 3)],
        impact: () => [N(1000, null, 0.8, 0, 0.001, 0.08, 22), T('sine', 120, 60, 0, 0.002, 0.2, 22), ...bell('A5', 0, 7, 1.1), brass('D3', 0.08, 7, 0.9), brass('F#3', 0.18, 6, 0.8), brass('A3', 0.28, 7, 0.9)],
      },
      {
        name: 'Hands of a healer',
        idea: 'Built on the current pick and Elrond\'s Rivendell waters: the blade rings as it strikes, and Elrond\'s warm A major chord swells for the heal in place of the brass.',
        cast: [T('sine', 1760, 2200, 0.1, 0.25, 0.05, 3)],
        impact: () => [N(1000, null, 0.8, 0, 0.001, 0.08, 22), T('sine', 120, 60, 0, 0.002, 0.2, 22), ...bell('A5', 0, 7, 1.1), T('triangle', note('A3'), null, 0.1, 0.15, 1.1, 8), T('triangle', note('E4'), null, 0.1, 0.15, 1.1, 7), T('triangle', note('C#5'), null, 0.1, 0.15, 1.1, 6), N(2000, null, 2, 0.1, 0.1, 0.6, 4)],
      },
      {
        name: 'Athelas',
        idea: 'A swish and a strike, then a breath of kingsfoil: a soft airy swell and two notes rising, one for each ally healed.',
        cast: [N(900, 1600, 1.5, 0.25, 0.12, 0.04, 5)],
        impact: () => [N(1000, null, 0.8, 0, 0.001, 0.08, 22), T('sine', 120, 60, 0, 0.002, 0.2, 22), N(3000, 5000, 1.5, 0.08, 0.25, 0.6, 5), T('sine', note('E5'), note('A5'), 0.12, 0.08, 0.6, 5), T('sine', note('A5'), note('C#6'), 0.24, 0.08, 0.6, 4)],
      },
      {
        name: 'Return of the King',
        idea: 'A low horn note held like a crown under a clean blow, and two soft bells for the two allies he heals.',
        cast: [brass('D2', 0, 6, 0.45, 700)],
        impact: () => [N(1000, null, 0.9, 0, 0.001, 0.07, 22), T('sine', 120, 60, 0, 0.002, 0.2, 20), brass('D3', 0, 6, 1, 900), ...bell('A5', 0.12, 6, 1.1), ...bell('D6', 0.26, 5, 1.1)],
      },
      {
        name: 'Sword and salve',
        idea: 'Steel shinging as the blade comes up in the wind-up, a ringing cut, then two warm tones lifting for the heal.',
        cast: [N(6000, 4000, 3, 0.05, 0.2, 0.15, 7), T('sine', 3200, 2600, 0.05, 0.2, 0.2, 3)],
        impact: () => [N(800, null, 0.8, 0, 0.001, 0.1, 26), T('sine', 100, 50, 0, 0.002, 0.25, 26), T('sine', 1320, null, 0, 0.002, 0.6, 6), T('triangle', note('D4'), note('A4'), 0.12, 0.15, 0.8, 7), T('triangle', note('F#4'), note('D5'), 0.12, 0.15, 0.8, 5)],
      },
    ],
  },
  // ---- The eighth round: roster slice B's four (README.md, The eighth round).
  {
    id: 'grima',
    chosen: 0,
    colour: '#9a8fb8',
    does: 'Whispers poison at the enemy with the most mana: magic damage, and it loses 40 mana.',
    chips: ['wind-up 0.5 s', 'strike', 'drain mana'],
    teams: { A: [at('grima', 3, 1), at('gimli', 3, 3)], B: [at('ugluk', 3, 3), at('gandalf', 3, 1)] },
    takes: [
      {
        name: 'Whispered poison',
        idea: 'A breathy whisper rising through the wind-up, a soft dark thud, and the mana sucked out of the target in a sinking, hollow glide.',
        cast: [N(4200, 6000, 3, 0, 0.4, 0.1, 6), N(2600, 3600, 4, 0.1, 0.3, 0.1, 4)],
        impact: () => [T('sine', 110, 55, 0, 0.003, 0.2, 18), N(900, null, 1.5, 0, 0.001, 0.05, 10), T('sine', 880, 220, 0.04, 0.02, 0.5, 6), T('triangle', 660, 165, 0.08, 0.02, 0.5, 4), N(3000, 500, 2, 0.04, 0.05, 0.45, 6)],
      },
      {
        name: 'Serpent\'s tongue',
        idea: 'A thin hiss and two flicks of the tongue, then a dull blow and a falling minor third as the mana drains away.',
        cast: [N(5200, null, 6, 0.05, 0.3, 0.1, 5), N(3800, null, 5, 0.3, 0.001, 0.03, 8), N(3800, null, 5, 0.38, 0.001, 0.03, 7)],
        impact: () => [T('sine', 120, 60, 0, 0.002, 0.18, 18), N(1100, null, 1.5, 0, 0.001, 0.05, 10), T('sine', note('C5'), note('A4'), 0.05, 0.01, 0.25, 6), T('sine', note('A4'), note('F4'), 0.25, 0.01, 0.45, 5)],
      },
      {
        name: 'Ill counsel',
        idea: 'Built on Radagast\'s Earthy puff, darker: a murmur under the wind-up, a soft puff of poison, and a slow downward slur.',
        cast: [N(300, 500, 1, 0.1, 0.35, 0.05, 6), T('sawtooth', 140, 120, 0.1, 0.3, 0.1, 3, 500)],
        impact: () => [N(350, 200, 0.8, 0, 0.005, 0.3, 14), T('sine', 120, 60, 0, 0.002, 0.2, 16), T('triangle', 466, 117, 0.05, 0.02, 0.9, 6)],
      },
    ],
  },
  {
    id: 'shagrat',
    chosen: 1,
    colour: '#c0b050',
    does: 'Strikes every enemy beside him for 70% of his attack damage, then gains Armor and Magic Resist for the rest of the fight, more with each cast.',
    chips: ['wind-up 0.4 s', 'blow on adjacent', 'armor for the fight'],
    teams: { A: [at('shagrat', 3, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Tower captain',
        idea: 'Built on Gimli\'s Forge and anvil, rougher: a scimitar swept round through the wind-up, a heavy blow, and iron plates clanking into place, lower each time.',
        cast: [N(400, 1600, 1.2, 0.1, 0.28, 0.04, 8)],
        impact: () => [T('sine', 110, 50, 0, 0.002, 0.25, 26), N(700, null, 0.8, 0, 0.001, 0.08, 18), T('sine', 620, null, 0.12, 0.002, 0.35, 7), T('sine', 1490, null, 0.12, 0.002, 0.2, 4), T('sine', 560, null, 0.24, 0.002, 0.4, 7), T('sine', 1350, null, 0.24, 0.002, 0.22, 4)],
      },
      {
        name: 'Iron and stone',
        idea: 'A grunt, a wide swish and a thud on every side, then a grinding rise as his hide hardens.',
        cast: [T('sawtooth', 90, 70, 0.05, 0.05, 0.25, 6, 500), N(800, 3000, 1, 0.2, 0.18, 0.03, 8)],
        impact: () => [T('sine', 120, 55, 0, 0.002, 0.2, 24), N(900, null, 1.5, 0, 0.001, 0.06, 14), T('sawtooth', 65, 98, 0.1, 0.35, 0.3, 7, 450)],
      },
      {
        name: 'Cirith Ungol',
        idea: 'Built on Gorbag\'s Cirith Ungol: the same harsh Orc horn honks through the wind-up, then a crunch, and a shield slammed down.',
        cast: [T('square', 175, 165, 0.05, 0.05, 0.3, 5, 900), T('square', 185, 172, 0.05, 0.05, 0.3, 4, 900)],
        impact: () => [N(600, null, 0.8, 0, 0.001, 0.1, 20), T('sine', 100, 45, 0, 0.002, 0.25, 24), T('sine', 140, 70, 0.14, 0.002, 0.3, 22), N(1800, null, 1.5, 0.14, 0.001, 0.08, 12)],
      },
    ],
  },
  {
    id: 'olog-hai',
    chosen: 2,
    colour: '#b08a50',
    does: 'Drags the farthest enemy within 3 hexes to him and strikes it for 120% of his attack damage.',
    chips: ['wind-up 0.5 s', 'pull', 'strike'],
    teams: { A: [at('olog-hai', 3, 3)], B: [at('ugluk', 3, 3), at('legolas', 3, 1)] },
    takes: [
      {
        name: 'Troll\'s grip',
        idea: 'A deep grunt through the wind-up, a rattle of chain and a scrape as the enemy is dragged in, and a crushing blow.',
        cast: [T('sawtooth', 55, 75, 0, 0.45, 0.08, 9, 350), N(200, 320, 0.8, 0, 0.45, 0.05, 8)],
        impact: () => [...crackle(41, 0, 0.18, 10, 9, 2200), N(500, 200, 1.2, 0, 0.02, 0.22, 12), T('sine', 80, 28, 0.18, 0.003, 0.5, 40), N(600, null, 0.6, 0.18, 0.001, 0.12, 26)],
      },
      {
        name: 'Drag and smash',
        idea: 'A long scrape over stone sinking lower as the enemy comes, and one huge thump.',
        cast: [N(300, 600, 1, 0.1, 0.35, 0.05, 6)],
        impact: () => [N(1200, 300, 1.5, 0, 0.03, 0.2, 14), T('sine', 75, 25, 0.16, 0.003, 0.6, 42), N(400, null, 0.7, 0.16, 0.001, 0.15, 24)],
      },
      {
        name: 'Hill-troll',
        idea: 'Built on Dáin\'s Mattock, bigger and duller: stone crackling under a heavy fist, with no ring.',
        cast: [N(250, 500, 1.2, 0.1, 0.35, 0.05, 7), T('sine', 50, 60, 0.1, 0.35, 0.05, 12)],
        impact: () => [T('sine', 80, 30, 0, 0.002, 0.45, 38), ...crackle(43, 0, 0.16, 10, 12, 1400), N(300, null, 0.7, 0, 0.002, 0.3, 16)],
      },
    ],
  },
  {
    id: 'mouth-of-sauron',
    chosen: 0,
    colour: '#c04040',
    does: 'Strikes his target and the enemies around it with magic damage, and throws them into Despair: they deal 25% less damage for 4 s.',
    chips: ['wind-up 0.5 s', 'area', 'despair'],
    teams: { A: [at('mouth-of-sauron', 3, 1), at('gimli', 3, 3)], B: [at('ugluk', 3, 3), at('goblin', 2, 3), at('goblin', 4, 3)] },
    takes: [
      {
        name: 'Herald\'s mockery',
        idea: 'A low drone and a mocking, falling laugh of three slurred notes through the wind-up, then a dark swell, and a long sigh sinking under the targets.',
        cast: [T('sawtooth', 73, null, 0, 0.1, 0.5, 5, 400), ...[0.1, 0.22, 0.34].map((t, i) => T('sawtooth', 330 - i * 30, 290 - i * 30, t, 0.01, 0.1, 5, 1100))],
        impact: () => [T('sine', 90, 40, 0, 0.003, 0.4, 28), N(500, null, 0.7, 0, 0.002, 0.15, 16), T('sawtooth', note('D3'), note('A2'), 0.05, 0.1, 1, 7, 600), T('sawtooth', note('Ab2'), note('Eb2'), 0.05, 0.1, 1, 6, 600)],
      },
      {
        name: 'Black Gate',
        idea: 'Built on the Ringwraith\'s Dread: the same rising dread through the wind-up, a heavy blow, and the gate\'s hollow boom fading slowly.',
        cast: [T('sine', 55, 70, 0, 0.48, 0.02, 14), T('sawtooth', 55, 70, 0, 0.48, 0.02, 4, 250)],
        impact: () => [T('sine', 75, 30, 0, 0.002, 0.5, 32), N(500, null, 0.8, 0, 0.001, 0.1, 16), T('sine', 45, 38, 0.06, 0.05, 1.2, 18), N(180, null, 0.7, 0.06, 0.05, 1, 10)],
      },
      {
        name: 'Tokens of the fallen',
        idea: 'Small tokens clinking down as he shows them, then a soft blow and a cold, hollow tritone.',
        cast: [...bell('E6', 0.1, 4, 0.4), ...bell('C6', 0.2, 3, 0.4), ...bell('G#5', 0.32, 3, 0.5)],
        impact: () => [T('sine', 100, 45, 0, 0.003, 0.3, 24), N(700, null, 0.8, 0, 0.001, 0.08, 12), T('triangle', note('E3'), null, 0.05, 0.2, 1.2, 7), T('triangle', note('Bb3'), null, 0.05, 0.2, 1.2, 6)],
      },
    ],
  },
  // ---- The ninth round: roster slices C's and D's five (README.md, The ninth round).
  {
    id: 'gloin',
    chosen: 1,
    colour: '#fff0c8',
    does: 'Cleaves his target for 90% of his attack damage as true damage, which neither armor nor magic resist reduces.',
    chips: ['wind-up 0.4 s', 'strike', 'true damage'],
    teams: { A: [at('gloin', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Cleft plate',
        idea: 'Built on Merry\'s Armour cracks, the other blow that goes through armor: the same swing, strike and snap of breaking plates, heavier and lower, for a Dwarf\'s axe.',
        cast: [N(700, 1300, 1.8, 0.2, 0.15, 0.05, 4)],
        impact: () => [N(900, null, 0.9, 0, 0.001, 0.07, 18), T('sine', 120, 55, 0, 0.002, 0.18, 22), ...crackle(53, 0.03, 0.16, 8, 11, 2200), T('sine', 700, 450, 0.05, 0.002, 0.14, 5)],
      },
      {
        name: 'Through the mail',
        idea: 'A grunt as the axe goes up, then a cut that nothing stops: a deep thud and a long, tearing rip, with no clank of armor.',
        cast: [T('sawtooth', 100, 130, 0.1, 0.25, 0.05, 5, 600), N(500, 1400, 1.2, 0.15, 0.22, 0.03, 7)],
        impact: () => [N(1600, 400, 1.2, 0, 0.002, 0.25, 18), T('sine', 105, 45, 0, 0.002, 0.3, 28), N(3500, 1500, 2, 0.02, 0.01, 0.2, 6)],
      },
      {
        name: 'Erebor steel',
        idea: 'The whetted edge glints through the wind-up, and the axe bites with one clear, low bell of dwarf-forged steel.',
        cast: [T('sine', 2400, 3200, 0.15, 0.2, 0.05, 2), N(4000, 2500, 3, 0.15, 0.2, 0.05, 4)],
        impact: () => [T('sine', 110, 50, 0, 0.002, 0.25, 24), N(1100, null, 1, 0, 0.001, 0.06, 14), ...bell('D5', 0.01, 6, 0.9), ...bell('A5', 0.01, 4, 0.7)],
      },
    ],
  },
  {
    id: 'alatar',
    chosen: 1,
    colour: '#3cc4d8',
    does: 'Throws a bolt of blue fire that bounces from enemy to enemy, four in all, up to 2 hexes a hop: magic damage to each.',
    chips: ['wind-up 0.5 s', 'projectile', 'bounces', 'magic'],
    teams: { A: [at('alatar', 3, 1), at('gimli', 3, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3), at('goblin', 5, 3)] },
    takes: [
      {
        name: 'Blue whirl',
        idea: 'Built on Pippin\'s Sling whirr, the other shot that bounces: the same whirl quickening through the wind-up and snap as it flies, and on each enemy the thud with a cold blue ring, higher at each hop, for the magic.',
        cast: [0, 0.17, 0.3, 0.4].map((t, i) => N(900 + i * 200, null, 2, t, 0.02, 0.06, 4 + i)),
        release: () => [N(3000, 1500, 3, 0, 0.001, 0.05, 12), N(1500, 800, 1.5, 0.02, 0.005, 0.12, 5)],
        impact: (k) => [T('sine', 160, 90, 0, 0.002, 0.12, 16 - k * 2), N(800, null, 1.5, 0, 0.001, 0.04, 9), T('sine', 1175 * (1 + k * 0.12), null, 0.01, 0.003, 0.35, 5 - k * 0.5)],
      },
      {
        name: 'Wildfire',
        idea: 'A blue flame roars up through the wind-up, crackles all the way along the bounce, and bursts with a soft whump on each enemy.',
        cast: [N(500, 1500, 1, 0.05, 0.4, 0.05, 6), T('sine', 220, 330, 0.05, 0.4, 0.05, 3)],
        release: (_k, t) => [N(1200, 1800, 1, 0, 0.03, Math.max(t, 0.15), 6), ...crackle(61, 0, Math.max(t, 0.15), Math.max(6, Math.round(t * 25)), 4, 3000)],
        impact: (k) => [N(700, 300, 1, 0, 0.005, 0.25, 16 - k * 2), T('sine', 140, 60, 0, 0.002, 0.15, 14)],
      },
      {
        name: 'Hopping chimes',
        idea: 'A glide up as the fire gathers, a flick as it leaves, and a chime on each enemy, climbing a five-note scale from the far East, as if the bolt plays them.',
        cast: [T('triangle', note('D4'), note('A4'), 0.1, 0.35, 0.05, 4)],
        release: () => [T('sine', 2600, 1800, 0, 0.005, 0.1, 4)],
        impact: (k) => [...bell(['D5', 'E5', 'G5', 'A5', 'B5'][k % 5]!, 0, 7, 0.5), T('sine', 140, 70, 0, 0.002, 0.1, 12)],
      },
    ],
  },
  {
    id: 'bandobras',
    chosen: 2,
    colour: '#e0a85a',
    does: 'Swings his club at his target for 120% of his attack damage and knocks it back 2 hexes.',
    chips: ['wind-up 0.4 s', 'strike', 'knockback'],
    teams: { A: [at('bandobras', 3, 3)], B: [at('ugluk', 3, 3)] },
    takes: [
      {
        name: 'Club and clout',
        idea: 'Built on Beregond\'s Tower guard, the other single blow that puts its target out of the fight for a moment: the same swing and thud, the shield\'s clang a hollow wooden knock for the club, and a whoosh falling away as the target is knocked back.',
        cast: [N(800, 1500, 1.5, 0.2, 0.15, 0.05, 4)],
        impact: () => [T('sine', 420, null, 0, 0.002, 0.25, 9), T('sine', 1090, null, 0, 0.002, 0.12, 4), T('sine', 120, 60, 0, 0.002, 0.18, 22), N(2000, null, 2, 0, 0.001, 0.05, 12), N(1400, 500, 1.5, 0.03, 0.02, 0.3, 8)],
      },
      {
        name: 'Golfimbul\'s head',
        idea: 'A big swing, a hollow thock, a whistle as the target sails off, and a thump where it comes down.',
        cast: [N(300, 900, 1, 0.05, 0.33, 0.02, 7)],
        impact: () => [T('triangle', 330, 260, 0, 0.002, 0.1, 16), N(900, null, 4, 0, 0.001, 0.03, 12), T('sine', 120, 55, 0, 0.002, 0.2, 22), T('sine', 900, 1800, 0.04, 0.01, 0.3, 4), T('sine', 130, 65, 0.38, 0.002, 0.12, 10)],
      },
      {
        name: 'Bullroarer',
        idea: 'His name in sound: a short, buzzing bellow through the wind-up, a heavy knock of the club, and a rush of air as the target goes.',
        cast: [T('sawtooth', 98, 123, 0.05, 0.25, 0.12, 7, 700), T('sawtooth', 100, 125, 0.05, 0.25, 0.12, 6, 700), N(400, null, 1, 0.05, 0.25, 0.1, 4)],
        impact: () => [T('sine', 110, 45, 0, 0.002, 0.3, 28), N(700, null, 1, 0, 0.001, 0.08, 20), T('triangle', 380, 300, 0, 0.002, 0.1, 8), N(1000, 400, 1, 0.05, 0.02, 0.35, 7)],
      },
    ],
  },
  {
    id: 'arwen',
    chosen: 0,
    colour: '#e4ecff',
    does: 'Gives Grace for 5 s to the ally within 2 hexes with the lowest share of their health, herself among them: the next damage that would kill it leaves it at 1 health, and it heals. Staged with Gimli beside her at 40% of his health.',
    chips: ['wind-up 0.5 s', 'Grace', 'lowest-health ally'],
    teams: { A: [at('arwen', 3, 3), at('gimli', 2, 3), at('boromir', 4, 3)], B: [at('goblin', 2, 3), at('goblin', 3, 3), at('goblin', 4, 3)] },
    hurt: { units: ['gimli'], pct: 40 },
    takes: [
      {
        name: 'Evening star',
        idea: 'Built on Galadriel\'s Phial light, the other Elf\'s light that keeps allies from harm: the same crystal notes quickening through the wind-up, and a softer chord for the one ally, like a single star, with no flash or thud for damage.',
        cast: [...[0, 0.14, 0.25, 0.33, 0.4, 0.45].map((t, i) => T('sine', note(['E6', 'B6', 'G#6', 'E7', 'B6', 'E7'][i] ?? 'E6'), null, t, 0.003, 0.2, 3.5 + i * 0.5)), N(8000, null, 1, 0, 0.45, 0.05, 3)],
        impact: () => [...bell('E6', 0, 7, 1.6), ...bell('B6', 0.06, 5, 1.4), ...bell('G#6', 0.12, 4, 1.4), N(9000, 5000, 1, 0, 0.01, 0.5, 6)],
      },
      {
        name: 'Gift of grace',
        idea: 'A warm held chord gathers through the wind-up, and as the Grace lands it settles from suspense into a soft major.',
        cast: [T('triangle', note('A4'), null, 0.05, 0.4, 0.1, 4), T('triangle', note('D5'), null, 0.05, 0.4, 0.1, 3)],
        impact: () => [T('triangle', note('A4'), null, 0, 0.1, 1.2, 6), T('triangle', note('D5'), note('C#5'), 0, 0.1, 1.2, 5), T('triangle', note('E5'), null, 0, 0.1, 1.2, 5), T('sine', note('A5'), null, 0.15, 0.1, 1, 3)],
      },
      {
        name: 'Undómiel',
        idea: 'A harp rising through the wind-up, and one long, high note, two tones beating gently, held like starlight.',
        cast: [pluck('A4', 0, 5, 0.4), pluck('C#5', 0.1, 5, 0.4), pluck('E5', 0.2, 5, 0.4), pluck('A5', 0.3, 5, 0.5)],
        impact: () => [T('sine', 1760, null, 0, 0.15, 1.4, 4), T('sine', 1764, null, 0, 0.15, 1.4, 4), pluck('E6', 0, 4, 0.8), N(7000, null, 2, 0, 0.2, 0.8, 3)],
      },
    ],
  },
  {
    id: 'shelob',
    chosen: 0,
    colour: '#c8d040',
    does: 'Stings her target: stunned for 1.5 s, and poisoned for 4 s, true damage every second, and Wounded, healed 50% less, while poisoned. A Large unit. Staged against Treebeard, who lives through the poison and whose regeneration it cuts.',
    chips: ['wind-up 0.5 s', 'strike', 'stun', 'poison', 'Large'],
    teams: { A: [at('shelob', 3, 3)], B: [at('treebeard', 3, 3)] },
    takes: [
      {
        name: 'Sting and stupor',
        idea: 'Built on Beregond\'s Tower guard, the other strike that stuns: a stab, and its ring wobbling off for the stun, lower and sour, with a seep of poison sinking under it.',
        cast: [N(700, 1300, 1.5, 0.25, 0.22, 0.03, 4)],
        impact: () => [T('sine', 620, null, 0, 0.002, 0.6, 7), T('sine', 1610, null, 0, 0.002, 0.35, 3), T('sine', 110, 50, 0, 0.002, 0.18, 20), N(3200, null, 2, 0, 0.001, 0.05, 12), T('triangle', 300, 150, 0.1, 0.05, 1.2, 4), N(2200, 900, 2, 0.1, 0.1, 1, 3)],
      },
      {
        name: 'Venom drips',
        idea: 'A hiss through the wind-up, a stab, and a drop of venom for each second the poison bites, four slow drips sinking lower.',
        cast: [N(2400, null, 3, 0.15, 0.3, 0.05, 3)],
        impact: () => [N(3000, 1500, 2, 0, 0.001, 0.06, 14), T('sine', 130, 60, 0, 0.002, 0.15, 20), N(5000, 2500, 3, 0.03, 0.02, 0.4, 6), ...[1, 2, 3, 4].map((t, i) => T('sine', 700 - i * 80, 1100 - i * 80, t, 0.003, 0.07, 6))],
      },
      {
        name: 'Torech Ungol',
        idea: 'Eight legs skittering over stone through the wind-up, a sharp stab, and a low, cold drone that hangs on as the target freezes.',
        cast: crackle(71, 0.05, 0.45, 12, 5, 3200),
        impact: () => [N(2600, 1200, 2.5, 0, 0.001, 0.07, 16), T('sine', 95, 40, 0, 0.003, 0.35, 26), T('sawtooth', 62, 58, 0.05, 0.1, 1.4, 5, 300), T('sine', 62, null, 0.05, 0.1, 1.4, 8)],
      },
    ],
  },
];
