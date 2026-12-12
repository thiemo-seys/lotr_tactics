# Game Spec

Implementation spec for the game around the fights: the shop, the economy, the rounds and the bots. It turns `design.md` sections 6, 8 and 9 into exact behaviour. This is step 3 of the build order (`design.md` section 11): a whole game, playable alone against 7 bots.

- `design.md` is the source of truth for game rules and content. This spec adds the implementation detail and the defaults needed to build it.
- Every number here is a *placeholder* to be tuned during balancing. Keep numbers in data files, not in logic.
- Tables between `<!-- data:… -->` markers are generated from the data files or checked against them (`design.md`'s header).

---

## 1. Scope

**In scope**

- A whole game for 2 to 8 players, from round 1-1 to the last player standing.
- The shared unit pool, the shop, the bench, board placement, merging and selling.
- Items: components from the starting kit, the Council and PvE rounds, given to units, where two combine into an item, or combined in the player's items, and Smith's Tongs, which take a unit's items off (section 7.7).
- Gifts of Lothlórien: offers, rerolls, picks and every Gift's effect outside the fight (section 9.10). The sim runs the ones that act in the fight (`sim-spec.md` section 12.5).
- The One Ring: its arrival, Corruption, bearers and exits (section 9.11). The sim runs it in fights (`sim-spec.md` section 12.6).
- Rings of Power: their copies, arrival at Councils, the Seven's gold, and their fate with the One Ring (section 9.12). The sim runs the Three and the Nine in fights (`sim-spec.md` section 12.7).
- Gold, interest, streaks, XP and levels.
- The round schedule, the Council of Elrond, PvE rounds, matchmaking, ghost fights, player damage, elimination and final places.
- Placeholder PvE monsters and loot (`design.md` section 12 leaves them open).
- Bots that play a whole game, and a headless runner for balance runs.
- A client screen to play a game against 7 bots (section 12).

**Out of scope (later)**

- **Server, lobbies and networking** (build order step 4, [`server-spec.md`](server-spec.md)). The game layer is turn-based and knows nothing about time; the client or server that drives it runs the timers.
- The other parked features (`design.md` section 13).

---

## 2. Defaults set by this spec

These are not in `design.md` yet. They were chosen to remove ambiguity and can be changed.

| Topic | Default |
|---|---|
| Players | 2 to 8 seats, numbered from 0. Bots and people are interchangeable |
| Starting state | 100 HP, 0 gold, level 1, 0 XP, and the starting kit (9.1) |
| When income is paid | At the start of every PvP and PvE round. Council rounds pay nothing |
| Interest | Counted on the gold held at the start of the round, before that round's income |
| Win and streak gold | Paid at the end of each PvP fight |
| Streaks | Only PvP fights count, ghost fights included. A draw counts as a loss for both players. PvE fights leave streaks unchanged |
| Buying XP | Allowed from level 3 until level 9 |
| Units in shops | Out of the pool until bought or replaced |
| Sold out costs | A shop slot only rolls costs that have copies left the player can be offered (6.2) |
| Shop lock | Stays on until the player turns it off. Rerolling still works while locked |
| Merged unit | Takes the place of a copy on the board if there is one, otherwise the lowest bench slot |
| Board below the level | Before a fight, bench units fill the free board places |
| Council options | 9 units from the pool, each with a random item component. Unit costs depend on the stage |
| Council with a full bench | A picked unit that can't go on the bench or merge waits for room (7.2) |
| Council pick time | 15 seconds for a person's pick in the client |
| Stage 1 damage | No stage damage. Surviving monsters still deal their damage |
| PvE loot | Given in full whether the player wins or loses |
| Matchmaking | The pairing with the fewest repeats of recent opponents, searched in a seeded order |
| Several eliminations in one round | Higher HP after the damage places higher, then higher HP before it, then a seeded draw |
| Eliminated players | Their units go back to the pool; their items are lost |
| Items held | No limit on the items a player holds off their units |
| Giving items | During planning, to units on the bench or the board; while the fights play, to units on the bench (9.4) |
| Other players' Smith's Tongs | Everyone sees how many each player has, as they see the items each holds |
| A merge with more than 3 items | The kept copy's items first, then the others' in the order the copies are found; the rest go back to the player |
| Gift offers | Rolled from each player's own Gift generator, so one player's rerolls don't change another's offer |
| A Gift offer left unpicked | When planning ends, the player gets one of the three at random |
| Gift units with no room | Wait for room, like a Council unit (7.2) |
| Rings of Power at a Council | On the last two options that don't bring the One Ring |
| An eliminated player's Rings of Power | Back to the supply, while their other items are lost |
| The forge of Erebor's components | Drawn after every player's PvE loot, for each player above 0 HP in seat order (9.9) |
| The breeding pits' stacks | Raised with the forge's heat before the fights, in seat order, drawing nothing; a ghost fights with its owner's, monsters with none (9.4) |

---

## 3. Package layout

The game layer is pure, deterministic game logic, so it lives in `packages/sim` next to the combat, under the same rules (`sim-spec.md` sections 3 and 4).

```
packages/sim/src/
  data/
    economy.ts      income, interest, streaks, XP, levels, shop odds, pool sizes
    rounds.ts       round schedule, stage damage, Council costs
    monsters.ts     PvE monsters and their abilities
    pve.ts          PvE boards and loot
    items.ts        item components and combined items
    gifts.ts        Gifts of Lothlórien
    ring.ts         the One Ring
    bots.ts         how bots play: thresholds and targets that tune the bots, not the game (section 11)
  game/
    game.ts         createGame, actions, advancing rounds
    rules.ts        whether a player may take an action now, and why not
    pool.ts         the shared pool and shop rolls
    player.ts       bench, board, merging, gold and XP for one player
    places.ts       bench slots and board places, and finding units by place or id
    matchmaking.ts  pairing players and ghosts
    council.ts      Council of Elrond options and pick order
    schedule.ts     the round schedule, player damage and Council costs by stage
    gifts.ts        Gift offers and the lasting bonuses of Gifts
    ring.ts         the One Ring's state: offered, held, borne, corrupted, stolen, destroyed
    ring-supply.ts  the Rings of Power not in anyone's hands
  bots/
    bot.ts          a bot that plays one seat
    autopilot.ts    bots driving a game: Council picks, planning in a rotating order, whole games
packages/sim/test/
packages/sim/scripts/
  balance.ts        runs many bot games and prints statistics
  versus.ts         plays bots with two sets of numbers head to head
```

---

## 4. Determinism

- The section 4 rules of `sim-spec.md` apply to the game layer too.
- The game is a function of its config and the ordered list of calls made on it. Replaying the same calls gives the same game, so a server can be authoritative and a client can follow along.
- Randomness comes from seeded generators, each with its own stream so that one choice can't shift another:
  - each player's **shop generator**, used only for that player's shop rolls, so one player's rerolls don't change what another player's shop rolls;
  - the **game generator**, for the starting kits, matchmaking, fight seeds, Council options, their Rings of Power and pick order, loot, the forge of Erebor's components, automatic Council picks and ties for final places;
  - each player's **Gift generator**, for that player's Gift offers, rerolls, automatic picks and the random rewards of their Gifts.
- Each stream's seed is `deriveSeed(seed, stream)`, a fixed integer hash of the game seed and the stream number: 0 for the game generator, 1 + seat for shop generators, 20 + seat for Gift generators. Bots use streams from 100 upwards for their own choices.
- A fight's seed is a 32-bit integer drawn from the game generator.

---

## 5. Players

Each player has:

- **HP:** starts at 100. At 0 or below the player is eliminated.
- **Gold, level and XP.** XP counts towards the next level.
- **Streak:** a signed count of consecutive PvP results: +3 after three wins in a row, −2 after two losses.
- **Bench:** 9 slots.
- **Waiting:** units gained with no room on the bench, oldest first (7.2).
- **Board:** the player's half, in their own perspective (`sim-spec.md` section 5): columns 0–6, rows 0–3, row 3 at the front. At most `level` units.
- **Shop:** 5 slots and a lock.
- **Items:** the items they hold that aren't on a unit, in the order they got them, with an item combined from two of them in the place of the one it was combined into (7.7): components, combined items and Rings of Power.
- **Smith's Tongs** (`tongs`): how many they have, a count apart from their items (7.7).
- **Gifts:** the Gifts they have picked, in order, each with its record of what it has given (`giftRecords`); their current Gift offer, if any, and whether they have rerolled it; and the free rerolls left this round (section 9.10).
- **Recent opponents:** the last 3 players they fought, for matchmaking.
- **Heat** (`forgeHeat`): the forge of Erebor's heat (`design.md` section 4), from 0, a whole number. It rises at the start of the player's own fight while their Dwarf trait is active (9.4) and is spent 4 at a time on components (9.9); nothing else changes it. Everyone sees it (`server-spec.md` section 6).
- **Stacks** (`pitsStacks`): the breeding pits' stacks (`design.md` section 4), from 0, a whole number. They rise at the start of the player's own fight while their Isengard trait is active (9.4) and are never spent or lost; nothing else changes them. They act in the player's fights, and their ghost's, while the trait is active (`sim-spec.md` section 12.3). Everyone sees them, as they see heat (`server-spec.md` section 6).
- **Final place** (`placement`): set when they are eliminated or win.

An owned unit is a unit id, a star level, a game-wide numeric id and the items it holds (section 7.7). The numeric id lets a client follow a unit as it moves or merges.

---

## 6. Pool and shop

### 6.1 Pool

The pool holds the copies of each unit (`design.md` section 8). The number of copies is conserved: pool + shops + Council options + owned units (a 2★ is 3 copies, a 3★ is 9) always adds up to the starting pool.

### 6.2 Rolling a shop

A shop roll fills 5 slots in order. The copies **the player can be offered** are the copies in the pool of every unit but those they own at 3★ (`design.md` section 8, Shop). For each slot, using the player's shop generator:

1. **Cost:** take the odds of the player's level (`design.md` section 8) for the costs that still have copies the player can be offered. Draw one number and pick a cost by those weights. If no cost has weight, the slot stays empty and draws nothing.
2. **Unit:** draw one number and pick a unit of that cost, weighted by its copies in the pool, going through units in data order. A unit the player owns at 3★ has weight 0.
3. Take that copy out of the pool.

- **Only the weights change:** no draw is added or taken away for a unit the player owns at 3★, so a filled slot draws two numbers and an empty one none, as without the rule. A cost keeps its odds while it has any copy the player can be offered, so the other units of that cost come up more often for them. The copies they can't be offered stay in the pool for other players' rolls, Councils and other players' Gifts, and copies are conserved (6.1).
- **When it counts:** at each roll, from the units the player owns then, on the bench or the board. Waiting units (7.2) are 1★ and never count. While the fights play, a waiting merge (7.3) that will make the 3★ hasn't happened, so the unit is offered until the fight phase ends and the 3★ forms. Once the player no longer owns it at 3★, sold (7.5) or Consumed as the One Ring's bearer (9.11), their next roll can offer it again.
- **Copies already in the shop** when the 3★ forms, such as a second copy in the shop when buying the first makes the 3★, stay until the next roll, and can be bought as 1★ units, as any other.
- **Not for Councils or the starting kit:** their units are picked as in step 2 with nothing left out, since a Council's options are shared (9.6), and no one owns a 3★ before 1-1 (9.1). Gift units leave out the player's 3★ units as a shop roll does (9.10).

### 6.3 Refreshing

- **At the start of every PvP and PvE round,** each player's shop is refreshed for free unless it is locked. First every refreshing player's unbought units go back to the pool, then the shops are rolled in seat order.
- **Reroll:** costs 2 gold, or uses one of the player's free rerolls for the round if they have one (Second Breakfast). The unbought units go back to the pool and the shop is rolled again.
- **Shop odds:** a shop rolls with the odds of the player's level, or of one level higher per Mirror of Galadriel, up to level 9.
- **Lock:** a locked shop skips the free refresh. The lock stays on until the player turns it off.

---

## 7. Bench, board and merging

### 7.1 Buying

Buying a shop slot needs a unit in it, enough gold for its cost, and either a free bench slot or a merge that the new copy completes at once (7.2; while the fights play, copies on the board don't count). The gold is paid, the slot is emptied and the unit is gained.

### 7.2 Gaining a unit

When a player gains a 1★ unit (by buying it, from the starting kit or from the Council):

1. If they already own two 1★ copies, on the bench or the board, the three merge (7.3). While the fights play (9.4), only copies on the bench count, and a merge it makes cascades only with copies on the bench; the copies that would merge with board copies wait until the fight phase ends.
2. Otherwise it goes to the lowest free bench slot.
3. If the bench is full, the unit waits for room: it joins the end of the player's waiting units. A purchase can't get here because of the check in 7.1; Council and Gift units can.

Whenever anything changes the bench or the board (a purchase, a sale, a move, a merge, a unit removed, the board filled before a fight, the merges made when the fight phase ends), the waiting units are placed, oldest first: each that can merge with two copies the player owns, or find a free bench slot, is gained as in steps 1 and 2, so while the fights play only copies on the bench count. A merge frees slots, so this goes round again until none can be placed. A new unit joins the end of the queue and is placed the same way, so it never takes a bench slot ahead of an older one. Units waiting are out of the pool, don't fight, can't be moved, sold or given items, and aren't owned copies for anything else, such as the Ring's bearer (9.11). An eliminated player's waiting units go back to the pool.

### 7.3 Merging

- Three copies of a unit at the same star level merge into one copy a star higher. 3★ units don't merge.
- **Where the merged unit goes:** the place of the copy on the board if there is one (lowest row, then lowest column, in the player's perspective, if there are two), otherwise the lowest bench slot holding a copy. It keeps that copy's numeric id.
- The other copies are removed. Their items go to the merged unit as if given to it (section 7.7), one by one in order, copy by copy in the order the copies were found; any it can't take go back to the player's items.
- If the merge makes a third copy at the new star level, those merge too.
- **Waiting merges:** when the fight phase ends (9.4), while a player owns three or more copies of a unit at 1★ or 2★, the first three found merge, board copies first, then bench slots, each in order: 1★ before 2★, units in the order of the first copy found, board then bench. A fourth copy stays as it is.
- Apart from the fight phase, merges happen at once, so outside it a player never owns three copies of a unit at the same 1★ or 2★ level.

### 7.4 Moving

- A move takes a unit from a bench slot or board place to another. If the destination holds a unit, the two swap.
- Moving a bench unit to an empty board place needs fewer than `level` units on the board.

### 7.5 Selling

Selling a unit gives back its cost for each copy in it (1, 3 or 9 copies) and returns those copies to the pool. Its items go back to the player's items, in the order it held them.

### 7.6 Filling the board

Before each fight, if a player has fewer than `level` units on the board and units on the bench, bench units move to the board, lowest bench slot first, until the board is full or the bench is empty. Each takes the first free place in this order: row 3 to row 0, and in each row the columns 3, 2, 4, 1, 5, 0, 6.

### 7.7 Items

Items are in `design.md` section 6 and `data/items.ts`.

- **Getting items:** the starting kit (9.1), Council picks and PvE loot add components, and Council picks Rings of Power, to the end of the player's items (sections 9.6, 9.7 and 9.12).
- **Giving an item** to a unit on the bench or the board, during planning, or on the bench while the fights play (9.4):
  1. If the item is a component and the unit holds a lone component, the two combine into the recipe's item, which takes the lone component's place in the unit's items.
  2. Otherwise the unit must hold fewer than 3 items, and the item goes at the end of them. A Ring of Power can't go to a unit that already wears one.
  3. The item leaves the player's items.
- **Combining items** the player holds, during planning or while the fights play, with the `combine` action: the item at `item` and the one at `with` must be two different components. They combine into the recipe's item, which takes the place of the one at `with`, and the one at `item` leaves the player's items.
- Combined items and Rings of Power never combine. Off a unit, only two components the player holds combine, as above.
- **Smith's Tongs:** the starting kit and the 4-7 loot add to the player's count (9.1, 9.7; `design.md` section 6). They aren't items: they take no item slot, never combine and can't be given to a unit. Getting them draws nothing from any generator.
- **Taking items off** a unit on the bench or the board, during planning, or on the bench while the fights play (9.4), with the `removeItems` action:
  1. The player must have a Smith's Tongs, or it fails with "You have no Smith's Tongs."; the place must be a bench slot or a board place, or it fails with "There is no such place."; there must be a unit at the place, or it fails with "There is no unit there."; and the unit must hold an item, or it fails with "That unit holds no items.". The One Ring isn't one of a unit's items, so a bearer with no other item holds none.
     - **Refusals in that order**, the first that applies. While the fights play, the place is checked first, as for giving an item: a place that doesn't exist fails with "There is no such place." and a board place with "Units on the board are fighting." (9.4), whatever else is wrong; then the checks above.
     - **Other refusals** give the reasons every other action gives: during a Council, "Units can only be bought and moved during planning."; for an eliminated player, "That player is out of the game.".
  2. Every item the unit holds goes to the end of the player's items, in the order it held them, as on selling (7.5): combined items whole, a lone component as a component, and Rings of Power like any other item.
  3. The player has one Smith's Tongs fewer. The unit keeps its place, its numeric id and the One Ring if it bears it (9.11).
- Items move with their unit. Only selling the unit (7.5) or Smith's Tongs take them off.
- A fight's input lists each board unit's items in order (section 9.4).

---

## 8. Gold, XP and levels

### 8.1 Income

At the start of every PvP and PvE round, in this order:

1. **Interest:** 1 gold per 10 gold held, up to 5, or 3 more with Treasure of Erebor.
2. **Base income:** 3 at 1-1, 3 at 1-2, 3 at 1-3, 4 at 2-1, then 5.

### 8.2 Fight gold

At the end of each PvP fight, paid when the fight phase ends (9.4):

- The winner gets 1 gold.
- Both players update their streak, then each gets the streak bonus for its length (`design.md` section 8): 1 gold at 2–3, 2 at 4, 3 at 5 or more. A win after losses starts a new win streak at 1, and the other way round.

### 8.3 XP and levels

- **Automatic levels:** level 2 at the start of 1-1 and level 3 at the start of 2-1. Before level 3 there is no XP.
- **Passive XP:** 2 XP at the start of every PvP and PvE round from stage 2 onwards, after the automatic level.
- **Buying XP:** 4 XP for 4 gold, from level 3 until level 9.
- **Levelling up:** while XP is at least the amount needed for the next level (`design.md` section 8), subtract it and go up a level. At level 9 any extra XP is lost.

---

## 9. Rounds

### 9.1 Schedule

From `design.md` section 9:

- Stage 1: 1-1 to 1-3 PvE.
- Stage 2 and later: PvP, PvP, PvP, Council, PvP, PvP, PvE.

The game starts at 1-1 and goes on until at most one player is left.

- **Starting kit:** when the game is created, before 1-1 starts (9.2), each player in seat order is given a 1★ unit and an item component, both drawn with the game generator. The unit's cost is drawn evenly from the kit's costs (1-cost only, `STARTING_KIT` in `data/rounds.ts`) that have copies left, and the unit is picked as in 6.2, taken out of the pool and gained (7.2); then the component is drawn evenly from the six. Each player also starts with the kit's Smith's Tongs (`STARTING_KIT.tongs`, 1), which draws nothing.
- **No start round:** 1-1 is an ordinary PvE round, so the game opens on its planning with the starting kit, the first income and level 2 already given and the shop rolled. There is no round spent only placing the starting unit.

### 9.2 Round start

At the start of a PvP or PvE round, the One Ring gains Corruption if it has a bearer (9.11). Then, for every living player in seat order:

1. the automatic level (8.3)
2. income (8.1)
3. passive XP (8.3), plus 2 for The Road Goes Ever On
4. free rerolls for the round, from Second Breakfast (9.10)

Then the shops refresh (6.3). In a Gift round, every living player then gets a Gift offer, in seat order (9.10). Then planning begins.

A Council round sets up the Council instead (9.6).

### 9.3 Planning

During planning, living players act in any order: buy, sell, reroll, buy XP, lock, move, give items, take a unit's items off with Smith's Tongs, combine two of their components (7.7), and pick or reroll a Gift offer. When the driver ends planning (the timer runs out, or every person is ready), unpicked Gift offers are picked at random (9.10) and the fights run.

`advance()` from planning runs the fights and goes straight on to the next round (9.4, step 6), which is how bots, the balance runner and tests play. `fight()` runs them and stops in the **fight phase**, which is how the server plays (`server-spec.md` section 5.1).

### 9.4 Fights

1. Every living player's board is filled from the bench (7.6). Then a Ring without a bearer equips itself (9.11). Then the **forge of Erebor:** every living player in seat order whose Dwarf trait is active, counted as fights count it (`teamTraitCounts` and `traitLevelsOf` on their board's units and their Gifts, `sim-spec.md` section 12.2, so crests count), gains its heat: 1 at the first breakpoint, 2 at the second (`data/traits.ts`). Each living player has one fight of their own each PvP or PvE round, so this is once a round; a ghost of their board raises nothing. It draws nothing from any generator. **The breeding pits** come next, the same way: every living player in seat order whose Isengard trait is active, counted the same way, gains its stacks, 1 at the first breakpoint, 2 at the second (`pitsStacks` in `data/traits.ts`), before their fight, so that fight has them. It draws nothing either.
2. **PvE round:** each living player fights the round's monsters. The player is team A.
3. **PvP round:** players are paired (9.5). In each pair the first player is team A.
4. Fights run in pairing order with `simulateCombat`. Each gets a new seed from the game generator, and the current stage as its stage. Units carry their items, and each team its Gifts; a ghost carries copies of its owner's. While a player holds the One Ring, every fight gets its Corruption as `oneRingCorruption`, for the Nine (9.12). Each fight gets each team's breeding pits stacks as `pits`, always given, both teams' in every fight: the player's `pitsStacks`, a ghost its owner's, the monsters' team 0.
5. The results apply at once (9.9): damage, streaks, the One Ring, recent opponents. Two parts are worked out now, with every draw in the same order as before, but held back until the fight phase ends: the gold, items and Smith's Tongs the fights earn, win and streak gold (8.2), PvE loot (9.7), the forge's components (9.9) and the Seven's gold (9.12); and who is knocked out, in what order and to which places (9.9, step 6), which the round's report gives.
6. **Fight phase:** the game stays in the round, in phase `fight`, until the driver advances it. Every player still in, including players the fights knocked out, may buy, reroll, buy XP, lock, combine components, and move, sell, give items to and take items off units on the bench, between bench slots only. A move, sale, item or Smith's Tongs that touches a board place fails with "Units on the board are fighting."; a Gift pick or reroll, giving the One Ring and Mount Doom fail with "Wait for the fights to finish.". Copies on the bench merge at once; a purchase that would merge with a board copy goes to the bench and waits (7.2). When the driver advances, the waiting merges are made (7.3), then the held gold, items and Smith's Tongs are paid, then the knocked-out players are placed, losing anything they bought in the meantime to the pool (9.9, steps 6 and 7), then the next round starts (9.2), unless the game is over. A game that the fights end has its fight phase too, and is over once it ends.

### 9.5 Matchmaking

- With an odd number of living players, one of them fights a **ghost**: a copy of another living player's board. The ghost is team B, and its owner is not affected by the fight.
- **Pairing:**
  1. Shuffle the living players with the game generator (Fisher–Yates).
  2. A **repeat** is a pair where either player is among the other's recent opponents, or a ghost fight against the board of a recent opponent.
  3. Go through the possible pairings in the shuffled order and keep the first with the fewest repeats, stopping at the first with none. The first player in the order is paired with each later one in turn, then the next unpaired player, and so on; the first of each pair is team A. With an odd count, every choice of who fights a ghost is tried, starting from the last in the order, and for each, every choice of whose ghost, in order.
  4. Eight players have only 105 pairings, so the search is cheap, and it always finds a pairing with no repeats when there is one.
- After the fights, each player adds the opponent they fought to their recent opponents, ghost owners included, keeping the last 3.

### 9.6 Council of Elrond

- **Options:** 9, rolled at the start of the Council with the game generator. Each is a 1★ unit and an item component; the One Ring (9.11) and Rings of Power (9.12) can take the component's place.
  - The cost is drawn evenly from the stage's costs, skipping costs with no copies left. The unit is then picked as in 6.2, step 2, and taken out of the pool. The options are shared, so no unit is left out for owning it at 3★: a unit some player owns at 3★ can still be an option.
  - The component is drawn evenly from the six.

  <!-- data:council-costs -->

  | Stage | 1 | 2 | 3 | 4 | 5+ |
  |---|---|---|---|---|---|
  | Unit costs | 1 | 1–2 | 2–3 | 3–4 | 3–5 |

  <!-- /data:council-costs -->

- **Pick order:** living players are sorted by HP, lowest first, with ties in a seeded order, and pick in groups of two in that order.
- **Picking:** a player in the current group who hasn't picked takes any option still there. The unit is gained (7.2) and the component or Ring of Power goes to their items. When everyone in the group has picked, the next group's turn begins.
- **Running out of time:** when the driver ends a group's turn, everyone in it who hasn't picked gets a random option still there, other than the One Ring's (9.11). Someone with only the Ring's option left gets nothing.
- After the last group, unpicked options' units go back to the pool, their Rings of Power to the supply (9.12), and the next round starts.

### 9.7 PvE rounds

- Each PvE round has a fixed board of monsters (`data/pve.ts`). Monsters are units for the sim with no traits. They have no shop cost: their only cost is the one their abilities scale by (9.8).
- **Loot:** every living player gets the round's loot, whether they win or lose. Components are drawn evenly from the six with the game generator; Smith's Tongs (`loot.tongs` in `data/pve.ts`, a field every PvE round has, 0 where the table shows none) draw nothing.

  <!-- data:pve-rounds -->

  | Round | Monsters | Loot |
  |---|---|---|
  | 1-1 | 2 Moria goblins | 1 component |
  | 1-2 | 2 Moria goblins, 1 goblin archer | 1 component |
  | 1-3 | 2 Moria goblins, 2 goblin archers | 1 component, 2 gold |
  | 2-7 | 4 Wargs | 1 component, 2 gold |
  | 3-7 | Cave Troll, 2 Moria goblins, 2 goblin archers | 2 components |
  | 4-7 | Watcher in the Water, 2 Wargs | 2 components, 2 gold, 1 Smith's Tongs |
  | 5-7 | Mûmak, 3 goblin archers | 2 components, 4 gold |
  | 6-7 on | The Balrog, 4 Moria goblins | 2 components, 4 gold |

  <!-- /data:pve-rounds -->

### 9.8 Monsters

1★ stats; star multipliers don't apply because monsters are always 1★. All have Ability Power 100, Crit Chance 25%, Crit Damage 140% and Dodge 0%.

<!-- data:monster-stats -->

| Monster | Large | Health | Attack Damage | Attack Speed | Range | Armor | Magic Resist | Mana |
|---|---|---|---|---|---|---|---|---|
| Moria goblin | | 350 | 35 | 0.70 | 1 | 15 | 15 | — |
| Goblin archer | | 280 | 35 | 0.70 | 3 | 10 | 10 | — |
| Warg | | 600 | 50 | 0.85 | 1 | 25 | 25 | — |
| Cave Troll | yes | 2400 | 110 | 0.55 | 1 | 40 | 30 | 0 / 80 |
| Watcher in the Water | yes | 3200 | 120 | 0.60 | 2 | 40 | 40 | 0 / 70 |
| Mûmak | yes | 4500 | 150 | 0.50 | 1 | 60 | 40 | 0 / 80 |
| The Balrog | yes | 6000 | 180 | 0.70 | 2 | 60 | 60 | 0 / 70 |

<!-- /data:monster-stats -->

- **The Balrog** gains 25% Health and Attack Damage for each stage after 6.
- Abilities use the building blocks of `sim-spec.md` section 10, with a wind-up and delivery as units' have (`sim-spec.md` section 7.6). Their values scale like a unit of the given cost, which nothing else reads, the Nazgûl's prey included (`sim-spec.md` section 12.3):

  <!-- data:monster-abilities -->

  | Monster | Cost for scaling | Ability |
  |---|---|---|
  | Cave Troll | 3 | **Smash:** 1.0 D and a 1s stun to adjacent enemies |
  | Watcher in the Water | 4 | **Tentacles:** 0.8 D to the target and enemies next to it, and a 1.5s stun |
  | Mûmak | 4 | **Trample:** rides through a 3-hex line; 1.0 D and a 1s stun to enemies hit |
  | The Balrog | 5 | **Whip of flame:** 1.2 D magic damage in a 6-hex cone and a 1s stun |

  <!-- /data:monster-abilities -->

- Each surviving monster counts as a 1★ unit for player damage.
- `sim-spec.md` gets the monsters when they are added to the sim.

### 9.9 Results

After all the round's fights:

1. **PvP:** fight gold and streaks (8.2) for both players. A ghost fight does this for the real player only.
2. **Damage:** a player who loses a fight, or draws one, takes stage damage plus 1, 2 or 3 for each surviving enemy unit at 1★, 2★ or 3★ (`design.md` section 9). Stage damage at stage 1 is 0. In a PvP draw both players take damage. A ghost owner takes none.
3. **Loot** on PvE rounds (9.7), then **the forge's components**, then **the Seven's gold** (9.12), for players above 0 HP. For the forge, each such player in seat order, while their heat is at least 4, spends 4 heat and gets a component, drawn evenly from the six with the game generator after every player's loot. The components are held with the round's other items, named in the round's report (`forged`), and paid when the fight phase ends (9.4, step 6). A player at 0 HP or below, knocked out, draws none, and their heat no longer matters, as they are out of the game. The draw is new in the game generator's stream: no fight seed moves, as the round's fights have already drawn theirs, but games with Dwarves play out differently from that round on.
4. **The One Ring:** Hobbit fights, then stealing (9.11).
5. **Recent opponents** (9.5).
6. **Eliminations:** every player at 0 HP or below is eliminated, in the order and places settled now, when the fight phase ends (9.4). Their bench, board, waiting units and shop go back to the pool, their Rings of Power to the supply (9.12), and their other items and their Smith's Tongs are lost. They take the lowest places still free, ordered by higher HP after the damage, then higher HP before it, then a seeded draw. A Ring they held waits for the next Council (9.11).
7. **Game over:** if one player is left, they place first. If none are left, the places from step 6 cover everyone. Otherwise the next round starts.

### 9.10 Gifts of Lothlórien

Gifts are in `design.md` section 9 and `data/gifts.ts`.

- **Offers:** in a Gift round (2-1 Silver, 3-2 Gold, 4-2 Mithril), each living player gets 3 Gifts of the round's tier, drawn with their Gift generator from the tier's Gifts they don't have. Each draw is even among those left; once a crest is drawn, the other crests are left out of that offer.
- **Reroll:** once per offer, during planning, the player can replace all three with three new ones, drawn the same way from the tier's Gifts other than the three shown. If too few are left, the draw takes what there is.
- **Picking:** during planning, the player takes one of the three. The offer is gone, and the Gift is added to their Gifts. A Gift that gives something right away gives it now:
  - **gold, components, combined items or XP**, as the Gift says. Components and combined items are drawn evenly with the Gift generator.
  - **units:** each is drawn like a Council unit (section 9.6) of the Gift's cost, with the Gift generator, except that units the player owns at 3★ are left out as in a shop roll (6.2): they have weight 0, and only copies the player can be offered count. Each is gained (7.2) before the next is drawn, so a 3★ the first makes is left out of the second. If no copies of that cost the player can be offered are left, the next lower cost that has some is used; if neither it nor any lower cost has any, the Gift gives no unit for it and draws nothing. A unit with no room waits for it (7.2).
- **Automatic pick:** when planning ends, before the fights, a player who still has an offer gets one of the three at random, drawn with their Gift generator.
- **Lasting Gifts** change the rules above: free rerolls (6.3), shop odds (6.3), interest (8.1) and XP each round (9.2).
- **Records:** each of the player's Gifts keeps a record of what it has given, in `PlayerView.giftRecords`, one for each Gift in the order of `gifts`, so the play page can show it (section 12, Gifts). A record has the Gift and its `gold`, `xp`, `rerolls`, `items` and `units`, starting at 0 and empty, and grows as the Gift gives:
  - **at the pick:** the gold it gave; the components or combined items it drew, in the order drawn; the units it drew, in the order drawn, each the unit actually gained, after any fall back to a lower cost, whether it went to the bench, merged or waits for room.
  - **each free reroll** a Second Breakfast gives: one reroll, and the reroll's cost in gold, the gold it saved. With more than one Gift giving free rerolls, each reroll goes to the first of them, in the order of `gifts`, that still has one to give this round.
  - **The Road Goes Ever On:** the XP it adds each round, none once the player is at the top level.
  - **Treasure of Erebor:** the interest paid each round above what it would be without the Gift (`interestOn` without its `maxInterest`).
  - Mirror of Galadriel and the Gifts that act in fights give nothing to record.
  The records are only shown: nothing in the game reads them, and they take nothing from any generator.
- **In the fight:** every fight's input lists each team's Gifts (`sim-spec.md` section 12.5). A ghost has its owner's Gifts; monsters have none.
- An eliminated player's Gifts and offer are gone.

### 9.11 The One Ring

Rules from `design.md` section 9, numbers in `data/ring.ts`. The game has one Ring. It is **waiting** for a Council, **offered** in one, **held** by a player, or **destroyed**. It has a Corruption, a holder and a bearer while held, and two counts: rounds borne by Hobbits, and fights fought by Hobbit bearers.

- **Arrival:** when a Council starts from stage 3 on (3-4 is the first) and the Ring is waiting, the last option carries the Ring instead of a component. If a copy of Bilbo is in the pool, the option's rolled unit goes back to the pool and a Bilbo is taken instead; otherwise the option keeps its unit.
- **Picking it:** the unit is gained as usual (7.2), and the picker holds the Ring. The bearer is the picker's Bilbo, if they now own one (the first in the order of 7.3: board, then bench), otherwise no unit.
- **Left over:** if the Ring's option is still there after the last group, the Ring waits for the next Council.
- **Giving it:** during planning, the holder's `ring` action makes the unit at a place the bearer, on the bench or the board.
- **Corruption:** at the start of each PvP and PvE round (9.2), if the Ring has a bearer, its Corruption rises by 1. For a Hobbit bearer, the Hobbit round count rises instead, and Corruption only when that count is even. At 10 the Ring is Consumed.
- **Equipping itself:** before the fights, after the boards fill (9.4), a held Ring with no bearer goes to a random unit on the holder's board, drawn with the game generator. With an empty board it stays unworn.
- **In fights:** if the bearer is on the board, its placement has `ring` set to the Corruption (`sim-spec.md` section 12.6). A ghost of the holder's board carries it too.
- **After the fights** (9.9, step 4):
  1. **Hobbit fights:** if the bearer was on the board of a fight of the holder's own, not a ghost of their board, and is a Hobbit, the count rises by 1.
  2. **Stolen:** for a PvP fight between the holder and another player, if a Gollum is among the other player's survivors, that player holds the Ring. The bearer is their first Gollum on the board, in fill order (7.6). Corruption and counts are kept.
- **Selling** the bearer leaves the Ring with no bearer. **Merging:** if the bearer is one of the copies that merge, the merged unit bears it.
- **Destroying:** during planning, the holder's `destroyRing` action works while the bearer is a Hobbit and Hobbit bearers have fought at least 3 fights. The holder gains 30 gold and a random combined item, drawn with the game generator, and the Ring is destroyed for the rest of the game. The Three and the Nine go with it (9.12).
- **Consumed:** the bearer is removed: its copies go back to the pool and its items to the holder. The Ring waits for the next Council with no Corruption and both counts at 0.
- **Eliminated holder:** the Ring waits for the next Council, keeping its Corruption and counts.
- `GameState.ring` shows the Ring to everyone: its state, holder, bearer (the owned unit's id), Corruption and Hobbit fights.

### 9.12 Rings of Power

Rules from `design.md` section 9. The rings are items in `data/items.ts`, with their copies; the Council numbers are in `data/rounds.ts`.

- **Supply:** the game starts with every copy of every ring in its supply: each of the Three once, 7 Rings of the Seven and 9 Rings of the Nine. A ring is in the supply, on a Council option, in a player's items or on an owned unit, and the copies always add up, until the One Ring is destroyed.
- **Arrival:** when a Council starts from stage 2 on (2-4 is the first), the last 2 options that don't bring the One Ring (9.11) each carry a Ring of Power instead of their component, while the supply has any. Each ring is drawn with the game generator, weighted by its copies in the supply, and taken out of it.
- **Picking** one gives the ring to the picker's items (9.6). An unpicked one goes back to the supply.
- **Wearing:** given like any item (7.7), at most one per unit. It moves, merges, sells and comes off with Smith's Tongs like any item; a merge that would put a second Ring of Power on a unit sends it to the player's items.
- **The Seven:** after the fights (9.9, step 3), each player above 0 HP gains 1 gold for each Ring of the Seven on a unit on their board, or 2 if that unit is a Dwarf.
- **In fights:** the Three and the Nine act through the units' items (`sim-spec.md` section 12.7). While the One Ring is held, every fight gets its Corruption (9.4).
- **The One destroyed** (9.11): every ring of the Three and the Nine leaves the game, from players' items and owned units alike, and the supply keeps none of them. Later Councils draw only Rings of the Seven.
- **Eliminated players:** their rings, worn or not, go back to the supply (9.9, step 6).

---

## 10. API

```ts
interface GameConfig {
  seed: number;      // 32-bit integer
  players: number;   // 2–8
}

type Place = { bench: number } | { col: number; row: number };   // board places in the player's own perspective

type Action =
  | { type: 'buy'; slot: number }          // shop slot 0–4
  | { type: 'sell'; from: Place }
  | { type: 'move'; from: Place; to: Place }
  | { type: 'reroll' }
  | { type: 'buyXp' }
  | { type: 'lock'; locked: boolean }
  | { type: 'equip'; item: number; to: Place }   // index into the player's items
  | { type: 'combine'; item: number; with: number }   // two of the player's components, by index
  | { type: 'removeItems'; from: Place }   // a Smith's Tongs takes the items off the unit there
  | { type: 'gift'; option: number }       // Gift offer option 0–2
  | { type: 'rerollGifts' }
  | { type: 'ring'; to: Place }            // the holder gives the One Ring to the unit there
  | { type: 'destroyRing' }
  | { type: 'pick'; option: number };      // Council option 0–8

type ActionResult = { ok: true } | { ok: false; reason: string };

interface Game {
  readonly state: GameState;                 // read-only: round, phase, players, pool, Council
  act(seat: number, action: Action): ActionResult;
  advance(): RoundReport | null;             // ends planning and runs the fights, the current Council group's turn, or the fight phase
  fight(): RoundReport;                      // ends planning and runs the fights, staying in the fight phase (9.4)
  isOver(): boolean;
}

interface RoundReport {
  stage: number;
  round: number;
  fights: FightReport[];
  damage: { seat: number; amount: number }[];
  gold: RoundGold[];      // the fights' gold, by source, for players who earned any; paid when the fight phase ends
  forged: { seat: number; items: ItemId[] }[];  // the components the forge of Erebor made, for players it made any, in seat order; paid with the gold
  eliminated: number[];   // best place first
  places: number[];       // the place each of `eliminated` takes, in the same order
}

interface RoundGold {
  seat: number;
  win: number;      // PvP or ghost win gold (8.2)
  streak: number;   // streak gold (8.2)
  loot: number;     // PvE loot gold (9.7)
  rings: number;    // the Seven's gold (9.12)
}

interface FightReport {
  kind: 'pvp' | 'ghost' | 'pve';
  home: number;            // seat of team A
  away: number | null;     // seat of team B, the ghost's owner, or null for PvE
  input: CombatInput;      // enough to replay the fight with createCombat
  result: CombatResult;
}

function createGame(config: GameConfig): Game;   // throws on an invalid config
```

- `state.phase` is `council`, `planning`, `fight` or `over`.
- An action that isn't allowed returns `ok: false` with a reason and changes nothing. A client can send an action that was valid a moment ago, so this is not an error.
- `advance()` returns a report when it ends planning, and `null` when it ends a Council group's turn or the fight phase.
- A client replays a fight from its report with `createCombat(report.input)`.

---

## 11. Bots

- A bot plays one seat through `act`, like a person. It has its own seeded generator, so a game with the same seed and the same bots plays out the same way.
- **Planning:**
  - **Economy:** keep gold above a floor that rises by stage (about 10, 20, 30, 50 from stage 2), and spend what is above it.
  - **Levels:** buy XP towards a target level for the stage (about 4 at 2-1, 5 at 2-5, 6 at 3-2, 7 at 4-1, 8 at 5-1, 9 at 6-1).
  - **Buying:** prefer units that complete a pair or a merge, then units of the bot's two focus traits, then higher costs.
  - **Rolling:** at the target level from stage 4, or when below 40 HP, reroll with the gold above a lower floor.
  - **Selling:** keep about 2 bench slots free, selling the least useful bench unit that isn't part of a pair. To buy a unit it wants with a full bench, sell a bench unit it wants less.
  - **Board:** the strongest units up to the level, by cost and star, placed by stat template and Range (`design.md` section 5): Tanks and Bruisers at the front, Fighters and Skirmishers behind them, units with Range 3 or 4 at the back. A Captain stands in the file it should lead (`design.md` section 4): a melee Captain in front of the bot's attacker (Items below), a ranged Captain behind its front line. Each Captain, strongest first, moves along its row to the column whose file holds the most of those it should lead, the strongest attacker other than itself for a melee Captain and the front row for a ranged one, then the most other allies, not counting allies already in an earlier Captain's file, since Captains don't stack; a unit in that column takes its old place.
  - **Guarding the prey:** while another living player's board has the Nazgûl trait active, the bot keeps the unit that would be the prey (`preyOf`, `sim-spec.md` section 14, with its breeding pits stacks as they stand, as the client shows it) out of its front row, behind a frontliner, where it can, unless the prey is on the Tank or Bruiser template, which holds the front itself (`BOT.preyHoldsFront`). It checks once it has given out its items and the One Ring, as they decide the prey: a prey in the front row swaps places with a melee unit in the row behind, which holds the front in its stead, or else moves to a free place there, as long as a frontliner stands next to it afterwards.
- **Focus traits:** chosen at the start of each stage from stage 2 on (`BOT.focusFromStage`), from every trait, by the units the bot owns, with a seeded preference so bots in one lobby play different comps. Dwarf and Isengard are worth more to a bot the earlier in the game it can start them, for the forge of Erebor's heat and the breeding pits' stacks, and what is already in the forge or the pits argues for keeping them: each Dwarf or Isengard unit the bot owns counts for more than other units in stages 2 and 3 (`dwarfEarly`, `isengardEarly`), and each heat in its forge or stack in its pits adds to the trait's score (`dwarfPerHeat`, `isengardPerStack`), so a bot that started Isengard early keeps it. Mordor and Sage have nothing of their own: Mordor is the Orc focus renamed, and bots give out items on a Sage board as on any other (Items below), so its fed unit, the non-Sage unit holding the most items, is their attacker when it holds the most, and otherwise often the unit holding their Mail, Cloaks and Lembas.
- **Items:** after arranging its board, the bot gives each of its items, in order, to a board unit by the item's role:
  - Blades and Bows to its **attacker**: the strongest board unit that isn't on a Tank, Caster or Support template.
  - Staffs to its **caster**: the strongest Caster or Support, otherwise the attacker.
  - Mail, Cloaks and Lembas to its **tank**: the strongest Tank, otherwise the strongest unit in the front row.
  - A combined item has the role of its first component, in the order Blade, Bow, Mail, Cloak, Lembas, Staff.
  - If that unit can't take the item, the next strongest board unit that can; if none can, the bot keeps it.
- **Council:** the option that completes a pair or merge, then one of its focus traits, then the highest cost. A Ring of Power adds 40 to an option's score.
- **Rings of Power:** given with the other items, in order. Each ring prefers a board unit of its kin, an Elf or Istari for the Three and a Dwarf for the Seven; otherwise Narya and the Nine go to the attacker, Nenya and the Seven to the tank, and Vilya to the caster.
- **Smith's Tongs:** a bot uses them to move items off a unit they no longer suit. After arranging its board and before giving out its items, a bot with Smith's Tongs looks for a unit holding at least 2 items (`tongsMinItems` in `data/bots.ts`) that is on its bench, or on its board where its first item would now go to another unit: the first of the board units of a ring's kin, then the unit the item's role picks, its attacker, caster or tank (Items and Rings of Power, above), that is the unit itself or can take the item. A board unit whose first item no such unit can take keeps its items, so a Smith's Tongs isn't spent to scatter them. It looks at board units first, then the bench, each in order, and asks `checkAction` as for any action. It takes the first such unit's items off, then gives out its items as usual, so they go to its attacker, caster and tank as they now are. It uses at most one a round, and keeps the rest. It draws nothing from its generator.
- **The One Ring:** in a Council, a bot at or below 60 HP wants the Ring's option over any other; above it, it never takes the Ring. A bot holding the Ring gives it to a Hobbit on its board if it has one, otherwise to its attacker (section 11, Items), whenever the Ring has no bearer on the board. It destroys the Ring as soon as it can, unless it has a ring of the Three or the Nine.
- **Gifts:** at the start of planning, a bot with an offer scores each Gift: a crest of one of its focus traits highest, then combat Gifts, then economy Gifts, which it values more while its HP is high. It rerolls once if no option scores well enough, then takes the best, the first if tied. The scores are in `data/bots.ts`.
- **Balance runner:** `pnpm balance [games] [first seed] [--strict] [--json <file>]` (`scripts/balance.ts`) plays many 8-bot games and prints the game length, PvE win rates by round, and for each stage the players alive and eliminated, with the living players' average HP, level and gold after planning in its first round. Then the average final place, top-4 rate and win rate of each unit, active trait, item and Ring of Power on players' final boards, each Gift, and each pair of focus traits. Last, an "Outside targets" section (Balance targets, below). `--strict` exits with 1 if anything is outside its target; `--json` writes the results, every judged name with its figure, standard error, band and verdict, and the game length, to a file, a relative path being taken from where `pnpm` was run.
- **Balance targets:** the runner judges what it measures against the targets in `data/balance.ts`, which, like `data/bots.ts`, change no game. Each name is compared with those it can fairly be compared with, since expensive units, higher breakpoints and later Gifts show up on winning boards:
  - a unit's average final place against the other units of its cost tier;
  - an active trait's average final place against the other traits at the same breakpoint, the first, the second and so on;
  - a combined item's top-4 rate against the other combined items, and a Ring of Power's against the other Rings of Power; components left on final boards aren't judged;
  - a Gift's top-4 rate against the other Gifts of its Gift tier;
  - and the focus-trait pairs not at all, since they are the bots' choice.

  The reference is the others' figure pooled over their appearances, without the name itself, and the name is outside its target when it is further from the reference than the band's width either side: it is strong or weak. A name with fewer appearances than the minimum sample, or whose others have fewer, is too few to judge, since its figure is mostly noise; the section lists them apart. The bands and the minimum sample are set from the noise of a run.

  They come from the noise in `pnpm balance 200 1`. A final place has a standard deviation of about 2.3, so an average place from n appearances has a standard error of about 2.3/√n places, and a top-4 rate one of at most 50/√n percentage points. At the minimum sample of 300 that is 0.13 places and 2.9 points, or about 0.14 and 3.1 with the reference's own noise. The bands, 0.45 places and 10 points, are over 3 standard errors, so even if all of the hundred or so names a run judges were at the minimum sample, noise alone would put one outside its band about once in five runs. The nightly run's 2,500 games give a typical unit about 2,400 appearances (0.05 places), a combined item about 3,200 (0.9 points) and a Gift about 900 (1.7 points), so there a name outside its band is a real gap. In the 200-game run, noise included, units' average places spread 0.25 places (one standard deviation) around their cost tiers', and combined items' top-4 rates 4 points around each other's. A band is about two of those, so it flags what stands out from the rest rather than the ordinary spread. Gifts spread 10 points, so a band of 10 flags many of them, as it should.
- **Game length at full timers:** the runner times each game as the match runner would with every match step running its full time (`server-spec.md` section 5.1): each Council group's turn; each round's planning, with the Gift offer's extra time in a Gift round, since a person still in the game has an offer; and each fight step, the round's longest fight with its lead-in, plus the hold, results and slack. It takes the timers from `packages/server/src/config.ts`, the one file of the server it reads, since the sim can't depend on the server. The average over the run is judged against about 30 minutes (`design.md` section 2). People's Ready votes shorten real games, so this is the longest a game of the same rounds and fights would take.
- **Nightly run:** `.github/workflows/balance.yml` plays 2,500 games from seed 1 at 03:17 UTC each day, or a number given when started by hand, and never on pull requests. It keeps the text report and the JSON as an artifact for 90 days, and writes the "Outside targets" section to the job summary, with a warning when anything is outside. It doesn't fail on outliers while the numbers are placeholders (the workflow says why), only when the runner breaks. Every run plays the same seeds, so two nights' reports differ only by what changed on `main`.
- **Head to head:** `pnpm --filter @lotr-tactics/sim versus [games] [first seed] [changes]` (`scripts/versus.ts`) plays 8-bot games with bots playing by `data/bots.ts` in half the seats and by the same numbers with `changes`, a JSON object of its top-level fields, in the other half, alternating seats from game to game, and prints each side's average place, top-4 rate and win rate. A `Bot`, and the `Autopilot` for each seat, take the numbers they play by, `data/bots.ts` unless given others. Some numbers turn a part of how bots play off, so a change can be measured against the bots without it: `guardPrey` false for guarding the prey, `captainLead` 0 for leading files, `dwarfEarly` [0] with `dwarfPerHeat` 0 for valuing the Dwarves, and `isengardEarly` [0] with `isengardPerStack` 0 for valuing Isengard.
- The numbers bots play by are in `data/bots.ts`. They tune the bots, not the game.
- **Roster slice C's units:** bots need nothing new for them: they read Glóin, Bandobras, Arwen and Alatar by template, Range, traits and cost, as any unit. Glóin and Bandobras, Bruisers, stand at the front, Arwen, a Fighter, behind them, and Alatar, a Caster with Range 4, at the back. Glóin counts towards the Dwarves' early worth (`dwarfEarly`), Bandobras is a Hobbit a bot can give the One Ring to, and Arwen and Alatar are kin of the Three and Glóin of the Seven (Rings of Power above). Arwen can be a bot's attacker and take its Blades and Bows, as Gamling, whose ability deals no damage either, already can; keeping the attacker's items for a unit whose ability deals damage is a later refinement, for a balance run to show whether it matters.
- **Roster slice D's Shelob:** bots need nothing new for her either. A Bruiser with Range 1, she is placed at the front with the Tanks and Bruisers, and leaps to the enemy's back line with the other Burglars when Burglar is active; she counts towards a bot's Mordor and Burglar focus, and can be its attacker and take its Blades and Bows, as a Bruiser that isn't a Tank. Bots don't weigh the poison or Wounded against the other side's heals; countering healers is a later refinement, for a balance run to show whether it matters.

---

## 12. Client: playing against bots

The play page, `play.html` in `packages/client`, next to the fight viewer (`viewer-spec.md`). Each links to the other, the play page from its top bar's menu while not in a game. Every game runs on the game server, a game against bots too: the menu's Play against bots makes a lobby with the person alone in seat 0 and starts it at once, so bots play the rest. `server-spec.md` section 10 covers the menu, lobbies and how the page follows the server.

- **Running the game:** the match runner from `packages/server` (`server-spec.md` section 5), on the game server. Bots pick in a Council one at a time once it's their group's turn, so the person sees each pick as it comes, and plan at the start of planning, in a rotating order. Once the person is out, the bots finish the game over the server's updates (`server-spec.md` section 5.1).
- **Planning view:** the person's half of the board and their bench, a row of 9 tiles in front of it, in 3D, from the same camera as fights. An HTML overlay in the client's design system (`viewer-spec.md` section 2), with icons throughout:
  - **HUD:** at the top, a bar that floats over the board as separate pieces, in the Banner & Seal look: stitched leather tiles for the stats and buttons, and in the middle a parchment band for the stage tracker. On the left, HP; while units wait for a bench slot (7.2), a glowing count of them, whose tooltip names them; the streak from `PlayerView.streak`, flames for wins and frost for losses; and the One Ring's status for its holder. In the middle of the top bar, the stage tracker: the stage, then each round of the stage on an inked route, as a wax seal with its type's icon, in the type's colour, Council gold, PvP red, PvE green, so the icon as well as the colour tells them apart. Rounds played are faded and marked with the person's result once its results have been shown, a tick for a win and a cross for a loss; the round on screen is a larger seal that glows, with ribbon tails and a banner under it giving the round's number and type (Player fight, Monster fight, Council of Elrond); rounds to come are inked circles. At the end of the band, the round's type. Each round names its type and result when hovered. On the right, the Compendium's button in a game (The Compendium, below), and a menu button whose list holds Leave game in a game, Copy fight link while the person's fight plays and in its results, the link to the fight viewer out of one, the 30 fps toggle, the Free camera switch, which lets the mouse move the camera and is off until the person turns it on (`viewer-spec.md` section 3, Camera), remembered in the browser, the Performance stats switch, which shows the frame rate, rendering, CPU and network figures with Copy stats for a bug report, off until the person turns it on and remembered in the browser (`viewer-spec.md` section 6, Performance stats), and the Arena setting (`viewer-spec.md` section 3, Arena), the scenery round the board, remembered in the browser, then the Ambience switch, which holds the arenas still (`viewer-spec.md` section 3, Ambience), ending with the Compendium setting, the codex or Lórien, remembered in the browser (The Compendium, below); Escape closes it, and does nothing else then. Copy fight link puts a fight link to the viewer (`viewer-spec.md` section 6, Fight links) on the clipboard, for a bug report, and says "Fight link copied" for 2 seconds, with the list staying open so it can be seen; where the page can't use the clipboard, as on a page that isn't secure, the browser shows the link to copy by hand. At the bottom, leather pieces floating over the board just above the shop bar and staying there during fights: the level, on a blue wax seal, with its XP towards the next one and, in the same tile since the level sets the limit, the board count, units on the board out of the limit, such as "3/4", which in planning, while the board has room for more units, turns to red wax, pulses and says how many, such as "+1 free", whether or not the bench has a unit to fill them; gold, and a timer that drains as the match step's time runs out and turns to red wax in its last 5 seconds. In planning the timer is also the Ready button: after the seconds it shows Ready in brass with its key, Space, and a click on it is Ready. Once the person is Ready it turns to green wax and says how many others are still planning ("Waiting for 2").
    - **Gift badges:** a lasting Gift puts a small brooch badge in its tier's colour on the corner of the piece it changes: Second Breakfast on Reroll, The Road Goes Ever On and Mirror of Galadriel on the level, Treasure of Erebor on the gold. A piece that more than one Gift changes has one badge, in the colour of the highest tier among them. Hovering the badge names each of those Gifts with its effect.
  - **Shop bar:** in the same look, a leather bar stitched along its top, holding:
    - Buy XP, Reroll and Lock, as chunky leather buttons, each with its icon on a brass coin, its key and its cost;
    - the shop cards. Each shows the unit's portrait (`viewer-spec.md` section 4, Portraits) on a burst of its cost colour, framed in that colour, with its cost on a faceted gem in that colour, a stitched leather strip along the bottom holding its name and its traits as hexagon badges in each trait's own colour (`traits.ts`), icons only, as the trait tracker draws an active trait, whatever the person's board holds, the name on one line, ending in an ellipsis where it is too long, and on a narrower card smaller letters and badges, with the name breaking between its syllables onto a second line where it is too long, and one star badge per copy the person owns, at its star level (`viewer-spec.md` section 4, overlay). A unit without a portrait shows its origin's icon. Hovering a card lifts it, lights it in its cost colour and leans in on the portrait. A card gets a gold border when the person has a copy on the bench or the board, glowing, with gold light behind the unit, when buying it would make a 2★ from two 1★ copies at once (while the fights play, two on the bench; `completesMerge`). A card that can't be bought is greyed, with the reason from `checkAction` in red in place of the strip and the name over the portrait's foot; its tooltip still names the traits, as it does on every card. A full bench is the exception: the card looks as usual, and clicking it shows "Your bench is full" over the bench for about 2 seconds, except while another player's bench is on screen (below), when the card shows the reason as for the others;
    - the person's items, in a tray sunk into the leather, as large chips (`viewer-spec.md` section 2, Item art), two rows of them before it scrolls;
    - and beside the tray, apart from the items since they aren't one, their Smith's Tongs on a rack of their own in riveted blackened iron, under the label "Take off items": one chip of their own art in a socket, with how many there are in its corner when there are more than one (`viewer-spec.md` section 2, Item art). With none, the rack stays, so the bar doesn't shift, and the socket shows their shape sunk dark into the iron, its tooltip saying the person has none.
    - **Recipes:** beside the tray's label, a leather Recipes button with the forge's icon, carrying on a gold coin how many different combined items the person can make from the components in their items, the coin hidden at none; its tooltip says what the number counts, and it has none at none. It opens a leather panel framed in brass over the board, above the tray, and a press elsewhere, Escape or the panel's close button closes it. On the left, a grid of every recipe (`design.md` section 6): the six components along the top and down the side, each with how many of it the person's items hold, such as ×2, and in each cell the combined item its row's and column's components make, so each item shows twice but those made from two of one component, which run down the diagonal. A cell whose item the person can make, holding both its components, or two of one for an item made from two of one, carries a gold tick. Pointing at a cell, or focusing it, marks it, its row and its column, and shows its item on a card on the right: its art, name, recipe, stats and effect, as its tooltip would (`items.ts`), and "You hold both" with the tick, or what it still needs, such as "Needs Mail", "Needs Bow and Mail", "Needs another Cloak", or "Needs Cloak ×2" for an item made from two of one component the person holds none of. A switch, Only what I can make, fades the rest; it turns off when there is nothing to make, and stays off until the person turns it on again. Each time the panel opens, the card starts on the first item the person can make, row by row, else the first cell's. What the grid holds is worked out without the DOM (`recipes.ts`). On a short window the grid's cells shrink, dropping the components' names, so the panel stays below the top bar.
    - While a unit that can be sold is dragged, the bar's stitching turns to brass and a parchment tag offers the sale, turning to gold wax over the bar (Drag and drop, below). The bar works in planning and while the person's fight and its results are on screen, until the next match step (9.4). In a Council the bar keeps its place, empty, so the board's view keeps its size. The bar runs the width of the page, but its cards stop widening at about their width at 1920 × 1080, so on a wider screen, such as an ultrawide, its contents stay together in its middle.
  - **Trait tracker:** on the left, every trait on the board on screen as fights count them, the person's or the one they are looking at (below), from the sim's `teamTraitCounts` and `traitLevelsOf` (`sim-spec.md` section 12.2), so crest Gifts and the Nine's Nazgûl count. Each trait is one line: its icon, its name, and how many count over its next breakpoint, such as "3/4", or how many count alone once its top breakpoint is reached; the other breakpoints aren't shown. Each trait has a colour of its own, the same at every trait level (`traits.ts`), which its icon, its line, its tooltip and the trait counts on unit cards (`viewer-spec.md` section 4) wear while it is active; its line wears it more strongly once its top breakpoint is reached. Active traits come first, the furthest up their breakpoints first, then by how many count; the rest are greyed. Hovering a trait gives its kind, Origin or Class, and whose board it is when it isn't the person's, but not how many count, which its line shows; it says what the trait does, from the trait data: a rule that holds at every trait level, if it has one; then, for a trait with several trait levels, what they give in one sentence, said once, and under it each breakpoint with only its own numbers, the one reached marked and those below it dimmed, since it replaces them; for a trait with one trait level, the whole of what it gives. Numbers that are the same at every trait level, such as the length of the Guardians' shield, are in the sentence. It also shows every unit with the trait, by cost then name, then for the Nazgûl the player's other units wearing a Ring of the Nine, marked with the ring: each as its portrait in a frame of its cost's colour, as the shop's cards have it, with its name over the portrait's foot, its cost on a gem and a star badge per copy owned, at its star level; in full colour and lit when a copy is on that board, darkened in a dashed frame when copies are only on the bench, greyed when none are owned.
    - **Crests:** a crest Gift's +1 shows as a small pip in the crest's tier colour with the brooch and "+1", before the count, which includes it. A crest whose trait has no unit on the board counts nothing (`sim-spec.md` section 12.2), but its trait still has a row, greyed among the inactive ones, with its pip in place of the count and "Needs one Guardian on the board", naming the trait, under its name.
    - **The forge's heat:** the Dwarf trait shows the forge of Erebor's heat towards its next component, such as 3 of 4, set apart from the trait's count, from that board's player (`forgeHeat`, section 5): the person's, or the player they are looking at. It shows on the Dwarf row whenever the tracker lists it, active or not, since the heat is kept. A fight step's view already has the round's forge in it, its heat raised and spent on a component the step pays only as it ends, so through the fight step, the person's fight and its results included, the person's heat is as it stood in the planning the fight was fought from (if the page saw it), until the step ends and pays the component; the results say what the forge made.
    - **The breeding pits:** the Isengard trait shows the pits' stacks, set apart from the trait's count as the forge's heat is, from that board's player (`pitsStacks`, section 5): the White Hand's icon with the number, in the Hand's pale white, so it doesn't read as a second count. It shows on the Isengard row whenever the tracker lists it, active or not, since the stacks are kept. Its tooltip adds what they give now, such as "Your 3 stacks give Isengard units +3% damage and +45 Health.", or when the trait is inactive that they wait until it is active again. A fight step's view already has the round's stacks in it, raised before the fight, so through the fight step the person's stacks are as the view gives them: the fight on screen was fought with them.
    - **Feeding the carry:** with the Sage trait active, the trait's tooltip names the unit the board's Sages would feed, with its star level, such as "Your Sages would feed your 1★ Lurtz.", from the sim's `fedUnitOf` on that board, its Gifts and its stacks, with the Ring's bearer as planning shows it (`sim-spec.md` section 14), or says they would find no ally to feed; on another player's board it names theirs. It is the unit as things stand at the start of a fight; in the fight, the fed unit can change as units die.
    - **The prey:** on another player's board in planning, with their Nazgûl trait active, the trait's tooltip names the person's unit their Nazgûl would hunt, from the sim's `preyOf` on the person's board and Gifts, and the person's stacks, which raise their Isengard units' Health (`sim-spec.md` section 14), or says there is none. It is the prey as things stand; the One Ring equipping itself before the fights can change it.
    - **The trait highlight:** while a trait's line is hovered or has the keyboard's focus, the units on screen that count towards it are highlighted. The units are those of the board and bench on screen, the person's or the player's they are looking at, and while a fight is on screen, the person's side in it and their bench. A unit counts by its origin and classes, and for the Nazgûl a unit wearing a Ring of the Nine counts too, as the tracker counts them; the other side, monsters and summons never do. The highlight comes at once and goes as soon as the line is left, with no fade, so it keeps up as the pointer runs down the tracker. Nothing else in the scene changes, and a sigil turns slowly on the ground under each of those units: a ring in the trait's colour with the trait's icon in medallions round it (`SIGILS` in look.ts), held still under reduced motion. In the shop, each card with the trait takes a frame in its colour with the trait's badge at its right edge, over the card, so a copy owned still shows its gold; the trait's badge on its strip grows and its other badges fade, and the other cards stay as they are. The sigil and the badge carry the trait's icon, so they don't rest on colour.
  - **Tooltips:** items, the One Ring, Rings of Power, Gifts, traits, units, shop cards and buttons show a card when hovered or focused: name, recipe, stats and effect from the data, or what a button does and why it can't be used now. Tooltips, captions and other helper text don't say how to use the page or repeat what is already on screen, or what the person can read off it at a glance, such as their place by HP from the players list or the gold to the next step of interest from the steps: they give what isn't shown, and why something can't be done. A line that only restates its tile, or tells the person something obvious, is left out, and an element with nothing to add has no tooltip. A unit's card is the exception: it is the same whole card wherever it shows (`viewer-spec.md` section 4, Unit cards), so it names the unit, its cost, traits and items even where the shop card or the unit's label shows them too. Smith's Tongs' chip says what they do and that the One Ring stays on; the count is on the chip and a refused drop says why where it is dropped, so the tooltip repeats neither. The level and Buy XP show the shop odds by cost, as the shop rolls them with any Mirror of Galadriel, for the level now and the next level when its odds differ, marking which go up or down. The HUD's stats give what their tiles don't:
    - gold: the gold the next round brings, by kind in the order it is paid: the fight's gold while this round's fight is still to be paid (win and streak gold in PvP, loot in PvE, the Seven's gold on the board as the game fills it from the bench before the fight (7.6), in both), then the next round's interest, on the gold held with the fight's gold in (`interestOn`), and its base income (8.1), with the total. A PvP round has a column for a win and one for a loss, since a draw counts as a loss and win gold can reach another step of interest. Once the person's fight is decided on screen, in its results or while waiting after them, and until the fight step ends and pays it, the fight's gold comes from the round's report (`RoundGold`) in one column, since the view's streak already counts the fight; while the fight plays, the columns stay, so the tip doesn't give its outcome away. A person who is out, or whom the fight on show knocks out, has no gold tooltip, since nothing more comes; When a Council comes next, or the round leaves one player or none so that there is no next round (as the results work it out), there is no interest or base income, and the tip says so. Under it, the interest steps, one for each 10 gold up to the cap (more with a Treasure of Erebor), those the gold held reaches marked;
    - the streak: the streak gold steps (8.2), those it reaches marked, and the streak gold its next result in a row brings;
    - HP: the HP the last round whose results they saw cost them, and, while they are still in and a fight is to come, what losing it costs (9.9): this round's fight until it is decided, then, as during a Council, the next round's, in the next stage after a stage's last round;
    - the level: the XP to the next level and how many Buy XP and how much gold that takes, or, before XP can be bought, the round that brings the next level, besides the odds;
    - the board count and the timer have no tooltip, since their tiles say it all. A shop card's or a Council option's unit card gives the unit's 1★ stats and what its ability does at each star level, how many copies the person owns, and what it would add to their traits (`viewer-spec.md` section 4, Unit cards).
  - **Units:** hovering one of the units on the board or bench on screen, the person's or another player's, shows its card: its star level, traits with how many of its owner's board count towards them, stats at its star level with its items and, on the board, the stats of its owner's Gifts that reach it where it stands, before traits, its items, its ability with its mana and what it does at that star level, the One Ring if it bears it, and, on a 3★ of the person's own, that their shop no longer offers it (6.2), the one place the page says so; its items are on its label too. In a fight, the card shows the unit as it is now (`viewer-spec.md` section 4).
- **Drag and drop** moves units between the bench and the board, swapping with a unit already there; dropping a unit on the shop bar sells it. Dragging one of the person's items onto a unit gives it to that unit, dragging a component onto another of their components combines the two, and dragging Smith's Tongs onto a unit takes its items off (7.7). While the fights play, only units on the bench can be picked up, given items or have their items taken off, and a drop on the board is marked red with the rules' reason. A drag ends when planning or the fight step does.
  - While a unit is dragged, a marker on the board or bench shows where it would go, in gold if `checkAction` allows the move and in red, with its reason by the pointer, if not.
  - While a Captain is dragged over the board, or the pointer is on a Captain on the board on screen, its file lights (`viewer-spec.md` section 5, The Captain's file).
  - From the moment a unit that `checkAction` lets the person sell is picked up, the shop bar is framed in brass, its contents dim, and a parchment tag in its middle reads "Sell" and the unit's name with the gold it sells for (7.5, the sim's `sellPrice`). Over the bar, where dropping sells it, the tag turns to gold wax and the bar glows, with the same words. The shop stays readable under the frame.
  - While an item, the Ring or Smith's Tongs is dragged, the unit it would go to is marked; if it can't go there, the dragged chip says why, such as "That unit holds no items." for Smith's Tongs. Smith's Tongs over another chip in the tray do nothing. Over another of the person's items, that item is marked, in gold if the two combine and in red if not, with the reason on the chip. Wherever a dragged component would combine, over another component or over a unit that holds a lone component, a card of the item it would make shows over the pointer, as its tooltip would.
  - The pointer is a hand over the person's units, and grabs while dragging.
  - While the person drags a unit in planning, each row of their board that one of their row Gifts reaches (Shield Wall the front row, High Ground the back row; `sim-spec.md` section 12.5) glows in the Gift's tier colour, with a tag at the row's left end naming the Gift, so the drop shows whether the unit would get it. A row both reach glows in the higher tier's colour and the tag names both.
- **Items** show on each unit's label as chips, in planning and in fights, and each item names its effect when hovered. Each chip is the item's own art (`viewer-spec.md` section 2, Item art): a part in a bronze frame, a finished item in a gold one.
- **Never colour alone:** as on every page (`viewer-spec.md` section 2), no team, state or status on the play page is shown by colour alone: each has a shape, icon, pattern or text as well, so the page reads in greyscale and to people who confuse red and green. The sides' health bars differ in their ends' shape, a raised or lowered stat and a trait count that reaches a new level have a triangle, a drop that can't be made gives its reason, the shop's odds mark what goes up or down with a triangle, the person's own row and the board on screen have their icons in the players list, a streak's badge its own icon, and the trait highlight puts the trait's icon on a sigil under each unit and a badge on each card, with the trait's badge grown on the shop's cards that have it. A new one needs its cue before it ships.
- **Keys:** D rerolls and F buys XP, in planning and while the fights play; Space is Ready; 1, 2 and 3 take a Gift while the offer shows; B puts the Council or the Gift offer away to see the board, and brings it back, as their See the board and return buttons do; H opens and closes the Compendium (below), except while typing in a field; and Escape closes the Compendium if it is open, or else goes back to the person's own board from another player's. Each key shows on its button, or on the card it picks.
- **The Compendium:** the game's book of reference, a drawer on the right of the play page that opens, in a game, from a book button in the top bar, beside sound, or with H, and closes with its own close button, the top bar's button, H or Escape. Out of a game, on the menu, in the lobby and behind the loading screen, its button is hidden and H does nothing, and leaving a game closes it. It doesn't pause the game: the timer, the fights and the shop go on behind and under it, and the level, gold and timer tiles stay over its foot. It says only what the data says, built without the DOM in `compendium.ts` through the formatters the tooltips use, so its numbers are always the sim's, and it holds nothing the game hides, such as other players' shops or what is left in the pool, and no lore or ratings.
  - **Units:** every roster unit, cheapest first, as a list filtered by cost, and the chosen one large: its portrait, cost and role, its traits, which open the trait, its ability with its mana and its numbers at 1★, 2★ and 3★, the chosen star level's lit, and its stats at that star level, chosen with three star buttons.
  - **Traits:** every trait, origins first, and the chosen one with its rule, what its levels give and each breakpoint, and its units, which open the unit.
  - **Items:** the recipe grid, a row and a column for each component with each combined item where its two components meet, and under it the Rings of Power; the chosen item with its art, its recipe or kind, its stats, its effect and, for a Ring of Power, its bonus on its kin.
  - **Statuses:** each status a unit's label can show, with its icon, what it does in a line, and the units whose ability gives it, found from their abilities' effects.
  - **Rules:** short: the rounds and the damage for losing, gold, levels and the shop with its odds by level, units and merging, and fights in four lines; then the keys.
  - **Search:** a field in its head searches the units, traits, items and statuses, whatever their accents, so "eowyn" finds Éowyn: what is named so first, then what mentions it, each with what it is. Choosing one opens it in its tab. Escape in the field clears it first, then closes the book.
  - **Looks:** two, chosen under Compendium in the menu after the ambience and remembered in the browser: the **codex**, the default, a dark red leather book with gold foil, the chosen thing on top and every other below it as small round faces, each with its cost, whose names come on hover; and **Lórien**, light pages in green ink and gold with every unit as an arched card, its cost on a leaf, and the chosen one in a column on the right. Both set their text in Cormorant Garamond and their headings in Cinzel or Cormorant italic. Neither shows a cost or a choice by colour alone: costs are numbers, and the chosen tab, star level, filter and card each have a mark of their own.
- **Players list:** every player in standings order, each as a medallion beside a plate. The medallion holds the player's crest, the icon of the faction their board leans on (the first origin in their trait tracker's order) in that faction's livery colour, inside a ring that fills with their share of HP; badges on it say whether they are a bot and give their level. The plate has their name, their streak, whether they are away and whether they hold the One Ring, and their HP as a number and a bar coloured by how much HP is left. The person's row is gold, and players who are out are dimmed with their place.
- **Other players' boards:** in a Council and in planning, clicking a player still in the game in the players list, or pressing Enter on their row, shows their board and bench in place of the person's, from `MatchView.players` (`server-spec.md` section 6), so it follows their changes as they make them.
  - Their units stand where they placed them, in their own perspective, in their liveries as their units always are, with their items and, on the One Ring's bearer, the Ring.
  - The trait tracker counts their board and their crest Gifts, and its title and tooltips name them.
  - A bar at the top names them and shows their HP, level and units on the board, gold, and the items not on a unit, with the One Ring while they hold it unworn, and after them, set apart by a divider, their Smith's Tongs while they have any.
  - Their row in the players list is marked in red, with an eye among its badges.
  - The bar's Your board button, Escape and the person's own row bring the person's board back, and so do the round's fights and the end of a Council, so each round starts on the person's own board.
  - Looking changes nothing in the game. The HUD and the shop bar stay the person's own, and the shop works as usual, but units and items can't be dragged, and a Gift offer waits, until the person's own board is back.
- **Council:** a panel with the title, whose turn it is ("Your turn", or who the person is waiting for) and the timer on one line; under it the pick order; then the nine options. The person picks one when it's their group's turn. Bots pick one at a time (`server-spec.md` section 5.1), so each pick can be seen as it comes. A See the board button at the end of the title's line, with its key, B, puts the panel away so the board shows, the person's own or the one they are looking at; a Back to the Council button where it stood brings it back, and so do B, the person's turn starting or ending, and a new Council, so they don't miss their turn or the picks it brings.
  - **Pick order:** a row of wax seals, one per player still in the game, in the order they pick, each group of two over a bracket: a tick under a group that has picked, and an arrow under the one picking, whose seals stand a little higher and glow until they pick. A seal shows its player's initials ("B3" for Bot 3), or for the person their icon in gold wax, with their name under it. Once a player picks, their seal becomes the portrait of the unit they took, with the item that came with it as a small chip, popping in as it lands; its tooltip names the unit and item.
  - **Options:** each is a card filled by its unit's portrait (its origin's emblem until it has one), in its cost's colour, with its cost, the item it brings as a large chip in the corner, and its name, traits and item's name over the foot of the card. The One Ring's card smoulders, and a Ring of Power's has a gilded double frame; each names its ring. A taken option is greyed, with its picker's wax seal stamped on it as the pick comes (red wax, or gold for the person's own) and their name on a parchment tag under it, "Yours" for the person's. A page that opens partway through a Council shows the picks already made without stamping them. With reduced motion, picks are shown stamped, without the stamping.
- **Rings of Power** show like other items, as round chips with the ring's own art, its metal, stone and theme, each naming its effect when hovered.
- **The One Ring:** the Ring's Council option shows the Ring instead of a component. The holder sees the Ring's Corruption and Corruption tier in the HUD, in the tier's colours, and a Mount Doom button when they can destroy it. The Ring is a chip among the person's items, which they drag onto a unit to make it the bearer. The bearer's label shows the Ring and its Corruption, in planning and in fights, and the players list marks the holder.
- **Gifts:** during planning with an offer, the board and side panels dim and blur behind the offer, with shafts of light and drifting motes in the tier's colour, under the tier's name with its icon and the title. The three Gifts are dealt in as tall cards, one after another, each in a gilded frame of its tier's metal with the tier's gem, whose icon's shape says the tier, set in its top edge. A card shows its art, a painted scene with up to two units of its story standing in it from their portraits, or its kind's icon where no unit fits (`GIFT_ART` in `gift-art.ts`); then, on a pill, the kind of Gift and when it acts, such as "Gold · At once", "Combat · Every fight" or "Crest · Elf · Always", from its data; its name; its effect, with the numbers in its tier's colour; and its key. Hovering a card lifts it and dims the other two. A click or the keys 1, 2 and 3 take a Gift. Under the cards are Reroll all three, until it is used, and See the board, and the rule that an offer left unpicked is taken at random when planning ends, left out when the board's area is short. The whole offer scales with the board's area, so it fits the windows the page supports. See the board puts the offer away so the board behind it shows and can be arranged, as TFT's augments can; a Choose a Gift button where it stood brings it back, and so does a new offer, such as a reroll's. Both buttons show their key, B, which does the same. Hidden or not, an offer left unpicked is picked at random when planning ends. Under reduced motion nothing is dealt, swept or drifts. The person's Gifts are listed under the players list with their tier's icon, each naming its effect when hovered.
  - **The reward arriving:** when the person picks a Gift that gives something at once, the picked card folds away into a spark in its tier's colour, and what the Gift's record says it gave (9.10, Records) flies from there along an arc to where it went, 0.6 seconds each, one after another 0.12 seconds apart: coins to the gold tile, each item to its chip in the item tray, each unit to its bench slot, or, waiting for room, to the bench's right end. What lands there pulses once. Under reduced motion nothing flies: the card closes and what it gave pulses where it landed. An automatic pick shows the same when planning ends.
  - **What a Gift gave:** the tooltip of a Gift that drew its reward at random (components, combined items or units) ends with what it drew, from its record: each item's chip with its name, or each unit's portrait framed by cost with its name. A Gift of a fixed amount of gold has no such line, as its effect already says it.
  - **What a lasting Gift has given:** the chip of Second Breakfast, The Road Goes Ever On or Treasure of Erebor shows at its end what the Gift has given so far, from its record, once that is more than nothing: the gold its free rerolls saved, the XP, or the gold above the usual interest cap. When it grows, the number swells and settles over 0.4 seconds.
  - **The Fellowship:** its chip shows its damage amp now, 4% for each different origin among the units on the board (`sim-spec.md` section 12.5). While the person drags a unit in planning, it shows what the drop would make it, such as "+20% → +24%", the new value green if higher and red if lower.
- **Fights:** the person's fight plays back with the viewer's playback, at 1×, from start to end: speeding it up and skipping it are the fight viewer's, for looking at a fight closely (`viewer-spec.md` section 6, Playback), and test mode's (Test mode, below), not the game's. The others run headless. The camera stays where it was in planning, so the board doesn't move. When the person is team B, the fight is drawn turned half round, so their side is near, on the pale half, rather than the camera moving. The person's bench stays in front of the board with their units on it, and the shop bar stays open (9.4), with the top bar on its single row. The person's units always have green health bars and their opponent's red; units look the same on both sides (`viewer-spec.md` section 4). A swallowtail banner shows Victory in brass, Defeat in red or Draw in leather when it ends, below the top bar. The finished fight stays on the board, its winners playing their victory and the other living units idling, until every fight of the round has ended (the fight step's time left, less its results and slack, `server-spec.md` section 5.3), so the results open for everyone at once; then it stays on through the results and the wait after them (`viewer-spec.md` section 5, Animation); one the next match step cuts short before its end (`server-spec.md` section 10) stays as it was.
  - While it plays, the game's view already has the fights' outcome in it: damage and streaks (`server-spec.md` section 5.1); players they knock out are placed only when the fight step ends. The HUD and the players list show HP, streaks and places as they were planned, if the page saw the planning, so they don't give the outcome away; gold, level, XP, the shop, the bench and items are live, since the person can shop. The board count and the trait tracker count the person's side in the fight. The outcome shows from the results on, in the HUD, the stage tracker and the players list.
- **Damage meter:** while the person's fight plays and through its results, a drawer at the bottom left, under the trait tracker, shows the damage their units have dealt so far, and opens from its head to a meter of what each of them has dealt, taken, or healed and shielded (`viewer-spec.md` section 8). It shows only the person's own team.
- **Results:** for a few seconds once every fight of the round has ended, the person's outcome, then what the round did to them, played in as the results open. They stand over the board with no panel behind them, only a soft shade in the outcome's colour so they read on the floor, and take no clicks but on the gold's chips, so the board and bench under them stay in reach. They are opaque as they play in, then fade to about 40% (3 seconds in, over 0.8) and stay so until the next step, so the board shows through while the person shops. Each outcome has its own look: a Victory's title in gold lands from large in front of turning rays, bursting into sparks with a glint across it; a Defeat's in red falls and slams down, shuddering, with a crack of red and embers, and under it the victor: the other side's strongest survivor (by cost, then star level, then the first in action-slot order; summons aren't survivors), as its portrait or, for a monster, which has none, or when no survivor is left, such as a win with only summons alive, the round's icon, over a dark turning vortex with a jeer in a speech bubble and its stars, and under it the opponent's name, or in PvE the monster's ("Monsters" when no survivor is left); a Draw's, or No fight's, in steel, closing up from wide letters. Then their HP as a heart in a ring that shows the share of their starting HP left, which takes the hit, shaking and shedding shards as the number counts down and the ring shrinks, with the HP lost, if any, slamming in as big red figures beside it; then the gold coming in, each part as a chip with its icon, in the order it is paid: the fights' gold from the round's report (`RoundGold`: win, streak, loot, the Seven) and the next round's interest and base income (8.1), unless a Council comes next or the round leaves one player or none, so that there is no next round. With them, the components the forge of Erebor made the person this round, from the round's report (`forged`), each as its chip and name in forge orange beside the anvil, "Forged". One coin per gold flies from each chip into a purse that counts up from the gold held before (at most 24 coins, bigger ones above that). Each chip's tooltip gives its gold, and what it is for where its name doesn't say (the streak, the Seven, interest and income). The interest is worked out as the results open, from the gold held then plus the fights' gold (`interestOn`), and doesn't change if the person spends while the results are on screen. A person knocked out sees that they are out instead of the gold. With reduced motion, the results show how all this ends, and still fade. A page that comes to the results late, already waiting, shows them faded. Other players' damage isn't listed: the players list shows their HP. When the page's replay of the person's fight doesn't end as the server's result says, the fight isn't played: the results come at once, with a line under them saying why it wasn't shown and that reloading updates the page (`server-spec.md` section 10, The fights' check).
- **End:** two halves of the same width. On the left, the person's place out of the number of players, and "You win!" for a win; then the standings, the top three on a podium, second, first and third from left to right, each step as high as its place and in its medal's metal, with the place, a medal or trophy and its ordinal, so the place isn't told by colour alone. Each player on it shows their strongest unit's portrait (by cost, then star level, highest first, then by name), their name with a bot or person icon and You for the person, their first two active traits with how many count, and their level. Fourth place and below are one line each under the podium: the place, the strongest unit's portrait, the name and the first active trait. A player still in, while the game goes on without the person, has no place yet: they stand on a plain step, lower than the medal steps and in no medal's metal, with their HP in place of a place. On the right, the person's Fellowship: the person's last board, strongest first, each unit as a card filled by its portrait with its cost, star level, name and items, and when hovered the unit's card at its star level with its items; their level; their active traits with how many count; and New game and Back to menu. A player's units go back to the pool when they are eliminated (9.9, step 6), so the page remembers each player's board from every state it gets while they are still in, and shows that one. A player the page never saw still in, as after it came back to a game the person was already out of, shows no board, and the person without one sees the left half alone.
- **Timers:** 30 seconds of planning (`design.md` section 9), or 45 with a Gift offer, ended early by Ready; 15 seconds for the person's Council pick, after which they get a random option. The match runner on the game server keeps them.
- **About:** after the versions at the bottom of the menu (`server-spec.md` section 10, Menu), a quiet About link opens the About panel in the menu's place, over the menu's dusk sky: the notice that the game is an unofficial, non-commercial fan project, not affiliated with or endorsed by the Tolkien Estate, Middle-earth Enterprises, Warner Bros., New Line Cinema or Amazon, whose names and marks belong to their owners; links to the source code, its licence and its credits (`LICENSE`, `CREDITS.md`), each opening in a new tab; and Back, which returns to the menu, as Escape does. Leaving the menu shuts it. The notice, the game's name and the source's address are in `packages/client/src/brand.json` (`docs/ip-swap.md`).
- **Loading:** from the moment the page opens, it loads what a game draws, behind the menu, six files at a time and in an order (`load-order.ts`, `load-queue.ts`), so what a game waits for isn't held up behind the rest:
  - **The opening** first: what 1-1's planning can show. That is the 1★ models of the units of the costs the starting unit and the first shop can have (the starting kit's costs, and those the shop's odds give a chance at 1-1's level, 2: today the 1-costs) and of 1-1's monsters, the chosen arena (`viewer-spec.md` sections 3 and 4), those units' portraits, and the art of the item components and Smith's Tongs, which the starting kit and 1-1's loot give.
  - **The rest** behind it, none of it starting while a file of the opening, or one something on screen waits for, is still loading: the other units' 1★ models and portraits by cost, cheapest first, the monsters' models by the stage they first fight in, the summons' last, and the other items' art.

  A game is shown only once the opening's files and the shaders the models need have loaded or failed: until then a loading screen covers the whole page, with the title, a gold bar and the share loaded, and fades out once it is done, so the board doesn't open on pawns, a bare background or empty cards. A game against bots is started on the server only then, so its timers don't run behind the screen; a game in a lobby with other people goes on at the server's pace, and keys do nothing while the screen is up. If nothing more loads for 15 seconds, the screen gives up and the game is shown as it is, with pawns for the models still missing. It shows only for the first game. Nothing that loads behind the opening is waited for: a unit drawn before its model has loaded, such as one from a later shop or on another player's board on a slow connection, or one in a game joined after it started, stands in as a pawn until its model arrives, and its file loads ahead of everything still waiting, as 2★ and 3★ models do (`viewer-spec.md` section 4). Browsers keep the files between visits, so a later visit downloads only what has changed (`server-spec.md` section 9, Caching).
- **Sound:** sounds for the interface, ability sounds in the person's fight, and background music, on the play page only (`viewer-spec.md` section 1). Browsers start sound only after the person presses something, so the page starts it with the first click or key, and it falls silent while the tab is hidden.
  - **Interface sounds** are made in the page with Web Audio from a table of short tones and noise (`sound.ts`), with no sound files. A sound goes with what the person does: a click for a button, Buy, Sell, Reroll, Buy XP, Lock, picking up a unit or item, putting a unit down, giving an item or the Ring, taking items off with Smith's Tongs, combining components, taking a Gift, a Council pick, Mount Doom and Ready. Each plays as the action is sent, if `checkAction` allows it, and a soft "no" plays instead for an action it refuses or a click on a disabled button, such as buying with a full bench. Dropping a unit back where it was picked up is a quiet put-down. Other sounds follow the game: a level up as the game's view shows it, a 2★ or a bigger 3★ merge as its star-up swaps the model or cracks the shell (`viewer-spec.md` section 4, Star-up), a tick in each of the last 5 seconds of planning or a Council turn, higher in the last 2, the call to arms in the music as the person's fight starts (below), and a sting for Victory, Defeat or Draw as it ends, or as it is cut short by the next match step or test mode's Skip; a Victory or Defeat has music in place of its sting while the music is on (below). In the results, a thump as the HP takes the hit and a clink as each coin lands in the purse, at most one sound per 30 ms of each kind. At the end, a fanfare for 1st place and a toll for the rest, once a game: a person who is out and keeps watching doesn't hear the toll again with each round's results.
  - **Ability sounds:** in the fight on screen, each unit's ability has its own sound, the take chosen for it in the ability-sound study (`packages/client/art/sound-study/`), made from tones and noise like the interface's sounds (`ability-sounds.ts`). Monsters' and summons' abilities have none, and neither do basic attacks. A sound has three parts, each played as display time reaches its moment (`ability-watch.ts`), so they stay with what is seen, at the playback's speed:
    - the **cast part** at the cast, through the wind-up;
    - the **release part** at the release, once for each hit of a multi-hit; one that lasts until its hit lands, such as a lob's whistle, lasts the time to it at the playback's speed, to the last landing for a release with several, such as a charge's;
    - the **impact part** as each hit lands: on the landing ticks in the `cast` event's aims, for what lands on enemies, or, when nothing does and the ability has no delayed step, for what lands on allies; a delayed step's after its delay; and for a dash, a charge, or a projectile with several targets for one shot, such as a bounce, a piercing line or a volley, as each of its hits lands, since they land on enemies one after another as they are reached.

    An interrupted cast's sound fades out over 50 ms and the rest of it doesn't play, and so does a cast whose caster dies in its wind-up, even in the frame the cast starts. A caster that dies after its release looses no more shots, and its strikes and delayed steps don't land (`sim-spec.md` section 10.6), so their release and impact parts don't play; what it has already loosed still lands and sounds. At most 6 casts sound at once; a cast beyond them is silent. Each unit's sound plays at its own level (`ability-levels.ts`): the takes range over about 30 dB, the cheap units' quiet and the big ones' loud, so each is moved half the way to the median take's loudness, measured as its loudest part's loudest tenth of a second (`packages/client/art/sound-study/levels.mjs`). The big abilities still stand out, but a quiet take isn't lost under the music. Each cast's pitch is moved up or down by up to 4% at random, so a unit that casts often doesn't sound like a loop. Leaving the fight, or the next match step cutting it short, fades out whatever is playing. Ability sounds don't lower the music.
  - **Music:** music plays throughout a game, as well as on the menu and in the lobby: looping tracks, calm for the menu, lobby, Councils, planning and the end, and battle for the fights and their results, with a short call to arms as each fight starts and music for a won or lost fight as it ends. Battle is one of two pieces the person chooses between in the settings: Clash, a fast loop with a hook that keeps coming back, and Gallop, a cavalry run in 6/8. As the calm music gives way to the person's own fight, the call to arms plays, a brass call over a drum roll (not for a person who is out, whose rounds go from the end straight to the results): the calm music fades out under it over 0.8 seconds, and the call ends on the dominant, A major, so the battle music comes in at full volume on its first beat, a D minor chord with a crash, 4 seconds after the call starts, as its last chord lets go. With the music at 0, or no file for the call, a horn from the interface's sounds plays instead. Every other change of track, and a change of battle music while it plays, crossfades over 2.5 seconds along an equal-power curve, so the loudness doesn't dip in the middle. Leaving a fight during its call to arms fades the call out the same way. As the person's fight ends in a Victory or a Defeat, or is cut short by the next match step or test mode's Skip, its music plays once in place of the sting: the call to arms answered, its climb in D major and on to a full D major chord for a Victory, about 8 seconds with its reverb; for a Defeat, the climb in D minor, breaking off and sinking onto a tolling bell, about 10 seconds. The battle music fades out under it over 0.4 seconds, and so does the call to arms if the fight is cut short during it, and the battle music comes back in over 2.5 seconds once it ends, where it has got to; when the track changes meanwhile, as planning comes, the new track waits for the music to end and then comes in over 2.5 seconds, so a quick round doesn't cut its last chord short. It plays at 140% of the tracks' level, so it stands out as the stings did, and with the Music volume, not Effects. With the music at 0, or no file for it, the sting plays instead; a Draw always has its sting. The calm music picks up where it left off, so each round doesn't start it from the top; the battle music starts from the top each fight. The music is in `public/music/` (`calm.mp3`, `fight-start.mp3`, `victory.mp3`, `defeat.mp3`, `battle-clash.mp3`, `battle-gallop.mp3`), composed as scores in `packages/client/art/music/` and rendered with FluidSynth (`pnpm music`), all at the same loudness. The page plays a file only if it is there (the build lists the files, as it does models). The victory, defeat and end stings lower the music while they play.
  - **Settings:** a sound button in the top bar opens a list under it, like the menu's, with a mute switch, Music and Effects volumes, from 0 to 100, and a switch for the battle music, Clash or Gallop, remembered in the browser. Effects covers the interface's sounds and the ability sounds. They start unmuted, with both volumes at 80, and Clash. A volume sets a gain by its square, so the slider's middle sounds about half as loud. The balance between the kinds of sound is set in the page, not by the volumes (`MIX` in `sound.ts`): at the defaults the music plays at a quarter of its file's level, the interface's sounds at about half of theirs, and the ability sounds at their levels, so that a typical one is about 6 dB above the battle music. Volumes saved before this balance existed are dropped for the defaults; the mute and the battle music are kept.
- **Desktops only:** the play page is for desktops and laptops, played with a mouse and keyboard. Phones and tablets aren't supported: the page has no layout for small screens and doesn't read touch gestures, and they are to get apps of their own (`design.md` section 13, Phone and tablet apps). The page doesn't scroll; the board fills it.
  - **Performance:** the page draws at most two device pixels per CSS pixel. It draws each frame as `viewer-spec.md` section 3 (Arena, Cost) and section 5 (Effects, Cost) say, and its pulses only fade what is painted (`viewer-spec.md` section 2, What moves on the page).
  - **The fight viewer** (`index.html`) is a tool for tuning: the play page's menu links to it outside a game.
- **Errors:** an error the page doesn't catch becomes an error report (`server-spec.md` section 13.3), built without the DOM in `report.ts`: the lobby's code, the person's seat, the last state from the server and, while the person's fight is on screen, its fight link's hash (`viewer-spec.md` section 6, Fight links). Every game runs on the server, which adds its own report, with the match record that plays the game again (`pnpm replay`), in its log. The page logs the report to the console and sends it to the game server that served it with `POST /report`. Each different error is reported once, and at most 5 in all, so one that repeats every frame doesn't flood the server.
  - A small panel low in the middle of the screen, over everything, the loading screen too (`ui/error-panel.ts`): an alert icon and "Something went wrong", a line saying whether the report reached the server ("A report was sent to the server." or "The report couldn't be sent."), Copy report, and a close button. The panel holds the first report, which is most likely the cause of any after it. Where the page may not use the clipboard, Copy report shows the report in a box, selected, to copy by hand.
  - An error in the game's match on the server ends that game (`server-spec.md` section 13.2): the person is back at the menu with "Something went wrong with this game, and it has ended."
- **Seed:** random, from the game server, which never sends it (`server-spec.md` section 4). `play.html#bots` starts a game against bots straight away, as the menu's Play against bots does, and `play.html#bots&seed=7` with seed 7, on a server that takes chosen seeds (`server-spec.md` section 9), to play the same start again.
- **Test starts:** to test a later round without playing up to it, a game against bots from a link can start later on: `play.html#bots&seed=7&round=3-2&gold=50`. Bots play every seat, the person's too, until round 3-2 begins, at its Council if it has one, and then the person gets 50 gold more. `round` and `gold` can each be left out: `round` defaults to `1-1` and `gold` to 0. Only a server that takes chosen seeds plays a test start (`server-spec.md` sections 5.4 and 9); the same seed and test start give the same start. A link whose round or gold can't be read, such as `round=3` or `gold=-5`, asks for no test start.
- **Test mode:** so agents and developers testing a game against bots don't wait through every fight, `&test` in a `#bots` link, such as `play.html#bots&seed=7&test`, adds two buttons to the right of the top bar: the fight's speed, 1×, 2× or 4×, a click stepping to the next and the choice holding from fight to fight, and Skip, which says Skip fight while the person's fight plays and jumps to its results, leaving the fight on the board as it was, and Skip results in its results and ends them, so the person has finished watching (`server-spec.md` section 10). At 2× or 4× the finished fight's results open after its hold without waiting for the round's other fights to end. Neither changes the game: the fights are decided before they are shown. Only a dev build has test mode, so players never see it, on any server. A page that rejoins its game keeps the test mode its tab had; leaving the game for the menu, and a `#bots` link without `&test`, turn it off, so a game started from the menu, New game included, is never in test mode. A test of fight timing, the results or the steps between rounds leaves it off (`test-mode.ts`).

---

## 13. Tests and acceptance criteria

**Pool and shop**
- Copies are conserved through buying, selling, rerolling, merging, Councils and eliminations.
- Shop odds over many rolls match the level's odds, and sold out costs are skipped.
- Shops don't refresh while locked.
- A unit the player owns at 3★, on the bench or the board, is never in their rolls, refreshes and rerolls alike, while other players' rolls still offer its copies; copies of it already in the shop when the 3★ forms stay until the next roll and can be bought.
- After the 3★ is sold, or Consumed as the One Ring's bearer, the next roll can offer the unit again; while the fights play, a 3★ waiting to merge with board copies leaves nothing out until the fight phase ends.
- A cost whose only copies in the pool are of units the player owns at 3★ has no weight for that player, and a slot with no cost of any weight stays empty.
- A roll draws two numbers for each filled slot and none for an empty one, with or without a 3★ owned, and a game in which no one owns a 3★ rolls exactly as before.
- Councils still offer a unit a player owns at 3★, that player's Council included.

**Bench, board and merging**
- Merging on buying, including with a full bench and when copies are on the board, and two levels of merge from one purchase; while the fights play, copies on the board waiting until the fight phase ends.
- Council and Gift units with no room waiting, oldest first, until a sale, a move, a merge or the board filling frees a slot; copies are conserved while they wait.
- Where the merged unit goes.
- Refunds for 1★, 2★ and 3★ units.
- Moves, swaps and the level limit; filling the board before a fight.

**Items**
- Giving components and items, combining, the 3-item limit, and giving to bench units.
- Items going back to the player on selling, and moving to the merged unit on merging, with the extras going back.
- Fights get the board units' items; eliminated players' items are gone.
- Smith's Tongs: one in each starting kit and one more in the 4-7 loot for every living player, given when the fight phase ends, with every generator's draws the same as without them.
- Taking items off with Smith's Tongs: every item back to the end of the player's items in the order the unit held them, combined items whole, a lone component as a component and Rings of Power included; the unit keeping its place, its id and the One Ring; one Smith's Tongs spent.
- Taking items off refused, changing nothing, with no Smith's Tongs, on a unit that holds no items or only the One Ring, on a board unit while the fights play, and on an empty place; allowed on a bench unit while the fights play; an eliminated player's Smith's Tongs gone.

**Gifts**
- Offers in the Gift rounds only, of the right tier, never repeating a held Gift, with at most one crest.
- One reroll, picking, the automatic pick, and each Gift's reward: gold, components, combined items, units (and their fallback cost), XP, free rerolls, shop odds, interest and XP per round.
- Gift units leave out units the player owns at 3★: never one of them, falling back to the next lower cost when the Gift's cost has no other copies, a 3★ the first of Muster of Rohan's units makes left out of the second, and no unit, with no draw, when neither the Gift's cost nor any lower cost has a copy the player can be offered.
- Fights get both teams' Gifts.
- Each Gift's record: gold, items and units at the pick (units after a fall back, waiting ones too), free rerolls and the gold they saved, The Road Goes Ever On's XP (none at the top level), and Treasure of Erebor's interest above the usual cap; records take no draws.

**The One Ring**
- Arrival at 3-4 with Bilbo, automatic picks skipping it, and coming back when nobody takes it.
- Corruption by round, every other round for Hobbits; Consumed at 10; equipping itself; giving and moving it; selling and merging the bearer.
- Hobbit fights, destroying it and its reward, stealing by a surviving Gollum, and the holder's elimination.

**The forge of Erebor**
- Heat rises by 1 or 2 at the start of each round's fight with the Dwarf trait active at that level, crests included, in PvP and PvE rounds alike, never in a Council and never for a ghost of the player's board; never lost while the trait is inactive.
- At 4 heat or more, 4 are spent for each component, drawn with the game generator after every player's loot, in seat order, only for players above 0 HP, and paid when the fight phase ends; a round with no forge components draws exactly as before.
- `forgeHeat` is in every player's public view.

**The breeding pits**
- Stacks rise by 1 or 2 at the start of each round's fight with the Isengard trait active at that level, crests included, before that fight, so its fights have them, in PvP and PvE rounds alike, never in a Council and never for a ghost of the player's board; never lost while the trait is inactive; they draw nothing, so a game with no Isengard draws exactly as before.
- Each fight gets the player's `pitsStacks` as its team's `pits`, a ghost its owner's, and the monsters' team 0.
- `pitsStacks` is in every player's public view.
- Bots value Isengard more the earlier they can start it and keep it as their stacks grow; with `isengardEarly` [0] and `isengardPerStack` 0 they value it as any other trait. A bot guarding its prey counts its stacks, which can make an Isengard unit the prey.

**Rings of Power**
- Two at each Council from 2-4, drawn from the supply, never on the One Ring's option; unpicked ones back to the supply.
- One per unit, when given and when merging; the Seven's gold, double on a Dwarf; the One's Corruption in every fight while it is held.
- The Three and the Nine gone everywhere when the One is destroyed; an eliminated player's rings back to the supply; copies conserved throughout.

**Economy**
- Income by round, interest steps and the cap, win and streak gold.
- XP and levels: automatic levels, passive XP, buying XP, carrying over and the cap at 9.

**Rounds**
- The schedule for stages 1 to 3; the starting kits, and the game opening on 1-1's planning with a shop.
- Matchmaking avoids the last 3 opponents when it can, and an odd count gives exactly one ghost fight.
- Player damage, draws, ghost owners taking no damage, and PvE losses.
- Eliminations, places for players eliminated together, and the end of the game.
- Council groups in HP order, picks, automatic picks, and selling a unit that doesn't fit.
- Every PvE board is valid sim input; loot is given win or lose.

**Determinism**
- The same seed and the same calls give the same game; compare a hash of every round report.
- A full 8-bot game is the same twice.

**Bots and performance**
- 8 bots finish a game. Every place from 1 to 8 is given out once, and games end around stage 6 on average.
- A bot with Smith's Tongs takes the items off a unit holding 2 or more, on its bench or on its board where its first item would now go to another unit, by role or to a ring's kin, and gives them out to the units they now go to; it keeps them for a unit holding fewer, one its first item suits, and one whose first item no other unit can take; it uses at most one a round, board units first (section 11).
- Bots place Tanks and Bruisers at the front and units with Range 3 or 4 at the back, and give Staffs to a Caster or Support and Blades and Bows to a unit that isn't on a Tank, Caster or Support template.
- A full 8-bot game takes under 2 seconds in Node.
- A full 8-bot game with the 45 units finishes, and the pool starts at 702 copies, 9 units at every cost, Shelob's 9 copies among the 5-costs, with copies conserved through it.
