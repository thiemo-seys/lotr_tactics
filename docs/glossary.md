# Glossary

The words `design.md` and the specs use, each with one meaning. Section 11 lists the words that are only clear with a qualifier, and how to say each.

- A term means what it says here in every doc. A doc that uses a term another way, or a section 11 word without its qualifier, has a bug.
- This file defines words. It doesn't restate rules or numbers: those stay in `design.md` and the specs, which the "Defined in" column points to.
- Names of content (units, traits, items, Gifts, rings, monsters) are in `design.md` sections 4 to 9 and are not repeated here.

---

## 1. Game and rounds

| Term | Meaning | Defined in |
|---|---|---|
| Game | One match for 2 to 8 players, from round 1-1 until at most one player is left. | `game-spec.md` 1, 9.1 |
| Stage | A group of rounds. Stage 1 has three rounds; every later stage has seven. | `design.md` 9 |
| Round | One entry in the schedule, named *stage-number*, such as 2-4. Each round is a PvP round, a PvE round or a Council round. | `design.md` 9 |
| PvP round | A round in which players fight each other's boards, or a ghost. | `design.md` 9; `game-spec.md` 9.4 |
| PvE round | A round in which every living player fights the same board of monsters. | `game-spec.md` 9.7 |
| Council round, Council | A round of the Council of Elrond: players pick from shared options in pairs, lowest HP first, with no fight. | `game-spec.md` 9.6 |
| Gift round | A PvP or PvE round whose planning starts with a Gift offer (2-1, 3-2 and 4-2). | `game-spec.md` 9.10 |
| Planning | The part of a PvP or PvE round before the fights, when players can take every action. | `game-spec.md` 9.3 |
| Fight phase | The part of a round after the fights have run and before the driver advances. Players can act only on their bench, shop, items and XP. | `game-spec.md` 9.4 |
| Phase | Which part of a round the game is in: `council`, `planning`, `fight` (the fight phase) or `over` once the game has ended (`Phase` in `game/game.ts`). The match steps have the same names. | `game-spec.md` 9.3, 9.4 |
| Fight | One battle between two teams, run by the sim from start to result. *Combat* means the same thing, in code names (`createCombat`, `CombatInput`). | `sim-spec.md` 6, 13 |
| Outcome | How a fight ends: team A wins, team B wins, or a draw. | `sim-spec.md` 13 |
| Draw (outcome) | A fight that ends with neither team winning: both teams are still alive after overtime, or neither team placed any units. Both players take damage. | `sim-spec.md` 13; `game-spec.md` 9.9 |
| Ghost, ghost fight | A copy of another living player's board, fought by the odd player out in a PvP round. The ghost is always team B. | `game-spec.md` 9.5 |
| Ghost owner | The player whose board a ghost copies. The ghost fight doesn't affect them. | `game-spec.md` 9.5 |
| Pairing | Matching living players into fights for a PvP round. | `game-spec.md` 9.5 |
| Repeat | A pairing of two players where either is among the other's recent opponents. | `game-spec.md` 9.5 |
| Recent opponents | The last 3 players a player has fought, ghost owners included. | `game-spec.md` 5, 9.5 |
| HP | A **player's** life total. Not the same as a unit's Health. | `design.md` 9 |
| Player damage | The HP a player loses for losing a fight, or drawing one: stage damage plus a number for each surviving enemy unit. | `design.md` 9; `game-spec.md` 9.9 |
| Stage damage | The part of player damage set by the stage. | `design.md` 9 |
| Survivor | A non-summon unit, monsters included, still alive at the end of a fight. Survivors count towards player damage. | `sim-spec.md` 13 |
| Streak | A signed count of a player's PvP results in a row: positive for wins, negative for losses. | `game-spec.md` 5, 8.2 |
| Knocked out | A player that this round's fights have brought to 0 HP or below. They are eliminated when the fight phase ends. | `game-spec.md` 9.4, 9.9 |
| Eliminated | Out of the game, with a final placement. | `game-spec.md` 9.9 |
| Final place | A player's final rank, from 1st to 8th (`placement` in code). See *placement* in section 11. | `game-spec.md` 5, 9.9 |
| Driver | Whatever calls the game's actions and ends planning: the server's match runner, the balance runner or a test. | `game-spec.md` 9.3 |
| Balance target | A band the balance runner judges a figure against: either side of the pooled figure of the names it is compared with, or of about 30 minutes for the game length. A figure beyond it is **outside its target**: a name is strong or weak, and the game length too short or too long. A name with fewer appearances than the **minimum sample** is too few to judge. | `game-spec.md` 11 |
| Game length at full timers | How long a game would take with every match step running its full time, worked out by the balance runner from the game's rounds and fights. | `game-spec.md` 11 |
| First game | A game against bots for one person that teaches the game: its match steps wait for the person, its bots play by gentler numbers, and the mentor gives lessons. Not just a page's first game. | `design.md` 9; `game-spec.md` 11, 12.19; `server-spec.md` 5.5 |

## 2. Players, the shop and owned units

| Term | Meaning | Defined in |
|---|---|---|
| Player | One of a game's 2 to 8 participants, identified by their seat. A player is played by a person or a bot. | `game-spec.md` 5 |
| Person | A human player. | `server-spec.md` 5 |
| Bot | A program that plays a seat. Bots and people are interchangeable. | `game-spec.md` 11 |
| Pool | The shared supply of unit copies that shops and Councils draw from. | `game-spec.md` 6.1 |
| Copy | One of a unit's instances, at any star level, as in three copies merging. Counted against the pool, a copy is one unit's worth: a 1★ unit is 1 copy, a 2★ is 3 and a 3★ is 9, and the total is always the same. See section 11. | `game-spec.md` 6.1, 7.3 |
| Shop | A player's 5 shop slots, with a lock. | `game-spec.md` 6 |
| Roll (shop) | Filling every shop slot from the pool. | `game-spec.md` 6.2 |
| Copies the player can be offered | The copies in the pool of every unit but those a player owns at 3★: what that player's shop rolls and Gift units draw from. Councils draw from the whole pool. | `design.md` 8; `game-spec.md` 6.2 |
| Refresh | The free roll at the start of a PvP or PvE round. A locked shop isn't refreshed. | `game-spec.md` 6.3 |
| Reroll (shop) | A paid roll, or one of the player's free ones. | `game-spec.md` 6.3 |
| Lock | Keeps a shop's units through the next refresh, until the player turns it off. | `game-spec.md` 6.3 |
| Bench | A player's 9 bench slots for units that aren't on the board. | `game-spec.md` 5 |
| Board (player's) | The player's half of the grid, in their own perspective, holding at most `level` units. See section 11. | `game-spec.md` 5 |
| Board place | A (column, row) on a player's board. | `game-spec.md` 7.4 |
| Owned unit | A unit a player has on their bench or board: a unit id, a star level, a numeric id and its items. Waiting units aren't owned units. | `game-spec.md` 5, 7.2 |
| Waiting units | Units a player gained with no room on the bench. They wait, oldest first, for a free slot or a merge, and don't fight. | `game-spec.md` 7.2 |
| Gain (a unit) | To receive a 1★ unit by buying it, from the starting kit, a Council or a Gift: it merges, goes on the bench, or waits. | `game-spec.md` 7.2 |
| Merge | Three copies of a unit at the same star level becoming one copy a star higher. | `game-spec.md` 7.3 |
| Waiting merge | A merge held back during the fight phase, because a copy is on the board, and made when the fight phase ends. | `design.md` 8; `game-spec.md` 7.3 |
| Star level | 1★, 2★ or 3★. | `design.md` 7 |
| Level (player) | A player's level, from 1 to 9: the number of units they may have on the board, and the shop odds they roll with. See section 11. | `design.md` 8 |
| XP | Experience points towards the next level. | `game-spec.md` 8.3 |
| Income | The gold paid for each PvP and PvE round: interest, then base income. | `game-spec.md` 8.1 |
| Interest | Gold paid for the gold a player holds, up to a cap. | `game-spec.md` 8.1 |
| Fight gold | Win and streak gold from a PvP fight, paid when the fight phase ends. | `game-spec.md` 8.2 |
| Loot | What a PvE round gives every living player: components, sometimes gold, and at 4-7 a Smith's Tongs. | `game-spec.md` 9.7 |
| Starting kit | The 1★ unit, the item component and the Smith's Tongs each player is given before 1-1. | `game-spec.md` 9.1 |
| Filling the board | Before each fight, bench units moving onto the board up to the player's level. | `game-spec.md` 7.6 |

## 3. Board, positions and geometry

| Term | Meaning | Defined in |
|---|---|---|
| Hex | One cell of the grid. Only one unit can stand on a hex. | `sim-spec.md` 5 |
| Board (fight's) | The whole grid of a fight, 7 columns by 8 rows, both halves. See section 11. | `sim-spec.md` 5 |
| Half | One team's 4 rows of the board: rows 0–3 for team A, 4–7 for team B. | `sim-spec.md` 5 |
| Team | A or B: one of the two sides in a fight. In a PvP fight, the first player of the pair is team A; in a PvE fight, the player is. | `sim-spec.md` 5; `game-spec.md` 9.4 |
| Own perspective | A team's own view of the board: columns 0–6 from left to right, row 0 at the back and row 3 at the front. Every geometric choice is made in the acting team's own perspective. | `sim-spec.md` 5 |
| Board coordinates | Positions on the whole board, as team A sees it. Team B's own positions are mirrored into them. | `sim-spec.md` 5 |
| Front row, back row | A team's row 3 and row 0 in its own perspective, where its units are placed. | `sim-spec.md` 5, 12.5 |
| Placement (unit) | A unit as it is put on the board for a fight: unit id, star level, column, row, items, and the One Ring's Corruption on its bearer (`PlacedUnit`). See section 11. | `sim-spec.md` 14 |
| Distance | Hex distance between two hexes. | `sim-spec.md` 5 |
| Adjacent, next to | At distance 1. The docs use both, with the same meaning. | `sim-spec.md` 5 |
| Neighbours | The 6 hexes adjacent to a hex, in a fixed direction order. | `sim-spec.md` 5 |
| Within *n* hexes | At distance *n* or less. | `sim-spec.md` 10.3 |
| In range | At a distance no greater than the unit's Range from its target. | `sim-spec.md` 9 |
| Free hex | A hex on the board with no living unit on it, not claimed by a moving or dashing unit, nor by a dash, swap, throw or pull still to set off. | `sim-spec.md` 10.4 |
| Claim | To reserve a hex for a move, dash or displacement so that no other unit can take it. A moving unit stands on the hex it has claimed. An ability's dash claims its destination at the cast, while the caster stays on its own hex until the release, and so do a swap its two hexes, a throw its landing hex and a pull the hex it drags its unit to. | `sim-spec.md` 10.4, 10.6, 11 |
| Tie-break | The fixed order that settles ties: lower row, then lower column in the acting team's perspective, then lower action slot. | `sim-spec.md` 5 |
| Facing direction | The neighbour direction closest to the target, used for cones. | `sim-spec.md` 10.4 |
| Line | Hexes on a straight hex line from the caster through its target and beyond it. | `sim-spec.md` 10.4 |
| Cone | The 6 hexes in front of the caster in its facing direction. | `sim-spec.md` 10.4 |
| Area | A hex and every hex within *r* of it. | `sim-spec.md` 10.3 |
| Bounce | A chain of hits, each on the nearest enemy not yet hit within a jump of the last. | `sim-spec.md` 10.4 |
| File | A Captain's band of hexes straight in front of it and behind it, in its team's own perspective and across the whole board, whose centres are no more than half a hex to its left or right. Not *column* or *lane*. | `design.md` 4; `sim-spec.md` 5 |
| Large | A tag for Treebeard, Sauron, the Olog-hai, Shelob and the big monsters. Large units still take up one hex, and can't be displaced. | `design.md` 4; `sim-spec.md` 10.6 |
| Knockback direction | The neighbour direction closest to the line from a knockback's origin through the unit it pushes, in the caster's perspective, found by a whole-number dot product. | `sim-spec.md` 10.4 |

## 4. Time and acting

| Term | Meaning | Defined in |
|---|---|---|
| Tick | The sim's time step, a thirtieth of a second. | `sim-spec.md` 6.1 |
| Tick 0, combat start | The tick that only sets up the fight. Units start acting at tick 1. | `sim-spec.md` 6.2 |
| Normal time | Ticks 0 to 899. | `sim-spec.md` 6.1 |
| Overtime | Ticks 900 to 1349, in which each full second raises damage and Attack Speed and cuts healing, shields and the duration of stuns and slows. | `sim-spec.md` 6.1, 9.1 |
| Every second | On ticks 30, 60, 90 and so on. | `sim-spec.md` 6.4 |
| Action slot | A unit's rank within its team, which sets its place in the action order. Called *slot* in the specs and code. See section 11. | `sim-spec.md` 6.3 |
| Action order | The order units act in each tick: by action slot, with the team the generator picks first for that tick going first within each slot. | `sim-spec.md` 6.3 |
| Act | A unit's turn in the tick: cast, find a target, attack or move. | `sim-spec.md` 6.4 |
| Busy | Unable to act because the unit is moving, winding up, dashing, recovering or being displaced. A busy unit isn't stunned. | `sim-spec.md` 6.4, 10.6 |
| Queue | Everything due on a later tick, such as blows, projectiles, landings, dash departures and delayed steps, resolved at the start of that tick in a fixed order. | `sim-spec.md` 6.4 |
| Due | Scheduled in the queue for a given tick. | `sim-spec.md` 6.4 |
| Living | Alive: Health above 0. A living unit counts towards a fight going on, summons included. | `sim-spec.md` 9.1, 13 |
| Move | One hex of movement, taking 15 ticks, and the verb for it. The unit claims the hex as it starts. See *step* in section 11. | `sim-spec.md` 11 |
| Seeded generator | A random number generator started from a seed: a fight's mulberry32, or each game-layer stream's SHA-256. | `sim-spec.md` 4; `game-spec.md` 4 |
| Roll (chance) | One draw from the generator against a chance, such as a dodge or crit roll. It succeeds when `rng() < chance`. | `sim-spec.md` 4 |
| Golden hash | A hash of the event logs of a kind of fight, keyed by its name such as `mirrors`, or of a whole bot game, pinned in a test snapshot so that a change that alters fights or games shows. Every snapshot entry in the sim's and the server's tests is one. | `sim-spec.md` 15 |
| Golden trailer | The `Golden:` line with the other trailers at the end of a commit message, naming each golden hash the commit changes, by its key, and saying why. CI checks each commit of a pull request for it. | `sim-spec.md` 15 |

## 5. Stats, attacks and damage

| Term | Meaning | Defined in |
|---|---|---|
| Health | A **unit's** life. Max Health is its cap. Not the same as a player's HP. | `design.md` 7 |
| Stat template | The base stats of a role: Tank, Bruiser, Fighter, Skirmisher, Archer, Caster or Support. Each unit names its own; its classes don't choose it. | `design.md` 5; `sim-spec.md` 7.2 |
| Bruiser | The stat template for units that hold the front by hitting: more Health and damage than a Tank, less Armor and Magic Resist. | `design.md` 5; `sim-spec.md` 7.2 |
| Support | The ranged stat template that casts early from the second row. | `design.md` 5; `sim-spec.md` 7.2 |
| Melee template, ranged template | Tank, Bruiser, Fighter and Skirmisher are melee templates, whose units strike with blows at any Range; Archer, Caster and Support are ranged templates, whose units fire projectiles. | `design.md` 5; `sim-spec.md` 7.2 |
| Melee unit, ranged unit | A unit that strikes with blows, or fires projectiles: by its template, or for a monster or summon by its Range (blows at 1). | `sim-spec.md` 9 |
| Long melee | A melee unit with Range 2 striking with blows from 2 hexes, such as Éomer. Not *reach*, which is a verb. | `design.md` 7; `sim-spec.md` 9 |
| Resist | Armor or Magic Resist. | `design.md` 7 |
| Basic attack | An attack made on the Attack Speed timer: a blow for melee units, a projectile for ranged ones, whatever their Range. | `sim-spec.md` 9 |
| Fire (an attack) | The moment a basic attack starts, when the cooldown is ready. Mana and stacks are gained then. | `sim-spec.md` 9 |
| Cooldown | The time until a unit's next basic attack. Once it has passed, the cooldown is up. | `sim-spec.md` 9 |
| Blow | A melee basic attack's hit, landing a fixed time after the attack fires. | `sim-spec.md` 9 |
| Projectile | Something flying to its target, such as an arrow, stone or bolt. It follows its target and lands when it arrives. | `sim-spec.md` 9, 10.6 |
| Hit | A blow, projectile or ability hit arriving at its target, when dodge, crit and damage are worked out. | `sim-spec.md` 9 |
| Land | For a blow, projectile or ability, to reach its target and take effect. | `sim-spec.md` 9, 10.6 |
| Wasted | A basic attack's blow or projectile that doesn't land. A melee blow is wasted if, when it lands, the attacker or target has died, or the target has become untargetable or left the attacker's Range. A projectile is wasted only if its target is dead or untargetable on arrival: it still lands if its attacker has died. See *wasted, missed, dodged, interrupted* in section 11. | `sim-spec.md` 9 |
| Dodge | A successful dodge roll: the basic attack deals no damage and triggers no on-hit effects. Abilities can't be dodged. | `sim-spec.md` 9 |
| Crit | A successful crit roll: the damage is multiplied by Crit Damage. | `sim-spec.md` 9 |
| On hit | Effects triggered by a basic attack hitting, such as the Oakenshield's. | `sim-spec.md` 9 |
| Damage type | Physical (reduced by Armor), magic (reduced by Magic Resist) or true (not reduced). | `design.md` 7; `sim-spec.md` 9.1 |
| Damage kind | Where damage came from: `attack`, `ability`, `trait` or `item`. | `sim-spec.md` 14 |
| Item damage | Damage an item deals by itself, such as the Oakenshield's and the Dragon-helm's, of kind `item`. It can't crit or be dodged. | `sim-spec.md` 12.4 |
| Damage pipeline | The fixed sequence every damage goes through: raw, amplified, reduced, final. | `sim-spec.md` 9.1 |
| Damage amp | A percent increase to damage dealt. Amps add together. | `sim-spec.md` 9.1 |
| Damage reduction | A percent decrease to damage taken, applied after resists. Reductions add together, up to 100%. See *reduction* in section 11. | `sim-spec.md` 9.1 |
| Absorbed | The part of damage a shield takes instead of Health. | `sim-spec.md` 9.1 |
| Source | The unit that deals damage, a heal or a status. | `sim-spec.md` 14 |
| Kill | Dealing the damage that brings a unit's Health to 0 or below, or executing it. | `sim-spec.md` 10.3, 12.4 |
| Mana | What fills towards an ability. Always a whole number, capped at max mana. | `sim-spec.md` 10.1 |
| Full mana | Mana at or above max mana. The unit casts at its next act. | `sim-spec.md` 10.1 |
| Heal | Restoring Health, never above max Health. Overtime cuts it, and so does Wounded. | `sim-spec.md` 9.2 |
| Stack | One instance of a bonus that builds up, such as an Archer's or a Grond's Attack Speed. Most belong to a unit and last a fight; the breeding pits' stacks belong to the player and last the game. | `design.md` 4, 6 |
| Mana drain, drain | An effect that takes mana from a unit, never below 0 (`drainMana`, Gríma's). Not damage, a status or a control effect. Also the sim's event for it (`drain`). See *drain* in section 11. | `design.md` 7; `sim-spec.md` 10.3, 14 |

## 6. Abilities

| Term | Meaning | Defined in |
|---|---|---|
| Ability | A unit's spell or special move, cast at full mana. | `design.md` 5 |
| Cast | The tick a unit at full mana starts its ability: mana resets to 0, and targets and areas are chosen and locked. | `sim-spec.md` 10.1, 10.6 |
| Caster | The unit casting an ability. | `sim-spec.md` 10 |
| Wind-up | The time between the cast and the release: the ticks from the cast to the one before the release. The caster is busy and stays on its hex, unless it is displaced. | `sim-spec.md` 10.6 |
| Interrupt, interrupted (cast) | A stun taking hold on a caster during its wind-up stops the cast: nothing of it happens, as if it had never been cast, and its mana goes back to full. Also the sim's event for it (`interrupt`). Not *cancelled*, which the docs don't use. See *wasted, missed, dodged, interrupted* in section 11. | `design.md` 7; `sim-spec.md` 10.6, 14 |
| Release | The end of the wind-up: strikes land, projectiles and lobs leave, dashes, charges and swaps set off, a thrown unit is lifted, and a pulled unit sets off. | `sim-spec.md` 10.6 |
| Delivery | How an ability reaches enemies: `strike`, `projectile` or `lob`. Dashes and charges are strikes timed by their movement. | `sim-spec.md` 10.5, 10.6 |
| Strike | A delivery whose effects land at the release, or as the dash or charge before them arrives. | `sim-spec.md` 10.6 |
| Lob | A delivery that lands on its locked hexes a fixed time after the release, whatever the distance. | `sim-spec.md` 10.6 |
| Dash | Fast movement to a chosen hex, from an ability, a Burglar's leap at tick 0 or a Rider's flank charge. The umbrella term for leaps and charges too. | `sim-spec.md` 10.4 |
| Charge | (1) An ability's ride along a line, striking each enemy on it as it reaches them (`dashThroughLine`). (2) A Rider's flank charge. See section 11. | `sim-spec.md` 10.6, 12.3 |
| Slide | A dash away from the enemies that looses arrows on the way (Legolas's Shield-surf). | `sim-spec.md` 10.4, 10.6 |
| Leap | A Burglar's dash next to its target at tick 0. See section 11. | `sim-spec.md` 12.3 |
| Set off | To start a dash or charge: the unit's hex becomes the destination. | `sim-spec.md` 10.4 |
| Arrive | To finish a dash. What waits on the dash lands then. | `sim-spec.md` 10.6 |
| Caster's part | The cast up to the release, the dash's arrival, the charge's last hex, the pulled unit's arrival or the last hit, whichever comes last. | `sim-spec.md` 10.6 |
| Recovery | The short time after the caster's part during which the caster is still busy. | `sim-spec.md` 10.6 |
| Ready (unit) | The tick a caster or dasher acts again, after its recovery. See section 11. | `sim-spec.md` 10.6 |
| Ability step | One part of an ability: a selector and its effects. See *step* in section 11. | `sim-spec.md` 10.3 |
| Selector | What an ability step picks at the cast: a unit selector or a hex selector. | `sim-spec.md` 10.3 |
| Unit selector | A selector that locks units, which the ability step reaches wherever they now stand. | `sim-spec.md` 10.3 |
| Hex selector | A selector that locks hexes, reaching the units standing on them when the ability step lands. | `sim-spec.md` 10.3 |
| Lock | To fix, at the cast, the units or hexes an ability step will reach. | `sim-spec.md` 10.3, 10.6 |
| Effect | What a step does to each unit it reaches: damage, stun, slow, shield, heal, buff, reduction, untargetable, stun immunity, dash, summon, delay, taunt, silence, knockback, swap, throw, pull, execute, mana drain, Despair, Grace or poison. | `sim-spec.md` 10.3 |
| Displacement, displace | An ability moving a unit to another hex, not by the unit's own move or dash: a knockback, a swap, a throw or a pull. The unit takes its new hex as it sets off and is busy until it arrives. Large units can't be displaced. An enemy's displacement is a control effect; a swap, an ally's, isn't. Also the sim's event for it (`displace`). | `design.md` 7; `sim-spec.md` 10.6, 14 |
| Knockback, knock back | A displacement pushing an enemy up to a number of hexes straight away from the caster, or from where its charge started, stopping before a hex that isn't free. The client's small push on every hit (`viewer-spec.md` 5) moves no unit and isn't one. | `design.md` 7; `sim-spec.md` 10.4, 10.6 |
| Swap | A displacement in which the caster and an ally trade hexes (Sam's). | `design.md` 7; `sim-spec.md` 10.6 |
| Throw (effect) | A displacement that lifts an enemy and lands it with the ability's lob on a hex chosen at the cast (Treebeard's). See *throw* in section 11. | `design.md` 7; `sim-spec.md` 10.4, 10.6 |
| Pull | A displacement that drags an enemy to a hex next to the caster, chosen and claimed at the cast, the rest of the ability step landing as it arrives (the Olog-hai's). | `design.md` 7; `sim-spec.md` 10.4, 10.6 |
| Landing hex | Where a throw lands its unit: the free hex nearest the cluster the ability chose, claimed at the cast. | `sim-spec.md` 10.4 |
| Execute | An effect after an ability's damage: a unit left alive below a percent of its max Health dies at once, past any shield, as the caster's kill. Not damage, and not a control effect. | `design.md` 7; `sim-spec.md` 10.3 |
| Reach | For an ability step, to arrive at a locked unit or hex and apply its effects. | `sim-spec.md` 10.6 |
| Missed | A locked unit that an ability step doesn't reach, because it has died or, for an enemy, become untargetable, or because it stepped out of a locked hex. See section 11. | `sim-spec.md` 10.6 |
| Multi-hit | A damage effect with several hits, 3 ticks apart: Volley and My precious. | `sim-spec.md` 10.6 |
| Struck, loosed | A multi-hit's hit leaving the caster: struck for a blow, loosed for an arrow. | `sim-spec.md` 10.6 |
| Delayed step | A step that runs a set time after the release, and selects when it runs. | `sim-spec.md` 10.6 |
| Aims | What a `cast` event says each ability step locked and when it lands, so the client can show it. | `sim-spec.md` 14 |
| Passive | An always-on rule attached to a unit (the Witch-king's). | `sim-spec.md` 10.3 |
| Building block | A selector, effect or passive that abilities are written from in data. | `sim-spec.md` 10.3 |
| Mechanic | Engine work that content needs and the sim or the game doesn't have yet: a building block, a status, a trait's rule, a passive or a rule outside fights. Content brings at most one new mechanic. | `content-checklist.md` 2 |
| Complexity budget | The limits new content keeps to: one new mechanic, the ability steps, effects and text a unit's ability may have, the traits a unit may have, and a trait's breakpoints, spare and text. | `content-checklist.md` 2 |
| D, S, H | The base values for ability damage, shields and heals. An ability's number is a multiple of one. | `design.md` 5; `sim-spec.md` 10.2 |
| Cost factor, star factor | The multipliers that scale an ability's value by the unit's cost and star level. | `sim-spec.md` 10.2 |
| Summon | A unit created during a fight: Orc grunts and the Eye's Nazgûl. Summons don't count towards traits or as survivors. Also the effect that creates one. | `sim-spec.md` 7.5, 10.3, 12.6 |
| Monster | A unit on a PvE board: no traits, always 1★, stats given directly, and a cost only for scaling its ability, never a shop cost. | `sim-spec.md` 7.6; `game-spec.md` 9.8 |

## 7. Statuses

| Term | Meaning | Defined in |
|---|---|---|
| Status | A state on a unit, timed except for a fight-long buff: stun, stun immunity, silence, taunt, slow, reduction, buff, untargetable, Despair, Grace, poison or Wounded. Shields follow their own rules. A displacement isn't a status. | `sim-spec.md` 12.1 |
| Control effect | A stun, a silence, a taunt or an enemy's displacement (a knockback, a throw or a pull): what a Hobbit's stout heart shrugs off. Only a stun interrupts. Despair, a mana drain, poison and Wounded aren't control effects. | `design.md` 7; `sim-spec.md` 12.1, 12.3 |
| Poison, poisoned | Shelob's: a status under which a unit takes ability damage every 1 s for its duration (`ABILITIES.poisonTickSeconds`), a value worked out as it landed, through the queue, and is Wounded while it lasts. Once landed it is the unit's: it goes on if its source falls or the unit becomes untargetable. Its damage never crits and can't be dodged. Several add up. Not a control effect. Also the effect that gives it (`poison`). | `design.md` 5, 7; `sim-spec.md` 9.1, 10.3, 10.6, 12.1 |
| Wounded | From Shelob's poison: a status that cuts every heal a unit receives by a percent, after overtime's cut. A unit has one: a new one keeps the stronger percent and the later end. It doesn't touch shields, and a Grace still saves. Not a control effect. | `design.md` 7; `sim-spec.md` 9.2, 12.1 |
| Despair | A status that cuts all the damage a unit deals by a percent, subtracted from its damage amps; only the strongest applies (the Mouth of Sauron's). Not a control effect. | `design.md` 7; `sim-spec.md` 9.1, 12.1 |
| Silence | Can't start a cast; mana still fills, and the unit attacks and moves. It doesn't stop a cast already winding up. | `design.md` 7; `sim-spec.md` 12.1 |
| Taunt | The taunted unit's target is its taunter, ahead of every other targeting rule, while it lasts. A newer taunt replaces the older; it ends early when the taunter dies or becomes untargetable to the unit. However it ends, the unit drops its target and chooses afresh. | `design.md` 7; `sim-spec.md` 8, 12.1 |
| Taunter | The unit whose taunt a taunted unit is under (`taunter` in `combat.state`). | `sim-spec.md` 12.1 |
| Stun | No moving, attacking or casting. One that takes hold during a wind-up interrupts the cast. Moves already under way still finish, and so do abilities that have gone off: dashes, charges, later hits and what is in flight. | `sim-spec.md` 10.6, 12.1 |
| Stun immunity | New stuns are ignored, so they interrupt nothing. | `sim-spec.md` 12.1 |
| Slow | Lower Attack Speed. Only the strongest slow applies. | `sim-spec.md` 12.1 |
| Reduction (Armor, Magic Resist) | A status lowering Armor or Magic Resist by a percent. Only the strongest of each applies. See section 11. | `sim-spec.md` 12.1 |
| Buff | A stat bonus, timed or fight-long. Buffs add together. | `sim-spec.md` 12.1 |
| Fight-long | Lasting until the fight ends, with no expiry tick. | `sim-spec.md` 12.4 |
| Shield | An amount that absorbs damage before Health, with its own expiry. | `sim-spec.md` 12.1 |
| Untargetable | Can't be chosen as a target or hit by enemy abilities, and blows and projectiles at it are wasted. | `sim-spec.md` 12.1 |
| Targetable | Not untargetable, as the attacker sees it. The One Ring's bearer is targetable to the Eye's Nazgûl and to the Nazgûl hunting it, and an ally to its bearer in Betrayal. | `sim-spec.md` 9, 12.3 |
| Invisible | The One Ring's untargetability on its bearer at the start of a fight. The Eye's Nazgûl and the Nazgûl hunting the bearer see through it. | `design.md` 9; `sim-spec.md` 12.3, 12.6 |
| Expiry | The tick a status or shield is removed: at the start of that tick. | `sim-spec.md` 12.1 |
| Continuous effect | An effect on units within a radius of a living source, updated every tick: the Phial of Galadriel and Narya. Called *auras* in code (`combat/modifiers.ts`). The Nazgûl slow, the Nazgûl trait's old effect, is gone. | `sim-spec.md` 12.4, 12.7 |
| Grace | A status holding a heal (Arwen's Evenstar's): the next damage that would bring the unit to 0 Health or below leaves it at 1 Health instead, and the Grace ends and heals it. Only damage spends it, so an execute goes through it. Not a shield, a heal or a control effect. Also the effect that gives it (`grace`). | `design.md` 5, 7; `sim-spec.md` 9.1, 10.3, 12.1 |
| Save, saved (Grace) | A Grace taking effect: the unit is left at 1 Health and healed, with no death and no kill. The `damage` event that would have killed it names the Grace's source in `savedBy`. Elsewhere *save* keeps its everyday sense (saved gold, a saved setting). | `design.md` 7; `sim-spec.md` 9.1, 14 |

## 8. Traits

| Term | Meaning | Defined in |
|---|---|---|
| Trait | An origin or a class, with bonuses at breakpoints. | `design.md` 4 |
| Origin | A unit's race or faction trait. Each unit has one. | `design.md` 4 |
| Class | A unit's role trait. Each unit has one or two. | `design.md` 4 |
| Unique trait | An origin with one unit and one breakpoint: Ent and Dark Lord. | `design.md` 4 |
| Count (trait) | The number of distinct unit ids on a team with the trait, plus one for each crest. A unit id also has Nazgûl if any copy of it on the board wears a Ring of the Nine. Summons and monsters don't count. | `sim-spec.md` 12.2 |
| Breakpoint | A count at which a trait's bonus starts or grows. | `design.md` 4 |
| Spare (trait) | A trait's members beyond its top breakpoint, so two players can both build it. A unique trait needs none. | `design.md` 4; `content-checklist.md` 2 |
| Active | A trait whose count has reached its first breakpoint. | `sim-spec.md` 12.2 |
| Trait level | Which of a trait's breakpoints is active. See *level* in section 11. | `sim-spec.md` 12.2, 14 |
| Crest | A Gift that counts as one more unit towards a trait, as long as the team has at least one unit with it. | `design.md` 9; `sim-spec.md` 12.2 |
| Orc grunt | The Mordor trait's and Gothmog's summon, its origin Mordor. | `sim-spec.md` 7.5 |
| Stout hearts | The Hobbit trait's effect: each Hobbit shrugs off the first control effects an enemy puts on it in a fight. | `design.md` 4; `sim-spec.md` 12.3 |
| Shrug, shrug off | For a Hobbit with stout hearts, to spend one of its shrugs so that a control effect doesn't take hold, the rest of the ability still landing. Also the count it has left (*shrugs*) and the sim's event for it (`shrug`). | `design.md` 4; `sim-spec.md` 12.3, 14 |
| Forge of Erebor | The Dwarf trait's forge, which makes a player item components across a game from its heat. | `design.md` 4; `game-spec.md` 9.4, 9.9 |
| Heat | The forge of Erebor's counter, belonging to the player (`forgeHeat`): raised at the start of each round's own fight while the Dwarf trait is active, never lost, and spent on components. | `design.md` 4; `game-spec.md` 5, 9.4, 9.9 |
| Breeding pits | The Isengard trait's effect: the pits gain stacks at the start of each round's own fight while the trait is active, which the player keeps for the game (`pitsStacks`), and each stack gives Isengard units Health and damage while the trait is active. | `design.md` 4; `sim-spec.md` 12.3; `game-spec.md` 5, 9.4 |
| Feeding the carry | The Sage trait's effect: when a Sage's ability goes off, the fed unit gains mana. *Carry* is the unit a player gives the items to, as in a Captain's file lifting "the carries behind it"; the unit a Sage's mana actually reaches is the *fed unit*. Also the sim's event for it (`feed`). | `design.md` 4; `sim-spec.md` 12.3, 14 |
| Fed unit | The unit a team's Sages feed: its living non-Sage unit holding the most items, by the prey's ties, chosen as each Sage's ability goes off. | `design.md` 4; `sim-spec.md` 12.3 |
| Tide of battle | The Rohan trait's effect: an Attack Speed stack for Rohan units each time a non-summon unit falls, on either side. | `design.md` 4; `sim-spec.md` 12.3 |
| Growing power | The Istari trait's effect: an Ability Power stack for every living Istari ally each time an Istari's ability goes off. | `design.md` 4; `sim-spec.md` 12.3 |
| Hunters of the Ring | The Nazgûl trait's effect: the Nazgûl go for their prey, deal it more damage and see through the One Ring's invisibility. | `design.md` 4; `sim-spec.md` 12.3 |
| Prey | The enemy a team's Nazgûl hunt: the One Ring's bearer, else the enemy holding the most items, chosen at tick 0 and again when it dies. Never a summon. Also the sim's event for it (`prey`). | `design.md` 4; `sim-spec.md` 12.3, 14 |
| Flank charge | The Rider trait's effect: from 2 seconds into a fight, each Rider's one charge at the farthest enemy within 3 hexes, or else its target, with bonus damage on arrival. It isn't an ability. | `design.md` 4; `sim-spec.md` 12.3 |

## 9. Items, Gifts and rings

| Term | Meaning | Defined in |
|---|---|---|
| Item | A component, a combined item or a Ring of Power. A unit holds up to 3. | `design.md` 6 |
| Component | One of the six basic items. | `design.md` 6 |
| Combined item | An item made from two components by a recipe. | `design.md` 6 |
| Recipe | The pair of components that makes a combined item. | `design.md` 6 |
| Lone component | A component on a unit that hasn't yet combined. A unit never holds more than one. | `design.md` 6 |
| Holder (item) | The unit that holds an item. See section 11. | `sim-spec.md` 12.4 |
| Player's items | The items a player holds that aren't on a unit. | `game-spec.md` 5, 7.7 |
| Give (an item) | To move an item from the player's items onto a unit. Only selling the unit or Smith's Tongs take it off again. | `game-spec.md` 7.7 |
| Take off (items) | To move every item a unit holds back to the player's items, in the order it held them: what selling the unit and Smith's Tongs do. Not used of the One Ring, which is moved by giving it to another bearer. | `design.md` 6; `game-spec.md` 7.5, 7.7 |
| Smith's Tongs | A player's tool for taking off every item one of their units holds while keeping the unit. A count on the player (`tongs`), not an item: it takes no item slot and never combines. Each use spends one. | `design.md` 6; `game-spec.md` 7.7 |
| Gift | One of the Gifts of Lothlórien: a lasting bonus a player picks. | `design.md` 9 |
| Tier (Gift) | Silver, Gold or Mithril. See *tier* in section 11. | `design.md` 9 |
| Offer | The 3 Gifts of a tier a player chooses between. | `game-spec.md` 9.10 |
| Pick | To take one option: a Gift from an offer, or a unit from a Council. | `game-spec.md` 9.6, 9.10 |
| Automatic pick | A random pick made for a player who hasn't picked when time runs out. It never takes the One Ring. | `game-spec.md` 9.6, 9.10 |
| Lasting Gift | A Gift that keeps acting outside fights after it is picked: free rerolls, shop odds, interest or XP each round. | `game-spec.md` 9.10 |
| Row Gift | A Gift whose stats reach only the units in one row: Shield Wall the front row, High Ground the back row. | `sim-spec.md` 12.5 |
| Record (Gift) | What one of a player's Gifts has given so far: gold, XP, free rerolls, items and units (`giftRecords`). Only shown, never read by the game. | `game-spec.md` 9.10 |
| Gift event | A fight's `gift` event, naming a Gift that acted at tick 0 and the units it acted on. | `sim-spec.md` 12.5, 14 |
| The One Ring, the Ring | The single Ring per game that grows stronger and more dangerous the longer it is worn. | `design.md` 9 |
| Holder (One Ring) | The player who has the One Ring. See section 11. | `game-spec.md` 9.11 |
| Bearer | The unit that wears the One Ring, or a Ring of Power. | `design.md` 9; `sim-spec.md` 12.6, 12.7 |
| Ring state | Where the One Ring is: waiting for a Council, offered in one, held by a player, or destroyed. | `game-spec.md` 9.11 |
| Corruption | The One Ring's counter, rising in the PvP and PvE rounds it has a bearer, every other such round for a Hobbit bearer. It belongs to the Ring, not the unit. | `design.md` 9; `game-spec.md` 9.11 |
| Corruption tier | One of the bands of Corruption: Boon, Burden, Grip, Betrayal and Consumed. | `design.md` 9 |
| Drawback level | The Corruption the drawbacks act at: the Corruption, or 2 lower with Sam next to the bearer. See *level* in section 11. | `sim-spec.md` 12.6 |
| Equip itself | A held Ring with no bearer going to a random unit on the holder's board before the fights. | `game-spec.md` 9.11 |
| The Eye's Nazgûl | The summon the other team gets in a fight against the One Ring's bearer. | `sim-spec.md` 12.6 |
| Destroyed, stolen, consumed | The ways the One Ring leaves a holder: thrown into Mount Doom, taken by an opponent's surviving Gollum, or eating its bearer at full Corruption. | `design.md` 9; `game-spec.md` 9.11 |
| Ring of Power | One of the Three, the Seven or the Nine: an item that takes an item slot, never combines, and at most one per unit. The One Ring is not a Ring of Power. | `design.md` 9 |
| Wear | To hold a ring as an item (for a Ring of Power) or bear it (for the One Ring). | `design.md` 9 |
| Kin | The origins a Ring of Power favours: Elf and Istari for the Three, Dwarf for the Seven. | `design.md` 9 |
| Supply | The Rings of Power not on a Council option, in a player's items or on a unit. | `game-spec.md` 9.12 |

## 10. Online play and the client

| Term | Meaning | Defined in |
|---|---|---|
| Lobby | A group of 8 seats that people join before a game. | `server-spec.md` 7 |
| Lobby host | The person who created the lobby and can start it. See *host* in section 11. | `server-spec.md` 2 |
| Open lobby | A lobby its lobby host has opened: the menu lists it until it starts, while it has a free seat and its lobby host. Any other is unlisted, and joined with its code. | `server-spec.md` 7 |
| `Host` | The interface that gives the browser-safe server code its time and randomness. See section 11. | `server-spec.md` 4 |
| Web origin | A web page's scheme, host name and port, such as `https://tactics.example.com`, which a browser sends in a WebSocket upgrade's `Origin` header. The game server opens WebSockets only for the page's own web origin and those in `ALLOWED_ORIGINS`. See *origin* in section 11. | `server-spec.md` 9 |
| Seat | One of a lobby's or game's player positions, numbered from 0. A person or a bot plays it. | `server-spec.md` 5.2 |
| Match runner, match | What runs one game on the game server: its steps, timers, bots and Ready votes (`Match`). | `server-spec.md` 5 |
| Match step | What the match is in: `council`, `planning`, `fight` or `over`. See *step* in section 11. | `server-spec.md` 5.1 |
| Fight step | The match step `fight`: the game is in its fight phase while people watch the round's fights, until its time runs out or every connected person still in the game has finished watching. | `server-spec.md` 5.1, 5.3 |
| Ready (vote) | A person's vote to end the current match step early. See section 11. | `server-spec.md` 5.1 |
| View | What one seat is sent of the game, without the hidden information. | `server-spec.md` 6 |
| Match record | The seed, the seats and the match's inputs, in order: what plays a match again, bots and all (`MatchRecord`). | `server-spec.md` 13.1 |
| Match input | One thing that moved a match on and is kept in its record: its start, a person's action, Ready, connecting or disconnecting, leaving, a step's time running out, or a step the bots played once every person was out (`MatchInput`). | `server-spec.md` 13.1 |
| Error report, game report | What the server or a page records when something goes wrong: the versions, where the game was, the error and, from the server only, the match record (`GameReport`). | `server-spec.md` 13.3 |
| Fingerprint | A short hash of a game's state, in a game report, which playing its match record again should reach. | `server-spec.md` 13.3 |
| Key art | The menu's picture of heroes before the Balrog, rendered from the game's models (`public/key-art/menu.webp`). | `server-spec.md` 10 |
| News, post | The menu's news, behind its News button: posts written by hand for the people who play, newest first, with one for each released version in `CHANGELOG.md` and maybe one for the unreleased version (`NEWS`). A version's post can show at most 3 of the units that version adds. | `server-spec.md` 10 |
| Game version | The game's version, such as 0.2.0: the root `package.json`'s, shown on the menu, raised when a version is released and listed in `CHANGELOG.md`. | `server-spec.md` 10 |
| Game summary | What a server stores of a game that has ended: how it went for each seat, without who sat there (`GameSummary`). Its match record is stored beside it. | `data-spec.md` 2 |
| Account | What a person who signs in has: a name nobody else can have, a profile picture, and the games they play with it. | `accounts-spec.md` 1 |
| Profile picture | The character's head an account shows as, chosen from a fixed list (`PICTURES`). | `accounts-spec.md` 3 |
| Profile menu | What the picture in the menu's top right corner opens: match history, settings, and changing the picture and name. For a guest, their name and settings. | `server-spec.md` 10 |
| Unnamed sign-in | Someone back from Discord whose Discord ID has no account yet, while they choose a name. | `accounts-spec.md` 2 |
| Guest | A person playing without an account, under a name they type. | `accounts-spec.md` 1 |
| Past game, match history | A stored game an account had a seat in, and the profile menu's list of them (`PastGame`). Practice games aren't in it. | `accounts-spec.md` 8 |
| Rating | A number for how well an account does against the people and bots it plays, 1500 for a new player. | `ratings-spec.md` 2 |
| Rated game | A game that counts for ratings: at least two people in it have accounts, and it wasn't practice, stopped by the server or called off. | `ratings-spec.md` 3 |
| Provisional | Of a rating: from fewer than 5 rated games, and so without a rank. | `ratings-spec.md` 2 |
| Called off | Of a game: everyone left before any person was knocked out. | `ratings-spec.md` 3 |
| Seat token | What a page gets for the seat it takes in a lobby, to rejoin it, and to add its game to an account. | `server-spec.md` 7 |
| Practice game | A game from a chosen seed or a test start, stored but left out of the statistics. | `data-spec.md` 2.2 |
| Played to the end | Of a seat: a person's, with a place, who didn't leave early. Of a game: one with such a seat. | `data-spec.md` 5 |
| Relative damage | What a unit dealt, or took, over the bots' average for its cost, ★ and stage. | `data-spec.md` 5.1 |
| Page count | A total the play page or the server adds to for a day, such as visits or panels opened, tied to nobody. | `data-spec.md` 4 |
| Protocol version | The version of what a client and the server must agree on to play online, a whole number separate from the game version (`PROTOCOL_VERSION`), shown beside it on the menu and listed in `PROTOCOL-CHANGELOG.md`. | `server-spec.md` 8 |
| Handshake | The first exchange on each connection to the server: the client's `hello` with its protocol version, and the server's `welcome` with its own and its build id, after which the client plays, reloads or goes back to the menu. | `server-spec.md` 8 |
| Build id | The id of one build of the client, new with each `vite build` (`dev`, the dev build, for the Vite dev server): built into the bundle, written beside it in `build.json`, and sent by the server that serves it in `welcome`. Two builds can play fights differently within one protocol version. | `server-spec.md` 8 |
| Opening (of a game), for loading | What 1-1's planning can show, which the play page's loading screen waits for before a game: the 1★ models and portraits of the units the starting unit and the first shop can be, 1-1's monsters, the chosen arena, and the item components' and Smith's Tongs' art. Everything else loads behind it. Not the start of a fight, which `design.md` calls its opening. | `game-spec.md` 12, Loading |
| Fights' check | The page's check, before a fight plays, that its replay of the fight from the round's record ends as the result it was sent says; a fight that doesn't isn't played. | `server-spec.md` 10 |
| Ambience (client) | What moves in an arena, such as Mordor's embers, ash and smoke: scenery only, which never changes a fight, and holds still under reduced motion or with the Ambience switch off. | `viewer-spec.md` 3, Ambience |
| Arena (client) | The scenery round the board in the viewer, one of eight the person picks, such as the ruins. It never changes a fight. See section 11. | `viewer-spec.md` 3 |
| Model | A unit's 3D model for its star level, or a monster's or summon's, which is always its 1★ model. | `viewer-spec.md` 4 |
| Gear model | A unit's 2★ model (`<id>-2.glb`): its 1★ model with one piece of gear added, with the same rig and clips. | `viewer-spec.md` 4 |
| Book model | A unit's 3★ model (`<id>-3.glb`): the unit at its height in the books, on its 1★ model's rig. | `viewer-spec.md` 4 |
| Book pose | A book model's pose from the books, struck in its `moment` clip as its star-up's shell cracks off. | `viewer-spec.md` 4, Star-up |
| Unit card | A unit's own card: its tooltip, the same card in the shop and the Council, for a unit on a board or bench, and in a fight. See section 11. | `viewer-spec.md` 4 |
| Shop card | One of the tiles in the shop's slots, each offering a unit for sale with its portrait, cost, name and traits. Hovering one shows the unit's unit card. See section 11. | `game-spec.md` 12 |
| Trait tracker | The play page's list of the traits on the board on screen, as fights count them, each with its count towards its next breakpoint. | `game-spec.md` 12 |
| Trait highlight | What the play page shows while a trait's line in the trait tracker is hovered or focused: the units on screen that count towards it, and the shop's cards with it, picked out with sigils. | `game-spec.md` 12, The trait highlight |
| Sigil (trait) | The trait highlight's mark: a turning ring in the trait's colour with its icon, on the ground under each unit that counts towards it, and a frame with the trait's badge on each shop card with it. | `game-spec.md` 12, The trait highlight |
| Compendium | The play page's book of reference: a drawer of every unit, trait, item and status, and the rules in short, from the data, with a search, that doesn't pause the game. Its looks are the codex and Lórien, chosen in the Settings. | `game-spec.md` 12, The Compendium |
| Players list | The play page's list of every player in standings order, with their HP, streak and level; a player's row opens their board. | `game-spec.md` 12 |
| Pending (content) | Content in the game that still lacks a piece its definition of done asks for, such as a portrait or a model, or is over its complexity budget, listed with why in `packages/client/test/pending.ts` until it has it. | `content-checklist.md` |
| Near side, far side | The two sides of a fight as drawn: the near side on the half nearer the camera, the person's own on the play page and team A in the fight viewer, and the far side across from it. The near side's health bars are green and square at their end, the far side's red and forked. | `viewer-spec.md` 4 |
| Pawn | A placeholder shape drawn for a unit, monster or summon whose model is missing or still loading. | `viewer-spec.md` 4 |
| Display time | How far a fight's playback has got, in ticks: the last tick processed plus the share of the next one, or below 0 during the lead-in. | `viewer-spec.md` 5 |
| Telegraph | The hexes an enemy ability has locked, lit in the ability's colour through its wind-up and flashing as each lands. | `viewer-spec.md` 5 |
| Big moment | An ability landing on 3 or more enemies at once, or one with a long wind-up landing on at least one: it shakes the camera and brings a hit-stop. | `viewer-spec.md` 5 |
| Hit-stop | A brief hold of some units' clips, which then catch up, for a big moment or a star-up. Nothing else stops, and the fight's clock runs on. | `viewer-spec.md` 4, 5 |
| Lead-in | What a fight shows before tick 0, which display time starts below 0 for: its board standing still, then a turn for each of its Gifts. | `viewer-spec.md` 5 |
| Versus card | What opens a PvP or ghost fight on the play page: both sides' crests, levels and names, over the lead-in's still second. | `game-spec.md` 12.9 |
| Afterglow | The 30 ticks display time runs on after a fight's end, at no more than normal speed, so its effects finish. | `viewer-spec.md` 5 |
| Pose time | The time units' clips follow: display time until the afterglow ends, then running on while the finished fight stays on screen, so a victory plays out. | `viewer-spec.md` 5 |
| Aegis | The shell of light the client draws round a shielded unit, from its first shield until the last expires, is used up or the unit dies: it dims and cracks as damage wears its shields and breaks into shards when it is used up. | `viewer-spec.md` 5 |
| Bloom (heal) | What the client draws on a unit an ability heals as the heal lands: a circle of runes under it, a column of rising light with motes, and its health bar filling. Not a heal from a trait, an item or a Gift. | `viewer-spec.md` 5 |
| Living aura | What the client draws round a unit while a buff, slow or Armor or Magic Resist reduction lasts, each kind its own shape: a buff's circle of runes, column of light and lit armour; a slow's frost, ice spikes and frosted skin; a reduction's scorched, cracked ground, falling flakes and cracked armour. Not a continuous effect, which the sim's code calls an aura. | `viewer-spec.md` 5 |
| Horn (effect) | What the client draws for a cast that rallies the allies round its caster: a blast of light bursting from the caster over the hexes it reaches, a column of light on each ally it rallies and a chain to each enemy it taunts, in place of the ally wave and the shockwave. Not the Horn of Helm Hammerhand, a Gift. | `viewer-spec.md` 5 |
| Hunger (lifesteal) | What the client draws at the feet of a unit whose ability heals it from its damage, from its first bite until a while after its last: a gold ring turning over a pool of light, brighter with each bite. A bite is one of that ability's hits, drawn as a ribbon of gold light torn out of the unit struck into it. | `viewer-spec.md` 5 |
| Signature strike | A cast's blow struck at the enemies' hexes round its caster, in a cone from it or on an area (delivery `strike`), which the client draws as Cataclysm: its hexes heating and cooling to cracks, a trail of fire swept round the caster and a burning shockwave, in place of the shockwave another cast has. | `viewer-spec.md` 5 |
| Spell bolt | An ability's projectile of kind `bolt` flying straight to a unit, not lobbed, such as Alatar's Blue fire, which the client draws as living fire: kindled at the caster's hand, a ball of fire with a wake, and a flame catching on each unit it strikes. | `viewer-spec.md` 5 |
| Unseen (effect) | How the client draws a unit that can't be targeted: it burns away into motes as its status starts, stays only as a faint outline with drifting motes over a dark spot, and forms again as it ends. Not a status of its own: the status is untargetable. | `viewer-spec.md` 5 |
| Iron skin | How the client draws a unit immune to stuns: riveted iron plates of light over its model, a hex of iron round it, and a stun that bounces off flaring the plates with its stars breaking, which the client reads off the cast as the sim emits nothing for it. Not a status of its own: the status is stun immunity. | `viewer-spec.md` 5 |
| Eruption | How the client brings in a summon a unit makes: its hex's seams flash white-hot, a column of fire bursts up and falls back, and the summon rises out of the ground inside it, glowing and cooling. The Eye's Nazgûl, which no unit makes, don't erupt. | `viewer-spec.md` 5 |
| Star-up | What the client plays when a merge takes a unit up a star level: the spent copies' shards gathering into the kept copy, and at 3★ a gold shell that cracks off, before its new model shows. | `viewer-spec.md` 4 |
| Kept copy | In a merge, the copy whose numeric id the merged unit keeps (`game-spec.md` 7.3); its star-up plays where it stands. | `viewer-spec.md` 4 |
| Spent copy | In a merge, a copy that goes into the kept copy and is gone: one from the board or bench, or one that was never there, as one bought; its shards gather into the kept copy in the star-up. | `viewer-spec.md` 4 |
| Livery | The colour a unit's, monster's or summon's `team` material is painted, the same on both sides: a unit's faction's or its own, a monster's its own, and a summon's its faction's. | `viewer-spec.md` 4 |
| Ability sound | A unit's sound for its ability in the play page's fights, in three parts played as the fight reaches each moment: the cast part at the cast, the release part at each release, and the impact part as each hit lands, at a level for each unit that evens out how loud the takes are. | `game-spec.md` 12 |
| Attack family | The kind of weapon a basic attack sounds by in the play page: blade, heavy, spear, beast or wood for melee; arrow, stone or bolt for a shot. | `game-spec.md` 12 |
| Call to arms | The short brass call the play page's music plays as the calm music gives way to the person's own fight, leading into the battle music. The fanfare is only the end-of-game sound for 1st place. | `game-spec.md` 12 |
| Fight link | A link to the fight viewer holding a fight's input and the game's version it was played in, which the play page copies for the fight on screen, for a bug report, and the viewer plays again. | `viewer-spec.md` 6 |
| Performance stats | The panel either page shows while the person has switched it on, with the frame rate and frame times, what the renderer draws, each part of a frame's CPU time, the play page's connection and what the page shows, and Copy stats for a bug report. It only displays, and never changes a fight. | `viewer-spec.md` 6, Performance stats |
| 1% low | In the performance stats, the frame rate of the slowest 1% of the last 5 seconds' frames, at least one, from their average time: how bad the hitches are, which the average frame rate hides. | `viewer-spec.md` 6, Performance stats |
| Round trip, ping | In the performance stats, the time from the play page's `ping` to the server's `pong` with the same id. | `server-spec.md` 8 |
| Chosen seed | A game's seed asked for by the lobby's creator, as with `play.html#bots&seed=7`, which only a server started with `--chosen-seeds` takes, for development. | `server-spec.md` 9 |
| About panel | The play page's panel, opened from the menu, with the notice that the game is an unofficial fan project and links to its source code, licence and credits. | `game-spec.md` 12 |
| Display name | The name a unit, ability, summon, monster, trait, item or Gift is shown by, from `data/names.ts`. Unlike its id, it can change without a protocol change. | `ip-swap.md` |
| Test start | A game against bots started at a later round for testing, as with `play.html#bots&round=3-2&gold=50`: bots play every seat, the person's too, until that round begins, and then the person gets the gold. Only a server that takes chosen seeds plays one. | `game-spec.md` 12; `server-spec.md` 5.4 |
| Test mode | The play page's mode for testing a game against bots, from `&test` in a `#bots` link, in a dev build only: the fight's speed and Skip in the top bar. It changes what is shown, never the game. | `game-spec.md` 12 |
| Touch device | A device whose main pointer can't hover and is coarse, such as a phone or a tablet. A laptop with a touch screen isn't one. | `phone-spec.md` 2 |
| Phone layout | The play page's layout for touch devices, apart from the desktop layout: no bars, the shop dropping from the top, and the buttons in the corners. | `phone-spec.md` 3 |
| Supported phone | One of the phones the phone layout has to fit and play well on, listed with their sizes. | `phone-spec.md` 2 |
| Device check | A person playing the play page on two real phones, a cheap Android one and an iPhone. Emulation doesn't count. | `phone-spec.md` 8 |
| Last board (end) | On the end of the game, the board a player is shown with: their board, or for a player who was eliminated, whose units went back to the pool, the last board the page saw them with while they were still in. The person's is their Fellowship. | `game-spec.md` 12 |
| MVP (end) | The person's unit that dealt the most damage in their last fight, shown on the end with its share. | `game-spec.md` 12.11 |
| Mentor | The character who gives a first game's lessons, Gandalf, with his unit's name and portrait. | `game-spec.md` 12.19 |
| Lesson | One of the mentor's short lines in a first game, shown once at its moment in the person's view and pointing at what it is about with the mentor's mark: the one helper text that may say how to use the page. Not a tooltip, which the client's code calls a *tip*, nor a tooltip's hint. | `game-spec.md` 12.4, 12.19 |
| Nudge | In a first game, the mentor's line pointing at the next step, such as a unit to place or Ready, after a quiet while in a step that waits for the person, or at once when their last fight left the board short. Not a lesson: it can come in every step. | `game-spec.md` 12.19 |
| Mentor's mark | How a lesson points: a dashed frame round an element of the page, or a dashed ring under a unit or on a hex, with the mentor's rune. | `game-spec.md` 12.19 |
| Waiting game | A game standing still because the one person still in it is disconnected and nobody else is connected. | `server-spec.md` 5.2 |
| Handed over | A disconnected person's seat that its bot plays, since a planning ran out of time without them, until they rejoin. | `server-spec.md` 5.2 |
| Idle (first game) | A connected person in a first game who has sent nothing for a while in one match step: the seat's bot plays it until an `act` or planning `ready`. | `server-spec.md` 5.5 |
| Victor (results) | In a Defeat's results, the unit shown as having beaten the person: the other side's strongest survivor, by cost, then star level, then the first in action-slot order. Summons aren't survivors, so a win with only summons alive shows none. | `game-spec.md` 12 |

---

## 11. Words to qualify

Each of these words has more than one meaning, so the docs always say it as the second column does. Bare words not listed here mean what sections 1 to 10 say.

| Word | How to say it |
|---|---|
| **slot** | A **bench slot**, **shop slot** or **item slot**. A unit's rank in the action order is its **action slot** (`slot` in code), and the order it sets is **action-slot order**. |
| **step** | **Move** for one hex of movement, and as the verb (the event is `move`). **Ability step** for a part of an ability; in `sim-spec.md` sections 10.3 to 10.6 and the aims, *step* alone means one. **Match step** for `council`, `planning`, `fight` or `over`; in `server-spec.md` section 5, *step* alone means one. An **interest step** is each 10 gold that earns 1 more gold of interest (`game-spec.md` 8.1, 12). Otherwise *step* is a numbered step of a list, such as the tick loop's (`sim-spec.md` 6.4). |
| **level** | Bare *level* is a player's level. Otherwise **star level**, **trait level** or **drawback level**. |
| **placement** | A unit put on the board for a fight (`PlacedUnit`). A player's rank is their **final place**, though the code calls it `placement`. |
| **board** | In a fight, the whole 7 × 8 grid; one team's part of it is its **half**. In the game layer, **a player's board** is their half. The **arena** is only the scenery round the board. |
| **charge** | An ability's ride along a line (`dashThroughLine`). The Rider trait's dash, 2 seconds into a fight, is the **flank charge**; *Rider charge*, its old name for a dash at tick 0, isn't used. |
| **leap** | Only a Burglar's dash at tick 0. An ability that moves its caster next to a unit **dashes**. |
| **throw** | The **throw** effect, or a unit **thrown**, is only the displacement that lifts a unit and lands it with a lob (Treebeard's). In Ability timing, "a throw" is how a thrown stone or boulder winds up, a 0.4 s or, for a Large unit, 0.5 s wind-up; say "a thrown stone" or "a boulder" where it could be read as the effect. |
| **displace, move** | A unit **moves** by itself, one hex at a time (a `move`), or **dashes**; it is **displaced** when an ability moves it by a knockback, swap, throw or pull. *Moved* alone, in prose, covers both. |
| **drain** | A **mana drain** is the effect that takes mana from a unit (`drainMana`, the `drain` event). In the client, a bar's pale chunk that **drains** away is only how the bar empties; say "a mana drain" where the effect is meant. |
| **wasted, missed, dodged, interrupted** | **Wasted** for a basic attack's blow or projectile that doesn't land, **missed** for a locked unit or hex an ability step doesn't reach, **dodged** for a successful dodge roll, **interrupted** for a whole cast a stun stopped in its wind-up. |
| **reduction** | A **damage reduction** (the Witch-king's passive, the Mithril Shirt), or an **Armor reduction** or **Magic Resist reduction** (a status). What Armor and Magic Resist do to damage in the pipeline is **resists**. |
| **range, radius, reach** | **In range** for a target within the unit's Range. **Within *n* hexes**, or **within its radius**, for an area or a continuous effect. *Reach* is a verb: an ability step, heal or shield arriving at a unit, or a unit able to get within range of an enemy. |
| **holder, bearer** | An item's **holder** is the unit holding it. The One Ring's **holder** is the player who has it. The unit wearing the One Ring or a Ring of Power is its **bearer**, never its holder. |
| **tier** | **Cost tier**, **Gift tier** (Silver, Gold, Mithril) or **Corruption tier** (Boon to Consumed). |
| **ready** | A unit is **ready** when it can act again after a cast or dash (`readyTick`). An attack's **cooldown is up**. A person's **Ready vote** is capitalised. |
| **host** | The **lobby host** is a person. **`Host`**, in code format, is the interface for time and randomness. The **`Host` header** is the host name and port an HTTP request was sent to. |
| **origin** | Bare *origin* is a race or faction trait. A web page's is its **web origin**, sent in the **`Origin` header**. |
| **unit, id** | A **unit id** names a unit's definition, such as `gimli`. An **owned unit** is one a player has, with its own numeric id. A unit in a fight has a **fight id**. Where it matters, say whether summons and monsters count. |
| **unit card, shop card** | A **unit card** is a unit's own card, its tooltip. A tile in the shop's slots is a **shop card**, never a unit card. |
| **record** | A **match record** plays a match again (`server-spec.md` 13); in `server-spec.md` section 13, *record* alone means one. A Gift's **record** is what it has given so far (`game-spec.md` 9.10), its **Gift record** where that isn't clear. A **round record** is what the server sends of a round's fights (`RoundRecord`). |
| **fight, combat** | **Fight** in prose. *Combat* only in code names and the phrase *combat start*. |
| **Sting** | **Sting** alone is the combined item (Blade + Cloak), or Frodo's blade in his Slip away. Shelob's ability is always **Sting of Shelob**, in full, and what it does is a stun and a **poison**; *sting* in lower case is only her body's part, in her model, or the short phrase of tones that marks a fight's end; a Victory's or Defeat's plays only with the music off, since its music plays in its place (`game-spec.md` 12). |

These stay as they are, since the context always tells them apart: **copy** (a unit a player owns at any star level, or a unit's worth of the pool, so a 2★ unit is 3 copies), **lock** (the shop lock, or an ability step fixing what it will reach at the cast), **roll** (a shop roll, or a roll against a chance), **draw** (a fight's outcome, or a random draw), **swap** (Sam's swap in a fight, or two units swapping places on a player's bench and board), **Health** and **HP** (a unit's and a player's), **invisible** (only the One Ring's untargetability) and **untargetable** (everything else), and **save** (a Grace saving a unit, or gold or a setting kept).
