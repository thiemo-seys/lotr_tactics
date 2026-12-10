// The music that plays once in place of a sting as the person's fight is won or lost
// (docs/game-spec.md section 12, Sound, Music): which sound has music, when it plays, and how it sits
// against the tracks. audio.ts plays it. No DOM, no Web Audio.

import type { Cue, MusicFile, SoundSettings } from './sound.js';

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
