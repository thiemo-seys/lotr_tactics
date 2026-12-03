# Ability-sound study

What abilities could sound like, tried on five units whose abilities work differently, with five synthesized takes each, played over the game's own fight viewer. Fights are silent today (`docs/game-spec.md` section 12, Sound); this study is for choosing a direction before any of it goes into the game. Nothing is chosen yet.

Every take is built only from what the play page's interface sounds already use: the `Tone` of `src/sound.ts` (sine, triangle, square and sawtooth waves and band-passed noise, each with a pitch glide, an attack, a decay and an optional low-pass), so a chosen take can go into the game as data.

## How it plays

Each unit's cast is a short staged fight in the sim: its staging in `takes.ts`, with the caster set to full mana by hand so it casts on the first tick, and for Elrond two allies set to 45% of their Health so the heal has something to do. The view is the game's `FightScene` and `Playback`, so it shows the real models, clips, telegraphs, projectiles, impacts and numbers.

A take has three parts, each timed from its own moment of the cast, read from the real `cast` event:

- **cast**: from the cast, through the wind-up;
- **release**: from each hit's release, `releaseTick` plus the aim's `hitGap` for each later hit of a multi-hit ability;
- **impact**: from each hit's landing, the aims' `landTick`s, or for a delayed step (Frodo's strike) its delay after the release.

The fight follows the audio clock, so what is seen and heard stay together. The score beside the view draws the take's tones as pitch over time, with loudness as thickness.

| Unit | Ability | Shape |
|---|---|---|
| Gandalf | You shall not pass | a strike on an area, with stuns |
| Legolas | Flurry | five projectiles, 0.1 s apart |
| Elrond | Healer of Rivendell | a heal and a buff on two allies |
| Frodo | Slip away | untargetable for 2 s, then a delayed strike |
| Saruman | Fire of Orthanc | a lob onto an area |

## Files

- `index.html`, `study.ts`: the page. In `pnpm dev`, open `/art/sound-study/index.html`. `window.study.at(unit, seconds)` shows a unit's staged fight that far in, without sound, for stills.
- `takes.ts`: the five units, their stagings and their takes.
- `build.mjs <out dir>`: builds the page to stand alone, with only the models its stagings use and the arena.
