# Music

The play page's music (`docs/game-spec.md` section 12, Sound) is kept in `packages/client/public/music/`. Every piece is composed as a score in this folder and rendered with FluidSynth (`pnpm music`). The page plays a file only if it is there, so the game runs silent without them.

| File | When it plays |
|---|---|
| `calm.mp3` | The menu, the lobby, Councils, planning and the end of a game |
| `fight-start.mp3` | Once, as a fight starts: the call to arms, leading into the battle music |
| `victory.mp3` | Once, as the person's fight is won, in place of the Victory sting, while the battle music fades out under it |
| `defeat.mp3` | Once, as the person's fight is lost, in place of the Defeat sting, the same way |
| `battle-clash.mp3` | Fights and their results, if the person picked Clash in the sound settings (the default) |
| `battle-gallop.mp3` | Fights and their results, if the person picked Gallop |

The page loops each track, so each should loop without a seam, and crossfades between them over 2.5 seconds along an equal-power curve. The call to arms plays once, as the calm music fades out under it over 0.8 seconds; the battle music comes in on its first beat 4 seconds after the call starts (`CALL_ENTRY` in `src/sound.ts`), so the call's score must keep its last chord ending there. The calm music picks up where it left off each time it comes back. The Victory and Defeat music plays once as the person's fight ends, while the battle music fades out under it over 0.4 seconds and comes back over 2.5 seconds after it; if planning comes first, the calm music waits for it to end the same way (`OUTCOME_MUSIC` in `src/outcome-music.ts`); it was picked from five candidates in `../music-study/`.

## What a track needs

- MP3, stereo, 128 to 192 kbps, at most 3 MB.
- 60 to 120 seconds long, ending where it can start again: the same chord, tempo and loudness at both ends. Trim the tool's fade-in and fade-out, if it adds them.
- Steady loudness, around −16 LUFS, with no big swells. It plays under the interface's sounds, and the stings lower it while they play.
- Instrumental, with no voices.
- Original: Middle-earth in spirit, but nothing from the films' scores or anyone else's music, and no names from them in the prompt.
- A licence that allows using it in a game that may be released. Check the tool's terms for the plan you generate on, and note the tool, plan and date below. ElevenLabs' Music API needs a paid plan, and what its free plan makes is for non-commercial use only.

## The pieces

Each piece is a Python script that writes its score; `score.py` holds what they share: the note grid, chords, the MIDI writer and the render. The render writes the score as MIDI, renders it with FluidSynth and the FluidR3 General MIDI soundfont (MIT licence), cuts one pass out of the middle of three so the end's reverb rings on into the start (the call to arms, which plays once, is rendered once with its reverb ringing out after it, by `render_once`), evens the loudness to −16 LUFS and encodes the MP3. It needs `fluidsynth`, `fluid-soundfont-gm` and `ffmpeg` (`apt-get install fluidsynth fluid-soundfont-gm ffmpeg`) and nothing beyond Python's standard library. The humanising is seeded, so a score renders to the same file each time.

To change a piece, edit its phrases and chords and run `pnpm music`, which renders them all; `python3 battle_clash.py out.mp3` renders one to another file to try it. A new piece of battle music needs its id in `BATTLE_MUSIC` in `src/sound.ts` as well.

**Hearth** (`calm.py`, written to `calm.mp3`): the calm music, a harp rolling under a wooden flute in D Dorian, a soft string pad and a cello on the roots, a hand drum every other bar: 32 bars at 84 BPM, about 91 seconds. It is in D, like the battle music and the call to arms, so each change of track stays in one key.

| Bars | Section |
|---|---|
| 1–8 | The flute's tune over the harp and the cello's roots, the pad coming in halfway |
| 9–16 | The tune again, the oboe answering under its long notes |
| 17–24 | Warmer, in F: the cello takes a broader tune |
| 25–32 | The tune on the flute and the oboe an octave apart, turning on A major back to the top |

**The call to arms** (`fight_start.py`, written to `fight-start.mp3`): the horns and trombones climb the D minor chord over a snare and timpani roll, then the brass swing to B flat and hold A major, the dominant, which the battle music's first chord, D minor with a crash, answers. Two bars at 120 BPM, 4 seconds, then 2.5 seconds of the last chord ringing out.

**The Victory and Defeat music** (`victory.py` and `defeat.py`, sharing the orchestra and the call's climb in `outcome.py`, written to `victory.mp3` and `defeat.mp3`): the call to arms answered. For a Victory, the horns climb the call's dotted figure in D major over a rising roll, the trumpets climb over G and A, and a full D major chord lands with a crash, the choir and the glockenspiel running up: three bars at 126 BPM, about 5.7 seconds, then 2.5 seconds ringing out. For a Defeat, the horns start the climb in D minor, low and slow, break off at its third and sink back to D; the trombones go to B flat and A and settle on D minor, with a tubular bell tolling and the timpani rolling away: two bars at 72 BPM, about 6.7 seconds, then 3 seconds ringing out. Both are in D, like the battle music they replace.

**Clash** (`battle_clash.py`): a battle loop in the manner of the old handheld monster-battle games, with short four-bar phrases, a hook that keeps coming back and a driving bass, played by Middle-earth instruments: 40 bars at 152 BPM in D minor, about 63 seconds.

| Bars | Section |
|---|---|
| 1–8 | The hook on the horns, over the low-string ostinato, taiko, timpani and drums |
| 9–16 | The hook again, with the piccolo an octave up, the fiddle answering and a string pad |
| 17–24 | The lift to F major, strings soaring over held horns |
| 25–32 | The build: a climbing trombone figure, spiccato violins and a piccolo run |
| 33–40 | The hook in full, with a tom fill back into the top |

**Gallop** (`battle_gallop.py`): riders on the plain, a gallop in 6/8 with a fiddle tune in D Dorian over it and a broad horn theme in the middle: 56 bars at 112 dotted quarters a minute, 60 seconds.

| Bars | Section |
|---|---|
| 1–8 | The fiddle tune over the gallop in the low strings, war drums on the beats |
| 9–16 | The tune again, the horns an octave down, the violins holding the chords |
| 17–24 | The horn theme, the fiddle running under it |
| 25–32 | The theme on the violins too, the trombones under it |
| 33–40 | The break: a trombone figure, the flute holding high |
| 41–48 | The break again with horn answers, the fiddle running up into the tune |
| 49–56 | The tune in full, with a tom fill back into the top |

Three more pieces were tried and dropped: a heavy march, a woodland skirmish and a dark war-band grind. Their scripts are in the history of this folder.

## Tracks in use

| File | Tool and plan | Date | Notes |
|---|---|---|---|
| `calm.mp3` | Composed in `calm.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-12-01 | 91 s, −16.5 LUFS |
| `fight-start.mp3` | Composed in `fight_start.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-12-01 | 4 s and a 2.5 s tail, −16 LUFS |
| `battle-clash.mp3` | Composed in `battle_clash.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-11-30 | 63 s, −16.5 LUFS |
| `battle-gallop.mp3` | Composed in `battle_gallop.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-11-30 | 60 s, −16.5 LUFS |
