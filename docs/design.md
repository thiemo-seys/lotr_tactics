# LOTR Tactics — Design Document

A browser-based, multiplayer auto battler in the style of Teamfight Tactics, featuring characters from The Lord of the Rings.

Status: early design. Numbers marked *(placeholder)* are starting points for tuning, not final values.

The numbers live in `packages/sim/src/data/`. The tables between `<!-- data:… -->` and `<!-- /data:… -->` markers, here and in [`sim-spec.md`](sim-spec.md) and [`game-spec.md`](game-spec.md), are generated from them by `pnpm docs:tables`: to change a number in one, change the data and run it, rather than editing the table. What is still written by hand is checked against the data by the sim's tests (`packages/sim/test/doc-tables.test.ts`), which say what differs and how to fix it: the cells a generated table keeps from the doc, such as the units' ability text, the marked tables the specs write by hand, and many numbers in the prose. A rule or number not built yet is described outside the markers until it is.

---

## 1. Pillars

Two kinds: the structural pillars say what the game is, and the experience pillars say what playing it should feel like. When two designs both work, the one that serves the pillars better wins; a design that goes against one says why, next to it.

### Structure

- **Familiar core loop.** Keep the TFT structure players already know; the LOTR theme lives in the units, traits, items and round flavour.
- **Sandbox Middle-earth.** Any character can fight alongside any other. Origins keep the races distinct; classes cross the good/evil line so mixed comps (Rohan + Nazgûl Riders) happen naturally.
- **Multiplayer-ready, bots-first.** Every system is built so bots and humans are interchangeable. Bots make the game playable alone, fill empty seats and run balance simulations.

### Experience

- **Every outcome can be explained from what's on screen.** A player who watched a fight, or reads its log and tooltips afterwards, can say why it went as it did. A random draw that matters shows (a crit, a dodge), an effect that changes a fight has a cue when it happens (a fizzle for an interrupt, a mark for a status), and a rule that matters fits in a tooltip. What is hidden is other players' shops, XP and Gift offers, and the pool, as in TFT ([`server-spec.md`](server-spec.md) section 6), never a rule.
- **No strategy without an answer.** Every strong board, unit, item or combination has counterplay that a player can reach within a game, through the shop, the board's layout or items. Nothing keeps a unit or a player from playing for a whole fight: a unit can always act again before the fight ends, so a stun can stop a unit for a while but not lock it out.
- **Readable at a glance, by everyone.** The board's state reads in one look, and without telling colours apart: sides, statuses and threats each have a shape, icon or text as well as a colour.
- **Decisions over dexterity.** The game rewards choices made in planning, not speed of hand. Every decision has its time on the clock, and a player with the mouse alone can do everything a player who uses the keys can, as quickly.

---

## 2. Settled decisions

| Topic | Decision |
|---|---|
| Format | TFT-style: 8-player lobby, shared unit pool |
| Board | Hex grid |
| Unit upgrades | Merging: 3 copies of a 1★ make a 2★; 3 copies of a 2★ make a 3★ |
| Story transformations | No (units do not evolve into other characters) |
| Roster | Sandbox: good and evil characters can share a board; 45 units in the first set |
| Platform | Browser, on desktops and laptops, with a mouse and keyboard. Phones and tablets aren't supported in the browser; they are to get apps of their own (section 13, Phone and tablet apps) |
| Rendering | Three.js |
| Art style | Low-poly 3D models in the Faceted style: flat-shaded facets, grounded heroic proportions, and a muted palette in which the livery, in the unit's faction's colour or one of its own, is the only saturated part; units look the same on both sides, and their health bars tell the sides apart: green and square-ended for the person's, red and ending in a forked swallowtail for the opponent's, so the sides read without telling colours apart ([`viewer-spec.md`](viewer-spec.md) section 4) |
| Lobby size | 8 players |
| Game length | About 30 minutes |
| Max level | 9 |

---

## 3. Core loop

Taken from TFT largely unchanged:

- Shop of 5 units each round; reroll for gold.
- Buy XP to level up; level sets how many units can be on the board.
- Interest on saved gold; bonus gold for win and loss streaks.
- Mix of PvE and PvP rounds; losing a round costs player HP.
- Last player standing wins.

### LOTR flavour on top

| System | LOTR name | Notes |
|---|---|---|
| PvE rounds | — | Moria goblins and goblin archers, Wargs, the Cave Troll, the Watcher in the Water and the Mûmak; the Balrog as a late boss. Drop item components. |
| Shared draft carousel | Council of Elrond | Lowest-HP player picks first. |
| Augment picks | Gifts of Lothlórien | Offered at set stages. |
| Special items | Rings of Power | The Three, the Seven and the Nine, from the Council of Elrond, with the One Ring above them. |

---

## 4. Traits

Each unit has one origin and one or two classes. All numbers are *(placeholder)*; where a cell lists several values, they apply at each breakpoint in turn.

### Origins

<!-- data:origins -->

| Origin | Units | Breakpoints | Effect |
|---|---|---|---|
| Hobbit | 7 | 2/4/6 | Hobbits gain +100 / +250 / +450 Health and have **stout hearts**: each Hobbit shrugs off the first 1 / 2 / 3 control effects an enemy puts on it in a fight. A **control effect** is a stun, a silence, a taunt or a displacement (a knockback, a pull or a throw; section 7, Control effects). A shrugged effect doesn't take hold, so a stun shrugged in a wind-up interrupts nothing; the rest of the ability, its damage, slows and the like, still lands |
| Elf | 5 | 2/4 | Elves gain +20% / +45% Attack Speed, plus 20% Dodge at 4 |
| Dwarf | 4 | 2/3 | Dwarves gain +30 / +60 Armor. **The forge of Erebor:** each round your fight starts with Dwarves active, the forge gains 1 / 2 heat, which you keep for the rest of the game; every 4 heat, it makes you a random item component |
| Gondor | 4 | 2/3 | All front-row allies gain +20 / +40 Armor and Magic Resist |
| Rohan | 5 | 2/4 | **The tide of battle:** each time a unit falls, an ally or an enemy, Rohan units gain +5% / +12% Attack Speed for the rest of the fight (stacks). Summons falling don't count |
| Istari | 3 | 2 | **Growing power:** each time an Istari's ability goes off, every Istari gains +12 Ability Power for the rest of the fight (stacks) |
| Isengard | 5 | 2/4 | **The breeding pits:** each round your fight starts with Isengard active, the pits gain 1 / 2 stacks, which you keep for the rest of the game. While the trait is active, Isengard units deal +1% damage and have +15 Health for each stack |
| Mordor | 7 | 2/4/6 | 1 / 2 / 4 Orc grunts spawn at combat start; grunts get stronger each stage |
| Nazgûl | 3 | 2/3 | **Hunters of the Ring:** at combat start the Nazgûl mark their **prey**: the enemy bearing the One Ring, or else the enemy holding the most items. Nazgûl go for the prey and deal it +20% / +40% damage, +40% / +80% if it bears the One Ring, and they see through the Ring's invisibility |
| Ent (unique) | 1 | 1 | Treebeard is Large and regenerates 2% max Health per second |
| Dark Lord (unique) | 1 | 1 | Sauron is Large; your Mordor and Nazgûl units, Orc grunts included, deal +15% damage |

<!-- /data:origins -->

- **Stout hearts:** immunities come first, so a stun Miruvor blocks spends no shrug, and the shrugs wait for later control effects. Every control effect from an enemy counts, from abilities, items and Gifts alike (Elven Rope, the Horn of Helm Hammerhand). An ally's effect is never shrugged, so Sam's swap moves a Hobbit as it moves anyone. A knockback with no room to move the Hobbit, or a pull of a Hobbit already next to the caster, does nothing, so it spends no shrug.
- **Growing power:** the gain comes as the ability goes off, so an interrupted cast gives nothing (section 7, Mana and abilities). Every Istari means every living Istari on the team, the caster included.
- **Isengard and Mordor:** the two powers of the Shadow are two comps. Mordor is the Eye's: its Orc grunts, Gothmog's at the Pelennor among them, and the Dark Lord's bonus. Isengard is the White Hand's, which sought the Ring for itself, so Sauron's bonus doesn't reach it; its strength is its own, the breeding pits. A Ring of the Nine's bearer is a Nazgûl as well as its own origin (section 9), so an Isengard unit wearing one gets Sauron's bonus too.
- **Spares:** Hobbit, Elf, Dwarf, Istari and Mordor each have a member more than their top breakpoint, so two players can both build them; Istari keeps its one breakpoint, 2. Every non-unique origin has a spare but the Nazgûl, whom the Ring of the Nine and their crest fill.
- **Shelob is Mordor's:** she lies on Mordor's border at Cirith Ungol and serves none but herself, but she is Mordor's as the Orcs of the Tower are: she gets the Dark Lord's bonus, and the Mordor trait's grunts spread to her as to any Mordor unit.


### The forge of Erebor

The Dwarves' trait makes items across a game: the smiths of Erebor.

- **Heat** belongs to the player, not to units. At the start of each round's fight, the player's own and not a ghost of their board, the forge gains 1 heat with 2 Dwarves counted (crests included) or 2 with 3. PvE fights count.
- **It is never lost.** With the trait inactive, the forge waits.
- **Every 4 heat** the forge spends them and makes a random item component, which arrives with the gold and items the fights earn, when the fights end (section 8, Shop), for a player still above 0 HP.
- **Shown:** the trait tracker shows the heat on the Dwarf trait, the player's and, on another player's board, theirs.

### The breeding pits

Isengard's trait builds an army across a game: Saruman breeds his Uruk-hai round by round, so a player who starts Isengard early and keeps feeding it is stronger for it, and one who comes to it late starts weak. All numbers are *(placeholder)*, with no cap; a cap is for balancing.

- **Stacks** belong to the player, not to units. At the start of each round's fight, the player's own and not a ghost of their board, the pits gain 1 stack with 2 Isengard counted (crests included) or 2 stacks with 4. They are raised before the fight, so the first fight with Isengard already has its stack. PvE fights count.
- **They are never lost,** but act only while the trait is active, so selling into another comp pauses the pits rather than emptying them.
- **In a fight,** while the trait is active, each Isengard unit deals +1% damage and has +15 max Health for each stack. A ghost of the player's board fights with the player's stacks.
- **Shown:** the trait tracker shows the stacks on the Isengard trait, the player's and, on another player's board, theirs, so others can watch an army grow.

### Hunters of the Ring

The Nine seeking the Ring: the Nazgûl trait answers the choice of which unit carries the items with a threat a player can read before the fight.

- **The prey:** at combat start, the enemy bearing the One Ring; else the enemy holding the most items in its item slots (combined items, a lone component and a Ring of Power; the One Ring takes no slot and doesn't count). Ties go to the higher cost, then the higher star level, then the higher max Health, then action order. Monsters hold no items, and their cost only scales their abilities, so in PvE the prey is the monster with the most max Health, then the first in action order. When the prey dies, the next enemy by the same rule becomes the prey. Summons are never prey.
- **Going for it:** whenever a Nazgûl chooses a target, it chooses the prey if it can be targeted and reached, ahead of the Burglar rule, so the Ringwraith's opening leap goes to the prey. A Nazgûl Rider's flank charge goes to the prey if it is within 3 hexes with a free hex next to it. The Witch-king's Morgul mace still dashes to the enemy with the most health, so the three don't all fall on one unit at once.
- **The damage** counts all damage a Nazgûl deals to the prey, its abilities' included. Bearers of the Nine are Nazgûl (section 9), so they hunt too, and so does the Eye's Nazgûl.
- **Seeing through:** Nazgûl can target the One Ring's bearer while it is invisible, their blows land on it and their abilities reach it, as the Eye's Nazgûl's do (section 9).
- **Shown:** the prey wears a mark for the whole fight, and the trait's tooltip, read on an opponent's board in planning, names the unit it would hunt.

### Classes

Every class has members from both sides.

<!-- data:classes -->

| Class | Units | Breakpoints | Effect |
|---|---|---|---|
| Guardian | 10 | 2/4/6 | At combat start, Guardians gain a 200 / 400 / 700 shield for 8 seconds |
| Archer | 7 | 2/4/6 | Archers gain +3% / +6% / +10% Attack Speed per attack, up to 15 stacks |
| Rider | 8 | 2/4/6 | **The flank charge:** 2 seconds into the fight, each Rider charges the farthest enemy within 3 hexes of it, dealing 100 / 220 / 400 bonus physical damage on arrival, and makes it its target |
| Burglar | 7 | 2/4/6 | Burglars leap to the farthest enemy at combat start, and gain +20% / +45% / +75% Crit Damage |
| Captain | 10 | 2/4/6 | Allies in a Captain's **file** deal +10% / +20% / +35% damage |
| Sorcerer | 8 | 2/4/6 | Sorcerers gain +20 / +45 / +80 Ability Power |
| Sage | 7 | 2/4/6 | **Feeding the carry:** when a Sage's ability goes off, the non-Sage ally holding the most items gains 10 / 20 / 35 mana, wherever it stands |

<!-- /data:classes -->

- **The flank charge:** from 2 seconds on, at its first act when it isn't stunned or busy, each Rider picks the farthest enemy within 3 hexes of it that has a free hex next to it, charges to that hex and makes that enemy its target; the bonus damage lands on arrival. With no such enemy, it charges its current target instead; one already next to the enemy it picks deals the damage at once. So the openings come in two beats: the Burglars' leaps to the back line at combat start, then the Riders' charges into the second line. A flank charge isn't an ability, so nothing interrupts it.
- **The file:** the band of hexes running straight in front of a Captain and behind it, across the whole board, whose centres are no more than half a hex to its left or right: one row away the two hexes ahead or behind, two rows away the one straight ahead or behind, and so on. In the front row a Captain lifts the carries behind it, in the back row the frontliners ahead of it. It is checked when damage is dealt, so a file moves with its Captain. The Captain itself isn't in its file, summons in it are, and several Captains don't stack. In planning, the client lights a Captain's file while it is dragged, and while the pointer is on it.
- **Spares:** Rider has two members more than its top breakpoint, and Sage and Burglar one, so two players can both build them; every class has one.
- **Arwen rides with the Riders:** her flank charge takes her into the second line 2 seconds in, like any Rider's, so her Evenstar (section 5) reaches the allies within 2 hexes of her there: she saves the frontliners she rides with, rather than striking.
- **Arwen is a Sage:** her Evenstar feeds the carry as it goes off, as any Sage's ability does. A Sage is never fed, so she never is.
- **Shelob is a Burglar,** Burglar's 5-cost: she leaps into the enemy's back line at combat start with the other Burglars, as she falls on prey from the dark; being Large doesn't stop a leap, which is her own move, not a displacement.

### Feeding the carry

The Sage class: the wise of the White Council and their rivals and counsellors, whose counsel lets the unit carrying the items cast sooner. Choosing which unit carries the items is already a player's main item decision; Sage rewards making it, and a player scouting a Sage board can see which unit it feeds. All numbers are *(placeholder)*.

- **The rule:** when a Sage's ability goes off, its team's living non-Sage unit holding the most items gains the trait's mana, wherever it stands. Items are counted as for the Nazgûl's prey: those in its item slots, combined items, a lone component and a Ring of Power, and not the One Ring. Ties go to the higher cost, then the higher star level, then the higher max Health, then action order. Summons hold no items and are never fed. With no non-Sage ally alive, nothing happens.
- **When:** as the ability goes off, so an interrupted cast gives nothing (section 7, Mana and abilities). The unit is chosen then, among the units living then.
- **The mana** is gained as any mana is (section 7, Mana and abilities): a unit casting gains none, and none above its max mana.
- **Shown:** a thread of light runs from the Sage to the unit it feeds, and in planning the trait's tooltip names the unit the board's Sages would feed.

### Large

A unit tag for Treebeard, Sauron, the Olog-hai, Shelob and the big PvE enemies (Cave Troll, Watcher in the Water, Mûmak, Balrog). Large units take up one hex like every other unit.

- **Large units can't be displaced:** knockbacks, swaps, throws and pulls leave them where they are, and the rest of the ability, its damage and the like, still lands as usual (section 7, Control effects): a Large unit Treebeard would throw stays put, and his boulder strikes where it would have landed (section 5); a Large unit the Olog-hai seizes is smashed where it stands. They can still be stunned, silenced and taunted.
- No trait reads it; a Large unit's heavy blow or throw winds up longer (section 5, Ability timing): Shelob's Sting of Shelob is one, with its 0.5 s wind-up.

---

## 5. Units

45 units across 5 cost tiers: 9 at each cost. Ability damage is physical unless marked as magic or true. D, S and H in the ability text are explained under *Ability values* below. Each unit names its stat template and its Range (Stat templates below). All ability numbers are *(placeholder)*.

### 1-cost

<!-- data:units-1 -->

| Unit | Origin | Class | Template | Range | Ability |
|---|---|---|---|---|---|
| Sam | Hobbit | Guardian | Tank | 1 | **Loyal:** swaps places with the ally with the lowest Health % within 2 hexes, and heals it for 0.8 H |
| Pippin | Hobbit | Archer | Archer | 3 | **Stone toss:** a stone that bounces between 3 enemies up to 3 hexes apart, 0.7 D each |
| Beregond | Gondor | Guardian | Tank | 1 | **Shield bash:** damages the target for 1.0 D and stuns it for 1s |
| Háma | Rohan | Guardian | Tank | 1 | **Doorward:** gains +40 Armor for 5s and strikes the target for 0.8 D |
| Grishnákh | Mordor | Burglar | Skirmisher | 1 | **Sneak:** dashes to the lowest-health enemy and stabs it for 1.2 D; if that leaves it below 15% Health, it is executed |
| Gorbag | Mordor | Archer | Archer | 4 | **Volley:** 3 quick arrows at the target, 0.4 D each |
| Haldir | Elf | Archer | Archer | 4 | **Lórien volley:** an arrow at each of the 3 nearest enemies, 0.7 D each |
| Gríma | Isengard | Sorcerer, Sage | Support | 3 | **Wormtongue:** whispers to the enemy with the most mana: 0.8 D magic damage, and it loses 40 mana |
| Glóin | Dwarf | Captain | Bruiser | 1 | **Cleaving blow:** strikes the target for 0.9 D true damage |

<!-- /data:units-1 -->

### 2-cost

<!-- data:units-2 -->

| Unit | Origin | Class | Template | Range | Ability |
|---|---|---|---|---|---|
| Merry | Hobbit | Burglar | Skirmisher | 1 | **Barrow-blade:** stabs the target for 1.0 D and lowers its Armor and Magic Resist by 30% for 4s, 60% on a Nazgûl |
| Gamling | Rohan | Rider | Fighter | 1 | **Horn of the Hornburg:** allies within 2 hexes gain +30% Attack Speed for 4s |
| Balin | Dwarf | Captain | Bruiser | 1 | **Lord of Moria:** strikes the target for 1.0 D; Dwarves within 2 hexes gain +30% Attack Speed for 4s |
| Lurtz | Isengard | Archer | Archer | 4 | **Piercing arrow:** 1.0 D to every enemy in a line through the target, up to the board edge |
| Sharku | Isengard | Rider | Fighter | 1 | **Warg bite:** damages the target for 1.0 D; it attacks 30% slower for 3s |
| Radagast | Istari | Sorcerer | Caster | 3 | **Flock:** 0.8 D magic damage to the target and enemies next to it; enemies hit attack 25% slower for 3s |
| Ringwraith | Nazgûl | Burglar | Skirmisher | 1 | **Black Breath:** 1.2 D magic damage to the target, and it is silenced for 3s |
| Shagrat | Mordor | Guardian, Captain | Tank | 1 | **Captain of the Tower:** 0.7 D to adjacent enemies, and he gains +20 Armor and Magic Resist for the rest of the fight (stacks) |
| Bandobras | Hobbit | Rider | Bruiser | 1 | **Bullroarer:** swings his club at the target for 1.2 D and knocks it back 2 hexes |

<!-- /data:units-2 -->

### 3-cost

<!-- data:units-3 -->

| Unit | Origin | Class | Template | Range | Ability |
|---|---|---|---|---|---|
| Bilbo | Hobbit | Burglar, Sage | Skirmisher | 1 | **Riddles in the Dark:** stuns the target for 2s and stabs it for 1.0 D |
| Gollum | Hobbit | Burglar | Skirmisher | 1 | **My precious:** 3 bites at the target, 0.4 D each, healing for 50% of the damage dealt |
| Gimli | Dwarf | Guardian | Bruiser | 1 | **And my axe!:** 0.9 D to all adjacent enemies; each one it kills gives him +15% Attack Damage for the rest of the fight |
| Boromir | Gondor | Captain, Guardian | Bruiser | 1 | **Horn of Gondor:** enemies within 2 hexes are taunted for 2s; allies within 2 hexes gain +25 Armor and Magic Resist for 5s |
| Éomer | Rohan | Rider | Fighter | 2 | **Spear thrust:** 1.0 D to every enemy in a 4-hex line through the target |
| Uglúk | Isengard | Archer, Captain | Archer | 3 | **Bred for war:** Isengard allies within 2 hexes, Uglúk included, can't be stunned for 3s and gain +25% Attack Speed for 4s |
| Faramir | Gondor | Archer, Captain | Archer | 4 | **Ranger's shot:** a heavy shot at the farthest enemy for 1.5 D |
| Arwen | Elf | Rider, Sage | Fighter | 1 | **Evenstar:** the ally within 2 hexes of her, herself included, with the lowest Health % gains Grace for 5s: the next damage that would kill it leaves it alive instead, and it heals 1.0 H |
| Alatar | Istari | Sorcerer | Caster | 4 | **Blue fire:** a bolt that bounces between 4 enemies up to 2 hexes apart, 0.6 D magic damage each |

<!-- /data:units-3 -->

### 4-cost

<!-- data:units-4 -->

| Unit | Origin | Class | Template | Range | Ability |
|---|---|---|---|---|---|
| Elrond | Elf | Sorcerer, Sage | Support | 3 | **Healer of Rivendell:** heals the 2 allies with the lowest Health % for 1.0 H and gives them +30 Magic Resist for 4s |
| Théoden | Rohan | Rider, Captain | Fighter | 1 | **Forth Eorlingas!:** rides through a 3-hex line; 1.0 D to enemies hit, and knocks them back 1 hex |
| Dáin | Dwarf | Guardian | Tank | 1 | **Iron Hills:** slams the ground; 0.9 D to adjacent enemies, and they attack 40% slower for 3s |
| Gothmog | Mordor | Captain | Bruiser | 1 | **Unleash the Orcs:** summons 2 Orc grunts; Mordor allies within 2 hexes gain +25% Attack Damage for 5s |
| Frodo | Hobbit | Burglar | Skirmisher | 1 | **Slip away:** untargetable for 2s, then strikes the target with Sting for 1.5 D, ×1.5 against Mordor and Isengard units |
| Éowyn | Rohan | Guardian | Fighter | 1 | **Shieldmaiden:** strikes the target for 1.3 D, double against Nazgûl, and gains +30 Armor and Magic Resist for 4s |
| Khamûl | Nazgûl | Rider | Fighter | 1 | **Shadow ride:** charges through a 3-hex line for 0.9 D magic damage; enemies hit attack 25% slower for 3s |
| Olog-hai | Mordor | Guardian | Bruiser | 1 | **Troll's grip:** seizes the farthest enemy within 3 hexes, drags it next to him and smashes it for 1.2 D |
| Mouth of Sauron | Mordor | Sorcerer, Sage | Support | 3 | **The Herald's tokens:** 0.8 D magic damage to the target and enemies next to it, and they fall into Despair for 4s: they deal 25% less damage |

<!-- /data:units-4 -->

### 5-cost

<!-- data:units-5 -->

| Unit | Origin | Class | Template | Range | Ability |
|---|---|---|---|---|---|
| Legolas | Elf | Archer | Archer | 4 | **Shield-surf:** slides on a shield up to 3 hexes away from enemies, loosing 5 arrows at those within 4 hexes of his path, 0.3 D each; each can crit |
| Gandalf | Istari | Sorcerer | Caster | 4 | **You shall not pass:** 1.0 D magic damage to enemies within 2 hexes of the target, and a 2s stun |
| Galadriel | Elf | Sage | Support | 3 | **Light of the Eldar:** shields all allies for 0.5 S; 0.8 D magic damage to enemies within 3 hexes |
| Witch-king | Nazgûl | Rider, Sorcerer | Fighter | 1 | **Morgul mace:** dashes next to the enemy with the most health; 1.0 D magic damage to adjacent enemies, and they attack 30% slower for 3s. **Passive:** takes 50% less damage from Gondor and Rohan units, except Éowyn |
| Treebeard | Ent | Guardian | Tank | 2 | **Hoom, hom!:** picks up the target and throws it onto the largest group of enemies; 1.0 D to it and to enemies next to where it lands. A Large target is too big to lift, so he throws a boulder there instead |
| Sauron | Dark Lord | Captain | Bruiser | 2 | **Sweep:** mace swing in a 6-hex cone; 1.2 D, and enemies hit are knocked back 2 hexes |
| Aragorn | Gondor | Captain | Fighter | 1 | **Andúril:** strikes the target for 1.4 D; the 2 allies with the lowest Health % heal 0.6 H |
| Saruman | Isengard | Sorcerer, Sage | Caster | 4 | **Fire of Orthanc:** 1.0 D true damage to the farthest enemy and its neighbours |
| Shelob | Mordor | Burglar | Bruiser | 1 | **Sting of Shelob:** stuns the target for 1.5s and poisons it for 4s: 0.4 D true damage a second, and it is Wounded (50% less healing received) while poisoned |

<!-- /data:units-5 -->

- **Against an origin:** Merry's 60%, Frodo's ×1.5 and Éowyn's double damage go by the target's origin, so a Ring of the Nine's bearer counts as a Nazgûl (section 9), and Orc grunts as Mordor units. Sting bites both powers of the Shadow, Mordor and Isengard, as the Elven blade that glows when Orcs are near.
- **Wormtongue:** the enemy with the most mana is the one whose cast is nearest, Gríma's counsel draining it. Mana never goes below 0, so an enemy that has just cast loses nothing, and the damage comes first, with the mana it gives the target, before the drain.
- **Captain of the Tower:** each cast adds +20 Armor and +20 Magic Resist that last the rest of the fight, on top of the casts before it.
- **Shield-surf:** the shield down the stairs of Helm's Deep, a carry's way out from under a Burglar or a Rider.
  - **Where to:** the free hex within 3 hexes that is farthest from the nearest enemy while his target stays in his Range. Among equals he takes the longer slide, so he surfs even when nobody presses him; he stays put only if his own hex is the best there is.
  - **The arrows** go round the enemies near his path, his target first, then those nearest the path, until all 5 are loosed. A lone enemy takes all five, a crowd shares them.
  - The slide isn't a control effect or a displacement. A stun in the wind-up stops it; one after that doesn't.
- **Bred for war:** the Isengard allies within 2 hexes as it goes off, Uglúk among them. A stun that lands on one of them while it can't be stunned interrupts nothing.
- **Troll's grip:** the Olog-hai picks the enemy at the cast and the hex next to him it will be dragged to, the one nearest it; at the release the enemy is dragged there at 6 hexes a second, and the smash lands as it arrives, wherever it is by then. An enemy already next to him, a Large one, or a Hobbit whose stout heart shrugs the pull off isn't moved, and the smash still lands. With no enemy within 3 hexes, the cast does nothing.
- **The Herald's tokens:** Despair cuts all the damage a unit deals, its basic attacks, abilities and items alike, while it lasts (section 7, Damage).
- **Gimli's tally:** each enemy the blow kills gives him the buff, which stacks.
- **Sam's swap:** the ally is any but Sam himself, at any Health. With no ally within 2 hexes, nothing happens. A Large ally can't be moved, so it is healed where it stands and Sam stays; an ally that dies before the swap leaves Sam where he is.
- **Hoom, hom!:** the largest group is counted without the unit he throws. A target that is Large, has died or become untargetable by the time he lifts it, or is a Hobbit whose stout heart shrugs the throw off, stays where it is, and the boulder lands on the same hexes instead.
- **The cost gaps:** Glóin gives the 1-cost tier its true damage, Alatar gives Sorcerer and Istari a 3-cost, and Bandobras and Arwen give Hobbit, Elf, Rider and Sage the members they lacked (section 4).
- **Who they are:** Glóin, Gimli's father, of Thorin's company; Bandobras "Bullroarer" Took, the hobbit big enough to ride a horse, who knocked the goblin-king Golfimbul's head off with a club; Arwen Evenstar on Asfaloth; Alatar, one of the two Blue Wizards. Bandobras and Arwen ride, as Riders do, Bandobras on a smaller horse than the Men's.
- **Cleaving blow:** true damage, which neither Armor nor Magic Resist reduces (section 7, Damage), so a 1-cost answer to the Tanks.
- **Bullroarer:** the knockback is Sauron's and Théoden's (section 7, Control effects): straight away from Bandobras, hex by hex, stopping before a hex that is taken or off the board. The blow lands either way; a Large target isn't moved, and a Hobbit's stout heart may shrug the knockback off. It knocks his target out of range, so he walks after it.
- **Blue fire:** a bounce like Pippin's stone toss: one bolt from the target to the nearest enemy not yet hit within 2 hexes of the last, up to 4 enemies.
- **Evenstar** brings **Grace**, a status that cheats death once:
  - **The ally:** of the living allies within 2 hexes of Arwen as she casts, herself among them, the one with the lowest Health %; ties go to the nearer, then the fixed order, so with everyone at full Health she takes Grace herself. It is chosen at the cast, and Grace lands on it at the release wherever it then stands, as a heal on an ally does (Ability timing below).
  - **Grace,** for 5 seconds: the next damage of any kind that would bring the unit to 0 Health leaves it at 1 Health instead. Grace then ends, and the unit heals 1.0 H, worked out as Grace landed, so it heals even if Arwen has fallen since. Grace saves once; the next fatal damage kills.
  - **Only damage:** an execute isn't damage, so it goes through Grace and kills the unit, and Grace is left unspent (section 7, Control effects). So Grishnákh's Sneak answers the Evenstar.
  - **Not a shield, heal or control effect:** Grace takes no damage itself, and nothing shrugs or blocks it. A new Grace replaces the one a unit has, with its own heal and time (section 12, item 7).
  - The Grace's duration doesn't scale with star level; its heal does, as heals do (Ability values below).
- **Shelob** is Large (section 4), and the ninth 5-cost.
- **Who she is:** Shelob the Great, in her lair of Torech Ungol on the pass of Cirith Ungol, whose sting left Frodo as if dead and bound in her cords until Sam drove her off with Sting and the Phial of Galadriel. Her ability is the sting that paralyses and the venom after it. She is a Mordor unit, so Frodo's Slip away, with Sting's ×1.5 against Mordor units, bites her too.
- **Sting of Shelob:**
  - **The stun first,** then the poison: a Hobbit whose stout heart shrugs the stun off is poisoned all the same, as the rest of an ability lands when a control effect is shrugged (section 4).
  - **The poison:** 0.4 D true damage a second for 4 seconds, dealt every 1 s, each time its share: the first 1 s after Sting of Shelob lands, the last as the poison ends. It is the ability's damage, so it counts as any ability damage does, for kills, mana and the rest, but it can't crit, even if she holds Sting, or be dodged. It is worked out as Sting of Shelob lands, and once it has landed it is the target's: it goes on if Shelob falls, as an arrow in flight lands after its archer has fallen, and if the target becomes untargetable (section 7, Damage).
  - **Wounded,** while poisoned: the healing the target receives is cut by 50% (section 7, Healing). It answers the heals: Elrond's, Aragorn's and Sam's, Gollum's bites, Grace's heal, and the items, Gifts and rings that heal.
  - Neither the poison nor Wounded is a control effect: stout hearts don't shrug them, stun immunity doesn't block them, and Large units are poisoned like any other.
- **Her place:** a Bruiser, so she holds up in the back line her leap takes her to, where the farthest enemy is often a healer or the carry. She brings one of the roster's four stuns (Beregond's, Bilbo's, Gandalf's and hers), and Sting of Shelob's 0.5 s wind-up, a Large unit's heavy blow, is a window to stun her in. Shields, which Wounded doesn't touch, and Grace, which saves at 1 Health whatever is cut, are the answers to her poison (section 7, Healing).
- The poison's damage a second scales with star level, as damage does; its 4 seconds, the stun's 1.5 and Wounded's percent don't (Ability values below).

### Ability values

Ability numbers are multiples of three base values *(placeholder)*:

<!-- data:ability-values -->

| Token | Meaning | Base |
|---|---|---|
| D | Damage | 200 |
| S | Shield | 250 |
| H | Heal | 200 |

<!-- /data:ability-values -->

- Value = multiple × base × cost factor × star factor × Ability Power / 100.
  - Cost factor: 1 + 0.25 per cost above 1 (1.0 / 1.25 / 1.5 / 1.75 / 2.0).
  - Star factor: 1 / 1.5 / 2.25 at 1★ / 2★ / 3★.
- Example at 100 Ability Power: Beregond's 1.0 D at 1★ is 200 damage before resists; Gandalf's 1.0 D at 3★ is 200 × 2.0 × 2.25 = 900.
- Durations, stun lengths, buff sizes, knockback distances, execute thresholds, mana drained, Despair's percent and Wounded's percent don't scale with star level. A poison's damage a second does, as any damage does.
- Ability shields last 4 seconds unless stated otherwise.

### Ability timing

Every ability winds up before it goes off, and some then travel (section 7, Mana and abilities); a stun during the wind-up interrupts it, so a longer wind-up is a bigger window to stun the caster in. Other control effects don't interrupt (section 7, Control effects). The wind-up follows what the unit does: 0.35 s for a dash or charge, 0.4 s for a blow, a shot, a throw or a horn, 0.5 s for a spell or a Large unit's heavy blow or throw, and 0.6 s for the two greatest spells. All times are *(placeholder)*.

<!-- data:ability-timing -->

| Wind-up | Delivery | Abilities |
|---|---|---|
| 0.35 s | dash | Sneak (Grishnákh), Morgul mace (Witch-king) |
| 0.35 s | charge | Shadow ride (Khamûl), Forth Eorlingas! (Théoden) |
| 0.4 s | slide | Shield-surf (Legolas) |
| 0.4 s | strike | Loyal (Sam), Barrow-blade (Merry), Shield bash (Beregond), Doorward (Háma), Warg bite (Sharku), Slip away (Frodo), Horn of the Hornburg (Gamling), Lord of Moria (Balin), Riddles in the Dark (Bilbo), My precious (Gollum), And my axe! (Gimli), Horn of Gondor (Boromir), Spear thrust (Éomer), Shieldmaiden (Éowyn), Bred for war (Uglúk), Andúril (Aragorn), Iron Hills (Dáin), Unleash the Orcs (Gothmog), Captain of the Tower (Shagrat), Cleaving blow (Glóin), Bullroarer (Bandobras) |
| 0.4 s | projectile | Stone toss (Pippin), Volley (Gorbag), Lórien volley (Haldir), Ranger's shot (Faramir), Piercing arrow (Lurtz) |
| 0.5 s | pull | Troll's grip (Olog-hai) |
| 0.5 s | strike | Healer of Rivendell (Elrond), Sweep (Sauron), Wormtongue (Gríma), The Herald's tokens (Mouth of Sauron), Evenstar (Arwen), Sting of Shelob (Shelob) |
| 0.5 s | projectile | Black Breath (Ringwraith), Blue fire (Alatar) |
| 0.5 s | lob | Flock (Radagast), Fire of Orthanc (Saruman), Hoom, hom! (Treebeard) |
| 0.6 s | strike | You shall not pass (Gandalf), Light of the Eldar (Galadriel) |

<!-- /data:ability-timing -->

- **Strike:** the effects land as the wind-up ends.
- **Projectile:** an arrow, stone or shadow that flies at 12 hexes a second, the speed of ranged attacks, and follows its target. A volley sends one at each enemy it picked, a bounce hops from one to the next, and a piercing arrow strikes each enemy on its line as it reaches it.
- **Lob:** a fireball, boulder or swooping flock that lands on the hexes it was aimed at 0.75 s after it leaves, however far it goes. A unit Treebeard throws flies with it, lifted as it leaves and landing as it lands.
- **Dash:** the unit moves at 6 hexes a second, and the rest of the ability lands when it arrives.
- **Charge:** the unit rides its line at 6 hexes a second, striking each enemy on it as it reaches it.
- **Knockback:** a unit knocked back slides away at 6 hexes a second as the blow or charge strikes it (section 7, Control effects).
- **Swap:** at the cast Sam claims the hex the ally stands on and holds his own for it; at the release he moves to the ally's hex and the ally to his, both at 6 hexes a second, and the heal lands then.
- **Pull:** at the cast the Olog-hai claims the hex next to him that the enemy will be dragged to; at the release it slides there at 6 hexes a second, and the rest of the ability lands as it arrives. He holds on until then, so a stun on him after the release doesn't stop the smash, and his death does.
- **Slide:** Legolas slides at 6 hexes a second and looses his arrows on the way, 0.1 s apart, so all five have left before a full slide ends.
- **Several hits** (Volley, My precious) come 0.1 s apart: one arrow after another, each flying on its own, or one stab after another. The caster keeps at it until the last has gone *(placeholder)*.
- Shields, heals, buffs and Grace on the caster and its allies always land as the wind-up ends.
- **Poison** (Sting of Shelob): the stun and the poison land as the wind-up ends; the poison's damage comes after, every 1 s, through the 4 seconds that follow.

### Stat templates

Each unit names its own template, in the unit tables above. Values are for a 1★, 1-cost unit *(placeholder)*.

<!-- data:stat-templates -->

| Template | Health | Attack Damage | Attack Speed | Range | Armor / Magic Resist | Mana (start/max) | Attacks with |
|---|---|---|---|---|---|---|---|
| Tank | 650 | 45 | 0.60 | 1 | 40 | 30/90 | blows |
| Bruiser | 700 | 55 | 0.65 | 1 | 30 | 10/80 | blows |
| Fighter | 600 | 55 | 0.70 | 1 | 30 | 0/60 | blows |
| Skirmisher | 450 | 50 | 0.80 | 1 | 20 | 0/50 | blows |
| Archer | 450 | 46 | 0.75 | 4 | 15 | 0/60 | projectiles |
| Caster | 450 | 35 | 0.65 | 4 | 15 | 20/70 | projectiles |
| Support | 500 | 35 | 0.60 | 3 | 20 | 40/80 | projectiles |

<!-- /data:stat-templates -->

- **Bruiser:** more Health and damage than a Tank, less Armor and Magic Resist, and a long mana bar, for units that hold the front by hitting.
- **Support:** casts early (40 of 80 mana) from the second row, sturdier than a Caster, weak in its attacks.
- **Melee and ranged templates:** Tank, Bruiser, Fighter and Skirmisher are melee templates, whose units strike with blows whatever their Range; Archer, Caster and Support are ranged templates, whose units fire projectiles.
- **Range** is the template's unless the unit sets its own, from 1 to 4: Pippin's stones and Radagast have Range 3, as the Supports do, and Éomer's spear, Treebeard's long arms and Sauron's mace Range 2, so they strike with blows from 2 hexes (long melee, section 7, Attacks).
- Each cost step above 1 adds +15% Health and Attack Damage and +5 Armor and Magic Resist.
- Each unit can be adjusted by up to ±10% for character. No unit uses an adjustment yet.
- Star multipliers from section 7 apply on top.

---

## 6. Items

Six components instead of TFT's nine, giving 21 combined items. All numbers are *(placeholder)*.

### Components

<!-- data:components -->

| Component | Stat |
|---|---|
| Blade | +15% Attack Damage |
| Bow | +15% Attack Speed |
| Mail | +20 Armor |
| Cloak | +20 Magic Resist |
| Lembas | +150 Health |
| Staff | +15 Ability Power |

<!-- /data:components -->

### Combined items

A combined item gives the stats of both its components, plus its effect.

<!-- data:combined-items -->

| Recipe | Item | Effect |
|---|---|---|
| Blade + Blade | Andúril | Each kill gives +15% Attack Damage for the rest of the fight |
| Blade + Bow | Black Arrow | Deals 30% more damage to enemies with more max Health than the holder |
| Blade + Mail | Orcrist | The first time Health falls below 50%: untargetable for 1s and +40% Attack Speed for the rest of the fight |
| Blade + Cloak | Sting | +25% Crit Chance; the holder's abilities can crit |
| Blade + Lembas | Herugrim | The first time Health falls below 50%: a shield of 30% of max Health for 5s and +30% Attack Damage for the rest of the fight |
| Blade + Staff | Glamdring | Heals for 20% of all damage the holder deals |
| Bow + Bow | Bow of the Galadhrim | Each basic attack also fires at another enemy in range, for 50% damage |
| Bow + Mail | Grond | Each basic attack gives +5% Attack Speed for the rest of the fight, up to 20 times |
| Bow + Cloak | Miruvor | Can't be stunned for the first 15 seconds |
| Bow + Lembas | King's Banner | At combat start, the holder and adjacent allies gain +20% Attack Speed for the rest of the fight |
| Bow + Staff | Palantír | Each basic attack gives 5 more mana |
| Mail + Mail | Oakenshield | A basic attack that hits the holder deals 30% of its damage back to the attacker as magic damage |
| Mail + Cloak | Mithril Shirt | Takes 15% less damage; crits against the holder deal normal damage |
| Mail + Lembas | Dragon-helm | Every second, deals magic damage equal to 2% of the holder's max Health to adjacent enemies |
| Mail + Staff | Star of Elendil | At combat start, the holder and adjacent allies gain a 300 shield for 8 seconds |
| Cloak + Cloak | Elven Cloak | Regenerates 2% of max Health every second |
| Cloak + Lembas | Elven Rope | At combat start, stuns the enemy farthest from the holder for 3s |
| Cloak + Staff | Phial of Galadriel | Enemies within 2 hexes of the holder have 30% less Magic Resist |
| Lembas + Lembas | Ent-draught | +300 Health |
| Lembas + Staff | Athelas | After each cast, heals the ally with the lowest Health % for 200 |
| Staff + Staff | Wizard's Staff | +40 Ability Power |

<!-- /data:combined-items -->

### Rules

- Each player starts with a component, and PvE rounds and the Council of Elrond give more (section 9). A player keeps them until they give them to a unit.
- A unit holds up to 3 items. Giving a component to a unit that already holds a lone component combines the two into the recipe's item, so a unit never holds more than one lone component.
- During planning, and while the fights play, two components the player holds can also be combined into the recipe's item before giving it to a unit.
- Items can't be taken off a unit, except with Smith's Tongs (below). Selling the unit gives its items back to the player too.
- When copies merge, the merged unit gets their items. Any beyond 3 go back to the player.
- Units on the bench keep their items; only units on the board fight with them.
- Summons and PvE monsters carry no items.
- Two copies of an item on one unit both work.
- Item numbers don't scale with Ability Power or star level.
- An eliminated player's items are lost.
- Rings of Power (section 9) are items too, with a few rules of their own.

### Smith's Tongs

The smith's tool for taking items back off a unit, so a player who keeps an early unit for its traits can move its items to a stronger unit they find later. All numbers are *(placeholder)*.

- **Getting them:** each player starts with 1, and every living player gets 1 more in the loot of the 4-7 PvE round (section 9).
- **Using them:** a Smith's Tongs used on one of the player's units takes off every item the unit holds and gives them back to the player, in the order the unit held them, as selling it would. The unit stays where it is. Combined items come off whole, a lone component as a component, and a Ring of Power like any other item. The One Ring stays on its bearer: it takes no item slot, and its holder can already move it.
- **When:** whenever the player could give that unit an item: on the board or the bench during planning, and only on the bench while the fights play (section 8, Shop).
- Each use spends one. A unit that holds no items can't be chosen, so none is wasted.
- Smith's Tongs aren't items: they take no item slot, never combine, and do nothing until used. A player can have any number. An eliminated player's are lost.

---

## 7. Combat rules

All numbers are *(placeholder)*.

### Board and timing

- Each half is 7 hexes wide and 4 rows deep, so the board is 7 × 8. Each player has a bench of 9.
- Each player sees their own side at the bottom; the opponent's side is mirrored.
- The simulation runs at 30 ticks per second.
- A fight lasts 30 seconds, then 15 seconds of overtime. Each full second of overtime gives every unit +10% damage and +10% Attack Speed, cuts the healing and shielding units receive by 10% and shortens new stuns and slows by 10%; both cuts stop at 70%. If both sides still have units at the end, both players lose the round.
- A side with no units on the board loses the fight at once. If neither side has units, both players lose the round.

### Stats

| Stat | Meaning | Typical 1★ value |
|---|---|---|
| Health | | 500–1000 |
| Attack Damage | Damage per basic attack | 40–80 |
| Attack Speed | Attacks per second | 0.6–0.9 |
| Range | In hexes; a unit on a melee template strikes with blows at any Range (section 5, Stat templates) | 1–4 |
| Armor | Reduces physical damage | 20–60 |
| Magic Resist | Reduces magic damage | 20–60 |
| Ability Power | Multiplier on ability damage, shields and heals | 100 for every unit |
| Mana | Starting / maximum | 0/50 to 40/90 |
| Crit Chance | Chance for a basic attack to crit | 25% |
| Crit Damage | Damage multiplier on a crit | 140% |
| Dodge | Chance to avoid a basic attack | 0% |

**Star levels:** a 2★ unit has 1.8× the Health and Attack Damage of a 1★; a 3★ has 1.8× those of a 2★. Ability values grow 1.5× per star level (section 5). On the board a 2★ unit wears a piece of gear and a 3★ appears as itself at its height in the books, a little bigger, with silver or gold fittings and its health bar framed bronze, silver or gold for its stars ([`viewer-spec.md`](viewer-spec.md) section 4).

### Damage

- **Physical** damage is reduced by Armor, **magic** damage by Magic Resist, **true** damage is not reduced.
- Damage taken = damage × 100 / (100 + resist). 100 resist halves the damage; each extra point is worth a bit less.
- Basic attacks deal physical damage. Each ability states its damage type; its damage, shield and heal values scale with Ability Power (section 5).
- **Damage amps** raise the damage a unit deals by a percent, and add together. **Despair** (the Mouth of Sauron's) cuts the damage a unit deals by its percent, taken off the same sum, so a unit with +15% from Sauron in 25% Despair deals 10% less. Only the strongest Despair on a unit counts, as for slows. It isn't a control effect: stout hearts don't shrug it.
- **Poison** (Shelob's Sting of Shelob, section 5) is ability damage that comes every 1 s for the poison's duration, each time its share of the damage a second, through the damage pipeline each time with the amps, overtime and shields of that moment. Its value is worked out from the poisoner as the poison lands, and it goes on if the poisoner falls, as an arrow in flight lands, and if the unit becomes untargetable, since it is already in it. It can't crit, not even with Sting, or be dodged, so nothing about it is random. A unit poisoned twice takes both, each on its own. It isn't a control effect.

### Healing

- Healing can't raise a unit's Health above its max Health; any excess is lost.
- **Grace** (Arwen's Evenstar, section 5). Damage that would bring a unit with Grace to 0 Health or below takes it only to 1 Health, after any shield has absorbed its part; the unit is **saved**, its Grace ends, and it heals the Grace's heal. Everything that goes by the damage taken, the mana it gives, Glamdring and Gollum's healing, goes by the damage the unit actually took. A save isn't a death, so it gives no kill and no tide of battle stack. The Grace's heal is a heal like any other: overtime cuts it, and it stops at max Health. On the One Ring's bearer at Grip, whose allies' heals don't reach it, Grace still saves the bearer at 1 Health, but its heal does nothing unless the bearer gave itself the Grace (section 12, item 6).
- **Wounded** (from Shelob's poison, section 5) is a status that cuts the healing a unit receives by its percent, 50% for Shelob's. It cuts every heal: abilities' (Sam, Elrond, Aragorn, Gollum's bites), items' (Glamdring, Athelas, the Elven Cloak), Gifts' (Hands of the King), rings' (Vilya), Treebeard's regeneration, and Grace's heal after a save, though the save itself, leaving the unit at 1 Health, isn't a heal and still happens. It doesn't touch shields, so a shield is the answer to it. A unit has one Wounded: a new one keeps the stronger percent and runs to the later end, so only the strongest applies and a new one refreshes it. It isn't a control effect, and overtime doesn't shorten it. In overtime, Wounded's cut and overtime's multiply: overtime cuts the heal first, then Wounded cuts what is left (section 12, item 9). On the One Ring's bearer at Grip, heals from other units already do nothing; Wounded cuts the ones it gives itself.

### Critical strikes and dodge

- **Crit:** a basic attack has Crit Chance to deal Crit Damage. Abilities cannot crit unless an item or trait says so.
- **Dodge:** a unit has Dodge chance to avoid a basic attack completely. A dodged attack deals no damage and triggers no on-hit effects. The attacker still gains mana; the defender gains none. Abilities cannot be dodged.
- Both rolls use the fight's seeded random generator, so every fight replays identically.

### Mana and abilities

- A unit gains 10 mana per basic attack.
- When hit, a unit gains mana equal to a share of the damage taken, rounded down and capped per hit.
- Mana is always a whole number.
- At full mana, the unit casts its ability instead of its next basic attack, even if its target is out of range, then mana resets to 0. No mana is gained while casting, from any source, a Sage's feeding included (section 4). A silenced unit doesn't cast (Control effects below).
- **Mana drain:** an enemy's ability can take mana away (Gríma's Wormtongue), never below 0. It isn't a control effect, and it interrupts nothing: a unit winding up has already spent its mana.
- **Wind-up:** a cast starts a wind-up of 0.35 to 0.6 seconds, by ability (section 5, Ability timing). The ability goes off as it ends: effects at the strike land, and projectiles, lobs, dashes and charges set off. The caster does nothing else until its part is done (the wind-up, and any dash or charge), and for 0.1 s after *(placeholders)*.
- **Interruptions:**
  - *Stuns:* a stun that lands on the caster during its wind-up **interrupts** the ability. Nothing of it happens: nothing lands, no projectile or lob leaves, and a dash or charge doesn't set off. The mana isn't spent: the caster's mana goes back to full, so it casts again, with a new wind-up and fresh aim, as soon as it can act after the stun. A stun delays an ability rather than deleting it.
  - The wind-up ends as the ability goes off, so a stun at that moment or later doesn't stop it: a projectile or lob in the air still lands, a dash or charge under way goes on, the later of several hits are still struck or loosed, and a later effect such as Frodo's strike after Slip away still comes. The stun holds the caster once its part is done.
  - While stunned the caster stays at full mana; mana it would gain is lost, as at any full mana. Several stuns in one wind-up interrupt it once, and a stun in the next wind-up interrupts that one too, costing only the time spent winding up.
  - A unit that can't be stunned (an Isengard unit after Uglúk's Bred for war; Miruvor) can't be interrupted, and nor can a Hobbit while its stout heart shrugs the stun off (section 4).
  - *Other control effects* interrupt nothing: a cast whose wind-up has begun still goes off if the caster is silenced, taunted or displaced in it (Control effects below).
  - An interrupted ability counts as never cast: nothing that comes after a cast, such as Athelas, happens for it, and nothing that counts casts, such as the Istari's growing power or a Sage's feeding, counts it.
  - The Burglars' leaps at combat start and the Riders' flank charges have no wind-up and aren't abilities, so nothing interrupts them.
  - *Death:* if the caster dies during its wind-up, the ability doesn't happen, and the mana is spent. A projectile or lob already in the air still lands; a dash or charge cut short by the caster's death strikes no more.
- **Aim:** targets and areas are chosen at the cast, so players can see where an ability will land. A target that has died or become untargetable by the time the ability reaches it is missed. An area, line or cone stays where it was aimed and hits the enemies standing in it when the ability lands there, so a unit can move out of it, or into it. Effects that come later, such as Frodo's strike after Slip away, are timed from the end of the wind-up and pick their target when they happen.
- Untargetable units can't be hit by enemy abilities either. The One Ring's bearer is the exception: the Nazgûl hunting it and the Eye's Nazgûl see through its invisibility (section 9).
- Abilities are built from shared building blocks. Most abilities are data combining these; the few that don't fit get custom code.
  - **Shapes:** single target, area, line, cone, bounce
  - **Effects:** damage (including multi-hit), stun, slow, shield, heal, buff (for a time, or for the rest of the fight), debuff (lower Armor / Magic Resist), untargetable, dash, summon, knockback, swap, throw, pull, taunt, silence, execute, mana drain, Despair, Grace (Healing above) and poison, which brings Wounded with it (Damage and Healing above)
  - **Passives:** always-on effects such as the Witch-king's damage reduction

### Control effects

A **control effect** takes a unit's choices from it for a while: a stun, a silence, a taunt or an enemy's displacement (a knockback, a pull or a throw). A Hobbit's stout heart shrugs off the first ones an enemy puts on it (section 4). Despair, a mana drain, poison and Wounded aren't control effects (Damage and Healing above): Shelob's stun is one, so a Hobbit may shrug it off and still be poisoned. All numbers are *(placeholder)*.

- **Stun:** the unit can't move, attack or cast. A stun that takes hold in a wind-up interrupts the cast (Mana and abilities above); it is the only control effect that interrupts.
- **Silence:** the unit can't start a cast. Its mana still fills; at full mana it attacks and moves as usual, and it casts at its first chance once the silence ends. A cast whose wind-up has already begun still goes off. A new silence lengthens the one in place only if it lasts longer.
- **Stun immunity** (Miruvor, Bred for war) stops only stuns: a unit that can't be stunned can still be silenced, taunted and displaced.
- **Taunt:** the taunted unit targets the unit that taunted it, its **taunter**, ahead of every other targeting rule (Targeting below). A newer taunt replaces the one in place, longer or not. The taunt ends early if the taunter dies or becomes untargetable to the taunted unit. However it ends, at its time or early, the unit drops its target and picks afresh by the usual rules, so it doesn't stay on the taunter.
- **Displacement:** an ability moving a unit to another hex, not by the unit's own move or dash:
  - a **knockback** pushes an enemy up to its distance straight away from the caster (from where a charge started, for a charge), hex by hex, stopping before a hex that is taken or off the board, so a unit with no room isn't moved. Of the units one blow knocks back, the farthest from the caster goes first, so the ones in front have room;
  - a **pull** drags an enemy to the free hex next to the caster nearest it, chosen at the cast (the Olog-hai), so an enemy already next to the caster isn't moved;
  - a **throw** lifts an enemy and lands it with the lob, on the hex chosen at the cast (Treebeard);
  - a **swap** trades the hexes of the caster and an ally (Sam). It is an ally's, so it isn't a control effect and nothing shrugs it.
- **How displaced units move:** at 6 hexes a second, a thrown one in the lob's 0.75 s. A pull's smash, and whatever else the ability does to the pulled unit, lands as it arrives. Each takes its new hex as it sets off, can't act until it arrives, and keeps its target and its mana.
  - **Large** units are never displaced (section 4); the rest of the ability still lands as usual.
  - *Not a stun:* a unit displaced in its wind-up still casts at its release, aimed as it was: its targets and areas stay where they were chosen, and a dash or charge sets off from where it now stands to the hex it chose.
- **Execute:** once an ability's damage has landed, an enemy it leaves alive below a share of its max Health (15% for Grishnákh) dies at once, past any shield, and the kill is the caster's. It isn't damage and it isn't a control effect: stout hearts don't stop it, and Large units are executed like any other. It goes through Grace too, as it goes past shields: a unit with Grace is executed like any other, and its Grace is left unspent (Healing above).
- **Overtime** shortens stuns and slows, not silences or taunts (Board and timing above).

### Targeting

- A unit targets the nearest enemy by hex distance. Ties are broken by a fixed order.
- It keeps that target while it is in range, until it dies or becomes untargetable. Out of range, it lets go rather than chase: it goes for whichever enemy it can attack after the fewest moves, one already in range first, and keeps its target on a tie.
- Active traits and some abilities override the default. With the Nazgûl trait, Nazgûl target their prey if they can reach it (section 4, Hunters of the Ring), ahead of the Burglar rule. With the Burglar trait, Burglars leap to the farthest enemy, then follow the default rules. A Rider's flank charge makes the enemy it charges its target. Without their trait, Nazgûl follow the default rules.
- **A taunt** comes ahead of all of these: a taunted unit targets its taunter while the taunt lasts, if it can reach it, and a taunted Rider's flank charge goes to the taunter. If it can't reach the taunter, it targets as if untaunted among the enemies it can reach, and turns back to the taunter once it can. When the taunt ends it picks a new target afresh (Control effects above).

### Movement

- If its target is out of range, a unit moves one hex at a time along the shortest free path to the nearest hex within range.
- Only one unit can stand on a hex. A unit claims the next hex when it starts moving into it, and a dash or charge claims where it will end as soon as that is chosen, at the cast; so do a throw, a swap and a pull, for the hexes they move units to. A knocked-back unit takes its new hex as the knockback strikes.
- All units move at one hex per 0.5 seconds. Dashes, leaps and charges, from abilities, the Burglars' leaps at combat start and the Riders' flank charges 2 seconds in, move at 6 hexes a second *(placeholder)*, and so do knocked-back, swapped and pulled units; a thrown unit flies with the lob. The leaps and flank charges set off at once, with no wind-up.
- Units act one at a time each tick, in an order set by their starting position and the fight's seeded random generator. This keeps the simulation deterministic, and fair to both sides when their units act on the same tick.

### Attacks

- Attacks fire on a timer set by Attack Speed.
- A unit on a melee template strikes with blows, and one on a ranged template fires projectiles (section 5, Stat templates). A melee unit with Range 2 strikes from 2 hexes: **long melee**, a spear, long arms or a great mace rather than a shot. Monsters and summons strike with blows at Range 1 and fire projectiles beyond.
- A melee blow lands 0.22 seconds *(placeholder)* after the attack starts, as the swing connects. It is wasted if by then the attacker has died, or the target has died, become untargetable or moved out of the attacker's Range. Ranged attacks fire a projectile and the damage lands when it arrives; a projectile whose target has died is wasted. A projectile still lands if its attacker has died.
- The attacker gains its mana as the attack starts, even if the blow or projectile is then wasted. Dodge and crit are rolled when it lands.
- Resolution order for a basic attack: dodge roll → crit roll → resists → damage → mana gain.

---

## 8. Economy

All numbers are *(placeholder)*.

### Gold

- **Base income:** 3 gold in each of rounds 1-1 to 1-3, 4 gold at 2-1, then 5 gold every PvP and PvE round. A Council pays the next round's income early.
- **Interest:** +1 gold for every 10 gold held, up to +5 at 50 gold.
- **Streaks** (win or loss):

  <!-- data:streak-gold -->

  | Streak | Bonus gold |
  |---|---|
  | 2–3 | +1 |
  | 4 | +2 |
  | 5 or more | +3 |

  <!-- /data:streak-gold -->

- **Winning a PvP round:** +1 gold.
- **Selling a unit:** refunds the full cost of every copy in it.

### Shop

- 5 units per shop. It refreshes for free each PvP and PvE round and can be locked to carry over to the next round.
- A reroll costs 2 gold.
- Buying a third copy merges it immediately, even if the bench is full.
- A unit gained with no room on the bench, from the Council of Elrond or a Gift, waits for room instead of being lost: it goes to the bench as soon as a bench slot frees up, or merges as soon as the player owns two copies. Units waiting for room don't fight and can't be moved or sold.
- **During fights**, as in TFT, players can still buy, reroll, buy XP, lock the shop, and use their bench and items: move and sell bench units, give items to them or take their items off with Smith's Tongs, and combine components. The board stays as it fought: board units can't be moved, sold, given items or have their items taken off until the fight ends. Copies on the bench still merge at once, but copies on the board wait: a purchase that would merge with a copy on the board stays on the bench until the fight ends, and the merge happens then. With a full bench, such a purchase isn't allowed. Gifts and the One Ring wait for planning. A player the fight knocks out can shop too, and is out once it ends.
- The gold a fight earns (win and streak gold, PvE loot and the Seven's gold), PvE loot items and Smith's Tongs, and the forge of Erebor's components (section 4) arrive when the fights end, so they can't be spent during the fight that earns them, and they count towards the next round's interest.
- **A 3★ leaves the shop**, as in TFT: while a player owns a unit at 3★, on the board or the bench, their shop no longer offers it, and nor do the units their Gifts give them. Its copies stay in the pool for everyone else, so for this player the other units of its cost come up more often. Copies already in the shop when the 3★ forms stay until the next roll and can still be bought. Selling the 3★, or losing it as the One Ring's bearer, brings the unit back from the next roll. A 3★ waiting for the fight to end to merge counts once it forms. A Council still offers it, since its options are shared. The 3★'s unit card, on the board or the bench, says so ([`game-spec.md`](game-spec.md) sections 6.2 and 12; [`viewer-spec.md`](viewer-spec.md) section 4, Unit cards).

### Levels

- Buy 4 XP for 4 gold, from level 3 on. From stage 2 on, gain 2 XP every PvP and PvE round; Council rounds give none.
- Start at level 1; reach level 2 at round 1-1 and level 3 at round 2-1 automatically.
- Level is the number of units allowed on the board. Maximum level is 9.

<!-- data:levels -->

| Level | XP to reach | 1-cost | 2-cost | 3-cost | 4-cost | 5-cost |
|---|---|---|---|---|---|---|
| 1–2 | — | 100% | | | | |
| 3 | — | 75% | 25% | | | |
| 4 | 6 | 55% | 30% | 15% | | |
| 5 | 10 | 45% | 33% | 20% | 2% | |
| 6 | 20 | 30% | 40% | 25% | 5% | |
| 7 | 36 | 19% | 35% | 35% | 10% | 1% |
| 8 | 48 | 18% | 25% | 32% | 22% | 3% |
| 9 | 76 | 10% | 20% | 25% | 35% | 10% |

<!-- /data:levels -->

The cost columns are the odds that a shop slot shows a unit of that cost.

### Unit pool

Copies of each unit in the shared pool:

<!-- data:pool -->

| Cost | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Copies | 22 | 20 | 17 | 10 | 9 |

<!-- /data:pool -->

A 3★ needs 9 copies, so a 3★ 5-cost takes every copy in the game.

The pool holds 702 copies. With 9 units per cost tier (TFT has about 13), a specific unit appears in the shop about 1.4 times as often as in TFT, from about twice before the roster grew, making 3★ units easier and contested units more common. Whether copies per unit should change is for balancing. Copies per cost don't change.

---

## 9. Round structure

### Stages

**Stage 1:**

- Before 1-1, each player is given a random 1-cost unit, a random item component and a Smith's Tongs (section 6).
- 1-1 to 1-3: PvE. The game opens straight on 1-1's planning, with the starting unit, a shop and the first income.

**Stage 2 onwards** (7 rounds per stage):

<!-- data:stages -->

| Round | Type |
|---|---|
| x-1 | PvP |
| x-2 | PvP |
| x-3 | PvP |
| x-4 | Council of Elrond |
| x-5 | PvP |
| x-6 | PvP |
| x-7 | PvE |

<!-- /data:stages -->

### Council of Elrond

- The first Council is at 2-4.
- Players pick in pairs, lowest HP first.
- Every Council unit carries an item component, except two from 2-4 on, which carry a Ring of Power, and Bilbo when he brings the One Ring.

### Gifts of Lothlórien

Gifts are augments: lasting bonuses each player picks for themselves. All numbers are *(placeholder)*.

- Offered at the start of planning in 2-1 (Silver), 3-2 (Gold) and 4-2 (Mithril). Each player gets their own offer of 3 Gifts of that tier.
- Choose 1 of 3. One reroll per offer replaces all three.
- An offer holds at most one crest. A player never gets a Gift they already have.
- If planning ends before a player picks, they get one of their three at random.
- Gifts last the rest of the game. Planning lasts longer in rounds with an offer.
- **Your units** means the units on your board when a fight starts, not summons, unless the Gift names them. **Front row** and **back row** are the rows they start in.
- A **crest** counts one more unit towards a trait, as long as at least one unit on your board has it.

<!-- data:gifts -->

**Silver (2-1)**

| Gift | Effect |
|---|---|
| Bilbo's Purse | Gain 12 gold |
| Second Breakfast | Your first reroll each round is free |
| Pocketses | Gain 2 random item components |
| The Road Goes Ever On | Gain 2 more XP every PvP and PvE round |
| Beorn's Honey | Your units gain +120 Health |
| Swift as the Wind | Your units gain +10% Attack Speed |
| Shield Wall | Your front-row units gain +20 Armor and Magic Resist |
| High Ground | Your back-row units gain +15% Attack Damage |
| Lore of the Wise | Your units gain +15 Ability Power |
| Gandalf's Fireworks | Your units start each fight with 15 more mana |

**Gold (3-2)**

| Gift | Effect |
|---|---|
| Smaug's Hoard | Gain 25 gold |
| Treasure of Erebor | Interest can reach 3 gold more |
| Elven-smiths | Gain a random combined item |
| Muster of Rohan | Gain two random 3-cost units |
| Hands of the King | Your units regenerate 1% of max Health every second |
| The Last Alliance | Your units and your summons deal 8% more damage |
| Light of Valinor | At combat start, your units gain a 200 shield for 8 seconds |
| Guard of the Citadel | Crest: Guardian |
| Quiver of Lórien | Crest: Archer |
| Horse-lords | Crest: Rider |
| Burglar's Contract | Crest: Burglar |
| Captain's Horn | Crest: Captain |
| Wizard's Hat | Crest: Sorcerer |
| The Red Book | Crest: Sage |

**Mithril (4-2)**

| Gift | Effect |
|---|---|
| The Arkenstone | Gain 40 gold |
| Celebrimbor's Forge | Gain 2 random combined items |
| Mirror of Galadriel | Your shop rolls with the odds of one level higher |
| The Fellowship | Your units and your summons deal 4% more damage for each different origin among your units |
| Horn of Helm Hammerhand | At combat start, all enemies are stunned for 1.5 seconds |
| March of the Ents | Your units gain +300 Health and +30 Armor and Magic Resist |
| Wisdom of the Istari | Your units gain +30 Ability Power and start each fight with 20 more mana |
| Return of the King | Gain a random 5-cost unit |
| Shire Folk | Crest: Hobbit |
| Elven Kinship | Crest: Elf |
| Sons of Durin | Crest: Dwarf |
| Men of the West | Crest: Gondor |
| Eorlingas | Crest: Rohan |
| Order of Wizards | Crest: Istari |
| Pits of Isengard | Crest: Isengard |
| The Black Gate | Crest: Mordor |
| Ringwraiths' Call | Crest: Nazgûl |

<!-- /data:gifts -->

The Red Book is Bilbo's book of lore. With Gondor at 2/3 and Istari at its one breakpoint, 2, their crests fill a top breakpoint a unit lower than other origins' do, which balance runs should watch.

### The One Ring

One per lobby. Its power grows the longer it is worn, but so do its drawbacks. All numbers are *(placeholder)*.

- **Arrival:** from the 3-4 Council of Elrond on, one option is Bilbo carrying the Ring instead of an item component. Lowest-HP players pick first as usual, and nobody is forced to take it: a pick made because time ran out never takes the Ring. If nobody takes it, it comes back at the next Council.
- **Bearer:** the holder gives the Ring to one of their units during planning and can move it to another. It doesn't use an item slot. If the Ring has no bearer when a fight starts, it equips itself on a random unit on the board.
- **Base power:** the bearer is invisible (cannot be targeted) for the first 3 seconds of each fight.
- **The Nazgûl's prey:** against a board with the Nazgûl trait active, the bearer is the Nazgûl's first prey (section 4, Hunters of the Ring): they go for it, see through its invisibility, and deal it double the trait's damage. Against other boards it is as above.
- **Corruption** rises by 1 at the start of each PvP and PvE round the Ring has a bearer; Council rounds don't count. Hobbit bearers gain it only every other round. Each point gives the bearer +10% damage, and the drawbacks stack:

  <!-- data:corruption -->

  | Corruption | Tier | Damage | Drawback added |
  |---|---|---|---|
  | 1–3 | Boon | +10% to +30% | None |
  | 4–6 | Burden | +40% to +60% | Stretched thin: −5% max Health per point above 3 |
  | 7–8 | Grip | +70% to +80% | "Mine!": allies' heals and shields don't reach the bearer |
  | 9 | Betrayal | +90% | Attacks its nearest ally, and can't cast, for the first 3 seconds of each fight |
  | 10 | Consumed | — | The bearer is lost; the Ring returns to the next Council |

  <!-- /data:corruption -->

- **Sam:** if Sam is next to the bearer when a fight starts, its drawbacks act as if Corruption were 2 lower. The damage bonus doesn't change.
- **Corruption belongs to the Ring,** not the unit. Moving the Ring or selling the bearer doesn't reset it; selling the bearer leaves the Ring with the player, unworn.
- **The Eye:** in a fight against the holder's board, ghost fights included, the other side gets the Eye's Nazgûl. It is a summon that appears next to the bearer, sees through the invisibility and attacks the bearer first. It has 500 Health and 40 Attack Damage, plus 100 and 10 per point of Corruption.
- **Exits:**
  - *Destroyed:* once Hobbits have carried it through 3 fights, a Hobbit bearer can throw it into Mount Doom during planning. The holder gains 30 gold and a random combined item, and the Ring is gone for the rest of the game, taking the Three and the Nine with it (see Rings of Power).
  - *Stolen:* if an opponent's Gollum survives a fight against the holder, he takes the Ring, Corruption kept. Ghost fights don't count, since the ghost's owner isn't there.
  - *Consumed:* at 10 Corruption the bearer is lost (its items go back to the player), and the Ring returns to the next Council with no Corruption.
  - If the holder is eliminated, the Ring returns to the next Council with its Corruption.
- **Grace at Grip:** Arwen's Grace on the bearer at Grip saves it without healing it, unless the bearer gave itself the Grace (section 7, Healing; section 12, item 6).

### Rings of Power

An item family with the One Ring at the top. All numbers are *(placeholder)*.

- **Arrival:** from the 2-4 Council of Elrond on, two options at each Council carry a Ring of Power instead of an item component. Each is drawn at random from the rings left, so a ring with more copies left comes up more often.
- **Copies:** each of the Three once, 7 Rings of the Seven and 9 Rings of the Nine. A ring nobody picks at a Council, or that an eliminated player had, can come up again.
- **Wearing:** a Ring of Power is an item. The player gives it to a unit, where it takes one of the 3 item slots and stays like any other item, until the unit is sold or Smith's Tongs take it off (section 6). It never combines. A unit can wear only one Ring of Power; the One Ring doesn't count, as it takes no item slot.
- **Kin:** the Three are 50% stronger on an Elf or an Istari, and the Seven give double on a Dwarf.

<!-- data:rings-of-power -->

| Ring | Family | Effect |
|---|---|---|
| Narya, the Ring of Fire | The Three | The bearer and allies within 2 hexes gain +20% Attack Speed (+30% on an Elf or Istari) |
| Nenya, the Ring of Adamant | The Three | At combat start and every 6 seconds, the bearer and allies within 2 hexes gain a 120 shield for 6 seconds (180 on an Elf or Istari) |
| Vilya, the Ring of Air | The Three | Every 2 seconds, the ally with the lowest Health % heals 80 (120 on an Elf or Istari) |
| Ring of the Seven | The Seven | After each PvP or PvE round, gain 1 gold if the bearer is on your board (2 on a Dwarf) |
| Ring of the Nine | The Nine | The bearer is a Nazgûl as well as its own origin: it counts towards the Nazgûl trait and gets everything Nazgûl get, from the trait's hunt (it hunts the prey with the Nazgûl) to Sauron's bonus, Éowyn's double damage and Merry's Barrow-blade. While a player holds the One Ring, the bearer also deals 5% more damage per point of the One Ring's Corruption |

<!-- /data:rings-of-power -->

- **The One and the rest:** when the One Ring is destroyed in Mount Doom, the Three fade and the Nine are undone. Every one of them leaves the game, from units and players alike, and no Council offers them again. The Seven are untouched. Destroying the Ring is a blow to everyone who wears the Three or the Nine, the destroyer included.

### PvE rounds

<!-- data:pve-rounds -->

| Round | Enemies |
|---|---|
| 1-1 | Moria goblins |
| 1-2, 1-3 | Moria goblins and goblin archers (goblins with bows) |
| 2-7 | Wargs |
| 3-7 | Cave Troll, with Moria goblins and goblin archers |
| 4-7 | Watcher in the Water, with Wargs |
| 5-7 | Mûmak, with goblin archers |
| 6-7 onwards | The Balrog, stronger each time, with Moria goblins |

<!-- /data:pve-rounds -->

Every PvE round drops item components. All but 1-1, 1-2 and 3-7 drop gold too, and 4-7 a Smith's Tongs (section 6). How many of each, and how many enemies, are placeholders ([`game-spec.md`](game-spec.md) section 9.7).

### Player HP and damage

- Every player starts with 100 HP. At 0 HP a player is eliminated; the last player standing wins.
- Damage for losing a fight = stage damage + the winner's surviving units.

  <!-- data:stage-damage -->

  | Stage | 1 | 2 | 3 | 4 | 5 | 6 | 7+ |
  |---|---|---|---|---|---|---|---|
  | Stage damage | 0 | 2 | 5 | 8 | 10 | 12 | 17 |

  <!-- /data:stage-damage -->

  Each surviving enemy unit adds 1 damage at 1★, 2 at 2★ and 3 at 3★. This holds for PvE fights too: each surviving monster counts as a 1★ unit, so a lost PvE round costs HP even in stage 1.
- On a timeout, both players take damage as if they had lost.

### Matchmaking

- A player doesn't face anyone from their last 3 fights if another opponent is available.
- With an odd number of players alive, one player fights a ghost copy of another player's board. The ghost's owner takes no damage from that fight.

### Timers

- Planning phase: 30 seconds.
- Fight: 30 seconds plus 15 seconds of overtime. The shop stays open while it plays.
- Target game length: about 30 minutes; most games end around stage 6.

### The first game

How a new player learns: a game against 7 bots that teaches as it goes. The familiar core loop (section 1) helps those who know TFT, but this game has much that TFT hasn't, and nobody should need the Compendium before their first game. Numbers are *(placeholder)*.

- **Offered:** pressing Play asks "First game?" until the person has finished a game or chosen a normal game there, so someone who knows TFT is asked once. The menu's Learn to play starts one at any time.
- **No timers:** planning, the person's Council picks and their Gift offers wait for them, and Ready moves the game on, so a new player has time to decide (Decisions over dexterity).
- **Gentler bots:** the bots play by gentler numbers, levelling later and rolling less, so a new player usually finishes in the top 4. Only the bots' numbers change, never the rules, so what the person learns holds in every game, and bots and people stay interchangeable.
- **The mentor:** Gandalf, who guides the Company but leaves its choices to it, gives the **lessons**: short lines in his voice, each pointing at what it is about. A lesson comes the first time its moment does, such as the first pair of copies or the first Council, not at a fixed round, so it fits any game the shop deals.
- **What is taught:** the first planning teaches only what the first fight needs, each step done before the next: the goal, buying, placing, then Ready. The rest of stage 1 teaches losing HP, who stands in front, items, merging and traits. Later systems are taught as they first appear: Gifts, levels and interest, selling, the Council, Captains' files and the One Ring. From stage 3, as defeats start to cost, three lessons say what wins late: items on one carry, rerolling for a third copy, and spending to keep up. The other trait rules, Rings of Power, Smith's Tongs, streaks and the rest are left to their tooltips and the Compendium, which a lesson can open at its entry.
- **Never stuck:** with no timer, a newcomer who forgets Ready could think the game stopped, so one who does nothing for a while is shown the next step: a unit to place or buy, a pick, or Ready, until they press Ready unprompted a few times. One who fights with board room and gold to fill it is shown at once.
- **The one exception:** helper text never says how to use the page ([`game-spec.md`](game-spec.md) section 12.4), except a lesson, and only in a first game.

The exact behaviour is in [`game-spec.md`](game-spec.md) sections 11 and 12.19 and [`server-spec.md`](server-spec.md) section 5.5.

---

## 10. Technical architecture

### Monorepo (TypeScript)

| Package | Responsibility |
|---|---|
| `sim` | Pure, deterministic game and combat logic. No rendering or networking. |
| `server` | Node; lobbies and authoritative game state over plain WebSockets. |
| `client` | Vite + Three.js renderer; HTML/CSS overlay for shop, bench and gold. |

### Deterministic combat

- The server runs each fight authoritatively and sends only the two boards plus a random seed.
- The client replays the same simulation to animate the fight, so no per-frame network sync is needed.
- Requirements: fixed tick rate, seeded random number generator, stable iteration order.

### Rendering

- Angled camera similar to TFT.
- Hexes drawn as instanced meshes.
- Units drawn as low-poly models, one for each star level (section 7, Stats), rigged and animated from the fight's events ([`viewer-spec.md`](viewer-spec.md) sections 4 and 5); monsters and summons drawn as rigged models of their own, always at 1★, with placeholder pawns only while a model is loading or missing.

### Bots

Built from day one to:

- fill empty lobby seats,
- make the game playable alone,
- run thousands of headless games to test balance.

---

## 11. Build order

1. `sim`: hex grid, movement, targeting, attacks, mana and abilities, with headless tests (spec: [`sim-spec.md`](sim-spec.md))
2. Three.js viewer that replays a fight from two boards plus a seed (spec: [`viewer-spec.md`](viewer-spec.md))
3. Shop, bench and economy, playable alone against 7 bots (spec: [`game-spec.md`](game-spec.md))
4. Server lobbies, with bots filling empty seats (spec: [`server-spec.md`](server-spec.md))
5. Content: traits, items, and later the parked features

---

## 12. Still to define

1. **PvE enemies:** stats and loot tables (placeholders in [`game-spec.md`](game-spec.md) section 9)
2. **Unit models:** whether Riders stay mounted, as their models are, at a larger triangle budget ([`viewer-spec.md`](viewer-spec.md) section 4)
3. **Leap speed:** *chosen on 6 November 2026: one speed for all, for now, to look at again once balance runs and the viewer show how long leaps feel.* Leaps move at the charge speed of 6 hexes a second (section 7, Movement), so a Burglar leaping to the far back row at combat start, or Grishnákh or the Witch-king dashing across the board, is in the air for up to about 1.2 s and can't act until it lands. The options were:
   - *one speed for all* (as now): simplest, and a leap is easy to follow, but Burglars and long leaps start their work later than before;
   - *leaps at 12 hexes a second*, the projectile speed, and charges at 6: leaps stay quick, for one more number;
   - *a fixed leap time*, such as 0.5 s whatever the distance, like a lob: every leap reads the same, but a short hop is as slow as a long one.

   If long leaps feel sluggish, the fixed leap time is the one to try next: every leap then reads the same, which Readable at a glance (section 1) favours over a second speed to learn. For balance it matters little: in 1,200 bot games, leaps and charges at 8 hexes a second moved Burglars' and Riders' top-4 rates by about a point, within noise.

4. **Chained interrupts:** *chosen on 29 November 2026: left as they are, to look at again if players notice. The experience pillars (section 1) settle which fix it gets when it is made: No strategy without an answer rules out a stunner keeping one unit from ever casting, so the fix is the first option below, a unit just interrupted can't be interrupted in its next wind-up, which ends every chain without weakening Bilbo in the fights where he chains nothing.* A unit whose cast is interrupted recasts as its stun ends (section 7, Mana and abilities), so a stunner whose own cast comes round just after its stun ends can land each stun in the same unit's next wind-up and keep it from ever casting. Bilbo, with a 2 s stun and a cast every 2.3 s or so, is the one who does it: in 4,000 bot games, about 20 of 474,000 fights. Before interrupts he could already keep one unit stunned most of the fight. If it needs a fix:
   - *a unit just interrupted can't be interrupted in its next wind-up*: ends every chain, for one more rule;
   - *a shorter stun for Bilbo*, such as 1.5 s: rarer, but weaker in every fight.

5. **Gríma's two building blocks:** *chosen on 6 December 2026, by the user: keep him as planned, counting the selector as part of the drain, so he is within the complexity budget.* Roster slice B gave Gríma Wormtongue (section 5) two pieces the sim didn't have: a selector for the enemy with the most mana (`highestManaEnemy`) and an effect that drains mana (`drainMana`). The complexity budget allows a unit one new mechanic (`content-checklist.md` section 2); the selector counts as part of the drain because it does nothing without it, and a drain aimed at the fullest bar is one idea on the card. No strategy without an answer (section 1) is what he is for, against units that live on their cast. The options were:
   - *keep him as planned, and count the selector as part of the drain* (chosen);
   - *aim the drain at his current target*: one new mechanic only, but the drain then mostly hits the frontline, which casts late anyway, and his answer to casters is gone;
   - *drop the drain and give him a plain damage-and-slow*: within budget with nothing new, but Wormtongue then plays like any other 1-cost caster.

6. **Grace on the One Ring's bearer at Grip** (roster slice C): *chosen on 7 December 2026, by the user: Grace saves the bearer, and its heal does nothing.* At Grip, "Mine!" keeps allies' heals and shields from the bearer (section 9, The One Ring). Grace, from Arwen's Evenstar (section 5), is neither: it leaves a unit at 1 Health and then heals it. The options were:
   - *Grace saves the bearer and its heal does nothing* (chosen): each rule reads as written, Grip blocking heals and Grace not being one, so nothing new is needed; and Arwen's grace keeping the Ring-bearer alive is true to her gift to Frodo. A Grip bearer is still left at 1 Health, so Grip still bites;
   - *Grace doesn't take hold on the bearer at all*, as shields don't: Grip refuses every kind of help, but Grip's text gains Grace, and an Evenstar cast on the bearer, who is often the ally with the lowest Health %, is wasted;
   - *Grace saves and heals the bearer*: the strongest for the bearer, but it makes Grace the one help Grip lets through, a rule to explain.

   No strategy without an answer (section 1) is kept either way: Grip is the Ring's drawback, not an answer to a strategy. Readable at a glance (section 1) favours the first, which needs no rule beyond those on screen.
7. **Arwen's Evenstar: whom it picks, and a second Grace** (roster slice C): *chosen on 7 December 2026, by the user.* Evenstar picks the unit within 2 hexes of Arwen with the lowest Health %, herself included, so with everyone at full Health she graces herself, and she may grace a unit that has Grace already; a new Grace replaces the old one, with its own heal and time, whatever their sizes. The options were:
   - *whom it picks:* the lowest Health % within 2 hexes, herself included (chosen), one selector the sim has and easy to read; or preferring units without Grace, so her casts spread out, at the cost of one more rule to read and test;
   - *a second Grace:* the new one replaces the old (chosen), the simplest; or the stronger one stays, so a 1★ Arwen can't overwrite a 3★'s Grace.
8. **Shelob's poison and Wounded: one new mechanic or two** (roster slice D): *chosen on 7 December 2026, by the user: counted as one, the poison bringing Wounded with it, as Gríma's selector is counted as part of his drain (item 5).* Shelob's Sting of Shelob (section 5) needed two pieces the sim didn't have: the poison, damage once a second through the fight's queue, and the Wounded status, which cuts healing received. The complexity budget allows a unit one new mechanic (`content-checklist.md` section 2). Nothing but the poison gives Wounded, and her card names it as what the poison does, in one sentence. The options were:
   - *count them as one* (chosen): Shelob, and the one answer it gives to the heals it spreads from one unit to four (No strategy without an answer, section 1), in a card line of 120 characters;
   - *a plain poison, without Wounded*: within the budget, but nothing in the game then cuts healing, and the heals have no answer but burst;
   - *Wounded on her sting, without the poison*: a stun, a blow of true damage and Wounded for 4 seconds; within the budget and less engine work, with no damage over time, but the venom is what Shelob is, and the blow would repeat Glóin's.
9. **Wounded with overtime's cut** (roster slice D): *chosen on 7 December 2026, by the user: they multiply.* Overtime already cuts the healing units receive, by 10% for each full second up to 70% (section 7, Board and timing), and Wounded cuts it by its percent (section 7, Healing). The options were:
   - *they multiply* (chosen): overtime cuts the heal, then Wounded cuts what is left, so 50% Wounded late in overtime leaves 15% of a heal. Each cut reads on its own, as its tooltip says it ("50% less healing"), and together they never make healing nothing;
   - *they add, up to 100%*, as damage reductions add: from 5 seconds into overtime a Wounded unit heals nothing at all, a cliff no player can answer;
   - *only the larger applies*, as only the strongest slow does: the simplest sum, but from 5 seconds into overtime Wounded does nothing, the dead-text fault Large once had.

   Every outcome can be explained from what's on screen (section 1) favours multiplying: a player who reads "50% less healing" sees half of what the heal would otherwise have been, whatever else cut it.
10. **Lessons a first game didn't reach** (section 9, The first game), such as the One Ring's in a game that ends before 3-4: *chosen on 17 December 2026, by the user: left to the Compendium.* Showing them in later games was the other option; this keeps the exception to the tooltip rule to the first game.

All numbers marked *(placeholder)* will be tuned during balancing.

---

## 13. Parked for later

These are deliberately left out of the base game and will be revisited once it is well defined.

### Traits that carry something across rounds

The breeding pits (Isengard) and the forge of Erebor (Dwarf) are the first traits whose progress a player keeps from round to round (section 4); more such traits, once the roster has been played and tuned.

### Phone and tablet apps

The game on Android and iPhone, as apps of their own rather than the browser's play page, with a layout and touch controls made for them. The play page once had a compact layout and touch controls for phones in landscape; they were taken out so the browser game could stay a desktop one until the apps are built.

### Bonds

Small bonuses for named pairs on top of traits: Frodo + Sam, Merry + Pippin, Legolas + Gimli, Boromir + Faramir, Théoden + Éowyn. Legolas + Gimli could start as rivals (kill-count contest) and become friends after a few fights together.

---

## 14. Notes

- **IP:** fine as a free fan project. Selling it would require a licence from Middle-earth Enterprises. Keep mechanics independent of names so they could be swapped out if needed.
