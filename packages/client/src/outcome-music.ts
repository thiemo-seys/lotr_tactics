// The music that plays once in place of a sting as the person's fight is won or lost
// (docs/game-spec.md section 12, Sound, Music): which sound has music, when it plays rather than the
// sting, how it sits against the tracks, and when a track comes in after it or the call to arms.
// audio.ts plays it. No DOM, no Web Audio.

import { CROSSFADE, type Cue, type MusicFile, type SoundSettings } from './sound.js';

/**
 * The music that plays in place of a sting, while the battle music fades out under it
 * (`art/music/victory.py`, `defeat.py`). A Draw keeps its sting.
 */
export const OUTCOME_MUSIC: Readonly<Partial<Record<Cue, MusicFile>>> = { victory: 'victory', defeat: 'defeat' };

/** How long the battle music takes to fade out under a Victory's or Defeat's music, in seconds; it comes back over `CROSSFADE` once the music ends. */
export const OUTCOME_FADE = 0.4;

/** How loud a Victory's or Defeat's music plays against the tracks, in whole percents, so it stands out as the stings did. */
export const OUTCOME_LEVEL = 140;

/**
 * The music that plays in place of the sting `name`, if it has music and the music can be heard; with
 * the music off, the sting plays instead, and so it does when the file isn't there (audio.ts).
 */
export function outcomeMusic(name: Cue, settings: SoundSettings): MusicFile | null {
  const file = OUTCOME_MUSIC[name];
  return file === undefined || settings.muted || settings.music === 0 ? null : file;
}

/** A music file's state in audio.ts: loaded, loading, with no file to play, or not asked for yet. */
export type FileState = 'ready' | 'loading' | 'missing' | null;

/**
 * What the sound `name` plays as: its music, if it has music that can be heard and whose file has
 * loaded; otherwise its sting, if the effects can be heard; otherwise nothing. The music plays with
 * the Effects volume at 0, since it is music.
 */
export function outcomeOrSting(name: Cue, settings: SoundSettings, state: (file: MusicFile) => FileState): MusicFile | 'sting' | 'none' {
  const file = outcomeMusic(name, settings);
  if (file !== null && state(file) === 'ready') return file;
  return settings.muted || settings.effects === 0 ? 'none' : 'sting';
}

/** A short ramp where a track comes in at full volume, so it doesn't click. */
export const DECLICK = 0.02;

/**
 * When a track that is wanted comes in, in the context's time, and over how many seconds. After the call
 * to arms, at full volume on its first beat at `callEntry`, as the call's last chord lets go; otherwise
 * crossing with the track before it, once a Victory's or Defeat's music playing, ending at `outcomeEnd`,
 * has ended.
 */
export function trackEntry(now: number, callEntry: number | null, outcomeEnd: number | null): { from: number; length: number } {
  if (callEntry !== null && callEntry > now) return { from: callEntry, length: DECLICK };
  return { from: Math.max(now, outcomeEnd ?? now), length: CROSSFADE };
}
