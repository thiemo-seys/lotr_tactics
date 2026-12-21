# Attack-sound study

The study that chose how basic attacks sound in the person's fight (`docs/game-spec.md` section 12, Sound, which has the rules the game plays them by). Basic attacks come far more often than casts, perhaps a dozen a second in a full fight, so a sound that is fine once can tire or turn to mush. Each take is therefore heard over a staged fight, for every attack in it, by the rules below.

Takes are built, as the ability-sound study's are (`../sound-study/README.md`), only from the `Tone` of `src/sound.ts`, so a chosen take goes into the game as data: `src/attack-sounds.ts` holds the chosen takes, with the helpers the takes are written with, and a test checks it matches each tab's `chosen`.

## Families and cues

Each attack sounds by its attacker's family, not its own unit, so that a family can be told by ear and a sound heard a hundred times a fight stays short. Ranged attackers take their family from their shot look (arrow, stone or bolt); the melee families are blade, heavy, spear, beast and wood (`src/attack-families.ts`). A ranged family sounds as the shot leaves and as it lands; a melee one as the blow lands.

Three cues carry what a plain hit doesn't, and take the hit's place:

- **Crit:** the family's impact with something added, so a crit is heard over its own family.
- **Dodge:** an attack that missed; no impact.
- **Shield** (`block` in the code): a hit a shield took all of. A hit it took only part of sounds as a hit.

Each take has four variations, turned through hit by hit, and the pitch of each hit varies by up to 4%, so a run of hits doesn't loop.

## The rules

`src/attack-watch.ts` plays them, in the game as on this page, by the rules in the game spec; the numbers are `ATTACK_RULES`, and the page's controls change them. The picks play at the levels they were picked at, with no level for each pick as the ability sounds have: a family's hits are many and alike, and the takes were judged side by side over the battle music. Attacks have their own bus under the effects, `MIX.attacks` in `src/sound.ts`, which the Level control is a share of.

## How it plays

Each tab is a family or a cue, with a staged fight of 8 seconds in the sim: three or four attackers of the family on the left against a Cave Troll and two Wargs, who last the 8 seconds. The cue tabs have a mix of families on the left, with a 60% crit chance for Crit, a 50% dodge chance on the right for Dodge, and a shield of 160 on each unit on the right for Shield, so its first hits are blocked and the rest land. The view is the game's `FightScene` and `Playback`, following the audio clock.

The controls:

- **Hear:** this tab's attacks only, from the left; or the whole fight, both teams with every family's pick and the ability sounds, as the game will.
- **Other team, Voices, Speed, Level, Pan:** the rules; Speed plays the fight at 2×, as test mode can; the game plays fights at 1×.
- **Battle music:** Clash under the fight, at the game's music level.

A tab's pick starts at its chosen take, marked Chosen. A cue's score is drawn over the Blade pick.

## Files

- `index.html`, `study.ts`, `study.css`: the page. In `pnpm dev`, open `/art/attack-study/index.html`. Up and down play the take above or below, left and right go from tab to tab, and Space plays the fight again. Picks are kept in the browser.
- `takes.ts`: the tabs, their stagings and their takes.
- `staging.ts`: a tab's staged fight; no DOM, so the tests check each staging lasts and has its cue.
- `../build-study.mjs attack-study <out dir> battle-clash`: builds the page to stand alone, with the models its stagings use, the arenas and the battle music. Where a host serves them from elsewhere, an `assets.json` beside the page maps each one's path, such as `models/gimli.glb`, to its URL.
- `../sound-study/player.ts` and `score.ts`, shared with the ability-sound study: the Web Audio player and the score drawn under the view. The tone helpers are `src/tones.ts`.
