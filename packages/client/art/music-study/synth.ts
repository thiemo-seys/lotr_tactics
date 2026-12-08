// The study's synthesized candidate (README.md): a Victory and a Defeat built, like the game's
// stings, only from the interface sounds' tones in src/sound.ts, so a pick goes into CUES as data.
// Longer and fuller than the stings they would replace: a drum, a run, a brass chord over a low
// root, bells and a breath of noise.

import { bell, brass, drum, note, pluck, type CueSound } from '../../src/sound.js';

export const SYNTH: Readonly<Record<'victory' | 'defeat', CueSound>> = {
  victory: {
    duck: 70,
    tones: [
      ...drum(0, 34),
      pluck('D5', 0, 12, 0.3),
      pluck('F#5', 0.08, 12, 0.3),
      pluck('A5', 0.16, 12, 0.3),
      pluck('D6', 0.24, 13, 0.4),
      ...drum(0.36, 30),
      brass('D4', 0.36, 8, 1.8, 1600),
      brass('F#4', 0.36, 7, 1.8, 1600),
      brass('A4', 0.36, 7, 1.8, 1600),
      brass('D5', 0.36, 6, 1.8, 1800),
      { wave: 'sine', hz: note('D2'), at: 0.36, attack: 0.03, decay: 1.8, gain: 16 },
      ...bell('D6', 0.36, 9, 1.6),
      ...bell('A6', 0.52, 6, 1.3),
      ...bell('F#6', 0.68, 5, 1.1),
      { wave: 'noise', hz: 7000, q: 1, at: 0.36, attack: 0.2, decay: 1.2, gain: 5 },
    ],
  },
  defeat: {
    duck: 70,
    tones: [
      ...drum(0, 34),
      brass('A3', 0, 9, 0.55, 900),
      brass('F3', 0.3, 9, 0.55, 900),
      brass('D3', 0.6, 9, 1.8, 800),
      brass('A2', 0.6, 7, 1.8, 700),
      { wave: 'sine', hz: note('D2'), to: note('A1'), at: 0.6, attack: 0.05, decay: 2, gain: 20 },
      ...drum(0.6, 26),
      ...bell('D4', 0.6, 8, 2.2),
      { wave: 'noise', hz: 500, to: 250, q: 0.7, at: 0.6, attack: 0.5, decay: 1.6, gain: 7 },
    ],
  },
};
