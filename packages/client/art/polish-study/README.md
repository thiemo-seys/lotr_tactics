# Ability polish study

Some ability effects still look like placeholders: shields barely show, heals read as weak hits,
buffs, slows and reductions are one thin ring in three colours, and several abilities have no look of
their own. This study puts each of them in a short looping scene on the game's board, in the Mordor
arena, with the units' rigged models, and offers five options for each beside today's look, at least
one in a AAA style, so the person choosing can watch, compare and pick. Nothing here changes the
game: the options picked move into `src/` (`effects.ts` works out what is live, `fx.ts` and its parts
draw it, the numbers go in `look.ts`), with `docs/viewer-spec.md` section 5 updated to match.

The scenes are scripted, not sim fights: their timings are close to the game's but are for show.

## The decisions

| Decision | Scene | Today |
|---|---|---|
| `shield` | Galadriel shields Aragorn; two blows, the third breaks it | a faint faceted shell |
| `heal` | Elrond heals the wounded | the impact's sparks recoloured, and a green number |
| `lifesteal` | Gollum bites an Orc and drinks back Health | nothing but his number |
| `marks` | a buff, a slow and an Armor cut side by side | one thin ring in three colours |
| `horns` | Boromir sounds the Horn of Gondor | a dim wave on the ground |
| `strikes` | Gimli's And my axe! | the shared glow, telegraph, ring and sparks |
| `bolts` | Alatar's Blue fire bouncing | the shared bolt, recoloured |
| `untargetable` | Frodo slips away and strikes | a fade to 35% |
| `stun-immune` | Uglúk's Bred for war shrugs off a stun | a label icon only |
| `summon` | Gothmog's Orcs arrive | they appear |
| `pit` | the same, for five ways From the pits could open the ground | they appear |

## Picked

Option 5, the AAA look, for all ten: Aegis of light, Grace of Imladris, Precious hunger, Living
auras, Call of Gondor, Cataclysm, Living blue fire, Into the Unseen, Iron skin and From the pits.
Cataclysm was changed after the first look: its ring of hexes now heats up through the wind-up,
flashes white-hot at the blow and cools to glowing cracks. From the pits' round puddle of fire didn't
work, so the `pit` decision set five ways of bringing the grunts up beside each other (a rising rock,
a heaved crater, a fissure, a fire lift and an eruption), and the eruption was picked: the hex's seams
flash, a column of fire bursts up out of it with the grunt rising inside, glowing, and it falls back,
leaving the seams cooling. No pit is drawn, so it is the quickest of the five and needs no hole cut
through the board.

## Files

- `index.html`, `main.ts`: the page. In `pnpm dev`, open `/art/polish-study/index.html`, or
  `#heal` and so on for a decision. `0` shows today's look, `1` to `5` the options, `P` picks; the
  picks and notes are kept in the browser and given in words to copy.
- `stage.ts`: the board, the units (`Actor`) with their clips, moves, blows and health bars, and
  what a scene is built with (`Ctx`), adapted from the effects study's.
- `kit.ts`: the pieces options are built from: the effects study's (`../effects-study/fx.ts`), and
  envelopes, sprites, canvas textures and an energy shell's shader.
- `decision.ts`: what a decision is: its scene's `base`, today's look and five options, each a pure
  function of the scene's time, so scrubbing and looping draw the same frame every time.
- `decisions/`: one file a decision, listed in `decisions/index.ts`; `shield.ts` is the reference.
- `snap.mjs <decision> <options> <times> [--game]`: stills, with the dev server running, to check an
  option without watching it.
- `build.mjs <out dir> [--json]`: builds the page into a folder that stands alone, with the arena
  and the scenes' models, to share; `--json` writes them as glTF in JSON for a host that serves JSON
  but not `.glb`, read by `../motes-study/shipped.ts`.
