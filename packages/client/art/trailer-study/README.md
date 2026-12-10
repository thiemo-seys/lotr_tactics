# Trailer study

Five short clips, each in its own style, for choosing how the game's release trailer should look. Like
the other studies in `art/`, nothing here changes the game.

Every clip is real footage: the fight viewer's own `FightScene` plays fights from the sim, with the
game's models, arenas, effects and grade, under a camera of the study's own and with titles laid over
it. The fights are chosen so each hero filmed really casts at the moment shown (`kit.ts`, `moment`).

| Clip | Style | Length | Frame | Sound |
|---|---|---|---|---|
| `aaa` | **The Shadow Gathers**: an AAA cinematic. Letterboxed 2.39:1, film grain, a dark grade; title cards on black, hero moments in slow motion, a whoosh-cut montage, a crane-up over the battle, the title over the dimmed board | 33 s | 1920×1080, 24 fps | drone, horn, risers, braams and an impact, with `battle-clash` |
| `hype` | **Buy. Build. Battle.**: a gameplay hype cut. Health bars and numbers on, slanted words slammed in on the beat, shop cards and trait counts from the game's data, flash cuts, stat callouts, a button-style call to action | 17 s | 1280×720, 30 fps | `battle-clash` with pops, coins and whooshes |
| `storybook` | **The Red Book**: an illuminated manuscript. The fight seen through an inked plate on parchment, words inking themselves in with a red capital, trait icons as marginal devices, page turns, a title page | 19 s | 1280×720, 24 fps | `calm` with page turns |
| `diorama` | **Tabletop**: a tilt-shift miniature. High orbits over the board, a shallow band of focus, toy-bright colours, fights in fast motion, placard captions set down with a clack, a wooden sign | 17 s | 1280×720, 30 fps | `battle-gallop` with clacks |
| `roster` | **Champions**: a fighting-game roster reveal. A bar per hero in slow motion at their cast, with a slanted plate of name, ability, traits, cost and side; a wall of portraits and the title | 18 s | 1280×720, 30 fps | `battle-clash` with whooshes and blades |

## Files

- `engine.ts`: plays a clip's shots in a `FightScene`, one frame at a time on a clock it sets
  (`performance.now` is the clip's), with the camera where the shot says and its overlay and grade.
- `kit.ts`: what the clips share: easing, camera moves, the two fights they film, `moment` (when a
  unit's cast, attack or death happens in a fight), unit cards from the game's data, grain, bars and fades.
- `clips/*.ts`: one module per style, its shots and overlays; `clips.ts` lists them.
- `index.html`, `page.ts`, `trailer.css`: the page `capture.mjs` opens.
- `capture.mjs <clip> [--stills 0,48,96] [--to <frame>]`: serves the client with Vite, draws each frame in
  headless Chromium and pipes screenshots into ffmpeg: `out/<clip>.video.mp4`, silent; `--stills`
  writes single frames to `out/stills/` instead.
- `mix.mjs <clip>`: lays the music and sound effects under it from a cue sheet: `out/<clip>.mp4`.
- `sfx/`: the sound effects (`CREDITS.md`, Trailer study).
- `out/`: renders, left out of git.

From `packages/client`:

```sh
node art/trailer-study/capture.mjs aaa && node art/trailer-study/mix.mjs aaa
```

Software rendering takes about 0.4 s a frame at 720p and 0.8 s at 1080p.

## What a full trailer would add

- A narrator: the API key this was made with could generate sound effects but not speech, so the AAA
  cut carries its words as title cards.
- Its own music: these use the game's tracks, cut to their tempos; a trailer would want a score that
  builds to its title.
- The play page: the shop, the bench and other players are shown here with overlays built from the
  game's data, not the play page itself.
