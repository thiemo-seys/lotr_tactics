import type { AttackSounds } from './attack-watch.js';
import type { Tone } from './sound.js';
import { N, T } from './tones.js';

export const vary = (k: number) => [1, 1.06, 0.95, 1.03][k % 4]!;

export const louder = (tones: readonly Tone[], by: number) => tones.map((t) => ({ ...t, gain: t.gain * by }));

export const later = (tones: readonly Tone[], by: number, pitch = 1) =>
  tones.map((t) => ({
    ...t,
    at: (t.at ?? 0) + by,
    hz: t.hz * pitch,
    ...(t.to === undefined ? {} : { to: t.to * pitch }),
  }));

export const muffled = (tones: readonly Tone[], by: number, lowpass: number) =>
  tones.flatMap((t) =>
    t.wave === 'noise'
      ? t.hz > lowpass
        ? []
        : [{ ...t, gain: t.gain * by }]
      : [
          {
            ...t,
            gain: t.gain * by,
            lowpass: Math.min(t.lowpass ?? lowpass, lowpass),
          },
        ],
  );

export const ATTACK_SOUNDS: AttackSounds = {
  families: {
    blade: {
      impact: (k) => [N(1800 * vary(k), null, 1, 0, 0.002, 0.05, 14), T('sine', 160 * vary(k), 80, 0, 0.003, 0.06, 12)],
    },
    heavy: {
      impact: (k) => [N(400 * vary(k), 200, 0.7, 0, 0.003, 0.12, 20), T('sine', 80 * vary(k), 40, 0, 0.004, 0.18, 26)],
    },
    spear: {
      impact: (k) => [N(700, 1600 * vary(k), 1, 0, 0.01, 0.04, 13), T('sine', 130 * vary(k), 70, 0.01, 0.003, 0.08, 19)],
    },
    beast: {
      impact: (k) => [...[0, 0.025, 0.05].map((t, i) => N((3500 - i * 400) * vary(k), 2000, 3, t, 0.001, 0.03, 10)), T('sine', 160 * vary(k), 90, 0, 0.003, 0.06, 12)],
    },
    wood: {
      impact: (k) => [T('triangle', 420 * vary(k), 300, 0, 0.002, 0.07, 12), T('triangle', 610 * vary(k), 460, 0, 0.002, 0.05, 8), T('sine', 90, 45, 0, 0.004, 0.2, 25)],
    },
    arrow: {
      release: (k) => [T('sine', 180 * vary(k), 150, 0, 0.002, 0.05, 8), N(2000, 4500, 6, 0, 0.02, 0.12, 5)],
      impact: (k) => [T('triangle', 420 * vary(k), 260, 0, 0.002, 0.05, 10), T('sine', 200 * vary(k), 100, 0, 0.003, 0.05, 14)],
    },
    stone: {
      release: (k) => [N(600, 900 * vary(k), 3, 0, 0.04, 0.05, 8)],
      impact: (k) => [T('sine', 150 * vary(k), 70, 0, 0.003, 0.07, 18), N(700, null, 1, 0, 0.002, 0.04, 12)],
    },
    bolt: {
      release: (k) => [T('sine', 1760 * vary(k), null, 0, 0.002, 0.05, 4), T('sine', 2640 * vary(k), null, 0, 0.002, 0.04, 2)],
      impact: (k) => [
        T('sine', 1320 * vary(k), null, 0, 0.002, 0.12, 6),
        T('sine', 2640 * vary(k), null, 0, 0.002, 0.07, 3),
        N(5000, null, 3, 0, 0.001, 0.03, 6),
        T('sine', 300, 150, 0, 0.003, 0.05, 8),
      ],
    },
  },
  crit: (_k, impact) => [...impact, ...later(louder(impact, 0.8), 0.045, 0.85)],
  block: (_k, impact) => [...muffled(impact, 0.45, 900), T('sine', 1800, null, 0, 0.001, 0.06, 4)],
  dodge: (k) => [N(1200, 3000 * vary(k), 1.2, 0, 0.03, 0.08, 10)],
};
