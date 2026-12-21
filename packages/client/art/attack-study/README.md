# Attack-sound study

The study that chooses how basic attacks sound in the person's fight, which they don't yet (`docs/game-spec.md` section 12, Sound). Basic attacks come far more often than casts, perhaps a dozen a second in a full fight, so a sound that is fine once can tire or turn to mush. Each take is therefore heard over a staged fight, for every attack in it, by the rules below. The play page plays nothing from here until the takes are chosen.

Takes are built, as the ability-sound study's are (`../sound-study/README.md`), only from the `Tone` of `src/sound.ts`, so a chosen take goes into the game as data.

## Families and cues

Each attack sounds by its attacker's family, not its own unit, so that a family can be told by ear and a sound heard a hundred times a fight stays short. Ranged attackers take their family from their shot look (arrow, stone or bolt); the melee families are blade, heavy, spear, beast and wood (`src/attack-families.ts`). A ranged family sounds as the shot leaves and as it lands; a melee one as the blow lands.

Three cues carry what a plain hit doesn't, and take the hit's place:

- **Crit:** the family's impact with something added, so a crit is heard over its own family.
- **Dodge:** an attack that missed; no impact.
- **Shield** (`block` in the code): a hit a shield took all of. A hit it took only part of sounds as a hit.

Each take has four variations, turned through hit by hit, and the pitch of each hit varies by up to 4%, so a run of hits doesn't loop.

## The rules

`src/attack-watch.ts` plays them, in the game as on this page, from the fight's events as display time reaches them; the numbers are `ATTACK_RULES`, and the page's controls change them:

- **Voices:** at most 4 attack sounds at once. A hit over the cap doesn't sound. Within a frame, crits come first, then blocks, dodges, impacts and releases, the person's team before the other.
- **Merging:** hits of one family, kind, team and size in the same tick sound once, 20% louder for each extra, up to 160%, so an Archer's extra shots or a crowd on one target don't stack up.
- **The other team** at 60%, so the person's own attacks lead.
- **Large** attackers sound at 82% of the pitch.
- **Pan** by where the target stands, or the archer for a release, as the person sees the board, up to 60% to a side.
- **Level:** attacks have their own bus under the effects, at 70% of the effects' level here, below the ability sounds.

## How it plays

Each tab is a family or a cue, with a staged fight of 8 seconds in the sim: three or four attackers of the family on the left against a Cave Troll and two Wargs, who last the 8 seconds. The cue tabs have a mix of families on the left, with a 60% crit chance for Crit, a 50% dodge chance on the right for Dodge, and a shield of 160 on each unit on the right for Shield, so its first hits are blocked and the rest land. The view is the game's `FightScene` and `Playback`, following the audio clock.

The controls:

- **Hear:** this tab's attacks only, from the left; or the whole fight, both teams with every family's pick and the ability sounds, as the game will.
- **Other team, Voices, Speed, Level, Pan:** the rules above; Speed plays the fight at 2×, as test mode can; the game plays fights at 1×.
- **Battle music:** Clash under the fight, at the game's music level.

A family's picks start at its first take until one is chosen. A cue's score is drawn over the Blade pick.

## Open

- Picking a take for each family and cue, and the mix's numbers, by ear.
- Then: a level for each pick, measured as `../sound-study/levels.mjs` measures the ability sounds; the takes and rules into `docs/game-spec.md` section 12, Sound; the play page playing them through `audio.ts` on a bus of their own; and a line in `CHANGELOG.md`.

## Files

- `index.html`, `study.ts`, `study.css`: the page. In `pnpm dev`, open `/art/attack-study/index.html`. Up and down play the take above or below, left and right go from tab to tab, and Space plays the fight again. Picks are kept in the browser.
- `takes.ts`: the tabs, their stagings and their takes.
- `staging.ts`: a tab's staged fight; no DOM, so the tests check each staging lasts and has its cue.
- `../build-study.mjs attack-study <out dir> battle-clash`: builds the page to stand alone, with the models its stagings use, the arenas and the battle music. Where a host serves them from elsewhere, an `assets.json` beside the page maps each one's path, such as `models/gimli.glb`, to its URL.
- `../sound-study/player.ts`, `score.ts` and `tones.ts`, shared with the ability-sound study: the Web Audio player, the score drawn under the view, and the tone helpers the takes are written with.
