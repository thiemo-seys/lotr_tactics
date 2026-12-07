# Ability-sound study

The study that chose each unit's ability sound, now in the game (`docs/game-spec.md` section 12, Sound, Ability sounds): what abilities could sound like, for every unit of the roster, played over the game's own fight viewer: five rounds of five units, each with five synthesized takes, chosen for abilities that work differently, then a sixth round of the eleven whose abilities are like ones already chosen, with three takes each, the first built on the pick for the nearest ability so that like abilities sound alike. A seventh round picked again for five units whose abilities slice A1 of `docs/roster-plan.md` changed in their shape, so that their takes were made for what they no longer do: Háma, Balin, Dáin, Gimli and Aragorn, and kept the takes they had (see the seventh round below).

Every take is built only from what the play page's interface sounds already use: the `Tone` of `src/sound.ts` (sine, triangle, square and sawtooth waves and band-passed noise, each with a pitch glide, an attack, a decay and an optional low-pass), so a chosen take goes into the game as data: the chosen takes are in `src/ability-sounds.ts`, and `test/ability-sounds.test.ts` checks they are the same as here and that the game plays each part when this page does. A take changed here is changed there too. The takes range over about 30 dB, so in the game each plays at a level that moves it half the way to the median take's loudness; `levels.mjs` measures the takes in headless Chromium and writes the levels to `src/ability-levels.ts`, and it is run again after a take changes.

## Chosen

One take for every unit, marked `chosen` in `takes.ts`: the first four rounds on 3 December 2026, the fifth and the sixth on 5 December. The seventh round, also on 5 December, kept the five's takes. The eighth and the ninth rounds were picked on 7 December.

| Unit | Ability | Take |
|---|---|---|
| Gandalf | You shall not pass | Staff on stone |
| Legolas | Flurry | Bowstring rhythm |
| Elrond | Healer of Rivendell | Rivendell waters |
| Frodo | Slip away | Ring slips on |
| Saruman | Fire of Orthanc | Fireball arc |
| Boromir | Horn of Gondor | Cloven horn |
| Théoden | Forth Eorlingas! | Horns of the Mark |
| Gothmog | Unleash the Orcs | War drums |
| Galadriel | Light of the Eldar | Phial light |
| Witch-king | Morgul mace | Iron mace |
| Pippin | Stone toss | Sling whirr |
| Lurtz | Piercing arrow | Uruk longbow |
| Gollum | My precious | Gollum, gollum |
| Aragorn | Andúril | Flame of the West |
| Sauron | Sweep | The Eye |
| Haldir | Lórien volley | Silent marksmen |
| Gimli | And my axe! | Forge and anvil |
| Treebeard | Boulder | Creaking wood |
| Khamûl | Shadow ride | Shadow rush |
| Bilbo | Riddles in the Dark | Clever trick |
| Faramir | Ranger's shot | Steady aim |
| Radagast | Flock | Earthy puff |
| Ringwraith | Black Breath | Dread |
| Grishnákh | Sneak | Knife in the dark |
| Merry | Barrow-blade | Armour cracks |
| Sam | Loyal | Faithful twinkle |
| Háma | Doorward | Horn at the door |
| Balin | Lord of Moria | Old lord's call |
| Éowyn | Shieldmaiden | Rohan steel |
| Uglúk | Bred for war | Bred for war |
| Beregond | Shield bash | Tower guard |
| Dáin | Iron Hills | Mattock |
| Gamling | Horn of the Hornburg | Horn of the Hornburg |
| Sharku | Warg bite | Warg pounce |
| Gorbag | Volley | Crude shafts |
| Éomer | Spear thrust | Horns and spear |
| Gríma | Wormtongue | Whispered poison |
| Shagrat | Captain of the Tower | Iron and stone |
| Olog-hai | Troll's grip | Hill-troll |
| Mouth of Sauron | The Herald's tokens | Herald's mockery |
| Glóin | Cleaving blow | Through the mail |
| Alatar | Blue fire | Wildfire |
| Bandobras | Bullroarer | Bullroarer |
| Arwen | Evenstar | Evening star |
| Shelob | Sting of Shelob | Sting and stupor |

## The seventh round

Slice A1 of `docs/roster-plan.md` changed some units' abilities after their takes were chosen. Where only numbers, a bonus against an origin or a minor part changed (Merry, Frodo, Saruman's Fire of Orthanc, now true damage, and Éowyn), the take still fits and stays. Five changed in what a listener hears, so their round picked again:

- Háma: was a shield and armor on himself; now armor, then a blow on his target. The current take crashes for a shield.
- Balin: was shields on himself and the allies beside him; now a blow, then Attack Speed for Dwarves within 2 hexes. The current take is a chant as shields come up.
- Dáin: still a blow on every enemy beside him, with a slow in place of the stun. The current take rings a stone for the stun.
- Gimli: still a blow on every enemy beside him, with no shield; each enemy it kills gives him Attack Damage for the fight. The current take has a bellows whoosh for the shield.
- Aragorn: still a strike, then a heal on the two allies with the lowest Health % in place of a buff on allies around him. The current take lifts the allies with a brass chord.

Each has its current take first, then four takes for the ability as it is now; their other takes from earlier rounds, made for the old abilities, are dropped, and are in the history. Picks are kept under a new key in the browser, since picks kept by index would point at the new takes. Like abilities are built on the picks for them, as in the sixth round: Háma's horns on Théoden's, the slow's sinking tone on Radagast's, the heal's chord on Elrond's, Attack Speed on Gamling's horn, and Gimli's and Dáin's anvils on each other. A take plays the same whether or not Gimli's blow kills, since a take's parts are timed from the cast, its releases and its landings, not from what they do. The current take was picked again for all five, so `src/ability-sounds.ts` and the levels in `src/ability-levels.ts` stand as they were, and the four new takes for each stay here, not chosen.

## The eighth round

Roster slice B of `docs/roster-plan.md` brought four units after the seventh round: Gríma, Shagrat, the Olog-hai and the Mouth of Sauron. Each has three takes, at the end of `takes.ts`. Until one was picked by ear, the game played each one's first take, and `test/pending.ts` listed them (`abilitySound`). Like abilities are built on the picks for them, as before: Shagrat's blow on every enemy beside him on Gimli's anvil, and his horn on Gorbag's, the Olog-hai's blow on Dáin's mattock, the Mouth of Sauron's on the Ringwraith's dread, and Gríma's on Radagast's puff. Gríma's drain and the Olog-hai's pull are new to the study: a sinking glide as the mana leaves, and a chain's rattle and a scrape as the enemy is dragged in. They were picked on 7 December: Gríma's and the Mouth of Sauron's first takes, Shagrat's Iron and stone and the Olog-hai's Hill-troll. The picks are in `src/ability-sounds.ts`, the four left `test/pending.ts`, and `levels.mjs` ran again.

## The ninth round

Roster slices C and D brought five units after the eighth round: Glóin, Alatar, Bandobras and Arwen, and Shelob. The game first borrowed takes for them from other units; each now has three takes of its own, at the end of `takes.ts`, with none chosen yet, so the page opens on Glóin. Until one was picked by ear, the game played each one's first take, and `test/pending.ts` listed them (`abilitySound`). Like abilities are built on the picks for them, as before, chosen by what each ability does now: Glóin's true damage on Merry's Armour cracks, the other blow that goes through armor; Alatar's bounce on Pippin's Sling whirr, with a blue ring for the magic; Bandobras's knockback on Beregond's Tower guard, the other single blow that puts its target out of the fight for a moment; Arwen's Grace on Galadriel's Phial light, the other Elf's light that keeps allies from harm; and Shelob's stun on Beregond's too, the other strike that stuns. New to the study are a knockback's whoosh as the target goes, Grace settling on one ally, and the poison: a seep under the stun's ring, or a drip for each second it bites, which plays the same whether or not the target lives that long, as Gimli's take plays the same whether or not his blow kills. Arwen's Gimli starts at 40% of his Health, so Grace lands on him, Alatar has four goblins in a row to bounce between, and Shelob stings Treebeard, who lives through the poison and whose regeneration Wounded cuts. They were picked on 7 December: Glóin's Through the mail, Alatar's Wildfire, Bandobras's Bullroarer, and Arwen's and Shelob's first takes. The picks are in `src/ability-sounds.ts`, the five left `test/pending.ts`, and `levels.mjs` ran again.

## How it plays

Each unit's cast is a short staged fight in the sim: its staging in `takes.ts`, with the caster set to full mana by hand so it casts on the first tick, and for Elrond and Aragorn two allies, and Gollum himself, set to 45% of their Health so the heal has something to do. Gimli's goblin archer beside him starts at half its Health, so his blow kills it and the kill's Attack Damage shows. Balin stands with Gimli and Dáin beside him, so his Attack Speed lands on Dwarves. Éowyn's target is the Witch-king, since her blow is doubled against the Nazgûl. Treebeard's and Radagast's goblins are held in place by allies to fight, so the boulder and the flock have them to land on. Gothmog's summoned Orc grunts are loaded through `extraModels`. The view is the game's `FightScene` and `Playback`, so it shows the real models, clips, telegraphs, projectiles, impacts and numbers.

A take has three parts, each timed from its own moment of the cast, read from the real `cast` event:

- **cast**: from the cast, through the wind-up;
- **release**: from each hit's release, `releaseTick` plus the aim's `hitGap` for each later hit of a multi-hit ability;
- **impact**: from each hit's landing, the aims' `landTick`s; for a charge or dash (Théoden, Khamûl, the Witch-king, Grishnákh) and for a single shot that lands on several enemies in turn (Pippin's and Alatar's bounces, Lurtz's line, Haldir's three arrows), each blow of the ability's damage as the fight plays on; for a delayed step (Frodo's strike), its delay after the release.

A release that leads to several impacts, a charge's or a bounce's, lasts until the last of them.

The fight follows the audio clock, so what is seen and heard stay together. The fight view and the score under it stay in view beside the unit tabs and their takes, so a take plays over the whole cast while it is chosen; on a phone the view stays pinned at the top. The score draws the take's tones as pitch over time, with loudness as thickness.

| Unit | Ability | Shape |
|---|---|---|
| Gandalf | You shall not pass | a strike on an area, with stuns |
| Legolas | Flurry | five projectiles, 0.1 s apart |
| Elrond | Healer of Rivendell | a heal and a buff on two allies |
| Frodo | Slip away | untargetable for 2 s, then a delayed strike, more against Orcs |
| Saruman | Fire of Orthanc | a lob onto an area, with true damage |
| Boromir | Horn of Gondor | buffs on allies around him, and a shield |
| Théoden | Forth Eorlingas! | a charge through a line, striking each enemy it reaches |
| Gothmog | Unleash the Orcs | two summons, and a buff on Orcs around him |
| Galadriel | Light of the Eldar | a shield on every ally, and damage around her |
| Witch-king | Morgul mace | a dash to the enemy with the most Health, and a blow round him |
| Pippin | Stone toss | a projectile bouncing between three enemies |
| Lurtz | Piercing arrow | a projectile through a line to the board's edge |
| Gollum | My precious | three hits on one enemy, healing from the damage |
| Aragorn | Andúril | a strike, and a heal on the two allies with the lowest Health % |
| Sauron | Sweep | a cone, with stuns, from a Large unit |
| Haldir | Lórien volley | three projectiles at once, each at a different enemy |
| Gimli | And my axe! | a blow on every enemy beside him; each it kills gives him Attack Damage for the fight |
| Treebeard | Boulder | a lob onto the thickest cluster, with stuns, from a Large unit |
| Khamûl | Shadow ride | a charge through a line, slowing each enemy it reaches |
| Bilbo | Riddles in the Dark | a stun, then a strike |
| Faramir | Ranger's shot | a projectile at the farthest enemy |
| Radagast | Flock | a lob onto an area, with slows |
| Ringwraith | Black Breath | a projectile, with a stun |
| Grishnákh | Sneak | a dash to the enemy with the least Health, and a strike |
| Merry | Barrow-blade | a strike that lowers armour and magic resist, more on a Nazgûl |
| Sam | Loyal | a shield on himself and his nearest ally |
| Háma | Doorward | armor on himself, then a strike |
| Balin | Lord of Moria | a strike, then attack speed for Dwarves within 2 hexes |
| Éowyn | Shieldmaiden | a strike doubled against the Nazgûl, then armor and magic resist on herself |
| Uglúk | Bred for war | a shield on himself, and immunity to stuns |
| Beregond | Shield bash | a strike, with a stun |
| Dáin | Iron Hills | a blow on every enemy beside him, with slows |
| Gamling | Horn of the Hornburg | attack speed for allies around him |
| Sharku | Warg bite | a strike, with a slow |
| Gorbag | Volley | three projectiles, 0.1 s apart |
| Éomer | Spear thrust | a strike through a line |

## Files

- `index.html`, `study.ts`: the page. In `pnpm dev`, open `/art/sound-study/index.html`. Up and down play the take above or below, left and right go from unit to unit, and Space plays the take again. Picks start at the chosen takes, but for a unit picking again since its ability changed, and are kept in the browser; the page opens on the first unit with none chosen, or once all have one, on the first unit picking again. `window.study.at(unit, seconds)` shows a unit's staged fight that far in, without sound, for stills.
- `takes.ts`: the units, their stagings and their takes; a unit picking again since its ability changed says what it was (`changed`).
- `staging.ts`: a unit's staged fight, and its timing read from the `cast` event; no DOM, so a script can check a staging.
- `build.mjs <out dir>`: builds the page to stand alone, with only the models its stagings use and the arena. Where a host serves the models from elsewhere, an `assets.json` beside the page maps each one's path, such as `models/gandalf.glb`, to its URL.
