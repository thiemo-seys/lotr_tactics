# Ability-effects study

How abilities, hits and statuses should look in fights, tried in two styles on five abilities with the game's arena, board, lights, grade and rigged models. Fights today feel flat: an ability's effects land on the tick it is cast, a dash takes 4 ticks, a cast shows only a ring and its name, and statuses other than stuns show only on the label. The user has agreed that abilities can get **wind-up and travel time in the sim**; this study is for choosing the **tone** of what is drawn. Audio comes later, once this is chosen.

**Chosen** on 6 November 2026: the **punchy** style, and the proposed timings below for now. The timings are now in `docs/design.md` (section 5, Ability timing, and section 7) and `docs/sim-spec.md` (section 10.6), and the effects in `docs/viewer-spec.md` (section 5, Effects). The sim has them, and the client draws the punchy style (`src/effects.ts` works out what is live, `src/fx.ts` draws it).

The timelines here are scripted, not sim fights: they show the proposed timings before the sim has them.

**Reopened** on 28 November 2026: the user wants the art to follow the films, so the study now has three film directions too (Film directions below), to choose between.

## The two styles

| | Grounded | Punchy |
|---|---|---|
| Feel | the films: physical, warm, restrained | a readable auto battler: bright, bold, every hit sells |
| Projectiles | a wooden arrow with a faint streak; a fireball with smoke | a glowing arrow with a long gold streak; a big fireball with a thick trail |
| Wind-up | the cast clip, a modest glow at a staff or horn | the same, with the target hexes lit and pulsing, or an aim line |
| Impact | dust, debris, smoke, a scorch, light from the fire | additive bursts, shockwave rings, the hexes flashing, a screen flash |
| Hits | a short warm flash, a small push back | a white flash, a bigger push, squash and stretch, a draining chunk on the health bar |
| Big moments | no freeze, no shake | 80 ms hit-stop and a camera shake |
| Stuns | the stun clip, a few faint motes | gold stars circling the head |
| Buffs | a warm glint and a few rising motes | chevrons rising in the stats' colours, a lasting ring under the unit |
| Shields | a faint faceted shell | a bright faceted shell that pops in and ripples when hit |
| Numbers | small, rising | big, popping in |

Both keep the game's conventions: physical numbers orange, magic blue, absorbed grey, team colours on the health bars.

A mix is possible, since the knobs are separate (`STYLES` in `fx.ts`): for example the punchy style's telegraphs, hit flash and stun stars, which help reading a fight, with the grounded style's projectiles, impacts and no shake.

## Film directions

Three directions for effects that feel like the films, built on one physical world. In that world magic is light and everything else is dust, fire, smoke and splinters: nothing is drawn that a camera on set couldn't film. Arrows are dark shafts with barely a streak. Saruman's fire is a small real flame that bursts into billowing fire, a column of black smoke, thrown stones and drifting embers. Gandalf's blow is a blinding white light that cracks the ground and throws the enemy back a step. Théoden's charge throws up dust and clods and flings the Orcs aside. Boromir's horn shows only in dust lifting off the stone and a ripple of air; the allies it reaches glow warmly from within, and his shield is unseen until blows glance off it in sparks. Stuns show in the stun clip alone, with no stars.

| | A · Practical | B · Cinematic beats | C · Two layers |
|---|---|---|---|
| Style in `fx.ts` | `practical` | `cinematic` | `layered` |
| The world | the physical world above | the same | the same |
| Big moments | a small shake, a short flash | the films' devices: slow motion, a change of grade (the world darkening as Gandalf's light gathers, golden light for the charge), letterbox bars and the camera pushing in; an everyday shot, such as Ranger's shot, gets none | as A |
| Telegraphs | none | none | each hex outlined in the caster's side colour, filling from its centre as a timer; a dashed line along the ground and a ring for a single target |
| Statuses | in the world only: the stun clip, a warm glow for buffs, sparks on a shield | as A | as A, and a badge over the health bar for each, with a bar for the time left |
| Numbers and health | no numbers; the bar drops at once | as A | small numbers, and the bar's draining chunk |

`combined` is B and C together, since the beats and the overlay are separate layers on the same world. A style's `beats` and `overlay` flags switch them; the film branch of each scene is at the end of `scenes.ts`.

## The scenes

| Scene | Ability | Shape | What to look at |
|---|---|---|---|
| `ranger` | Faramir, Ranger's shot | one long projectile | the wind-up and the arrow crossing the board; the melee blows at the front |
| `fire` | Saruman, Fire of Orthanc | a lobbed area, a death | the telegraph, the arc, the blast, Faramir dying |
| `pass` | Gandalf, You shall not pass | a 2-hex burst and stun | the staff gathering light, the shockwave, four stuns |
| `charge` | Théoden, Forth Eorlingas! | a charge through a line | the charge taking time, units thrown aside and stunned |
| `horn` | Boromir, Horn of Gondor | buffs and a shield | the wave, the buffs, the shield taking two blows |

## Proposed timings for the sim

What the scenes use. All are placeholders, to go in `data/` and `docs/design.md` with the sim change.

| | Time |
|---|---|
| Wind-up, from `cast` to the effect | 0.35 to 0.6 s, by ability: 0.35 for a charge, 0.4 for a bow or horn, 0.5 to 0.6 for a spell |
| Ability projectiles | the sim's 12 hexes a second, as ranged attacks |
| A lobbed projectile | 0.75 s, whatever the distance |
| A charge | 0.5 s for 3 hexes (6 hexes a second), striking each unit as it reaches it |
| A melee blow | lands 0.22 s after the attack starts, at the strike in the clip (today it lands at once) |

## Files

- `index.html`, `study.ts`: the page. In `pnpm dev`, open `/art/effects-study/index.html#scene=fire&style=punchy` (or `practical`, `cinematic`, `layered`, `combined`). It loops the scene in real time.
- `fx.ts`: the styles and the effect pieces (bursts, glows, rings, hex marks, arrows, fireballs, shells, stun stars, chevrons, ribbons, numbers; for the film directions, cracks, the overlay's telegraphs, ground aim and status badges), each a pure function of the scene's time.
- `scenes.ts`: the five scenes.
- `record.mjs <out dir> [scene ...] [--styles=a,b,...]`: records each scene in each style (grounded and punchy unless `--styles` says otherwise) at 30 frames a second, however fast the machine draws, and puts them side by side (four in a grid), with ffmpeg. `--stills=0.5,1.2` writes stills instead.
