import type { Tone } from '../../src/sound.js';

type Wave = Tone['wave'];

export function T(wave: Exclude<Wave, 'noise'>, hz: number, to: number | null, at: number, attack: number, decay: number, gain: number, lowpass?: number): Tone {
  return { wave, hz, ...(to === null ? {} : { to }), at, attack, decay, gain, ...(lowpass === undefined ? {} : { lowpass }) };
}

export function N(hz: number, to: number | null, q: number, at: number, attack: number, decay: number, gain: number): Tone {
  return { wave: 'noise', hz, ...(to === null ? {} : { to }), q, at, attack, decay, gain };
}

export function crackle(seed: number, from: number, to: number, count: number, gain: number, hz = 2400): Tone[] {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => N(hz * (0.7 + r() * 0.8), null, 4, from + r() * (to - from), 0.001, 0.015 + r() * 0.03, gain * (0.5 + r() * 0.5)));
}
