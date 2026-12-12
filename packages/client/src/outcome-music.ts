import { CROSSFADE, type Cue, type MusicFile, type SoundSettings } from './sound.js';

export const OUTCOME_MUSIC: Readonly<Partial<Record<Cue, MusicFile>>> = { victory: 'victory', defeat: 'defeat' };

export const OUTCOME_FADE = 0.4;

export const OUTCOME_LEVEL = 140;

export function outcomeMusic(name: Cue, settings: SoundSettings): MusicFile | null {
  const file = OUTCOME_MUSIC[name];
  return file === undefined || settings.muted || settings.music === 0 ? null : file;
}

export type FileState = 'ready' | 'loading' | 'missing' | null;

export function outcomeOrSting(name: Cue, settings: SoundSettings, state: (file: MusicFile) => FileState): MusicFile | 'sting' | 'none' {
  const file = outcomeMusic(name, settings);
  if (file !== null && state(file) === 'ready') return file;
  return settings.muted || settings.effects === 0 ? 'none' : 'sting';
}

export const DECLICK = 0.02;

export function trackEntry(now: number, callEntry: number | null, outcomeEnd: number | null): { from: number; length: number } {
  if (callEntry !== null && callEntry > now) return { from: callEntry, length: DECLICK };
  return { from: Math.max(now, outcomeEnd ?? now), length: CROSSFADE };
}
