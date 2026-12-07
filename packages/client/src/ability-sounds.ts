// Each unit's ability sound in fights (docs/game-spec.md section 12, Sound, Ability sounds): the take
// chosen for it in the ability-sound study (art/sound-study/README.md), made of the same tones as the
// interface's sounds. A sound has three parts, each from its own moment of the cast: the cast, through
// the wind-up; each hit's release; and each hit's landing. When each part plays is worked out in
// ability-watch.ts. The study's chosen takes and these are kept the same by test/ability-sounds.test.ts.

import type { UnitId } from '@lotr-tactics/sim';
import { bell, brass, drum, note, pluck, type Tone, type Wave } from './sound.js';

export interface AbilitySound {
  /** From the cast, through the wind-up. */
  readonly cast: readonly Tone[];
  /**
   * From the release of hit `k`; `travel` is that hit's time to its landing, in seconds, or for a single
   * release with several landings, such as a charge's, the time to the last.
   */
  readonly release?: (k: number, travel: number) => readonly Tone[];
  /** From the landing of hit `k`, counted over all the cast's landings in order. */
  readonly impact: (k: number) => readonly Tone[];
}

function T(wave: Exclude<Wave, 'noise'>, hz: number, to: number | null, at: number, attack: number, decay: number, gain: number, lowpass?: number): Tone {
  return { wave, hz, ...(to === null ? {} : { to }), at, attack, decay, gain, ...(lowpass === undefined ? {} : { lowpass }) };
}

function N(hz: number, to: number | null, q: number, at: number, attack: number, decay: number, gain: number): Tone {
  return { wave: 'noise', hz, ...(to === null ? {} : { to }), q, at, attack, decay, gain };
}

/** Short crackles, spread by a seeded generator so a sound is the same each time. */
function crackle(seed: number, from: number, to: number, count: number, gain: number, hz = 2400): Tone[] {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => N(hz * (0.7 + r() * 0.8), null, 4, from + r() * (to - from), 0.001, 0.015 + r() * 0.03, gain * (0.5 + r() * 0.5)));
}

/** Every unit's ability sound, by unit, with the name of its take in the study. Monsters and summons have none. */
const TAKES = {
  // Staff on stone
  gandalf: {
    cast: [N(300, 2200, 1.5, 0, 0.5, 0.1, 14), T('sine', 55, 82, 0, 0.55, 0.05, 18)],
    impact: () => [T('sine', 95, 32, 0, 0.003, 0.9, 42), N(1400, null, 0.6, 0, 0.002, 0.18, 30), N(300, 120, 0.7, 0, 0.01, 1.1, 18), ...bell('A5', 0.02, 9, 1.4), ...bell('E6', 0.05, 7, 1.2)],
  },
  // Bowstring rhythm
  legolas: {
    cast: [T('sawtooth', 80, 150, 0, 0.3, 0.08, 7, 500), N(2500, null, 4, 0, 0.3, 0.05, 4)],
    release: () => [T('triangle', 260, 200, 0, 0.002, 0.09, 14), N(3200, null, 3, 0, 0.001, 0.04, 10)],
    impact: () => [T('sine', 320, 120, 0, 0.002, 0.07, 18), N(1400, null, 2, 0, 0.001, 0.04, 12)],
  },
  // Rivendell waters
  elrond: {
    cast: [
      N(700, 1800, 1.5, 0, 0.25, 0.5, 10),
      ...[0.05, 0.13, 0.19, 0.28, 0.36, 0.42].map((t, i) => {
        const hz = [760, 1180, 940, 1420, 820, 1260][i] ?? 900;
        return T('sine', hz, hz * 1.4, t, 0.004, 0.04, 6);
      }),
    ],
    impact: () => [T('triangle', note('A3'), null, 0, 0.15, 1.2, 9), T('triangle', note('E4'), null, 0, 0.15, 1.2, 8), T('triangle', note('C#5'), null, 0, 0.15, 1.2, 7), N(2000, null, 2, 0, 0.1, 0.6, 5)],
  },
  // Ring slips on
  frodo: {
    cast: [T('sine', 3520, null, 0.2, 0.002, 0.25, 7), T('sine', 5280, null, 0.2, 0.002, 0.15, 4)],
    release: () => [T('sine', 110, 55, 0, 0.3, 1.7, 16), T('sawtooth', 55, null, 0, 0.4, 1.6, 7, 300), T('sawtooth', 56.5, null, 0, 0.4, 1.6, 7, 300), N(400, 250, 3, 0, 0.5, 1.4, 10)],
    impact: () => [N(4000, null, 1.5, 0, 0.002, 0.07, 16), T('sine', 700, 220, 0, 0.002, 0.09, 18), N(1200, null, 1, 0, 0.001, 0.06, 14)],
  },
  // Fireball arc
  saruman: {
    cast: [N(300, 1500, 1, 0, 0.45, 0.05, 14), ...crackle(7, 0.05, 0.45, 6, 7)],
    release: (_k, t) => [N(600, 1600, 0.8, 0, 0.01, 0.2, 18), N(1200, 450, 1.2, 0, 0.05, Math.max(t - 0.05, 0.05), 12)],
    impact: () => [T('sine', 85, 30, 0, 0.003, 1, 40), N(700, 200, 0.5, 0, 0.002, 0.9, 30), ...crackle(11, 0.1, 0.9, 8, 6)],
  },
  // Cloven horn
  boromir: {
    cast: [N(600, 1300, 2, 0, 0.35, 0.06, 9)],
    impact: () => [T('square', 147, null, 0, 0.06, 1.1, 10, 900), T('square', 150, null, 0, 0.06, 1.1, 9, 900), T('sawtooth', 74, null, 0, 0.08, 1, 8, 500), N(900, 500, 2, 0, 0.05, 0.9, 8)],
  },
  // Horns of the Mark
  theoden: {
    cast: [N(450, 1000, 1, 0, 0.3, 0.05, 7)],
    release: (_k, t) => [brass('E3', 0, 12, Math.max(t, 0.3) + 0.2, 1500), brass('B3', 0, 9, Math.max(t, 0.3) + 0.2, 1500)],
    impact: () => [N(1300, null, 0.6, 0, 0.001, 0.1, 26), T('sine', 140, 55, 0, 0.002, 0.2, 26), ...bell('E6', 0.04, 4, 0.5)],
  },
  // War drums
  gothmog: {
    cast: [...drum(0, 22), ...drum(0.2, 24)],
    impact: () => [...drum(0, 34), ...drum(0.14, 30), ...drum(0.28, 34), T('sawtooth', 55, 82, 0.05, 0.3, 0.6, 9, 300)],
  },
  // Phial light
  galadriel: {
    cast: [...[0, 0.16, 0.28, 0.37, 0.44, 0.5, 0.55].map((t, i) => T('sine', note(['E6', 'B6', 'G#6', 'E7', 'B6', 'E7', 'G#7'][i] ?? 'E6'), null, t, 0.003, 0.2, 4 + i * 0.6)), N(8000, null, 1, 0, 0.55, 0.05, 4)],
    impact: () => [...bell('E5', 0, 9, 1.6), ...bell('B5', 0.01, 8, 1.5), ...bell('E6', 0.02, 7, 1.4), ...bell('G#6', 0.03, 6, 1.3), N(9000, 4000, 1, 0, 0.005, 0.7, 12), T('sine', 82, 41, 0, 0.003, 0.5, 20)],
  },
  // Iron mace
  'witch-king': {
    cast: [N(300, 700, 1, 0.1, 0.2, 0.05, 6)],
    release: (_k, t) => [0, Math.max(t, 0.1) * 0.5].map((at2) => T('sine', 110, 55, at2, 0.002, 0.08, 18)),
    impact: () => [T('sine', 70, 25, 0, 0.003, 0.6, 44), N(600, null, 0.6, 0, 0.001, 0.14, 30), T('sine', 640, null, 0, 0.002, 0.3, 8), T('sine', 1710, null, 0, 0.002, 0.2, 5), N(2500, null, 2, 0.04, 0.001, 0.06, 12)],
  },
  // Sling whirr
  pippin: {
    cast: [0, 0.14, 0.25, 0.33].map((t, i) => N(700 + i * 150, null, 2, t, 0.02, 0.06, 4 + i)),
    release: () => [N(2500, 1200, 3, 0, 0.001, 0.05, 12), N(1200, 600, 1.5, 0.02, 0.005, 0.12, 5)],
    impact: (k) => [T('sine', 160, 90, 0, 0.002, 0.12, 16 - k * 2), N(600, null, 1.5, 0, 0.001, 0.04, 10)],
  },
  // Uruk longbow
  lurtz: {
    cast: [T('sawtooth', 70, 95, 0, 0.3, 0.1, 6, 500), N(400, 700, 4, 0, 0.3, 0.1, 5)],
    release: () => [T('triangle', 110, 98, 0, 0.002, 0.35, 16), N(1200, null, 2, 0, 0.001, 0.04, 10)],
    impact: () => [T('sine', 150, 70, 0, 0.002, 0.15, 20), N(700, null, 1.5, 0, 0.001, 0.05, 12)],
  },
  // Gollum, gollum
  gollum: {
    cast: [0.05, 0.22].map((t) => N(250, 140, 6, t, 0.005, 0.09, 16)),
    impact: (k) => [N(3500, 2000, 2, 0, 0.001, 0.06, 10), T('sine', 160, 90, 0, 0.002, 0.07, 12), ...(k === 2 ? [N(220, 120, 5, 0.12, 0.01, 0.18, 14), T('sine', 300, 180, 0.12, 0.01, 0.16, 6)] : [])],
  },
  // Flame of the West
  aragorn: {
    cast: [T('sine', 1760, 2200, 0.1, 0.25, 0.05, 3)],
    impact: () => [N(1000, null, 0.8, 0, 0.001, 0.08, 22), T('sine', 120, 60, 0, 0.002, 0.2, 22), ...bell('A5', 0, 7, 1.1), brass('D3', 0.08, 7, 0.9), brass('F#3', 0.18, 6, 0.8), brass('A3', 0.28, 7, 0.9)],
  },
  // The Eye
  sauron: {
    cast: [T('sawtooth', 55, 70, 0, 0.45, 0.1, 10, 300), N(400, 900, 1, 0, 0.45, 0.1, 10)],
    impact: () => [N(700, 250, 0.7, 0, 0.005, 1, 28), T('sine', 70, 30, 0, 0.003, 0.7, 40), ...crackle(9, 0.05, 0.8, 12, 7, 2200)],
  },
  // Silent marksmen
  haldir: {
    cast: [N(500, 800, 2, 0.1, 0.3, 0.03, 3)],
    release: () => [N(1800, null, 4, 0, 0.001, 0.03, 10), T('triangle', 220, 200, 0, 0.002, 0.08, 5)],
    impact: () => [T('sine', 140, 70, 0, 0.002, 0.08, 12), N(500, null, 1.5, 0, 0.001, 0.04, 7)],
  },
  // Forge and anvil
  gimli: {
    cast: [N(300, 600, 1, 0, 0.35, 0.05, 6)],
    impact: () => [T('sine', 1050, null, 0, 0.002, 0.5, 9), T('sine', 2620, null, 0, 0.002, 0.3, 5), T('sine', 4100, null, 0, 0.002, 0.15, 3), T('sine', 120, 60, 0, 0.002, 0.2, 24), N(400, 900, 1, 0.15, 0.1, 0.35, 9)],
  },
  // Creaking wood
  treebeard: {
    cast: [T('sawtooth', 60, 85, 0, 0.45, 0.1, 8, 400), ...crackle(4, 0.05, 0.45, 8, 5, 900)],
    release: (_k, t) => [N(250, 150, 1, 0, 0.1, Math.max(t, 0.1), 7)],
    impact: () => [T('sine', 60, 25, 0, 0.003, 0.9, 50), N(500, null, 0.6, 0, 0.001, 0.2, 32), ...crackle(6, 0.05, 0.6, 10, 7, 1600)],
  },
  // Shadow rush
  khamul: {
    cast: [N(300, 600, 1, 0, 0.3, 0.05, 7)],
    release: (_k, t) => [N(500, 300, 0.8, 0, 0.05, Math.max(t, 0.1) + 0.1, 10)],
    impact: () => [N(700, null, 1.2, 0, 0.12, 0.02, 16), T('sine', 80, null, 0, 0.12, 0.03, 18)],
  },
  // Clever trick
  bilbo: {
    cast: [T('sine', 1200, 300, 0.25, 0.005, 0.08, 6), N(2500, null, 3, 0.25, 0.001, 0.03, 6)],
    impact: () => [T('sine', 150, 75, 0, 0.002, 0.1, 18), N(1200, null, 1.5, 0, 0.001, 0.04, 10), ...[0.06, 0.12, 0.18].map((t, i) => T('sine', [2093, 2637, 3136][i]!, null, t, 0.002, 0.15, 3))],
  },
  // Steady aim
  faramir: {
    cast: [T('sine', 60, 45, 0.04, 0.005, 0.12, 14), T('sine', 55, 42, 0.2, 0.005, 0.12, 11)],
    release: () => [pluck('D3', 0, 11, 0.3)],
    impact: () => [T('sine', 150, 75, 0, 0.002, 0.12, 16), N(800, null, 2, 0, 0.001, 0.04, 9)],
  },
  // Earthy puff
  radagast: {
    cast: [N(400, 700, 1, 0.1, 0.35, 0.05, 5)],
    release: () => [N(500, 300, 1.5, 0, 0.01, 0.15, 6)],
    impact: () => [N(350, 200, 0.8, 0, 0.005, 0.35, 16), T('sine', 120, 60, 0, 0.002, 0.2, 18), T('triangle', 330, 165, 0.05, 0.02, 0.8, 5)],
  },
  // Dread
  ringwraith: {
    cast: [T('sine', 55, 70, 0, 0.48, 0.02, 16), T('sawtooth', 55, 70, 0, 0.48, 0.02, 4, 250)],
    release: (_k, t) => [T('sine', 70, 70, 0, 0.01, Math.max(t, 0.1), 10)],
    impact: () => [T('sine', 75, 30, 0, 0.002, 0.5, 34), N(500, null, 0.8, 0, 0.001, 0.1, 18)],
  },
  // Knife in the dark
  grishnakh: {
    cast: [N(6000, 4500, 4, 0.1, 0.12, 0.15, 5)],
    impact: () => [N(4000, 2000, 3, 0, 0.001, 0.05, 16), T('sine', 2600, null, 0, 0.002, 0.25, 3), T('sine', 160, 80, 0, 0.002, 0.08, 14)],
  },
  // Armour cracks
  merry: {
    cast: [N(1000, 1600, 2, 0.2, 0.15, 0.05, 3)],
    impact: () => [N(1200, null, 1, 0, 0.001, 0.05, 14), T('sine', 150, 75, 0, 0.002, 0.1, 14), ...crackle(21, 0.04, 0.16, 7, 10, 2600), T('sine', 900, 600, 0.05, 0.002, 0.1, 4)],
  },
  // Faithful twinkle
  sam: {
    cast: [T('sine', 900, 300, 0.25, 0.005, 0.08, 4), N(2000, null, 3, 0.25, 0.001, 0.03, 4)],
    impact: () => [T('sine', 2093, null, 0, 0.002, 0.25, 4), T('sine', 2637, null, 0.05, 0.002, 0.25, 4), T('sine', 2637, null, 0.14, 0.002, 0.25, 4), T('sine', 3136, null, 0.19, 0.002, 0.35, 4)],
  },
  // Horn at the door
  hama: {
    cast: [N(450, 1000, 1, 0, 0.3, 0.05, 5)],
    impact: () => [brass('E3', 0, 9, 0.35, 1500), brass('B3', 0, 7, 0.35, 1500), N(1300, null, 0.6, 0, 0.001, 0.08, 16), T('sine', 140, 55, 0, 0.002, 0.15, 16), ...bell('E6', 0.04, 3, 0.4)],
  },
  // Old lord's call
  balin: {
    cast: [T('sawtooth', note('D2'), null, 0, 0.3, 0.15, 6, 500), T('sawtooth', note('A2'), null, 0, 0.3, 0.15, 5, 500)],
    impact: () => [T('sawtooth', note('D2'), null, 0, 0.05, 0.9, 7, 600), T('sawtooth', note('A2'), null, 0, 0.05, 0.9, 6, 600), T('sawtooth', note('D3'), null, 0, 0.05, 0.9, 5, 700), T('sine', 120, 60, 0, 0.002, 0.2, 14)],
  },
  // Rohan steel
  eowyn: {
    cast: [N(900, 1500, 1.5, 0.2, 0.15, 0.05, 4)],
    impact: () => [T('sine', 130, 60, 0, 0.002, 0.15, 18), N(1500, null, 2, 0, 0.001, 0.04, 14), N(3000, 1500, 1.5, 0.06, 0.002, 0.08, 16), T('sine', 2093, null, 0.08, 0.005, 1, 5), T('sine', 3136, null, 0.08, 0.005, 0.7, 3)],
  },
  // Bred for war
  ugluk: {
    cast: [...drum(0, 18), ...drum(0.2, 20)],
    impact: () => [...drum(0, 32), T('sawtooth', 55, 82, 0.05, 0.3, 0.5, 8, 300)],
  },
  // Tower guard
  beregond: {
    cast: [N(1000, 1700, 1.5, 0.2, 0.15, 0.05, 3)],
    impact: () => [T('sine', 950, null, 0, 0.002, 0.45, 8), T('sine', 2470, null, 0, 0.002, 0.3, 4), T('sine', 120, 60, 0, 0.002, 0.15, 18), N(2800, null, 2, 0, 0.001, 0.04, 12)],
  },
  // Mattock
  dain: {
    cast: [N(400, 800, 1.5, 0.1, 0.25, 0.05, 5)],
    impact: () => [T('sine', 95, 40, 0, 0.002, 0.3, 30), ...crackle(31, 0, 0.12, 8, 12, 1800), T('sine', 1300, null, 0.05, 0.005, 0.9, 4), T('sine', 1950, null, 0.05, 0.005, 0.6, 3)],
  },
  // Horn of the Hornburg
  gamling: {
    cast: [N(600, 1300, 2, 0, 0.35, 0.06, 8)],
    impact: () => [T('square', 220, null, 0, 0.06, 0.9, 9, 1100), T('square', 224, null, 0, 0.06, 0.9, 8, 1100), T('sawtooth', 110, null, 0, 0.08, 0.8, 7, 600), T('square', 220, null, 0.45, 0.06, 0.6, 4, 700), T('square', 224, null, 0.45, 0.06, 0.6, 3, 700)],
  },
  // Warg pounce
  sharku: {
    cast: [0.15, 0.3].map((t) => T('sine', 100, 50, t, 0.002, 0.08, 14)),
    impact: () => [T('sine', 80, 30, 0, 0.003, 0.35, 28), N(900, 500, 2, 0, 0.001, 0.1, 18), N(2400, null, 2, 0.03, 0.001, 0.05, 8)],
  },
  // Crude shafts
  gorbag: {
    cast: [N(600, 900, 2, 0.15, 0.2, 0.05, 3)],
    release: (k, t) => crackle(37 + k, 0, Math.max(t, 0.1), 4, 4, 2600),
    impact: () => [T('sine', 140, 70, 0, 0.002, 0.08, 12), N(500, null, 1.5, 0, 0.001, 0.04, 7)],
  },
  // Horns and spear
  eomer: {
    cast: [N(450, 1000, 1, 0, 0.3, 0.05, 6)],
    impact: () => [brass('E3', 0, 10, 0.5, 1500), brass('B3', 0, 8, 0.5, 1500), N(1600, 700, 1, 0, 0.002, 0.12, 24), T('sine', 140, 55, 0, 0.002, 0.2, 22), N(1300, null, 0.6, 0.06, 0.001, 0.08, 14)],
  },
  // Whispered poison
  grima: {
    cast: [N(4200, 6000, 3, 0, 0.4, 0.1, 6), N(2600, 3600, 4, 0.1, 0.3, 0.1, 4)],
    impact: () => [T('sine', 110, 55, 0, 0.003, 0.2, 18), N(900, null, 1.5, 0, 0.001, 0.05, 10), T('sine', 880, 220, 0.04, 0.02, 0.5, 6), T('triangle', 660, 165, 0.08, 0.02, 0.5, 4), N(3000, 500, 2, 0.04, 0.05, 0.45, 6)],
  },
  // Iron and stone
  shagrat: {
    cast: [T('sawtooth', 90, 70, 0.05, 0.05, 0.25, 6, 500), N(800, 3000, 1, 0.2, 0.18, 0.03, 8)],
    impact: () => [T('sine', 120, 55, 0, 0.002, 0.2, 24), N(900, null, 1.5, 0, 0.001, 0.06, 14), T('sawtooth', 65, 98, 0.1, 0.35, 0.3, 7, 450)],
  },
  // Hill-troll
  'olog-hai': {
    cast: [N(250, 500, 1.2, 0.1, 0.35, 0.05, 7), T('sine', 50, 60, 0.1, 0.35, 0.05, 12)],
    impact: () => [T('sine', 80, 30, 0, 0.002, 0.45, 38), ...crackle(43, 0, 0.16, 10, 12, 1400), N(300, null, 0.7, 0, 0.002, 0.3, 16)],
  },
  // Herald's mockery
  'mouth-of-sauron': {
    cast: [T('sawtooth', 73, null, 0, 0.1, 0.5, 5, 400), ...[0.1, 0.22, 0.34].map((t, i) => T('sawtooth', 330 - i * 30, 290 - i * 30, t, 0.01, 0.1, 5, 1100))],
    impact: () => [T('sine', 90, 40, 0, 0.003, 0.4, 28), N(500, null, 0.7, 0, 0.002, 0.15, 16), T('sawtooth', note('D3'), note('A2'), 0.05, 0.1, 1, 7, 600), T('sawtooth', note('Ab2'), note('Eb2'), 0.05, 0.1, 1, 6, 600)],
  },
  // Roster slices C's and D's five: the first take of each in the study's ninth round, until one is picked.
  // Cleft plate
  gloin: {
    cast: [N(700, 1300, 1.8, 0.2, 0.15, 0.05, 4)],
    impact: () => [N(900, null, 0.9, 0, 0.001, 0.07, 18), T('sine', 120, 55, 0, 0.002, 0.18, 22), ...crackle(53, 0.03, 0.16, 8, 11, 2200), T('sine', 700, 450, 0.05, 0.002, 0.14, 5)],
  },
  // Blue whirl
  alatar: {
    cast: [0, 0.17, 0.3, 0.4].map((t, i) => N(900 + i * 200, null, 2, t, 0.02, 0.06, 4 + i)),
    release: () => [N(3000, 1500, 3, 0, 0.001, 0.05, 12), N(1500, 800, 1.5, 0.02, 0.005, 0.12, 5)],
    impact: (k) => [T('sine', 160, 90, 0, 0.002, 0.12, 16 - k * 2), N(800, null, 1.5, 0, 0.001, 0.04, 9), T('sine', 1175 * (1 + k * 0.12), null, 0.01, 0.003, 0.35, 5 - k * 0.5)],
  },
  // Club and clout
  bandobras: {
    cast: [N(800, 1500, 1.5, 0.2, 0.15, 0.05, 4)],
    impact: () => [T('sine', 420, null, 0, 0.002, 0.25, 9), T('sine', 1090, null, 0, 0.002, 0.12, 4), T('sine', 120, 60, 0, 0.002, 0.18, 22), N(2000, null, 2, 0, 0.001, 0.05, 12), N(1400, 500, 1.5, 0.03, 0.02, 0.3, 8)],
  },
  // Evening star
  arwen: {
    cast: [...[0, 0.14, 0.25, 0.33, 0.4, 0.45].map((t, i) => T('sine', note(['E6', 'B6', 'G#6', 'E7', 'B6', 'E7'][i] ?? 'E6'), null, t, 0.003, 0.2, 3.5 + i * 0.5)), N(8000, null, 1, 0, 0.45, 0.05, 3)],
    impact: () => [...bell('E6', 0, 7, 1.6), ...bell('B6', 0.06, 5, 1.4), ...bell('G#6', 0.12, 4, 1.4), N(9000, 5000, 1, 0, 0.01, 0.5, 6)],
  },
  // Sting and stupor
  shelob: {
    cast: [N(700, 1300, 1.5, 0.25, 0.22, 0.03, 4)],
    impact: () => [T('sine', 620, null, 0, 0.002, 0.6, 7), T('sine', 1610, null, 0, 0.002, 0.35, 3), T('sine', 110, 50, 0, 0.002, 0.18, 20), N(3200, null, 2, 0, 0.001, 0.05, 12), T('triangle', 300, 150, 0.1, 0.05, 1.2, 4), N(2200, 900, 2, 0.1, 0.1, 1, 3)],
  },
} satisfies Record<UnitId, AbilitySound>;

/**
 * Every unit's ability sound: the take chosen for it in the study, or for a unit with none chosen
 * yet, its first take there (test/pending.ts, abilitySound).
 */
export const ABILITY_SOUNDS: Readonly<Record<UnitId, AbilitySound>> = TAKES;
