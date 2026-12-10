# End-of-fight music study

A listening page for what plays as a fight is won or lost. Today the play page plays a short sting for Victory, Defeat or Draw, made from tones in `src/sound.ts`, over the battle music, which it lowers while the sting plays (`docs/game-spec.md` section 12, Sound). This study puts those stings beside five candidates, each with a Victory and a Defeat:

| Candidate | Made with | What it is |
|---|---|---|
| Forged tones | `synth.ts`: tones, like the stings | A fuller, longer sting: a drum, a run up to a brass chord over a low D with bells; a falling brass line, a sinking root and a toll. A pick goes into `CUES` as data. |
| Horn answer | `stings.py`: a score, FluidSynth | The call to arms answered: its dotted climb in D major, then G, A and a full D; in D minor, breaking off and falling back onto a bell. |
| Hearth | `stings.py` | From the calm music: a jig on fiddle and flute; a lament on the flute over the harp. |
| Handheld jingle | `stings.py` | In the manner of Clash: a quick climb, a hook and two stabs; a muted-trumpet fall by half steps. |
| Cinematic orchestra | `aaa.mjs`: ElevenLabs' sound-effects model | The AAA sound: orchestra, choir, taiko and a huge held chord; low brass, choir, a boom and a bell into a drone. Two takes of each. |

The page plays each one alone or over the battle music the way the game would: a sting lowers the music by its `duck` while it plays; a piece fades the music out over 0.4 s and takes its place, and the music can come back in over 2.5 s after it. A timeline draws the music's level, the fight's end and the sound's waveform as it plays. A pick for each outcome is kept in the browser, and Copy picks gives them as text.

The scored pieces and the AAA takes are evened to −16 LUFS, the music's loudness, and play at a little above the battle music's gain; the stings are rendered as the game plays them and play at the interface sounds' gain (`MIX` in `src/sound.ts`).

## The pick

Horn answer was picked on 10 December 2026, for both Victory and Defeat. Its scores moved to `../music/victory.py` and `../music/defeat.py`, which `stings.py` imports, and the game plays them in place of the stings while the music is on (`docs/game-spec.md` section 12, Sound). A Draw keeps its sting.

## The AAA takes

ElevenLabs' music API needs a paid plan, so the takes come from its sound-effects API, 8 seconds each, with the prompts in `aaa.mjs`. What its free plan makes is for non-commercial use only, so they are for listening here, not for the game, and aren't kept in the repository. A piece in that style for the game would be generated on a paid plan, or scored.

## Files

- `index.html`: the page. It plays the files in `audio/` beside it.
- `stings.py <out dir> [names]`: the scored candidates, with `../music/score.py`.
- `synth.ts`: the synthesized candidate, as `CueSound`s.
- `render-page.ts`: renders the game's stings and `synth.ts` in the browser, as `src/audio.ts` plays them.
- `aaa.mjs <out dir>`: the AAA takes, into `<out dir>/aaa-raw`.
- `render.mjs <out dir>`: builds the study into `<out dir>`: the stings and the synthesized candidate in headless Chromium, the scored ones with FluidSynth, the AAA takes evened from `aaa-raw` if they are there, the battle music, a list of lengths and the page. It needs what `pnpm music` does and the Playwright installed on the machine.

```bash
node packages/client/art/music-study/aaa.mjs /tmp/music-study
```

```bash
node packages/client/art/music-study/render.mjs /tmp/music-study
```
