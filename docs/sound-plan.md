# Sound Plan

How fights get their sound, what makes a sound and what stays silent, and how the sounds are made. The rules for what is built are in `game-spec.md` section 12 (Sound); this plan holds what was decided for the rest, so the work can pick it up.

## Status

- [x] Synthesised sounds for the heals, shields and statuses an ability gives, in the person's fight on the play page (`FightSounds` in `sound.ts`, from the `fromAbility` of `heal`, `shield` and `status` events, `sim-spec.md` section 14).
- [ ] The two music tracks, from the prompts in `packages/client/art/music/README.md`.
- [ ] The sound files for abilities, deaths, big moments and Large fighters' basic attacks (Sound files below), and the module that times them to the fight (Timing below).
- [ ] Signature sounds for the headline abilities.

## What sounds

Only what matters makes a sound, so a fight with 16 units doesn't turn into noise.

- **Abilities:** each cast sounds at its wind-up, its release and where it lands. Each hit of a multi-hit ability, and each bounce, sounds on its own.
- **Statuses, heals and shields** sound only when an ability gives them (built).
- **Deaths:** the shard crumble, and perhaps a short, wordless grunt by race.
- **Big moments:** a low boom with each shake or hit-stop.
- **Basic attacks of Large fighters:** Treebeard, Sauron and the four big monsters (the Cave Troll, the Watcher in the Water, the Mûmak and the Balrog), each with a swing of its own on the tick its blow or shot lands. They attack slowly, so their swings never pile up.
- **Silent:** every other basic attack, crits and dodges, and damage, heals, shields and statuses from traits, items, Gifts and the One Ring, apart from a short list of big, named item or trait effects that may get a sound later.
- The fight's start and end keep the horn and stings they have.

## Sound families

An ability sounds like its family, unless it has a signature sound of its own. An ability missing from the table sounds like its damage type (physical, magic or true), so a new ability is never silent, as `ABILITY_LOOKS` falls back for its look.

| Family | Abilities | Wind-up, release, landing |
|---|---|---|
| Blade | Barrow-blade, Sneak, Slip away, Andúril, Spear thrust, Shieldmaiden | steel drawn, a swish, a slash |
| Blunt | Shield bash, Iron Hills, Morgul mace, Sweep, Smash, Trample | a strain, a heavy swing, a thud and clang |
| Bow | Volley, Lórien volley, Ranger's shot, Piercing arrow, Flurry | a creaking bowstring, a twang, a thunk on each hit |
| Stone | Stone toss, Boulder | a grunt, a whoosh, cracking stone |
| Fire | Fire of Orthanc, Whip of flame | a crackle, a whoomp, a burst of flame |
| Shadow | Black Breath, Shadow ride, Riddles in the Dark, My precious | a whisper, a cold rush, a hiss |
| Light | You shall not pass, Light of the Eldar, Healer of Rivendell | a swell of chimes, a flare, a bright burst |
| Wild | Flock (wings and bird calls), Tentacles (water) | each its own |
| Rallying | Horn of the Hornburg, Horn of Gondor, Forth Eorlingas!, Unleash the Orcs | horns and war drums, unlike the fight's starting horn |
| Ward | Loyal, Doorward, Lord of Moria, Bred for war, the shield of And my axe! | clanking armour and a shimmer |

**Signature sounds**, in place of their family's: You shall not pass (a staff struck down and a burst of light, no voice), Fire of Orthanc, Black Breath, Horn of Gondor, Boulder, Flock, Light of the Eldar and Whip of flame.

**Rules:** a wind-up's sound stops if the cast never releases, such as when the caster dies; the same ability landing twice within about 50 ms sounds once; and a 3★ caster's ability may add a low layer under its sound. No voice lines from the films.

## Timing

A module without the DOM or Web Audio, like `effects.ts`, reads the same events and times: each `cast` event's `releaseTick` and its aims' `landTick`s, and a Large fighter's `attack` event's `hitTick`. It gives the sounds due as display time passes, follows the playback's speed, and stays silent through a skip. Sounds of a kind have a cap on how many play at once and a short gap, with abilities, deaths and the person's own units first. Each plays at a slightly different pitch and volume, from one of two or three takes, and pans by where its unit is on screen.

## Sound files

- **Made with an AI sound-effect tool, ElevenLabs** (under consideration): the families' layers, the signature sounds and the Large swings, about 50 short files. Synthesis stays for what it does best: heals, shields and statuses (built).
- `packages/client/art/sfx/README.md`, like the music's: a style line at the head of every prompt so the kit sounds like one world, one row per file with its prompt and length limit, what a file needs (mono, trimmed, one loudness, small MP3s), and which tool, plan and date made each.
- Several takes per prompt, with the pick for each in a `picks.json`, as the item art does.
- A `pnpm sfx` script that trims, levels and converts the picks into `packages/client/public/sfx/`, and can also generate the takes from the prompts through the tool's API.
- The page plays a sound only if its file is there, as it does the music, with a synthesised sound for its family meanwhile.
- **Licence:** commercial use needs a paid plan, and the terms limit sharing the sounds as standalone samples, which a public repository may come close to. Check the current terms before generating, and note the plan.

## Later

- Music that follows the game: a drone under the music that grows with the One Ring's Corruption, the battle track in stems that come in by stage or as the person's HP falls, faction calls, and tracks for Councils and Mount Doom.
- A quiet bed of wind for the arena.
- Sound in the fight viewer, behind a switch, and a volume of its own for fight sounds.
