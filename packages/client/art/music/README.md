# Music

The play page's music (`docs/game-spec.md` section 12, Sound) is kept in `packages/client/public/music/`. The battle music is composed as scores in this folder and rendered with FluidSynth (`pnpm music`); the calm track is to be generated with an AI music tool from the prompt below. The page plays a track only if its file is there, so the game runs silent without them.

| File | When it plays |
|---|---|
| `calm.mp3` | The menu, the lobby, Councils, planning and the end of a game |
| `battle-clash.mp3` | Fights and their results, if the person picked Clash in the sound settings (the default) |
| `battle-gallop.mp3` | Fights and their results, if the person picked Gallop |

The page crossfades between them over 1.5 seconds and loops each, so each track should loop without a seam.

## What a track needs

- MP3, stereo, 128 to 192 kbps, at most 3 MB.
- 60 to 120 seconds long, ending where it can start again: the same chord, tempo and loudness at both ends. Trim the tool's fade-in and fade-out, if it adds them.
- Steady loudness, around −16 LUFS, with no big swells. It plays under the interface's sounds, and the stings lower it while they play.
- Instrumental, with no voices.
- Original: Middle-earth in spirit, but nothing from the films' scores or anyone else's music, and no names from them in the prompt.
- A licence that allows using it in a game that may be released. Check the tool's terms for the plan you generate on, and note the tool, plan and date below. ElevenLabs' Music API needs a paid plan, and what its free plan makes is for non-commercial use only.

## The battle music

Each piece is a Python script that writes its score; `score.py` holds what they share: the note grid, chords, the MIDI writer and the render. The render writes the score as MIDI, renders it with FluidSynth and the FluidR3 General MIDI soundfont (MIT licence), cuts one pass out of the middle of three so the end's reverb rings on into the start, evens the loudness to −16 LUFS and encodes the MP3. It needs `fluidsynth`, `fluid-soundfont-gm` and `ffmpeg` (`apt-get install fluidsynth fluid-soundfont-gm ffmpeg`) and nothing beyond Python's standard library. The humanising is seeded, so a score renders to the same file each time.

To change a piece, edit its phrases and chords and run `pnpm music`, which renders both; `python3 battle_clash.py out.mp3` renders one to another file to try it. A new piece needs its id in `BATTLE_MUSIC` in `src/sound.ts` as well.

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

## Prompt

**calm**

> Original instrumental fantasy loop, 90 seconds, 72 BPM, D Dorian. Celtic harp and a wooden flute carry a gentle, unhurried melody over a soft string pad and a low cello drone, with a light frame drum every other bar. Pastoral, warm and a little wistful, calm enough to think over. No vocals. Even dynamics throughout, no intro or outro, ending on the chord it starts on so it loops seamlessly.

## Tracks in use

| File | Tool and plan | Date | Notes |
|---|---|---|---|
| `calm.mp3` | | | Not generated yet |
| `battle-clash.mp3` | Composed in `battle_clash.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-11-30 | 63 s, −16.5 LUFS |
| `battle-gallop.mp3` | Composed in `battle_gallop.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-11-30 | 60 s, −16.5 LUFS |
