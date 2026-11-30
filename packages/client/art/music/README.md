# Music

The play page's two music tracks (`docs/game-spec.md` section 12, Sound) are kept in `packages/client/public/music/`. The battle track is composed as a score in `battle.py` and rendered with FluidSynth (`pnpm music`); the calm track is to be generated with an AI music tool from the prompt below. The page plays a track only if its file is there, so the game runs silent without them.

| File | When it plays |
|---|---|
| `calm.mp3` | The menu, the lobby, Councils, planning and the end of a game |
| `battle.mp3` | Fights and their results |

The page crossfades between them over 1.5 seconds and loops each, so each track should loop without a seam.

## What a track needs

- MP3, stereo, 128 to 192 kbps, at most 3 MB.
- 60 to 120 seconds long, ending where it can start again: the same chord, tempo and loudness at both ends. Trim the tool's fade-in and fade-out, if it adds them.
- Steady loudness, around −16 LUFS, with no big swells. It plays under the interface's sounds, and the stings lower it while they play.
- Instrumental, with no voices.
- Original: Middle-earth in spirit, but nothing from the films' scores or anyone else's music, and no names from them in the prompt.
- A licence that allows using it in a game that may be released. Check the tool's terms for the plan you generate on, and note the tool, plan and date below. ElevenLabs' Music API needs a paid plan, and what its free plan makes is for non-commercial use only.

## The battle track

`battle.py` writes the score as MIDI, renders it with FluidSynth and the FluidR3 General MIDI soundfont (MIT licence), cuts one pass out of the middle of three so the end's reverb rings on into the start, evens the loudness to −16 LUFS and encodes the MP3. It needs `fluidsynth`, `fluid-soundfont-gm` and `ffmpeg` (`apt-get install fluidsynth fluid-soundfont-gm ffmpeg`) and nothing beyond Python's standard library.

It is a battle loop in the manner of the old handheld monster-battle games, with short four-bar phrases, a hook that keeps coming back and a driving bass, played by Middle-earth instruments: 40 bars at 152 BPM in D minor, about 63 seconds.

| Bars | Section |
|---|---|
| 1–8 | The hook on the horns, over the low-string ostinato, taiko, timpani and drums |
| 9–16 | The hook again, with the piccolo an octave up, the fiddle answering and a string pad |
| 17–24 | The lift to F major, strings soaring over held horns |
| 25–32 | The build: a climbing trombone figure, spiccato violins and a piccolo run |
| 33–40 | The hook in full, with a tom fill back into the top |

To change the music, edit the phrases and chords in `battle.py` and run `pnpm music`. `score.py` holds what the scores share: the note grid, the MIDI writer and the render.

Four other battle variants are being tried against it. Each script writes `public/music/battle.mp3` when run, or the file it is given:

| Script | Variant |
|---|---|
| `battle.py` | 1, the handheld loop above, in the game now |
| `battle_gallop.py` | 2, a 6/8 gallop with a fiddle tune in D Dorian and a horn theme, 112 dotted quarters a minute, 60 seconds |
| `battle_march.py` | 3, a heavy dotted march in C minor, horns and trombones, a forge bell, 112 BPM, 69 seconds |
| `battle_woodland.py` | 4, a light skirmish in E minor, harp, flute and a cello theme, 140 BPM, 69 seconds |
| `battle_shadow.py` | 5, a dark Phrygian grind in C minor, trombones, tremolo strings and a 3-3-2 war-drum groove, 132 BPM, 65 seconds |

## Prompt

**calm**

> Original instrumental fantasy loop, 90 seconds, 72 BPM, D Dorian. Celtic harp and a wooden flute carry a gentle, unhurried melody over a soft string pad and a low cello drone, with a light frame drum every other bar. Pastoral, warm and a little wistful, calm enough to think over. No vocals. Even dynamics throughout, no intro or outro, ending on the chord it starts on so it loops seamlessly.

## Tracks in use

| File | Tool and plan | Date | Notes |
|---|---|---|---|
| `calm.mp3` | | | Not generated yet |
| `battle.mp3` | Composed in `battle.py`, rendered with FluidSynth and FluidR3 GM (MIT) | 2026-11-30 | 63 s, −16.5 LUFS |
