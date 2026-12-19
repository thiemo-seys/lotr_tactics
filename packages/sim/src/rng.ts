import { sha256 } from './sha256.js';

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roll(rng: Rng, chance: number): boolean {
  return rng() < chance;
}

export type GameSeed = number | string;

const SEED_TEXT = /^[0-9A-Za-z-]{1,64}$/;
const WORD_RANGE = 4294967296;

export function isGameSeed(seed: unknown): seed is GameSeed {
  if (typeof seed === 'number') return Number.isSafeInteger(seed);
  return typeof seed === 'string' && SEED_TEXT.test(seed);
}

function asciiBytes(text: string): number[] {
  return Array.from(text, (character) => character.charCodeAt(0));
}

export function createStreamRng(seed: GameSeed, stream: number): Rng {
  const prefix = `${String(seed)}/${stream}/`;
  let block = 0;
  let words: number[] = [];
  let next = 0;
  return () => {
    if (next === words.length) {
      words = sha256(asciiBytes(`${prefix}${block++}`));
      next = 0;
    }
    return words[next++]! / WORD_RANGE;
  };
}

export function randomInt(rng: Rng, count: number): number {
  return Math.floor(rng() * count);
}

export function randomSeed(rng: Rng): number {
  return randomInt(rng, 0x100000000);
}

export function pickWeighted(rng: Rng, weights: readonly number[]): number {
  let total = 0;
  for (const w of weights) total += w;
  if (total === 0) return -1;
  let x = randomInt(rng, total);
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i]!;
    if (x < 0) return i;
  }
  throw new Error('unreachable');
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
