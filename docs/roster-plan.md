# Roster Plan

A blueprint for growing the roster from 36 units and 16 traits to 45 units and 18 traits, and for fixing what a design review found in the units and traits we have. It is a plan, not the rules: `design.md` keeps describing what is built, and each slice below moves its part of this plan into `design.md` and the specs as it lands. Terms are used as `glossary.md` defines them; the new ones are listed under Knock-on changes, to go into the glossary with the slice that brings them.

All numbers here are *(placeholder)*, written as `design.md` writes them: ability values as multiples of D, S and H, percents as whole numbers and durations in seconds. None of them is tuned; that is the balance analyst's work once a slice is built.

## Status

- [x] The traits are rethought one by one with the user (Traits still to rethink): Hobbit (stout hearts), Rider (the flank charge), Sage (feeding the carry), Nazgûl (Hunters of the Ring), Captain (its file), Isengard (the breeding pits), Istari (growing power), Dwarf (the forge of Erebor) and Rohan (the tide of battle).
- [x] The user answers the open questions at the end: all settled, the last eight by taking the recommendations.
- [x] Slice A1: the existing 36 units' rules and stats, with no new models: templates and ranges, long melee, cost moves, the trait rewrites that need no new units and no new ability effects, and the changed abilities built from effects the sim has. Built in the docs, the sim, the server and the client, with the bots' placement and item roles by template and Range, their Captains in the files they should lead, guarding the unit that would be prey and valuing Dwarf for the forge, and play-tested in a browser; its numbers are untuned, for a balance pass.
- [x] Slice A2: the new ability effects (displacement, taunt, execute, silence) and the abilities and rules that use them. Built in the docs, the sim and the client: the client's ability text, displacement and throws in playback, the taunted and silenced marks, the execute and the log's lines, and play-tested in a browser; its numbers are untuned, for a balance pass.
- [ ] Slice B: the evil side: Isengard and Mordor, the Sage class, and Gríma, Shagrat, the Mouth of Sauron and the Olog-hai.
- [ ] Slice C: the cost gaps: Glóin, Alatar, Bandobras Took and Arwen.
- [ ] Slice D: Shelob.
- [ ] Later, once the roster has settled: more traits that carry something across rounds (Isengard's pits and the Dwarves' forge are the first two), and Bonds (`design.md` section 13).

---

## Goals

Each problem the review found, and how the plan answers it.

1. **Top breakpoints need every member.** Every non-unique trait has at least one member more than its top breakpoint, except Nazgûl, which the Ring of the Nine and its crest are there to fill (Target traits). Two players can share a trait without both losing it.
2. **Cost gaps.** Hobbit and Burglar reach 4-cost through Frodo and Burglar 5-cost through Shelob; Sorcerer gains a 1-cost (Gríma) and a 3-cost (Alatar) and has 3 of 8 members at 5-cost instead of 3 of 6; Elf and Dwarf gain 1-costs (Haldir moves down, Glóin is new); Archer gains a 3-cost (Faramir and Uglúk) and a 5-cost (Legolas); Gríma's magic damage and Glóin's true damage end the all-physical 1-cost tier.
3. **Hobbit and Burglar fight each other.** The Hobbit trait is rewritten as **stout hearts**: each Hobbit shrugs off the first control effects an enemy puts on it. It asks nothing of where a Hobbit stands, so a Burglar Hobbit that leaps into the backline keeps it, and it suits every role a Hobbit plays: Sam holds the front unshaken, and Bilbo's or Frodo's first cast is hard to stop. (Chosen by the user over *underestimated* and *courage*; an earlier draft's *overlooked* ended at a Hobbit's first blow, and not being targeted is wrong for a Hobbit tank.)
4. **One body per class.** Each unit has its own template, two templates are added (Bruiser and Support), and units have Range 1, 2, 3 or 4. Units on a melee template with Range 2 strike with blows (long melee), and Range 3 is for Pippin's stones, Radagast, Uglúk and the Supports.
5. **Repeated verbs.** Self and ally shields go from 8 to 1 (Galadriel's), stuns from 8 to 4 (Beregond, Bilbo, Gandalf, Shelob), and the abilities gain knockback, pull, swap, throw, taunt, execute, mana drain, silence, cheat death (Grace), anti-heal (Wounded), poison, true damage, a damage-dealt debuff (Despair) and scaling within a fight. Heals go from 1 unit to 4.
6. **Large is dead text in PvP.** The Dwarf trait no longer reads Large at all: Dwarves keep their Armor and gain the forge of Erebor, which makes item components across a game. Large gains a rule of its own: Large units can't be displaced. Two new units (the Olog-hai and Shelob) are Large.
7. **A thin evil side.** 16 of 45 units serve the Shadow (Isengard 5, Mordor 7, Nazgûl 3, Sauron), from 11 of 36 (the Orcs, the Nazgûl, Sauron and Saruman); with Gollum, 17 (38%) from 12 (33%).
8. **Traits only act in the fight.** Isengard's breeding pits and the Dwarves' forge carry progress from round to round, the first traits to build across a game, one in stats and one in items; more such traits, and Bonds, come after the roster settles (Status, Later).
9. **Too much moves at combat start; Captains lift the wrong units.** Burglars keep their leap at combat start, and Riders now charge 2 seconds into the fight, at the farthest enemy within 3 hexes, so the openings come in two beats and reach two depths: the Burglars the back line, the Riders the second. Captains lift the allies in their file, the band of hexes straight in front of and behind them: a front-line Captain lifts the carries behind it, a back-row Captain the frontliners ahead of it. Ability dashes (Grishnákh, the Witch-king) already come with their first casts, after both. Elven Rope and the Horn of Helm Hammerhand are stuns, not movement, and stay at combat start.
10. **Low trait density.** 102 trait memberships over 45 units, 2.27 a unit, from 2.06, with 12 units of three traits (from 2), through the new Sage class and more two-class units.

---

## Target traits

18 traits: 11 origins (2 unique) and 7 classes. Changes from `design.md` section 4 are marked: **unchanged**, **changed** (saying what) or **new**.

### Origins

| Origin | Units | Breakpoints | Effect | |
|---|---|---|---|---|
| Hobbit | 7 | 2/4/6 | Hobbits gain +100 / +250 / +450 Health and have **stout hearts**: each Hobbit shrugs off the first 1 / 2 / 3 control effects an enemy puts on it in a fight. A **control effect** is a stun, a silence, a taunt or a displacement (knockback, pull or throw). A shrugged effect doesn't take hold, so a stun shrugged in a wind-up interrupts nothing; the rest of the ability, its damage, slows and the like, still lands | **Changed:** stout hearts replace the targeting rule; less Health; a 7th member |
| Elf | 5 | 2/4 | Elves gain +20% / +45% Attack Speed, plus 20% Dodge at 4 | Unchanged effect; members change |
| Dwarf | 4 | 2/3 | Dwarves gain +30 / +60 Armor. **The forge of Erebor:** each round your fight starts with Dwarves active, the forge gains 1 / 2 heat, which you keep for the rest of the game; every 4 heat, it makes you a random item component | **Changed:** the forge replaces the damage against Large; a 4th member |
| Gondor | 4 | 2/3 | All front-row allies gain +20 / +40 Armor and Magic Resist | **Changed:** breakpoints 2/4 become 2/3 |
| Rohan | 5 | 2/4 | **The tide of battle:** each time a unit falls, an ally or an enemy, Rohan units gain +5% / +12% Attack Speed for the rest of the fight (stacks). Summons falling don't count | **Changed:** any unit's fall, not only a Rohan unit's, so it acts in fights Rohan is winning too |
| Istari | 3 | 2 | **Growing power:** each time an Istari's ability goes off, every Istari gains +12 Ability Power for the rest of the fight | **Changed:** growing power replaces the mana; Saruman leaves for Isengard and Alatar joins; one breakpoint, 2 |
| Isengard | 5 | 2/4 | **The breeding pits:** each round your fight starts with Isengard active, the pits gain 1 / 2 stacks, which you keep for the rest of the game. While the trait is active, Isengard units deal +1% damage and have +15 Health for each stack | **New** |
| Mordor | 7 | 2/4/6 | 1 / 2 / 4 Orc grunts spawn at combat start; grunts get stronger each stage | **Changed:** the Orc origin renamed; three Orcs leave for Isengard (Lurtz, Uglúk, Sharku), four new units join |
| Nazgûl | 3 | 2/3 | **Hunters of the Ring:** at combat start the Nazgûl mark their **prey**: the enemy bearing the One Ring, or else the enemy holding the most items. Nazgûl go for the prey and deal it +20% / +40% damage, +40% / +80% if it bears the One Ring, and they see through the Ring's invisibility | **Changed:** the hunt replaces the Nazgûl slow (no spare; see below) |
| Ent (unique) | 1 | 1 | Treebeard is Large and regenerates 2% max Health per second | Unchanged |
| Dark Lord (unique) | 1 | 1 | Sauron is Large; your Mordor and Nazgûl units, Orc grunts included, deal +15% damage | **Changed:** Mordor for Orc; Isengard is left out |

**Isengard, Mordor, the grunts and the Dark Lord.**

- **Orc grunts belong to Mordor.** The trait's grunts and Gothmog's are Mordor's rank and file (Gothmog's at the Pelennor). The summon keeps its name and stats and takes the Mordor origin. Isengard gets no grunts: its effect is its own.
- **Isengard is not the Dark Lord's.** Saruman sought the Ring for himself and his Uruk-hai served the White Hand, not the Eye, so Sauron's bonus reaches Mordor and the Nazgûl but not Isengard. It also keeps Sauron from being the one 5-cost every evil board wants: an Isengard board and a Mordor board play differently and pay for different things.
- **The breeding pits** (chosen by the user). Saruman breeds his army round by round, so Isengard is the first trait that builds across a game: start it early and keep feeding it, or come to it late and weak. An earlier draft gave Isengard a damage amp and a **Wound** (less healing received), but the Wound did nothing against a board without healing, the fault Large had, and the amp was generic. Less healing stays on Shelob's poison, as the Wounded status; making items, the other candidate for a trait that builds across rounds, is kept for the Dwarves (Traits still to rethink).
  - **Stacks** belong to the player, not to units. At the start of each round's fight, the player's own and not a ghost of their board, the pits gain 1 stack with 2 Isengard counted (crests included) or 2 stacks with 4, before the fight, so the first fight with Isengard already has its stack. PvE fights count.
  - **They are never lost,** but act only while the trait is active, so selling into another comp pauses the pits rather than emptying them. A ghost of the player's board fights with the player's stacks.
  - **Shown:** the trait tracker shows the stacks on the Isengard trait, the player's and, on another player's board, theirs, so others can watch an army grow.
  - The numbers (1 / 2 stacks a round, +1% damage and +15 Health a stack, no cap) are placeholders; a cap is the balance analyst's call.

**Hunters of the Ring** (chosen by the user, over *dread*, which would have cut the mana of enemies near a Nazgûl and been no fun to play against). The Nazgûl slow, 30% at 3, cancelled the slows in Khamûl's and the Witch-king's own abilities, since only the strongest slow counts; the hunt cancels nothing, and slows fall from six sources to five (Sharku, Radagast, Dáin, Khamûl and the Witch-king). It is the Nine seeking the Ring, and it answers the biggest choice a player makes, which unit carries the items, with a threat they can read before the fight and play around: spread the items, give a decoy the most, or guard the carry with a taunt or a Hobbit's stout heart.

- **The prey:** at combat start, the enemy bearing the One Ring; else the enemy holding the most items, counted as for Sage (Sage, below); ties go to the higher cost, then the higher star level, then the higher max Health, then action order. Monsters have no cost and hold no items, so in PvE the prey is the monster with the most max Health, then the first in action order. When the prey dies, the next enemy by the same rule becomes the prey. Summons are never prey.
- **Going for it:** whenever a Nazgûl chooses a target, it chooses the prey if it can be targeted and reached (`sim-spec.md` section 8, Unreachable targets), ahead of the Burglar rule, so the Ringwraith's opening leap goes to the prey; a Nazgûl Rider's flank charge goes to the prey if it is within 3 hexes with a free hex next to it. The Witch-king's Morgul mace still dashes to the enemy with the most health, so the three don't all fall on one unit at once.
- **The damage amp** counts all damage a Nazgûl deals to the prey, its abilities' included. Bearers of the Nine are Nazgûl, so they hunt too.
- **Seeing through:** Nazgûl can target the One Ring's bearer while it is invisible, and their blows and abilities reach it, as the Eye's Nazgûl's do (`sim-spec.md` section 12.6).
- **Shown** on both screens: the prey wears a mark for the whole fight, and the trait's tooltip, read on an opponent's board in planning, names the unit it would hunt.

**Nazgûl has no spare.** The Nine are the only named Nazgûl we can field as units (the Witch-king and Khamûl, and the Ringwraith for the rest), and a fourth would be a second generic wraith. The trait is the one built to be filled from outside: the Ring of the Nine makes its bearer a Nazgûl, with 9 copies in the supply, and the Ringwraiths' Call crest adds one more. A player on Nazgûl reaches 3 with two of the units and a ring or the crest, so two players can share it. If that proves too thin, a fourth Nazgûl (a fell beast's rider) is the later fix (Open questions, 9).

**The tide of battle** (chosen by the user). Rohan's bonus came only as Rohan units fell, and then for the few left, so in a fight it was winning it did nothing. Now every fall on either side lifts the Rohirrim, so the bloodier the fight the faster they ride, winning or losing: Théoden's "Death!". Summons don't count, so Orc grunts can't be fed to it. A muster as the flank charge lands repeated Gamling's horn, and a dawn at a set time came when many fights were already decided.

**Istari has one breakpoint.** With three members its top breakpoint is 2, so it has a spare as the user asked.

**Growing power** (chosen by the user). The wizards' power rises as the fight goes on: each Istari cast lifts every Istari, so two of them feed each other's spells. It replaces the mana each second, which repeated Sage's mana and left the trait little to build towards. It is unlike Sorcerer's flat Ability Power and Sage's mana for the carry; Counsel of the Wise (Ability Power for each origin on the board) repeated the Fellowship Gift, and rising again after falling repeated Arwen's Grace.

- **The rule:** when an Istari's ability goes off at its release, every living Istari on its team gains the trait's Ability Power as a buff for the rest of the fight, stacking without a cap *(placeholder)*. An interrupted cast gives nothing. No ring makes a unit an Istari, as the Nine make it a Nazgûl, so nothing else joins in.
- Each gain emits a `status` event with `expiresTick` null, as the Archer's stacks do, so the client shows the stacks on each Istari.

**The forge of Erebor** (chosen by the user). The Dwarves become the trait that makes items, as Isengard's pits make an army: the smiths of Erebor and the Rings of the Seven. It replaces the damage against enemies with more max Health than the Dwarf (an earlier draft) or against Large (today), which shrank as Dwarves gained stars or did nothing in PvP. The Armor stays, for the Dwarves' place in the front line.

- **Heat** belongs to the player. At the start of each round's fight, the player's own and not a ghost of their board, the forge gains 1 heat with 2 Dwarves counted (crests included) or 2 with 3. PvE fights count. Heat is never lost; with the trait inactive, the forge waits.
- **Every 4 heat** the forge spends them and makes a random item component, drawn from the game's generator as PvE loot is, and paid with the round's held items when the fight phase ends (`game-spec.md` section 9.4, step 5). The draw is made where the round's results are worked out (`game-spec.md` section 9.9, step 3), after each player's loot, in seat order, and only for players above 0 HP, as loot is, so no fight's seed moves. That draw is new in the game's stream, so games with Dwarves play out differently from then on, as the change means to.
- **Shown:** the trait tracker shows the heat on the Dwarf trait, the player's and another player's, as it shows Isengard's stacks.
- The numbers (1 / 2 heat a round, 4 heat a component) are placeholders.

### Classes

| Class | Units | Breakpoints | Effect | |
|---|---|---|---|---|
| Guardian | 10 | 2/4/6 | Guardians start combat with a 200 / 400 / 700 shield for 8 seconds | Unchanged effect; members change |
| Archer | 7 | 2/4/6 | Archers gain +3% / +6% / +10% Attack Speed per attack, up to 15 stacks | Unchanged effect; a 7th member |
| Rider | 8 | 2/4/6 | 2 seconds into the fight, each Rider charges the farthest enemy within 3 hexes of it, dealing 100 / 220 / 400 bonus physical damage on arrival, and makes it its target | **Changed:** the **flank charge**, at 2 seconds and at the second line, not at combat start and at the nearest enemy |
| Burglar | 7 | 2/4/6 | Burglars leap to the enemy backline at combat start, target the farthest enemy, and gain +20% / +45% / +75% Crit Damage | Unchanged effect; a 7th member |
| Captain | 10 | 2/4/6 | Allies in a Captain's **file** deal +10% / +20% / +35% damage | **Changed:** the file, in front of and behind the Captain, replaces adjacency |
| Sorcerer | 8 | 2/4/6 | Sorcerers gain +20 / +45 / +80 Ability Power | Unchanged effect; members change |
| Sage | 7 | 2/4/6 | When a Sage's ability goes off, the non-Sage ally holding the most items gains 10 / 20 / 35 mana, wherever it stands | **New** |

**The flank charge** (chosen by the user). At 2 seconds every Rider charges at once, one beat after the Burglars' leap, so a player sees the leaps, then the charge, and can place against both. Today's charge goes to the nearest enemy, where the Rider was walking anyway, and at 2 seconds a Rider is mostly beside it already, so the class would come down to bonus damage once a fight; the flank charge goes past the front to the second line, so it moves, and it threatens the units a player stands behind their front.

- **The rule:** from 2 seconds on, at its first act when not stunned or busy, each Rider picks the farthest enemy within 3 hexes of it that has a free hex next to it, with the tie-break of `sim-spec.md` section 5, and charges to that hex as a Rider charges today (`sim-spec.md` section 12.3); the bonus damage lands on arrival, and that enemy becomes its target. With no such enemy, it charges its current target instead; one already next to the enemy it picks deals the damage at once.
- It is still not an ability, so nothing interrupts it, and the Rider moves itself, so it isn't a displacement and no stout heart is spent.
- **Why not on the first cast:** a first-cast charge would come at a different moment for each Rider, set by its mana and by Gifts and items (Gandalf's Fireworks, the Palantír), mostly 6 or more attacks in; and three Riders' abilities are charges or dashes already (Khamûl, Théoden, the Witch-king), so it would double their movement.
- **Arwen,** who saves allies rather than striking, rides into the second line with the rest, so her Evenstar reaches the allies within 2 hexes of her: she saves the frontliners she rides with.

**The Captain's file** (chosen by the user). A Captain lifts the allies in its file, the band of hexes running straight in front of it and behind it, so a Captain leads a file of the board: in the front row it lifts the carries behind it, in the back row (Faramir, Uglúk) the frontliners ahead of it, and in between both. Adjacency, as today, mostly lifted other frontliners; a lane behind the Captain alone, an earlier draft, left the ranged Captains in the back row lifting no one.

- **File:** the hexes in front of and behind the Captain, in its team's own perspective and across the whole board, whose centres are no more than half a hex to its left or right. One row away that is the two hexes ahead or behind, two rows away the one hex straight ahead or behind, three rows away the two beyond that: a band one or two hexes wide. A front-row Captain's file is 5 hexes on its own half, and runs on into the enemy's, where Burglars and Riders fight.
- **On the grid:** a hex *k* rows ahead of the Captain or behind it is in the file if a path of *k* neighbours leads to it from the Captain's hex, each through one of the two neighbour directions that way, with the leftward and rightward directions used equally often, or one of them once more. In axial coordinates for team A, the back directions are (0, −1) and (+1, −1), the forward ones (0, +1) and (−1, +1); each moves the hex half a hex left or right, which is why the band zigzags. Team B uses its own perspective (`sim-spec.md` section 5), so both sides are mirrors.
- **Checked** when damage is dealt, from the hexes then, as adjacency is now, so a file moves with its Captain. The Captain itself isn't in its file, summons in it are, and several Captains don't stack.
- **Shown:** the client lights a Captain's file while it is dragged in planning, and while the pointer is on it.
- "Column" isn't used for it, since a column on an odd-r offset grid zigzags differently on odd and even rows; "lane" was the earlier draft's word.

**Sage** is the support class this roster lacked: the wise of the White Council and its rivals, and their counsellors (Gríma, Bilbo, Arwen, Elrond, the Mouth of Sauron, Galadriel, Saruman). Its mana lets a carry cast sooner, a verb no class has. Its effect, **feeding the carry**, was chosen by the user over mana to the allies near the Sage, which on Bilbo (who leaps) and Arwen (who charges) reached no one, and which let Sages fill each other's mana so that a group of them cast faster and faster.

- **The rule:** when a Sage's ability goes off at its release, its team's living non-Sage unit holding the most items gains the trait's mana, wherever it stands; ties go to the higher cost, then the higher star level, then the higher max Health, then action order, as for the Nazgûl's prey. Summons hold no items and are never fed. With no non-Sage unit alive, nothing happens. The mana follows the rules for gaining mana while casting (`sim-spec.md` section 10.6, Busy and mana).
- **Items** are those in a unit's item slots: combined items, a lone component and a Ring of Power. The One Ring, which takes no slot, doesn't count.
- It counts only abilities that go off at their release, so an interrupted cast gives nothing (`design.md` section 7, Mana and abilities).
- Choosing which unit carries the items is already the player's main item decision; Sage rewards making it, and a player scouting a Sage board can see which unit it feeds.
- Sage's mana repeated Istari's mana each second; Istari now has growing power instead.

**Large** units take one hex, as now, and **can't be displaced**: knockback, pull, swap and throw leave them where they are (their damage and other effects still land). Large units: Treebeard, Sauron, the Olog-hai and Shelob, and the big PvE monsters.

### Members by cost

Each trait's members by cost, its top breakpoint and its spare (members beyond the top breakpoint).

| Trait | 1-cost | 2-cost | 3-cost | 4-cost | 5-cost | Units | Top | Spare |
|---|---|---|---|---|---|---|---|---|
| Hobbit | Sam, Pippin | Merry, Bandobras | Bilbo, Gollum | Frodo | | 7 | 6 | 1 |
| Elf | Haldir | | Arwen | Elrond | Legolas, Galadriel | 5 | 4 | 1 |
| Dwarf | Glóin | Balin | Gimli | Dáin | | 4 | 3 | 1 |
| Gondor | Beregond | | Boromir, Faramir | | Aragorn | 4 | 3 | 1 |
| Rohan | Háma | Gamling | Éomer | Théoden, Éowyn | | 5 | 4 | 1 |
| Istari | | Radagast | Alatar | | Gandalf | 3 | 2 | 1 |
| Isengard | Gríma | Lurtz, Sharku | Uglúk | | Saruman | 5 | 4 | 1 |
| Mordor | Grishnákh, Gorbag | Shagrat | | Gothmog, Olog-hai, Mouth of Sauron | Shelob | 7 | 6 | 1 |
| Nazgûl | | Ringwraith | | Khamûl | Witch-king | 3 | 3 | 0 (Ring of the Nine) |
| Ent | | | | | Treebeard | 1 | 1 | unique |
| Dark Lord | | | | | Sauron | 1 | 1 | unique |
| Guardian | Sam, Beregond, Háma | Shagrat | Gimli, Boromir | Dáin, Olog-hai, Éowyn | Treebeard | 10 | 6 | 4 |
| Archer | Pippin, Gorbag, Haldir | Lurtz | Faramir, Uglúk | | Legolas | 7 | 6 | 1 |
| Rider | | Bandobras, Gamling, Sharku | Éomer, Arwen | Théoden, Khamûl | Witch-king | 8 | 6 | 2 |
| Burglar | Grishnákh | Merry, Ringwraith | Bilbo, Gollum | Frodo | Shelob | 7 | 6 | 1 |
| Captain | Glóin | Balin, Shagrat | Boromir, Faramir, Uglúk | Théoden, Gothmog | Aragorn, Sauron | 10 | 6 | 4 |
| Sorcerer | Gríma | Radagast | Alatar | Elrond, Mouth of Sauron | Gandalf, Witch-king, Saruman | 8 | 6 | 2 |
| Sage | Gríma | | Bilbo, Arwen | Elrond, Mouth of Sauron | Galadriel, Saruman | 7 | 6 | 1 |

- **Both sides in every class:** Guardian (Shagrat, the Olog-hai), Archer (Gorbag, Lurtz, Uglúk), Rider (Sharku, Khamûl, the Witch-king), Burglar (Grishnákh, the Ringwraith, Gollum, Shelob), Captain (Shagrat, Uglúk, Gothmog, Sauron), Sorcerer (Gríma, the Mouth, the Witch-king, Saruman), Sage (Gríma, the Mouth, Saruman).
- **Three-trait units (12):** Gríma, Shagrat, Bilbo, Boromir, Uglúk, Faramir, Arwen, Elrond, Théoden, the Mouth of Sauron, the Witch-king and Saruman.
- **Gaps left on purpose:** no 5-cost Hobbit, Dwarf or Rohan (Frodo, Dáin, and Théoden and Éowyn are their 4-cost tops), no 1-cost Rider (Háma stays the Doorward), no 4-cost Archer and no 2-cost Sage. Guardian and Captain are broad on purpose, since every board wants a front and every board can use a Captain.

---

## Target roster

45 units, 9 at each cost. Ability damage is physical unless marked magic or true. The wind-up and delivery follow `design.md` section 5, Ability timing: 0.35 s for a dash or charge, 0.4 s for a blow, shot, throw or horn, 0.5 s for a spell or a Large unit's heavy blow or throw, 0.6 s for the two greatest spells. "Swap", "pull" and "throw" mark a strike or lob that also moves units (New mechanics). Templates are in the next section; Range is the unit's own, and a unit on a melee template with Range 2 strikes with blows (long melee).

The last column says what changed from `design.md` section 5: **new**, **unchanged**, or **changed** and how. A change of origin from Orc to Mordor alone isn't counted as a change to the unit, nor is a template that stays the one its first class gives it today.

### 1-cost

| Unit | Origin | Classes | Template | Range | Ability | Wind-up, delivery | |
|---|---|---|---|---|---|---|---|
| Sam | Hobbit | Guardian | Tank | 1 | **Loyal:** swaps places with the ally with the lowest Health % within 2 hexes, and heals it for 0.8 H | 0.4 s strike, swap | Changed: a swap and a heal for the two shields |
| Pippin | Hobbit | Archer | Archer | 3 | **Stone toss:** a stone that bounces between 3 enemies up to 3 hexes apart, 0.7 D each | 0.4 s projectile | Changed: Range 3, a thrower |
| Beregond | Gondor | Guardian | Tank | 1 | **Shield bash:** damages the target for 1.0 D and stuns it for 1s | 0.4 s strike | Unchanged |
| Háma | Rohan | Guardian | Tank | 1 | **Doorward:** gains +40 Armor for 5s and strikes the target for 0.8 D | 0.4 s strike | Changed: a blow for the shield |
| Grishnákh | Mordor | Burglar | Skirmisher | 1 | **Sneak:** dashes to the lowest-health enemy and stabs it for 1.2 D; if that leaves it below 15% Health, it is executed | 0.35 s dash | Changed: execute |
| Gorbag | Mordor | Archer | Archer | 4 | **Volley:** 3 quick arrows at the target, 0.4 D each | 0.4 s projectile | Unchanged |
| Haldir | Elf | Archer | Archer | 4 | **Lórien volley:** an arrow at each of the 3 nearest enemies, 0.7 D each | 0.4 s projectile | Changed: 2-cost to 1-cost |
| Glóin | Dwarf | Captain | Bruiser | 1 | **Cleaving blow:** strikes the target for 0.9 D true damage | 0.4 s strike | New |
| Gríma | Isengard | Sorcerer, Sage | Support | 3 | **Wormtongue:** whispers to the enemy with the most mana: 0.8 D magic damage, and it loses 40 mana | 0.5 s strike | New |

### 2-cost

| Unit | Origin | Classes | Template | Range | Ability | Wind-up, delivery | |
|---|---|---|---|---|---|---|---|
| Merry | Hobbit | Burglar | Skirmisher | 1 | **Barrow-blade:** stabs the target for 1.0 D and lowers its Armor and Magic Resist by 30% for 4s, 60% on a Nazgûl | 0.4 s strike | Changed: 1-cost to 2-cost; more against Nazgûl, for the blade that broke the Witch-king's spell |
| Bandobras | Hobbit | Rider | Bruiser | 1 | **Bullroarer:** swings his club at the target for 1.2 D and knocks it back 2 hexes | 0.4 s strike | New |
| Gamling | Rohan | Rider | Fighter | 1 | **Horn of the Hornburg:** allies within 2 hexes gain +30% Attack Speed for 4s | 0.4 s strike | Unchanged |
| Balin | Dwarf | Captain | Bruiser | 1 | **Lord of Moria:** strikes the target for 1.0 D; Dwarves within 2 hexes gain +30% Attack Speed for 4s | 0.4 s strike | Changed: a blow and a Dwarf rally for the shields; Bruiser |
| Lurtz | Isengard | Archer | Archer | 4 | **Piercing arrow:** 1.0 D to every enemy in a line through the target, up to the board edge | 0.4 s projectile | Changed: Isengard |
| Sharku | Isengard | Rider | Fighter | 1 | **Warg bite:** damages the target for 1.0 D; it attacks 30% slower for 3s | 0.4 s strike | Changed: 1-cost to 2-cost; Isengard |
| Radagast | Istari | Sorcerer | Caster | 3 | **Flock:** 0.8 D magic damage to the target and enemies next to it; enemies hit attack 25% slower for 3s | 0.5 s lob | Changed: Range 3 |
| Ringwraith | Nazgûl | Burglar | Skirmisher | 1 | **Black Breath:** 1.2 D magic damage to the target, and it is silenced for 3s | 0.5 s projectile | Changed: a silence for the stun |
| Shagrat | Mordor | Guardian, Captain | Tank | 1 | **Captain of the Tower:** 0.7 D to adjacent enemies, and he gains +20 Armor and Magic Resist for the rest of the fight (stacks) | 0.4 s strike | New |

### 3-cost

| Unit | Origin | Classes | Template | Range | Ability | Wind-up, delivery | |
|---|---|---|---|---|---|---|---|
| Bilbo | Hobbit | Burglar, Sage | Skirmisher | 1 | **Riddles in the Dark:** stuns the target for 2s and stabs it for 1.0 D | 0.4 s strike | Changed: Sage added |
| Gollum | Hobbit | Burglar | Skirmisher | 1 | **My precious:** 3 bites at the target, 0.4 D each, healing for 50% of the damage dealt | 0.4 s strike | Unchanged |
| Gimli | Dwarf | Guardian | Bruiser | 1 | **And my axe!:** 0.9 D to all adjacent enemies; each one it kills gives him +15% Attack Damage for the rest of the fight | 0.4 s strike | Changed: his tally for the shield; Bruiser |
| Boromir | Gondor | Captain, Guardian | Bruiser | 1 | **Horn of Gondor:** enemies within 2 hexes are taunted for 2s; allies within 2 hexes gain +25 Armor and Magic Resist for 5s | 0.4 s strike | Changed: a taunt for the shield; Guardian added; Bruiser |
| Éomer | Rohan | Rider | Fighter | 2 | **Spear thrust:** 1.0 D to every enemy in a 4-hex line through the target | 0.4 s strike | Changed: Range 2, long melee |
| Uglúk | Isengard | Archer, Captain | Archer | 3 | **Bred for war:** Isengard allies within 2 hexes, Uglúk included, can't be stunned for 3s and gain +25% Attack Speed for 4s | 0.4 s strike | Changed: Archer and Captain for Guardian, with the Uruk-hai's yew bow: Archer, Range 3; a rally for the shield |
| Faramir | Gondor | Archer, Captain | Archer | 4 | **Ranger's shot:** a heavy shot at the farthest enemy for 1.5 D | 0.4 s projectile | Changed: 2-cost to 3-cost; Captain added |
| Arwen | Elf | Rider, Sage | Fighter | 1 | **Evenstar:** the ally within 2 hexes of her, herself included, with the lowest Health % gains Grace for 5s: the next time damage would bring it to 0 Health, it is left at 1 Health and heals 1.0 H (an execute, which isn't damage, goes through Grace) | 0.5 s strike | New |
| Alatar | Istari | Sorcerer | Caster | 4 | **Blue fire:** a bolt that bounces between 4 enemies up to 2 hexes apart, 0.6 D magic damage each | 0.5 s projectile | New |

### 4-cost

| Unit | Origin | Classes | Template | Range | Ability | Wind-up, delivery | |
|---|---|---|---|---|---|---|---|
| Elrond | Elf | Sorcerer, Sage | Support | 3 | **Healer of Rivendell:** heals the 2 allies with the lowest Health % for 1.0 H and gives them +30 Magic Resist for 4s | 0.5 s strike | Changed: Sage added; Support, Range 3 |
| Théoden | Rohan | Rider, Captain | Fighter | 1 | **Forth Eorlingas!:** rides through a 3-hex line; 1.0 D to enemies hit, and knocks them back 1 hex | 0.35 s charge | Changed: a knockback for the stun |
| Dáin | Dwarf | Guardian | Tank | 1 | **Iron Hills:** slams the ground; 0.9 D to adjacent enemies, and they attack 40% slower for 3s | 0.4 s strike | Changed: a slow for the stun |
| Gothmog | Mordor | Captain | Bruiser | 1 | **Unleash the Orcs:** summons 2 Orc grunts; Mordor allies within 2 hexes gain +25% Attack Damage for 5s | 0.4 s strike | Changed: Mordor allies for Orcs; Bruiser |
| Frodo | Hobbit | Burglar | Skirmisher | 1 | **Slip away:** untargetable for 2s, then strikes the target with Sting for 1.5 D, ×1.5 against Mordor and Isengard units | 0.4 s strike | Changed: 2-cost to 4-cost; Sting's bonus against the Enemy's servants |
| Olog-hai | Mordor | Guardian | Bruiser | 1 | Large. **Troll's grip:** seizes the farthest enemy within 3 hexes, drags it next to him and smashes it for 1.2 D | 0.5 s strike, pull | New |
| Éowyn | Rohan | Guardian | Fighter | 1 | **Shieldmaiden:** strikes the target for 1.3 D, double against Nazgûl, and gains +30 Armor and Magic Resist for 4s | 0.4 s strike | Changed: 3-cost to 4-cost; a buff for the shield; Fighter |
| Khamûl | Nazgûl | Rider | Fighter | 1 | **Shadow ride:** charges through a 3-hex line for 0.9 D magic damage; enemies hit attack 25% slower for 3s | 0.35 s charge | Changed: 3-cost to 4-cost |
| Mouth of Sauron | Mordor | Sorcerer, Sage | Support | 3 | **The Herald's tokens:** 0.8 D magic damage to the target and enemies next to it, and they fall into Despair for 4s: they deal 25% less damage | 0.5 s strike | New |

### 5-cost

| Unit | Origin | Classes | Template | Range | Ability | Wind-up, delivery | |
|---|---|---|---|---|---|---|---|
| Legolas | Elf | Archer | Archer | 4 | **Flurry:** 5 arrows at the target, 0.3 D each; each can crit | 0.4 s projectile | Changed: 4-cost to 5-cost |
| Gandalf | Istari | Sorcerer | Caster | 4 | **You shall not pass:** 1.0 D magic damage to enemies within 2 hexes of the target, and a 2s stun | 0.6 s strike | Unchanged |
| Galadriel | Elf | Sage | Support | 3 | **Light of the Eldar:** shields all allies for 0.5 S; 0.8 D magic damage to enemies within 3 hexes | 0.6 s strike | Changed: Sage for Sorcerer; Support, Range 3 |
| Witch-king | Nazgûl | Rider, Sorcerer | Fighter | 1 | **Morgul mace:** dashes next to the enemy with the most health; 1.0 D magic damage to adjacent enemies, and they attack 30% slower for 3s. **Passive:** takes 50% less damage from Gondor and Rohan units, except Éowyn | 0.35 s dash | Unchanged |
| Treebeard | Ent | Guardian | Tank | 2 | Large. **Hoom, hom!:** picks up the target and throws it onto the largest group of enemies; 1.0 D to it and to enemies next to where it lands. A Large target is too big to lift, so he throws a boulder there instead | 0.5 s lob, throw | Changed: a throw for the boulder's stun; Range 2, long melee |
| Sauron | Dark Lord | Captain | Bruiser | 2 | Large. **Sweep:** mace swing in a 6-hex cone; 1.2 D, and enemies hit are knocked back 2 hexes | 0.5 s strike | Changed: a knockback for the stun, as his mace scatters the Last Alliance; Bruiser, Range 2, long melee |
| Aragorn | Gondor | Captain | Fighter | 1 | **Andúril:** strikes the target for 1.4 D; the 2 allies with the lowest Health % heal 0.6 H | 0.4 s strike | Changed: 4-cost to 5-cost; "the hands of the king are the hands of a healer", for the Attack Damage buff |
| Saruman | Isengard | Sorcerer, Sage | Caster | 4 | **Fire of Orthanc:** 1.0 D true damage to the farthest enemy and its neighbours | 0.5 s lob | Changed: 4-cost to 5-cost; Isengard and Sage for Istari; its fire, which broke the Deeping Wall, deals true damage in place of magic |
| Shelob | Mordor | Burglar | Bruiser | 1 | Large. **Sting of Shelob:** paralyses the target for 1.5s (a stun) and poisons it: 0.4 D true damage a second for 4s, and it is Wounded while poisoned | 0.5 s strike | New |

### What the abilities add up to

- **Shields** on the caster or its allies: Galadriel only, from 8. The Guardian trait, items and Gifts still shield.
- **Stuns:** Beregond, Bilbo, Gandalf and Shelob, from 8, so an interrupt still has its stunners at 1, 3, 5 and 5 cost.
- **Heals:** Elrond, Sam, Aragorn and Arwen, from Elrond alone, with Gollum's healing from damage. Shelob's poison, which leaves its target Wounded, answers them.
- **New verbs:** knockback (Bandobras, Théoden, Sauron), pull (the Olog-hai), swap (Sam), throw (Treebeard), taunt (Boromir), execute (Grishnákh), mana drain (Gríma), silence (the Ringwraith), cheat death (Arwen's Grace), anti-heal (Shelob), poison (Shelob), true damage (Glóin, Saruman, Shelob), a damage debuff (the Mouth's Despair), and scaling within a fight (Gimli, Shagrat).
- **Cross-board counters**, kept and added: Éowyn against Nazgûl, the Witch-king's passive, the Ring of the Nine and the Eye's Nazgûl as before; Merry's Barrow-blade against Nazgûl; Frodo's Sting against Mordor and Isengard; Shelob's Wounded against healers; the Nazgûl's hunt against the unit holding the most items and the One Ring's bearer; the Mouth's Despair and the Ringwraith's silence against carries; Gríma's drain against casters; displacement against everything but Large units.

---

## Templates

Each unit names its own template, rather than taking its first class's. Values are for a 1★, 1-cost unit *(placeholder)*; the five not marked new are today's.

| Template | Health | Attack Damage | Attack Speed | Range | Armor / Magic Resist | Mana (start/max) | Attacks with | Units |
|---|---|---|---|---|---|---|---|---|
| Tank | 650 | 45 | 0.60 | 1 | 40 | 30/90 | blows | Sam, Beregond, Háma, Shagrat, Dáin, Treebeard |
| Bruiser (new) | 700 | 55 | 0.65 | 1 | 30 | 10/80 | blows | Glóin, Bandobras, Balin, Gimli, Boromir, Gothmog, Olog-hai, Sauron, Shelob |
| Fighter | 600 | 55 | 0.70 | 1 | 30 | 0/60 | blows | Gamling, Sharku, Éomer, Arwen, Théoden, Éowyn, Khamûl, Witch-king, Aragorn |
| Skirmisher | 500 | 55 | 0.80 | 1 | 20 | 0/50 | blows | Grishnákh, Merry, Ringwraith, Bilbo, Gollum, Frodo |
| Archer | 450 | 46 | 0.75 | 4 | 15 | 0/60 | projectiles | Pippin, Gorbag, Haldir, Lurtz, Uglúk, Faramir, Legolas |
| Caster | 450 | 35 | 0.65 | 4 | 15 | 20/70 | projectiles | Radagast, Alatar, Gandalf, Saruman |
| Support (new) | 500 | 35 | 0.60 | 3 | 20 | 40/80 | projectiles | Gríma, Elrond, the Mouth of Sauron, Galadriel |

- **Bruiser:** more Health and damage than a Tank, less Armor and Magic Resist, and a long mana bar, for the units that hold the front by hitting, such as Gimli, Boromir, the Olog-hai, Sauron and Shelob.
- **Support:** casts early (40 of 80 mana) from the second row, sturdier than a Caster, weak in its attacks.
- **Range** is the template's unless the unit sets its own, from 1 to 4 (Target roster). In this plan: Range 2 for Éomer's spear, Treebeard's long arms and Sauron's mace; Range 3 for Pippin's stones, Radagast, Uglúk and the Supports; Range 4 for the rest of the ranged units.
- **Long melee:** a unit on a melee template (Tank, Bruiser, Fighter, Skirmisher) attacks with blows whatever its Range, landing 0.22 s after the attack fires if the target is still within its Range (`design.md` section 7, Attacks); a unit on a ranged template (Archer, Caster, Support) fires projectiles. So Éomer, Treebeard and Sauron strike from 2 hexes. Monsters keep their own stats and attacks (the Balrog and the Watcher still fire at Range 2).
- Cost scaling, star multipliers and the ±10% tweak for character are as now.

---

## New mechanics the sim needs

Everything the plan needs from the sim, one line each. None of it draws from the fight's generator, so no fight's stream changes; the forge of Erebor adds one draw to the game's generator (10); every geometric choice is made in the acting team's own perspective, and every choice among units or hexes ends in a full tie-break (`sim-spec.md` sections 4 and 5). 33 items: 4 are data only (marked), the other 29 are engine work.

**Units and stats**

1. A `template` on each unit definition, replacing "the first class picks the template" (`CLASS_TEMPLATE`); `sim-spec.md` section 7. *(data only, with a small change where stats are derived)*
2. The Bruiser and Support templates. *(data only)*
3. A `range` on a unit that overrides its template's. *(data only)*
4. Long melee: a melee-template unit with Range 2 attacks with blows, checked against its Range when the blow lands (`sim-spec.md` section 9).
5. Large units can't be displaced: knockback, pull, swap and throw don't move them, and the ability step's other effects still land.

**Traits**

6. **Stout hearts** (Hobbit): at tick 0 each Hobbit gets the trait's count of shrugs. When an enemy's stun, silence, taunt or displacement would take hold on it, one shrug is spent instead and the effect doesn't take hold; the rest of that ability step still lands. Immunities come first and spend nothing: stun immunity (Miruvor, Bred for war) and Large against displacement. An ally's effect (Sam's swap) is never shrugged. Each shrug emits a `shrug` event. It replaces the Hobbit targeting rule (`sim-spec.md` section 8), and shrugs whichever control effects are built: stuns in slice A1, the slice A2 ones (mechanics 18, 20, 21, 23 and 26) with it, and pulls with slice B.
7. **Wounded** status (Shelob's poison): healing received is cut by a percent; only the strongest applies, and a new one refreshes it.
8. Isengard, the breeding pits: the stacks are game state on the player (`game/player.ts`), beside the forge's heat (10), raised at the start of the round's fight while the trait is active (`game-spec.md` section 9.4) and passed into the fight with the team, as its Gifts are, a ghost carrying its owner's; in the fight, Isengard units get the stacks' damage amp and max Health while the trait is active. The trait tracker's counts (`teamTraitCounts`) gain the stacks.
9. The Orc origin becomes `mordor`, the grunts' origin with it, and the Dark Lord amp asks for Mordor or Nazgûl.
10. Dwarf, the forge of Erebor: heat as game state on the player (`game/player.ts`), raised at the start of the round's fight while the trait is active (`game-spec.md` section 9.4); every 4 heat, a random component from the game's generator, held and paid with the round's other held gold and items, such as PvE loot, when the fight phase ends. The damage amp against Large goes from the fight. The trait tracker's counts gain the heat.
11. Gondor's and Istari's breakpoints. *(data only)*
12. The flank charge: from tick 60, at its first act when not stunned or busy, each Rider charges once at the farthest enemy within 3 hexes with a free hex next to it, or else at its current target, as at tick 0 today; it leaves tick 0's step 7 (`sim-spec.md` section 6.2). It uses `farthestEnemyWithin(r)`, the Olog-hai's selector (17), which slice A1 then brings.
13. The Captain's file: a geometry function (`hex.ts`) for the hexes in front of and behind a hex in a team's perspective, used in place of adjacency in the Captain amp.
14. Sage, feeding the carry: when a Sage's ability goes off at its release, the living non-Sage ally holding the most items (ties: cost, star level, max Health, action order, as the prey's) gains the trait's mana. It counts casts as growing power does (32) and items as the prey does (31), both of which come first, in slice A1; a `feed` event names the Sage and the unit fed.

**Selectors**

15. `highestManaEnemy` (Gríma), with the tie-break of `highestHealthEnemy`.
16. `lowestHealthPctAllyWithin(r)`, with `lowestHealthPctAllies`'s tie-break: excluding the caster for Sam, including her for Arwen (slice C).
17. `farthestEnemyWithin(r)` (the Olog-hai, and the flank charge), with `farthestEnemy`'s tie-break.

**Effects and statuses**

18. `knockback(n)`: moves each unit hit up to *n* hexes away from the caster (from a charge's starting hex for a charge), along the neighbour direction closest to the line from the caster to it, ties going by the caster's direction order as for facing (`sim-spec.md` section 10.4), stopping before a hex that isn't free or is off the board, at dash speed. The moved unit is busy while it moves, and claims its new hex at once.
19. `pull`: moves the unit to the free hex next to the caster nearest it, then by the section 5 tie-break, at dash speed; the rest of the ability step lands when it arrives.
20. `swap`: the caster and an ally exchange hexes, both moving at dash speed, both hexes claimed at the cast.
21. `throw`: lifts the unit and lands it on the free hex nearest the chosen area's centre (`bestClusterHex`), then by the section 5 tie-break, as a lob, 0.75 s after the release; the ability step's damage lands on it and the area on landing. A Large target isn't moved and the area is struck alone.
22. **Displacement and casts:** being moved isn't a stun, so it interrupts nothing. A unit moved in its wind-up still goes off at its release, with its locks as they were (Open questions, 4).
23. **Taunt** status: the taunted unit's target is the taunter while the taunter lives and is targetable; a newer taunt replaces an older one.
24. `execute(pct)`: after the ability step's damage, a living target below *pct*% of its max Health dies, past any shield, and the kill is the caster's.
25. `drainMana(n)`: the target loses *n* mana, not below 0.
26. **Silence** status: the unit can't start a cast; its mana still fills; a silence doesn't interrupt a wind-up already under way.
27. **Grace** status: the first damage that would bring the unit to 0 Health leaves it at 1, and it heals the given H; then Grace ends. Only damage: an execute (24) isn't damage, so it kills a unit with Grace, and Grace stays unspent on it (Open questions, 12).
28. `poison(mult, s, type)`: damage every second for *s* seconds through the queue, kind `ability`, and Wounded while it lasts.
29. **Despair** status: the unit's damage dealt is cut by a percent, applied with the damage amps in the pipeline (`sim-spec.md` section 9.1); only the strongest applies.
30. Ability buffs for the rest of the fight (Shagrat), a buff for each kill an ability step makes (Gimli), `bonusVs` naming several origins (Frodo), and an Armor and Magic Resist reduction with a bonus against an origin (Merry).

**More traits**

31. **Hunters of the Ring** (Nazgûl): at tick 0 and on the prey's death, choose the prey (the One Ring's bearer, else the most items in item slots, as Sage counts them; ties: cost, star level, max Health, action order; in PvE, max Health, then action order); Nazgûl choose it as their target when they can reach it, ahead of the Burglar rule, and a Nazgûl Rider's flank charge goes to it within 3 hexes if it has a free hex next to it; a damage amp on it, doubled on the Ring's bearer; Nazgûl ignore the bearer's invisibility, as the Eye's Nazgûl does. A `prey` event names it. It is the first rule to choose a unit by the items it holds, and replaces the Nazgûl slow and its per-tick update (`sim-spec.md` sections 6.4 and 12.3).

32. **Growing power** (Istari): when an Istari's ability goes off at its release, every living Istari ally gains an Ability Power buff for the rest of the fight, with a `status` event. It is the first rule that counts casts (`sim-spec.md` section 10.6, Counting casts), and replaces the Istari's mana each second (`sim-spec.md` section 12.3).

33. **The tide of battle** (Rohan): the on-death rule fires on any non-summon unit's death, ally or enemy, not only a Rohan ally's, and every living Rohan unit gains the stack, with its `status` event as now (`sim-spec.md` section 12.3).

**Events.** The fight's events gain a `displace` event (the unit, its path and arrival tick) for knockbacks, pulls, swaps and throws, a `drain` event, a mark on a `death` that an execute caused and on a Grace that saved a unit, a `shrug` event for a Hobbit's stout heart, a `prey` event (31), a `feed` event (14), and `status` events for Wounded, taunted, silenced, Grace, poisoned and Despair, so the client can show them (`sim-spec.md` section 14). `CombatInput` gains each team's pits' stacks (8).

---

## Art and client cost

**New models: 9**, each with its 1★ model rigged with seven clips, a 2★ gear model and a 3★ book model, as the other 36 have (`animation-plan.md`), a portrait (`pnpm portraits`), a livery and an ability sound chosen in the ability-sound study (`content-checklist.md`, section 4).

| Unit | Rig | What it looks like |
|---|---|---|
| Gríma | on foot, robed | Stooped, pale and thin, lank black hair, black robes with a fur collar; his cast a lean in to whisper, his attack a flick of a thrown knife |
| Glóin | on foot, Dwarf | Gimli's father and the pattern for him: stout, a forked grey-red beard, a broad axe and a travelling cloak |
| Bandobras Took | mounted (horse) | A hobbit big enough to ride a horse, on a smaller horse than the Men's, with a wooden club; his cast a full swing |
| Shagrat | on foot | A big Orc of Cirith Ungol with long arms and the Eye's red on his shield, of Gorbag's family |
| Arwen | mounted (horse) | On white Asfaloth, dark-haired, with the sword Hadhafang; her cast a raised hand with the Evenstar's light |
| Alatar | on foot, robed | A wizard in sea-blue with a staff, on Gandalf's and Radagast's pattern |
| Mouth of Sauron | on foot, robed | Tall, in black armour, a helm that hides all but a huge mouth; his cast holds up the tokens |
| Olog-hai | Large figure | An armoured troll with a war-hammer, on the Cave Troll's pattern; his cast a reach-and-drag |
| Shelob | a new kind, Large | A huge spider: body, abdomen and eight legs of two or three bones; her clips all her own, as the Watcher's are; her cast a sting from the abdomen |

Shelob is the costliest: a new rig kind and clips (the Watcher's `'large-creature'` is the precedent). The mounted ones use the horse in `art/mounts.py`.

**Existing models:**

- **Uglúk** gains a yew bow at every star level, and his attack becomes the drawn shot with a muzzle; his cast a rallying shout.
- **Long melee** (Éomer, Treebeard, Sauron): their blows land on a unit 2 hexes away, beyond an attack's room ahead (1.3, `viewer-spec.md` section 4, Models). The client lengthens their lunge, or their attack clips reach further ahead; the art and client engineers pick.
- **Casts that change** mostly keep their clips: Treebeard's heave throws a unit instead of a boulder (the client draws the unit along the lob's arc), Sauron's sweep, Théoden's charge, Boromir's horn and Dáin's slam fit as they are. Sam's swap runs `move`; Háma's and Balin's blows use a strike. Since wind-ups don't change, no clip needs retiming.
- **Displaced units** play `stun` while they slide or fly, with no new clip.
- **Livery** (`livery.json`, `viewer-spec.md` section 4): a new faction, `isengard`, in the White Hand's pale white on black for Lurtz, Uglúk, Gríma and Sharku, Saruman keeping his own white; `orc` renamed `mordor`, its colour kept. Lurtz's and Uglúk's portraits are rendered again.

**Client:**

- The Nazgûl's mark on their prey, and the prey named in the Nazgûl tooltip on an opponent's board.
- A thread of light from a Sage to the unit it feeds, and the flank charge's ribbon to the second line.
- Status marks and effects (`effects.ts`, `fx.ts`) for a shrug (a brief flare where the stun or push would have landed, and a pip under the health bar for each shrug left), Wounded, poisoned, silenced, taunted (a line to the taunter), Grace, Despair and an execute, and playback of displacement (`playback.ts`, `animation.ts`).
- Text: every changed ability's line (`abilities.ts`), the new and changed traits' tooltips (`traits.ts`), event-log lines (`log.ts`), unit cards with their Range.
- Trait icons (`icons.ts`) for Isengard (the White Hand), Mordor (Barad-dûr, apart from the Dark Lord's Eye) and Sage (a book).
- The trait tracker shows 18 traits; the viewer's unit picker 45 units.

---

## Knock-on changes

**Gifts of Lothlórien** (`design.md` section 9):

- **Crests.** "Pits of Isengard" is today the Orc crest; it becomes the Isengard crest, and Mordor gets a new Mithril crest, "The Black Gate" (`black-gate`). Sage gets a Gold crest, "The Red Book" (`red-book`, Bilbo's book of lore); the Isengard crest keeps its id, `pits-of-isengard`. Gondor's and Istari's crests now fill a top breakpoint one unit lower, which balance runs should watch.
- **Elven Rope** and the **Horn of Helm Hammerhand** stun as before; a Hobbit with a shrug left shrugs them off and spends it, so each is an answer to stout hearts as well as answered by it. **Miruvor** on a Hobbit keeps its shrugs for later stuns.
- **The Fellowship** counts distinct origins: up to 11, from 10.

**Rings of Power:**

- **The Three** keep Elf and Istari as kin: Saruman loses it by leaving the Istari, Alatar gains it.
- **The Seven's** kin gains Glóin.
- **The Nine** are unchanged, but their text names the hunt where it named the trait's slow. An Isengard bearer becomes a Nazgûl too and so gets the Dark Lord's bonus, bound to Sauron by the ring; any bearer of the Nine now hunts the prey with the Nazgûl.

**The One Ring:**

- Hobbit bearers are now 7 units, Bandobras and a 4-cost Frodo among them; slower Corruption and Mount Doom are as before.
- **The bearer is the Nazgûl's first prey**, and they see through its invisibility: bearing the Ring against a Nazgûl board is a real risk, with the Eye's Nazgûl on top. Against other boards it is as before.
- A Hobbit bearer is invisible for 3 s as before and has its shrugs; the Eye's Nazgûl's attacks are blows, not control effects, so stout hearts don't stop it.
- Sam softens the drawbacks if he starts the fight next to the bearer, as now; his swap may move him away later, which doesn't matter, since the drawback level is set at combat start.
- Gollum steals by surviving; stout hearts help him a little against stuns, so balance runs should watch how often the Ring is stolen.

**PvE:** monsters have no traits, so nothing in `data/pve.ts` changes. PvE fights raise the pits' stacks and the forge's heat as PvP fights do. Large monsters can't be displaced; goblins and wargs can, and can be taunted, silenced, drained and put in Despair.

**Bots** (`game-spec.md` section 11, `data/bots.ts`):

- Against a Nazgûl board, guard the unit that would be prey; not giving the One Ring to a unit when the next opponent has Nazgûl is a later refinement.
- Placement by template and Range instead of class: melee templates at the front, Range 3 and 4 at the back, melee Captains in front of their carries, ranged Captains behind their frontliners, each in the file it should lead.
- Item roles by template: the attacker is the strongest unit that isn't a Tank, Caster or Support; Staffs go to the strongest Caster or Support.
- Focus traits include Isengard, Mordor and Sage; Isengard and Dwarf are worth more the earlier a bot starts them, and their stacks and heat argue for keeping them.

**Unit pool and shop** (`design.md` section 8): with copies per cost unchanged (22, 20, 17, 10, 9), the pool grows from 587 to 702 copies. The note under Unit pool becomes: with 9 units per cost tier (TFT has about 13), a specific unit appears in the shop about 1.4 times as often as in TFT, from about twice. Whether copies per unit change is for the balance analyst.

**`design.md`:** section 2 (the roster's size: 45 units), section 4 (traits, members, the Large rule), section 5 (units, Ability timing, Stat templates: a template per unit), section 7 (Healing: Wounded and Grace; Mana and abilities: control effects, stout hearts, displacement and the building blocks; Targeting: the Hobbit rule goes, and the Nazgûl hunt their prey; Movement: the flank charge at 2 seconds; Attacks: long melee), section 8 (the note under Unit pool), section 9 (the crests, the Nine's text, and the One Ring's bearer as the Nazgûl's prey), and section 13: Larger roster is done once slice D lands; Bonds stay parked, and more traits that carry state across rounds join them.

**Specs:** `sim-spec.md` sections 1, 2, 6.2, 6.4, 7.1 to 7.6, 8, 9, 9.1, 10.1, 10.3 to 10.6, 11, 12.1 to 12.4, 12.6, 12.7, 14 and 15; `game-spec.md` sections 5 (the pits' stacks and the forge's heat on a player), 9.4, 9.9 (paying the forge's component), 9.10, 11 and 12 (the trait tracker); `viewer-spec.md` sections 4 and 5. `server-spec.md` needs only a line: the pits' stacks and the forge's heat are player fields everyone sees, which `PublicPlayer` passes on as they are.

**Glossary,** when each slice lands:

- **New terms:** *control effect* (a stun, silence, taunt or displacement); *stout hearts* and *shrug* (the Hobbit trait's); *Wounded*; *file* (a Captain's); *long melee*; *displace* and *displacement*, with *knockback*, *pull*, *swap* and *throw*; *taunt*; *execute*; *drain* (mana); *silence*; *Grace*; *poison*; *Despair*; *Bruiser* and *Support* (templates); *feed* (Sage's mana to the ally holding the most items); *prey* (the enemy the Nazgûl hunt), with *Hunters of the Ring*; *breeding pits* (Isengard's); *forge of Erebor* and its *heat* (the Dwarves'); *growing power* (the Istari's); *tide of battle* (Rohan's); *Sage* needs no entry, as content names don't.
- **Changed:** *stat template* (each unit's own, with Bruiser and Support); *charge* (2) and section 11's *Rider charge*, now the *flank charge*, at 2 seconds and at the farthest enemy within 3 hexes; *dash* (a trait's dash is no longer only at tick 0); *stack* (also the pits' stacks, which a player keeps across rounds); *status* and *effect* (the new ones); *continuous effect* (the Nazgûl slow goes); *targetable* and *invisible* (the Nazgûl see through the One Ring's invisibility, as the Eye's Nazgûl does); *Orc grunt* (the Mordor trait's); *Large* (can't be displaced; the Olog-hai and Shelob); *unique trait* as before.
- **Qualifiers** (glossary section 11): the *throw* effect is only the one that lifts a unit, while "a throw" in Ability timing stays the wind-up for a thrown stone or boulder; *Support* capitalised is only the template, not a unit's role.
- **Words kept apart:** *reach* stays a verb (an ability step arriving), so a unit with Range 2 has long melee, not reach; *column* and *lane* aren't used for the file; *Council* isn't used for the Sage or its crest, to keep the Council round's name apart.

---

## Slices, in order

Each slice is a working game: `pnpm check` passes, the docs match, and a balance run shows nothing broken. Each unit, trait, item, Gift and monster a slice adds or changes meets its list in `content-checklist.md` and keeps to its complexity budget, and the slice is ticked in Status only then; a piece it leaves for later, such as a 3★ model, is listed in `packages/client/test/pending.ts` with the slice that will close it. The flow for each is the usual one (`CLAUDE.md`, Agents): the design-keeper moves the slice into `design.md` and the specs, then tests from the spec, the sim, the client and the art, then the determinism auditor, a play-test and a balance run.

### Slice A1: rules and stats for the existing 36

Everything for the existing 36 that the sim's present ability effects can carry, with the mechanics below. Galadriel, Elrond and Bilbo keep their classes until Sage comes in slice B, Saruman stays Istari until Isengard does, and Uglúk stays a Guardian, on today's Tank template, until his bow. The Orc origin stays until slice B splits it into Mordor and Isengard, so until then Frodo's Sting is ×1.5 against Orc units, the same units.

- **`design.md`:** templates per unit, with the Bruiser and Support templates and the ranges (Pippin, Radagast, Elrond and Galadriel at 3; Éomer, Treebeard and Sauron at 2); long melee; the Hobbit (stout hearts, shrugging stuns only until A2), Dwarf (the forge of Erebor, so Large loses the Dwarves' bonus), Istari (growing power, at its one breakpoint, 2, with Gandalf, Radagast and Saruman), Rohan (the tide of battle), Gondor (2/3), Rider (the flank charge), Nazgûl (Hunters of the Ring, with the Nine's text and the One Ring's bearer as prey) and Captain (its file) rules. Cost moves: Haldir to 1, Merry and Sharku to 2, Faramir to 3, Frodo, Éowyn and Khamûl to 4, Legolas, Aragorn and Saruman to 5, so the cost tiers hold 7, 7, 7, 7 and 8 units until the new units come. Faramir gains Captain and Boromir Guardian. Changed abilities: Háma, Merry, Balin, Gimli, Dáin, Frodo, Éowyn, Aragorn and Saruman's Fire of Orthanc.
- **Sim:** mechanics 1 to 4, 6 (stuns only), 10, 11, 12, 13, 17, 30 to 33, and their events. The prey's item count (31) and growing power's cast count (32) are the ones Sage's rule (14) uses later.
- **Client:** ability and trait text, the trait tracker's heat, the Nazgûl's prey mark, the flank charge's ribbon, the shrug flare and pips, Istari and Rohan stacks, long melee's lunge, the Captain's file lit in planning, the log.
- **Bots:** placement and item roles by template and Range; guarding the unit that would be prey; Dwarf worth more the earlier it starts.
- **Art:** none new; the long-melee blows checked at game size.
- **Docs: written.** `design.md` (sections 4, 5, 7, 8, 9 and 13), `sim-spec.md`, `game-spec.md`, `viewer-spec.md`, `server-spec.md` and `glossary.md` describe this slice, which is built (Status above).

### Slice A2: the new ability effects

- **`design.md`:** knockback, swap, throw, taunt, execute and silence, and the abilities that use them: Sam (swap), Grishnákh (execute), the Ringwraith (silence), Boromir (taunt), Théoden and Sauron (knockback) and Treebeard (throw); Large can't be displaced; stout hearts shrug every control effect; displacement doesn't interrupt.
- **Sim:** mechanics 5, 16, 18, 20 to 24 and 26, stout hearts extended (6), and the `displace` event and the marks for an execute, a taunt and a silence.
- **Client:** the changed abilities' text, displacement and throws in playback, the taunted and silenced marks, the execute, the log.
- **Art:** none new; Treebeard's heave carries a unit along the lob's arc.
- **Docs: written.** `design.md` (sections 4, 5 and 7), `sim-spec.md`, `viewer-spec.md` and `glossary.md` describe this slice, which is built (Status above).

### Slice B: the evil side

- **`design.md`:** Isengard (Saruman, Lurtz, Uglúk, Sharku, Gríma), Mordor for Orc (with Shagrat, the Mouth of Sauron and the Olog-hai), the Dark Lord's new wording, Istari with Gandalf and Radagast until Alatar comes (2 members, so no spare for one slice), Uglúk as Archer and Captain (his bow, Range 3 and Bred for war as a rally; Archer reaches its spare), Frodo's Sting against Mordor and Isengard, and the Sage class (Gríma, Bilbo, Elrond, the Mouth, Galadriel, Saruman: 6 until Arwen, so no spare for one slice), with Galadriel leaving Sorcerer. The Isengard, Mordor and Sage crests.
- **Sim:** mechanics 8, 9, 14, 15, 19, 25 and 29, stout hearts shrugging pulls (6), Shagrat's ability buff for the rest of the fight (30, which slice A1 left, as no unit then needed it), and the `feed` and `drain` events.
- **Client:** the Isengard, Mordor and Sage icons and text, the pits' stacks on the trait tracker, the thread of light from a Sage to the unit it feeds, the Despair mark, the livery.
- **Bots:** Isengard, Mordor and Sage among the focus traits; Isengard worth more the earlier it starts.
- **Art:** Gríma, Shagrat, the Mouth of Sauron, the Olog-hai; Uglúk's bow. Cost tiers: 8, 8, 7, 9, 8.
- **Docs: written.** `design.md` (sections 4, 5, 7, 8, 9 and 12), `sim-spec.md`, `game-spec.md`, `server-spec.md`, `viewer-spec.md`, `glossary.md` and `content-checklist.md` (section 9) describe this slice in blocks marked "With roster slice B", which went as it was built. **Built:** the sim, the game layer, the server's view, the client, the art, the bots' Isengard and the four new units' ability sounds, picked by ear in the study. Gríma's two building blocks, `highestManaEnemy` and `drainMana`, count as one mechanic, the selector as part of the drain: the user's call, in `design.md` section 12 (item 5).

### Slice C: the cost gaps

- **`design.md`:** Glóin, Alatar, Bandobras Took and Arwen; Hobbit, Elf, Dwarf, Istari, Rider and Sage reach their spares.
- **Sim:** mechanic 27 (Grace), which an execute goes through (Open questions, 12).
- **Client:** the Grace mark and the save.
- **Art:** Glóin, Alatar, Bandobras on his horse, Arwen on Asfaloth. Cost tiers: 9, 9, 9, 9, 8.
- **Docs: written.** `design.md` (sections 4, 5, 7, 8, 9 and 12), `sim-spec.md`, `game-spec.md`, `viewer-spec.md`, `glossary.md` and `content-checklist.md` (section 10) describe this slice in blocks marked "With roster slice C", which go as it is built; `server-spec.md` needs nothing. **Built:** the sim and the game layer, and the client: Grace's gem, label icon and card line, the save, the four units' ability words and looks, the log's and meter's lines and the viewer's `gaps` board, with their models and portraits; their ability sounds are the first of their takes in the ability-sound study's ninth round, made and waiting to be picked by ear (`packages/client/test/pending.ts`). Selector 16 with `self` came with slice A2, so Grace is the slice's one new mechanic, Arwen's. Grace on the One Ring's bearer at Grip saves the bearer and its heal does nothing, and Evenstar's pick and a second Grace are as planned: the user's calls, in `design.md` section 12 (items 6 and 7).

### Slice D: Shelob

- **`design.md`:** Shelob; Mordor and Burglar reach their spares, and Burglar its 5-cost; the note under Unit pool (section 8); `design.md` section 13's Larger roster is done.
- **Sim:** mechanics 7 (Wounded) and 28 (poison).
- **Client:** the poison and Wounded marks.
- **Art:** Shelob's new rig kind and clips. Cost tiers: 9 at every cost.
- **Docs: written.** `design.md` (sections 2, 4, 5, 7, 8, 12 and 13), `sim-spec.md`, `game-spec.md`, `viewer-spec.md`, `glossary.md`, `content-checklist.md` (section 11) and `animation-plan.md` (Shelob) describe this slice in blocks marked "With roster slice D", which go as it is built; `server-spec.md` needs nothing. **Built:** the sim and the game layer, Shelob's models and portrait, and the client: the poison's drops and damage numbers, the Wounded icon and the card's and log's lines, Sting of Shelob's words and the viewer's `lair` preset (`viewer-spec.md` sections 2 and 4 to 8); her ability sound is the first of her takes in the ability-sound study's ninth round, made and waiting to be picked by ear (`packages/client/test/pending.ts`). Wounded's percent, which the plan didn't give, is 50 *(placeholder)*, held on the effect as a fourth parameter, `poison(mult, s, type, wounded)` (mechanic 28), so the number lives in the ability's data. The user's calls, in `design.md` section 12: the poison and Wounded count as one new mechanic for her complexity budget (item 8), as Gríma's selector is part of his drain, and Wounded multiplies with overtime's cut to healing (item 9). Smaller calls, made by the rules already there: Wounded cuts every heal, Grace's included, but no shield, and a Grace still saves; a poison goes on after Shelob falls, as a projectile in flight does, and through untargetability; a poison's damage never crits or is dodged, so the slice draws nothing from the generator; two poisons on a unit each run their own.

### Later

More traits that carry state across rounds, and Bonds (`design.md` section 13), once the roster has been played and tuned.

---

## Traits still to rethink

A second review of the 18 traits above, on design alone, found these. Hobbit was the first, settled as stout hearts, and every item below is settled too, worked through with the user in this order; the tables above show what was chosen.

1. **Sage, Rider and their shared members.** *Settled:* the flank charge for Rider, feeding the carry for Sage, and Arwen's Evenstar on the allies near her (Target traits). What they were:
   - *Sage:* its mana reached allies within 2 hexes, but Bilbo leaps into the enemy backline and Arwen charges, so on two of its seven it reached no one; it gave mana as Istari does; and Sages filled each other's mana, so a group of them cast faster and faster.
   - *Rider:* a Rider already charged the nearest enemy, where it was walking anyway, and at 2 seconds it was mostly beside its target, so the class came down to bonus damage once a fight; and Arwen, who saves allies rather than striking, was thrown into the front line.
2. **Nazgûl.** *Settled: Hunters of the Ring* (Target traits). It was: only the strongest slow counts, so the Nazgûl slow (30% at 3) cancelled the slows in Khamûl's and the Witch-king's own abilities, and any other slow near a Nazgûl. With six sources of slow, that was too many of one effect.
3. **Captain.** *Settled: the file* (Target traits). It was: Faramir and Uglúk are ranged Captains in the back row, where the lane behind them was empty.
4. **Isengard.** *Settled: the breeding pits* (Target traits). It was: its Wound did nothing against a board without healing, the fault Large had, and its damage bonus was generic.
5. **Istari.** *Settled: growing power* (Target traits). It was: three members and one breakpoint left little to build towards, and its mana repeated Sage's.
6. **Dwarf.** *Settled: the forge of Erebor* (Target traits). It was: today's damage against Large did nothing in PvP, and an earlier draft's damage against enemies with more max Health than the Dwarf shrank as Dwarves gained stars, and was hard to read in a fight.
7. **Rohan.** *Settled: the tide of battle* (Target traits). It was: it acted only as Rohan units died, and then for the few left; in a fight it was winning, it did nothing.

Elf, Gondor, Mordor, Ent, Dark Lord, Guardian, Archer, Burglar and Sorcerer are sound as they are. Gondor's effect is the Shield Wall Gift's, and Mordor's grunts don't strengthen its units, both minor.

---

## Open questions

1. **Whom a Captain lifts.** Options were:
   - *the file, in front of and behind the Captain*: one band to read, and ranged Captains in the back row lift the frontliners ahead of them;
   - *the lane behind the Captain* (the first draft): left Faramir and Uglúk lifting no one;
   - *the lane and the adjacent hexes*: lifts more, and is harder to read;
   - *melee Captains only*: loses two three-trait units;
   - *adjacency, as now*: mostly lifts other frontliners.

   *Chosen by the user:* the file (Target traits).
2. **The Sage class.** Options:
   - *add Sage* (this plan): density 2.27 and a support class for the new Support template, at the cost of an 18th trait, an icon and a crest;
   - *no seventh class*: its seven members keep their other traits, density about 2.13, with fewer bridges between comps;
   - *Sage with another effect*, such as stronger heals and shields: simpler, but heals are what Shelob's Wounded counters.

   *Chosen by the user:* add Sage, with its mana feeding the carry (Target traits).
3. **What stout hearts shrug off.** *Chosen: stout hearts, by the user.* Which effects count was then still open. Options:
   - *control effects: stuns, silences, taunts and displacements* (this plan): with stuns cut from 8 units to 4, a stun-only trait would often find nothing to shrug, the dead-text fault Large had;
   - *stuns alone*: simplest, and true to the interrupt it guards against, but often idle;
   - *control effects and slows*: never idle, but slows are many and small, so the shrugs would go on them first.

   *Chosen by the user:* control effects, as recommended. The counts (1 / 2 / 3) are placeholders.
4. **Displacement during a wind-up.** Options:
   - *it doesn't interrupt* (this plan): stuns stay the one interrupt, and the rule stays simple;
   - *it interrupts like a stun*: more counterplay, and more chains like the one in `design.md` section 12, item 4.

   *Chosen by the user:* it doesn't interrupt, as recommended.
5. **The Rider charge's target at 2 seconds.** Options:
   - *its target* (the first draft): the charge as today, later;
   - *a flank*, the farthest enemy within 3 hexes: more striking, more rules.

   *Chosen by the user:* the flank (Target traits).
6. **Uglúk as an archer-captain.** Options:
   - *give him the Uruk-hai's yew bow* (this plan): Archer gets its seventh member and the evil side its archer-captain, for a bow on three models;
   - *keep him a Guardian*: no art, but Archer has no spare unless its breakpoints change.

   *Chosen by the user:* the bow, as recommended.
7. **Deep-lore characters.** Bandobras "Bullroarer" Took (from the Prologue and *The Hobbit*) and Alatar (a Blue Wizard, from *Unfinished Tales*) are less known than the rest. Alternatives: Fredegar Bolger for the Hobbit, who doesn't fight; Pallando, or the two Blue Wizards as one unit, for the Istari. *Chosen by the user:* Bandobras and Alatar, as recommended.
8. **Shelob's origin.** Options:
   - *Mordor* (this plan): she lies on its border, fills Mordor's spare and gets the Dark Lord's bonus;
   - *a third unique origin*: truer to her, since she serves none but herself, but Mordor would then need another unit.

   *Chosen by the user:* Mordor, as recommended.
9. **Nazgûl without a spare**, filled by the Ring of the Nine and its crest (this plan), or a fourth Nazgûl (a fell beast's rider) later. *Chosen by the user:* the rings for now, as recommended.
10. **Isengard and the Dark Lord.** Leaving Isengard out of Sauron's bonus (this plan) makes the two evil powers different comps; including it makes Sauron the 5-cost for every evil board. *Chosen by the user:* left out, as recommended.
11. **The Mouth of Sauron on foot** (this plan) or on his horse, as in the book and film; mounted he would look like a Rider and isn't one. *Chosen by the user:* on foot, as recommended.
12. **An execute and Grace.** Slice A2 makes an execute a death with no damage (`sim-spec.md` section 10.3), and the plan worded Grace two ways: the Evenstar saved its ally "the next time it would die", which an execute is, while mechanic 27 had Grace act on "the first damage that would bring the unit to 0 Health", which an execute isn't. Options:
    - *Grace saves from an execute too*: the Evenstar's old wording, and Grishnákh's execute has an answer, as stout hearts are the answer to control effects;
    - *an execute goes through Grace*, as it goes past shields: Grace stops only damage, an execute stays a sure kill and counters Grace.

    *Chosen by the user:* an execute goes through Grace. Grace stops only damage, so an execute kills a unit with Grace and leaves Grace unspent; mechanic 27 and the Evenstar's text say so, for slice C.
