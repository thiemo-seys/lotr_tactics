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
| When income is paid | As every PvP and PvE round starts, or the Council before it (8.1) |
| Interest | Counted on the gold held before that round's income |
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
| A first game | The rules unchanged; only the bots' numbers (11), the timers (`server-spec.md` 5.5) and the play page (12.19) differ. Each first game shows every lesson afresh |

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
- The game seed is a safe integer, read as its decimal digits, or 1 to 64 letters, digits and hyphens; the server's are 32 random hex digits (`server-spec.md` section 4).
- Each stream is SHA-256 in counter mode: its block `n` is SHA-256 of the ASCII text `seed/stream/n`, whose eight big-endian 32-bit words, each over 2³², are its next eight numbers. Streams are 0 for the game generator, 1 + seat for shops, 20 + seat for Gifts, and from 100 up for bots.
- Players see the game generator's draws, fight seeds among them, and their own shops and Gifts; SHA-256 keeps these from telling the seed, another stream or a later draw.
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

As every PvP and PvE round starts, or the Council before it, so every fight's results show the next shop's gold:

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
- **No start round:** the game opens on 1-1's planning, with the starting kit, first income and level 2 given and the shop rolled.

### 9.2 Round start

At the start of a PvP or PvE round, the One Ring gains Corruption if it has a bearer (9.11). Then, for every living player in seat order:

1. the automatic level (8.3)
2. income (8.1), unless a Council paid it
3. passive XP (8.3), plus 2 for The Road Goes Ever On
4. free rerolls for the round, from Second Breakfast (9.10)

Then the shops refresh (6.3). In a Gift round, every living player then gets a Gift offer, in seat order (9.10). Then planning begins.

A Council round pays every living player's income (8.1), then sets up the Council (9.6).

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
  seed: number | string;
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
- **The first game's bots:** in a first game (12.19) the 7 bots play by `FIRST_GAME_BOTS` in `data/bots.ts`, top-level fields laid over `BOT` as `versus` lays its `changes`, so they are gentler with no new bot logic; a bot playing the person's seat keeps `BOT`. The levers, every value *(placeholder)* for balancing: `levelTargets` about a level lower at each stage; `rollFromStage` later, `maxRerollsPerRound` fewer and `panicHp` lower, for fewer 2★ and 3★ units; `focusTraits` 1, for looser comps; `captainLead` 0 and `guardPrey` false, for plainer boards; `tongsMinItems` above any unit's items; and `gifts.rerollBelow` 0. They still buy pairs and merge, so they look like they play.
  - **Target:** a bot playing by `BOT` among 7 first-game bots averages a final place of 1.8 to 2.6 and is in the top 4 in at least 85% of games *(placeholders, in `data/balance.ts`)*, so a new player, weaker than a bot, usually finishes in the top 4. `versus --first-game` plays one seat by `BOT` and seven by `FIRST_GAME_BOTS`, the lone seat moving round the table from game to game, and prints the lone bot's figures against the target.
- **Roster slice D's Shelob:** bots need nothing new for her either. A Bruiser with Range 1, she is placed at the front with the Tanks and Bruisers, and leaps to the enemy's back line with the other Burglars when Burglar is active; she counts towards a bot's Mordor and Burglar focus, and can be its attacker and take its Blades and Bows, as a Bruiser that isn't a Tank. Bots don't weigh the poison or Wounded against the other side's heals; countering healers is a later refinement, for a balance run to show whether it matters.

---

## 12. Client: playing against bots

The play page, `play.html` in `packages/client`. Out of a game, its Settings link to the fight viewer (`viewer-spec.md`), a tool for tuning, which links back. `server-spec.md` section 10 covers the menu, lobbies and how the page follows the server.

- **Running the game:** every game runs on the game server's match runner, one against bots too. Play against bots makes a lobby with the person alone in seat 0 and starts it at once, so bots take the other seats. How bots pace their picks and plans, and finish a game the person is out of, is in `server-spec.md` section 5.1.
- **Timers:** 30 seconds of planning (`design.md` section 9), or 45 with a Gift offer, ended early by Ready. 15 seconds for the person's Council pick, after which they get a random option. The match runner keeps them. A first game waits for the person (12.19).
- **Seed:** random, from the game server, which never sends it (`server-spec.md` section 4). `play.html#bots` starts a game against bots, and `play.html#bots&seed=7` asks for seed 7, to play the same start again (`server-spec.md` section 10, Links).
- **Desktops only:** the play page is for desktops and laptops, with a mouse and keyboard: no small-screen layout or touch gestures, since phones and tablets are to get apps of their own (`design.md` section 13, Phone and tablet apps). The page doesn't scroll; the board fills it. It draws at most two device pixels per CSS pixel (`viewer-spec.md` sections 2, 3 and 5).

### 12.1 HUD

The planning view is the person's half of the board and their bench, from the same camera as fights, with the HUD over it.

- **Top bar:** on the left, HP; a count of the units waiting for a bench slot (7.2), whose tooltip names them; the streak, with an icon for wins and another for losses; and the One Ring's status for its holder. In the middle, the stage tracker. On the right, the Compendium's button in a game (12.12), the speaker (12.14) and Settings.
- **Stage tracker:** the stage's rounds, each with its type's icon. Once its results have shown or the next match step starts, a round carries the person's result, a tick or a cross. The round on screen is larger, with its number and type. Hovering a round names its type and result.
- **Settings:** three tabs, with Leave game under each in a game. **Sound** (12.14). **Display:** Arena and Ambience (`viewer-spec.md` section 3), and 30 fps. **Game:** Copy fight link, for the fight on screen and in the person's results; the fight viewer's link, out of a game; the Compendium's look; and, under Advanced, Free camera (`viewer-spec.md` section 3, Camera) and Performance stats (`viewer-spec.md` section 6), both off until turned on. The browser remembers every choice. Escape closes the panel, and does nothing else then.
- **Copy fight link** copies a fight link for a bug report (`viewer-spec.md` section 6, Fight links), and says so. Without the clipboard, the browser shows the link to copy by hand.
- **Bottom tiles,** above the shop bar, in planning and in fights: the level with its XP, and the board count, such as "3/4"; gold; and the timer, which drains with the match step's time and is marked in its last 5 seconds. In planning, while the board has room, the board count says how many more units fit, such as "+1 free", whether or not the bench can fill them.
- **Ready:** in planning the timer is also the Ready button, with its key, Space. Once the person is Ready, it says how many others are still planning ("Waiting for 2").
- **Gift badges:** a lasting Gift puts a badge on the tile it changes: Second Breakfast on Reroll, The Road Goes Ever On and Mirror of Galadriel on the level, Treasure of Erebor on the gold. Gifts on one tile share a badge, in the highest Gift tier's colour. Hovering it names each Gift with its effect; Mirror of Galadriel's adds the shop odds with it, and without it when they differ, and at level 9 says the shop already has the best odds.

### 12.2 Shop bar

It works in planning and while the person's fight and its results are on screen, until the next match step (9.4). In a Council it stays, empty, so the board's view keeps its size. It holds Buy XP, Reroll and Lock, each with its key and cost, and:

- **Shop cards:** the unit's portrait, or its origin's icon without one; its cost, name and traits; and a star badge for each copy the person owns. On a narrow card, a name too long for its line breaks between its syllables onto a second line, and nowhere else.
  - A gold border marks a unit the person has a copy of. The card glows when buying it would make a 2★ at once from two 1★ copies (while the fights play, two on the bench).
  - A card that can't be bought is greyed, with the reason from `checkAction` in place of its traits, which its tooltip still names. A full bench is the exception: the card looks as usual, and a click shows "Your bench is full" over the bench. While another player's bench is on screen (12.6), the card shows the reason as the others do.
- **Item tray:** the person's items as chips (`viewer-spec.md` section 2, Item art).
- **Smith's Tongs,** apart from the tray, since they aren't an item, under "Take off items": one chip, with their count when more than one. With none, their empty place stays, and its tooltip says the person has none.
- **Recipes:** a button carrying how many different combined items the person can make from their components, hidden at none. Its tooltip says what the number counts, and there is none at none. It opens a grid of every recipe (`design.md` section 6), with the components along the top and side, each with how many the person holds. A click elsewhere, Escape or its close button closes it.
  - A tick marks each item the person can make. Pointing at or focusing a cell shows its item, as its tooltip would, with "You hold both" or what it still needs, such as "Needs Bow and Mail", "Needs another Cloak" or "Needs Cloak ×2". On opening, it shows the first item the person can make, row by row, or else the first cell's.
  - Only what I can make fades the rest. It turns off when there is nothing to make, and stays off until the person turns it on.

### 12.3 Trait tracker

On the left, every trait on the board on screen, the person's or the one they are looking at (12.6), counted as fights count them (`sim-spec.md` section 12.2), crest Gifts and the Nine's Nazgûl included.

- **Lines:** each trait's icon, name and count over its next breakpoint, such as "3/4", or the count alone at its top breakpoint. Each trait has its own colour, the same at every trait level, shown while it is active. Active traits come first, the furthest up their breakpoints first, then by count; the rest are greyed.
- **Tooltip:** Origin or Class, and whose board it is when not the person's, but not the count, which its line shows. Then, from the trait data:
  - a rule that holds at every trait level, if it has one;
  - with several trait levels, what they give in one sentence, then each breakpoint with only its own numbers, the one reached marked and those below it dimmed. Numbers the same at every trait level, such as the Guardians' shield's length, go in the sentence;
  - with one trait level, the whole of what it gives;
  - every unit with the trait, by cost then name, and for the Nazgûl the player's other units wearing a Ring of the Nine: lit when a copy is on that board, dark in a dashed frame when only on the bench, greyed when none are owned.
- **Crests:** a crest Gift's +1 shows as a pip before the count, which includes it. A crest whose trait has no unit on the board counts nothing (`sim-spec.md` section 12.2), but its trait keeps a greyed row saying what it needs, such as "Needs one Guardian on the board".
- **The forge's heat:** the Dwarf row shows that board's player's heat towards the next component, such as 3 of 4 (`forgeHeat`, section 5), whether or not Dwarf is active. A fight step's view has already spent the round's heat, so through the step the person's heat shows as it stood in planning, if the page saw it. The results say what the forge made.
- **The breeding pits:** the Isengard row shows that board's player's stacks (`pitsStacks`, section 5), with the White Hand's icon so they don't read as a second count, whether or not Isengard is active. The tooltip says what they give now, or that they wait for the trait to be active. Through a fight step they show as its view gives them, since the fight was fought with them.
- **Feeding the carry:** with Sage active, the tooltip names the unit the board's Sages would feed at the start of a fight, such as "Your Sages would feed your 1★ Lurtz.", or says there is none. It comes from the sim's `fedUnitOf`, with the Ring's bearer as planning shows it (`sim-spec.md` section 14). On another player's board it names theirs. In the fight it can change as units die.
- **The prey:** on another player's board in planning, with their Nazgûl active, the tooltip names the person's unit they would hunt, or none (the sim's `preyOf`, `sim-spec.md` section 14). The One Ring equipping itself before the fights can change it.
- **The trait highlight:** while a trait's line is hovered or focused, a sigil, a ring in the trait's colour with its icon, turns under each unit on screen that counts towards it, as the tracker counts them: on the board and bench on screen, and in a fight on the near side and bench, never the other side, monsters or summons. It comes and goes at once, with no fade, so it keeps up with the pointer. Nothing else in the scene changes. Under reduced motion the sigil holds still. Each shop card with the trait gets a frame with the trait's badge, keeping a copy's gold border. The icons mean it doesn't rest on colour.

### 12.4 Tooltips

Items, the One Ring, Rings of Power, Gifts, traits, units, shop cards and buttons show a card when hovered or focused: what the data says of them, or what a button does and why it can't be used now (`viewer-spec.md` section 2, Tooltips).

- **The rule:** tooltips, captions and other helper text give only what isn't shown, and why something can't be done. They don't say how to use the page, or repeat what is on screen or easy to read off it, such as the person's place by HP in the players list. A line that only restates its tile, or says something obvious, is left out. An element with nothing to add, such as the board count, has no tooltip.
- **Lessons** are the one exception to the rule: in a first game only, the mentor's lessons may say how to play and how to use the page (12.19). They still never restate what is on screen or in a tooltip, and point at where it is.
- **Unit cards** are the exception: the same whole card wherever they show (`viewer-spec.md` section 4, Unit cards), even where a shop card or a label shows some of it. On a 3★ of the person's own, its foot says their shop no longer offers it (6.2), the one place the page says so.
- **Smith's Tongs:** what they do, and that the One Ring stays on. The chip shows the count and a refused drop says why, so the tooltip repeats neither.
- **Level and Buy XP:** the shop odds by cost, with any Mirror of Galadriel, now and at the next level when they differ, marking which go up or down. The level also gives the odds without the Mirror when they differ, the XP to the next level and the Buy XP and gold that takes, or, before XP can be bought, the round that brings it.
- **Gold:** the gold the next round brings, in the order it is paid. First the fight's gold while it is unpaid: win and streak gold in PvP, loot in PvE, and the Seven's gold with the board as the game fills it (7.6). Then the next round's interest, on the gold held with the fight's gold in, and its base income (8.1). Under it, the interest steps up to the cap (more with a Treasure of Erebor), those reached marked.
  - A PvP round has a column for a win and one for a loss, since a draw counts as a loss and win gold can reach another interest step. They stay while the fight plays, so as not to give the outcome away. Once the fight is decided on screen, the fight's gold comes from the round's report (`RoundGold`), in one column.
  - In a Council, which has paid them, or with no next round, there is no interest or base income, as the tooltip says. A person who is out, or whom the fight on show knocks out, has no gold tooltip.
- **Streak:** the streak gold at each streak length (8.2), those reached marked, and what the next result in a row brings.
- **HP:** what the last round with a result on the stage tracker cost them. While they are still in, what losing the next fight costs (9.9): this round's until it is decided, then the next round's.

### 12.5 The board

- **Units:** hovering a unit on the board or bench on screen, anyone's, shows its unit card at its star level, with its items and, on the board, its owner's Gifts that reach it (`viewer-spec.md` section 4, Unit cards). In a fight it shows the unit as it is now.
- **Items,** Rings of Power included, show as chips on each unit's label (`viewer-spec.md` section 2, Item art).
- **The One Ring:** its Council option shows the Ring instead of a component. Its holder sees its Corruption and Corruption tier in the HUD, and a Mount Doom button when they can destroy it. It is a chip among their items, dragged onto a unit to make it the bearer. The bearer's label shows the Ring and its Corruption. The players list marks the holder.
- **Drag and drop:**
  - A unit moves between the bench and the board, swapping with one already there, and sells when dropped on the shop bar. A click (`press.ts`) takes it in hand instead: the next click on the board or bench puts it there, while one elsewhere, Escape or the right button puts it back, so clicking the shop never sells it. An item dropped on a unit goes to it, a component on another combines them, and Smith's Tongs on a unit take its items off (7.7).
  - While the fights play, only bench units can be picked up, given items or have items taken off, and a drop on the board is refused with the rules' reason. A drag ends when planning or the fight step does.
  - A dragged unit's marker shows where it would go: gold if `checkAction` allows the move, red with the reason by the pointer if not. Over the enemy's half, only the reason shows.
  - A Captain dragged over the board, or pointed at on the board on screen, lights its file (`viewer-spec.md` section 5, The Captain's file).
  - Picking up a unit the person can sell frames the shop bar with a tag: "Sell", the unit's name and its gold (7.5, the sim's `sellPrice`). Over the bar, where a drop sells it, the tag and bar light up.
  - A dragged item, Ring or Smith's Tongs marks the unit it would go to, or says why it can't, such as "That unit holds no items.". Over another item, an item marks it, gold if they combine and red with the reason if not. Smith's Tongs do nothing there. Wherever a component would combine, over another component or a unit holding a lone component, a card of the item it would make shows.
  - In planning, each row a row Gift reaches (Shield Wall the front row, High Ground the back row; `sim-spec.md` section 12.5) glows while a unit is dragged, tagged with the Gift's name, so the drop shows whether the unit would get it. A row both reach glows in the higher tier's colour and names both.

### 12.6 Players and their boards

- **Players list:** every player in standings order: their crest, the icon of the first origin in their trait tracker's order, in a ring that fills with their share of HP; whether they are a bot; their level, name and streak; whether they are away or hold the One Ring; and their HP. The person's row is marked. Players who are out are dimmed, with their place.
- **The opponent:** crossed swords and a red outline mark the row of the opponent in the fight on screen, or, in the results and the wait after them, in the person's own. A ghost fight marks the ghost's owner, with a dashed grey outline. PvE marks nobody.
- **Other players' boards:** in a Council and in planning, clicking a player still in the game, or Enter on their row, shows their board and bench in place of the person's, live (`MatchView.players`, `server-spec.md` section 6).
  - Their units stand where they placed them, in their own perspective, with their items and the Ring. The trait tracker counts their board and crest Gifts, and names them.
  - A bar names them, with their HP, level, board count, gold, and items, Ring and Smith's Tongs not on a unit. Their row is marked, with an eye.
  - Your board, Escape and the person's own row bring the person's board back. So do the fights and a Council's end, while they are still in.
  - Looking changes nothing in the game. The HUD and shop stay the person's and work as usual, but nothing can be dragged and a Gift offer waits until the person's board is back.
- **Other players' fights:** in a fight step, clicking a player in one of the round's fights, or Enter on their row, shows it in place of the person's, from that player's side with their bench, at the moment it has reached. The person can switch at any time, also while their own fight plays.
  - The bar is a card beside the trait tracker, clear of the units. The trait tracker, the damage meter, hovered units, the fight's sounds and Copy fight link follow the fight on screen. Its banner names the player.
  - Your fight, Escape and the person's own row bring their fight back, as it stands or ended. So do the results, which open when they would anyway.
  - The person's own fight goes on unseen, and its sting still sounds as it ends. Watching sends the server nothing, so it changes neither the fights nor the step's length.
  - Once out, each step opens on a player's fight or board: whom they last watched, else who beat them last, else the highest placed. Stop watching leaves their empty board until the next. The shop and Ready are off. The players list hides the outcomes until the step ends (12.9).
  - A fight the page plays out differently from the server (`server-spec.md` section 10, The fights' check) isn't shown: the click is refused with the soft "no", and its players' tooltips say why.

### 12.7 Council

A screen over the whole page with the pick order and the nine options; a chip says whose turn it is, with the person's seconds left. The person picks when it's their pair's turn.

- **Pick order:** a seal per player still in, in order, a numbered pair to each bracket, with a tick once it has picked and an arrow while it picks. A seal shows its player's initials ("B3" for Bot 3), or the person's own icon. Once they pick, it shows the unit they took and its item, and its tooltip names both.
- **Options:** each card shows its unit's portrait (or origin's emblem), cost, item, name and traits. The One Ring's and a Ring of Power's cards look apart and name their ring. A taken option is greyed and stamped with its picker's seal and name, "Yours" for the person's. A page that opens partway through shows earlier picks unstamped, and reduced motion shows every pick unstamped.
- **See the board,** or B, puts the screen away to show the board. Back to the Council, B, the person's turn starting or ending, and a new Council bring it back, so they don't miss a turn.

### 12.8 Gifts

During planning with an offer, the board dims behind three cards. Each has a gem whose icon's shape says its Gift tier, its art (up to two units of its story, or its kind's icon), its kind and when it acts, such as "Gold · At once", its name, its effect and its key.

- **Picking:** a click or 1, 2 and 3. Reroll all three works once. An offer left unpicked, hidden or not, is picked at random when planning ends, as the offer says.
- **See the board,** or B, hides the offer so the board can be arranged. Choose a Gift, B, or a new offer, such as a reroll's, brings it back.
- **Reduced motion:** nothing is dealt or drifts.
- **The person's Gifts** are listed under the players list, each naming itself and its effect when hovered, since a short window cuts long names, or at 700 pixels or less shows the icons alone (`side-panels-short.css`).
- **The reward arriving:** when a picked Gift gives something at once, its card folds away. What its record says it gave (9.10, Records) flies along an arc to where it went, 0.6 seconds each, 0.12 seconds apart: coins to the gold tile, items to their chips in the tray, units to their bench slots, or, waiting for room, to the bench's right end. Each pulses as it lands. Under reduced motion nothing flies: the card closes and each pulses. An automatic pick shows the same.
- **What a Gift gave:** a Gift that drew its reward at random (components, combined items or units) ends its tooltip with what it drew, from its record. A Gift of fixed gold doesn't, since its effect says it.
- **What a lasting Gift has given:** Second Breakfast, The Road Goes Ever On and Treasure of Erebor show on their chip, once it is more than nothing, the gold their free rerolls saved, the XP, or the gold above the usual interest cap.
- **The Fellowship:** its chip shows its damage amp now (`sim-spec.md` section 12.5). While a unit is dragged in planning, it shows what the drop would make it, such as "+20% → +24%".

### 12.9 Fights

- **Playback:** the person's fight plays at 1× from start to end. Speeding up and skipping are the fight viewer's (`viewer-spec.md` section 6, Playback) and test mode's (12.18), not the game's. Other players' fights can be watched (12.6).
- **The view:** the camera doesn't move. When the person is team B, the fight is drawn turned half round, so their side is near. Their bench and the shop bar stay (9.4). Their units have green health bars and their opponent's red (`viewer-spec.md` section 4).
- **The versus card:** over the lead-in's still second (`viewer-spec.md` section 5), both sides' crests, levels and names slide in from either side of crossed swords, then fade, so the person knows whom they fight. A ghost is "Ghost of" its owner, or "Your ghost", its crest greyed in a dashed ring. Another player's fight, watched from its start, shows that player's name in the person's place. PvE has none, and under reduced motion nothing slides or fades.
- **The end:** a banner shows Victory, Defeat or Draw. The fight stays on the board, its winners playing their victory and the other living units idling, until every fight of the round has ended (`server-spec.md` section 5.3), so the results open for everyone at once. It stays on through the results and the wait after them (`viewer-spec.md` section 5, Animation). One the next match step cuts short (`server-spec.md` section 10) stays as it was.
- **The outcome stays hidden:** the game's view already has the fights' damage and streaks (`server-spec.md` section 5.1), and places those knocked out when the fight step ends. So until the results, the HUD and the players list show HP, streaks and places as they were planned, if the page saw the planning. Gold, level, XP, the shop, the bench and items are live, since the person can shop. The board count and the trait tracker count the person's side in the fight.
- **Damage meter:** in a fight on screen and in the person's results, a drawer under the trait tracker with what the units of the player whose side it is seen from have dealt, taken, or healed and shielded (`viewer-spec.md` section 8).

### 12.10 Results

For a few seconds once every fight of the round has ended, the results show the outcome, then what the round did to the person. They stand over the board and take no clicks but on the gold's chips, so the board and bench stay in reach. Then they fade out, so the board shows while the person shops; the lines on waiting for the others and on a fight not shown stay.

- **Outcome:** Victory, Defeat or Draw; none once out. Under a Defeat, the victor: the other side's strongest survivor, by cost, then star level, then the first in action-slot order; summons aren't survivors. It shows as its portrait, or the round's icon for a monster or when no survivor is left, with the opponent's name, or the monster's in PvE ("Monsters" with no survivor).
- **HP:** the share of starting HP left taking the hit, with the HP lost.
- **Gold:** each part as a chip, as the gold tooltip lists it (12.4), but with the fights' gold from the round's report (`RoundGold`). One coin per gold flies from each chip into a purse that counts up, at most 24 coins, bigger ones above that. A chip's tooltip says what it is for where its name doesn't. The interest is worked out as the results open, and doesn't change if the person spends.
- **Forged:** the components the forge of Erebor made the person (`forged` in the round's report).
- **Out:** a person knocked out sees that instead of the gold. Other players' damage isn't listed; the players list shows their HP.
- **Reduced motion:** the results show how they end, and still fade. A page that comes to them late shows them faded.
- **A fight not shown:** when the page's replay doesn't end as the server's result says, the fight isn't played. The results come at once, with a line saying why and that reloading updates the page (`server-spec.md` section 10, The fights' check).

### 12.11 End

Over the whole page, in two halves. It opens when the game ends, or for a person who is out once only bots are left; until then they watch (12.6).

- **Left:** the person's place out of the number of players, and "You win!" or who beat them in their last fight; then the standings. The top three stand on a podium, second, first and third from left to right, each with a medal or trophy and its ordinal, so the place isn't told by colour alone, their strongest unit, whether they are a bot and their first two active traits. Fourth and below get a line each. A player still in, while the game goes on without the person, stands on a plain step with their HP. Under them, once the game is over, someone signed in sees what it did to their rating (`ratings-spec.md` section 6).
- **Right:** the person's last board, strongest first; their level; the MVP; their active traits, in their level's metal with a pip per level; and New game and Back to menu.
- **MVP:** the unit that dealt the most damage in the person's last fight, counting its summons', with its share. The page replays the fight; if it didn't see it, or the replay disagrees with the server, there is none.
- **Last boards:** a player's units go back to the pool when they are eliminated (9.9, step 6), so the page shows the last board it saw while they were still in. A player it never saw still in shows no board; a person without one sees the left half alone.

### 12.12 The Compendium

The game's book of reference, a drawer on the right, over every screen. In a game, its top bar button or H opens it, and its close button, that button, H or Escape close it. Out of a game its button is hidden and H does nothing; leaving a game closes it. It doesn't pause the game, and the level, gold and timer tiles stay over it, below its text. It says only what the data says, through the tooltips' formatters, so its numbers are the sim's. It holds nothing the game hides, such as other players' shops or the pool, and no lore or ratings.

- **Tabs:** Units, cheapest first, with each one's ability at every star level and its stats at the star level chosen. Traits, origins first, with each one's rule and breakpoints. Items, as the recipe grid and the Rings of Power, with a Ring of Power's bonus on its kin. Statuses, each with the units whose ability gives it. Rules in short: the rounds and losing, gold, levels and the shop's odds, units and merging, and fights; then the keys. A unit's traits open the trait, and a trait's units the unit.
- **Search:** over units, traits, items and statuses, ignoring accents, so "eowyn" finds Éowyn. Names first, then mentions. A result opens in its tab. Escape clears the field, then closes the book.
- **Looks:** the **codex**, the default, and **Lórien**, chosen in the Settings and remembered. Neither shows a cost or choice by colour alone: costs are numbers, and the chosen tab, star level, filter and card each have a mark.

### 12.13 Keys and colour

- **Keys:** D rerolls and F buys XP, in planning and while the fights play. Space is Ready. 1, 2 and 3 take a Gift while the offer shows. B puts the Council or Gift offer away and brings it back. H opens and closes the Compendium, except while typing. Escape closes the Compendium, or else returns to the person's own board or fight. Each key shows on its button or card, and the mouse can do the same (`design.md` section 1, Decisions over dexterity).
- **Never colour alone** (`viewer-spec.md` section 2): on this page, a refused drop gives its reason, the shop's odds mark changes with a triangle, the person's row and the board on screen have icons in the players list, a streak has its own icon, the trait highlight carries the trait's icon, and a lesson's mark is dashed, with the mentor's rune. A new state needs its cue before it ships.

### 12.14 Sound

On the play page only (`viewer-spec.md` section 1). Sound starts with the person's first click or key, as browsers require, and stops while the tab is hidden.

- **Interface sounds,** made in the page, with no files:
  - a sound for each action the person takes and each button click, as it is sent if `checkAction` allows it, or else a soft "no", as for a disabled button. A unit dropped back where it was is a quiet put-down;
  - from the game: a level up; a merge's bell as its star-up shows (`viewer-spec.md` section 4, Star-up); a tick in each of the last 5 seconds of planning or a Council turn, higher in the last 2, while the person is still in; and a sting for Victory, Defeat or Draw as the fight ends or is cut short;
  - in the results, a thump for the HP and a clink per coin; a toll as the person is eliminated, or a fanfare for 1st place as the game ends.
- **Ability sounds:** each roster unit's ability has its own sound in the fight on screen, the take chosen in the ability-sound study (`packages/client/art/sound-study/`). Monsters and summons have none. Each has three parts, played as display time reaches them, at the playback's speed:
  - the **cast part** at the cast, through the wind-up;
  - the **release part** at each release, once per hit of a multi-hit; one that lasts to its landing, such as a lob's whistle, lasts to the last landing;
  - the **impact part** as each hit lands on an enemy, or on allies when nothing lands on enemies and there is no delayed step; a delayed step's after its delay; and each hit of a dash, a charge, a bounce, a piercing line or a volley as it reaches its enemy.

  An interrupted cast, or one whose caster dies in its wind-up, even in the frame the cast starts, fades out. What a caster's death stops (`sim-spec.md` section 10.6) doesn't sound; what it already loosed does. At most 6 casts sound at once. Each take's level is moved half the way to the median take's, so a quiet one isn't lost under the music. Each cast's pitch varies a little. Leaving the fight, or a cut-short one, fades them out. They don't lower the music.
- **Attack sounds:** each basic attack in the fight on screen sounds by its attacker's attack family, the take chosen in the attack-sound study (`packages/client/art/attack-study/`): a blow as it lands, a shot as it leaves and as it lands. A crit adds to the impact; a dodge, and a hit a shield takes all of, have sounds of their own instead. Poison doesn't sound. Each family turns through four variations, and each hit's pitch varies a little.
  - At most 4 at once: crits first, then shield hits, dodges, impacts and releases, the person's team first. Hits of one family, kind, team and size in one tick sound once, 20% louder per extra, up to 160%.
  - The other team's play at 60%, a Large attacker's lower. Each pans to its target's side of the board as the person sees it, or its attacker's for a release. They play at 70% of the interface's level and don't lower the music.
- **Music:** calm for the menu, the lobby, Councils, planning and the end; battle, Clash or Gallop as the settings choose, for fights and their results. The calm music picks up where it left off; the battle music starts from the top. A file that isn't there doesn't play.
  - **The call to arms** plays as the calm music gives way to the person's own fight, not for a person who is out, and the battle music comes in on its first beat as it ends.
  - **Victory and Defeat** each have music, played once in place of the sting over the faded battle music, which then comes back where it got to. A track change waits for it to end. It plays louder than the tracks, with the Music volume. A Draw always has its sting.
  - With the music at 0, or no file, the interface's horn plays for the call to arms and the sting for a Victory or Defeat.
  - Other changes of track crossfade at an even loudness, and so does the call to arms when the person leaves a fight during it. The victory, defeat and end stings lower the music.
- **Settings:** the speaker mutes and unmutes, and shows by its waves whether Master is at 0, below 50 or higher, or a cross when muted; hovering or focusing it shows a Master slider. The Settings' Sound tab has Master, Music and Effects volumes from 0 to 100, and the battle music, Clash or Gallop. All are remembered in the browser. Master scales everything, and moving it unmutes. Effects covers the interface's, the ability and the attack sounds. They start unmuted, Master at 100 and the others at 80, with Clash. A volume sets a gain by its square, so the middle sounds about half as loud. The balance between kinds of sound is set in the page, not by the volumes; volumes saved before it are dropped for the defaults, and the mute and the battle music are kept.

### 12.15 Loading

From when the page opens, it loads what a game draws, behind the menu, a few files at a time, in this order:

- **The opening:** what 1-1's planning can show. That is the 1★ models of the units of the costs the starting kit and the first shop can have at level 2 (today the 1-costs), and of 1-1's monsters; the chosen arena (`viewer-spec.md` sections 3 and 4); those units' portraits; and the art of the components and Smith's Tongs.
- **The rest,** none of it starting while a file of the opening, or one something on screen waits for, is loading: the other units' models and portraits by cost, the monsters' by the stage they first fight in, the summons', then the other items' art.

A loading screen covers a game until the opening's files and the models' shaders have loaded or failed, so the board doesn't open on pawns or empty cards. A game against bots starts on the server only then, so its timers don't run. A lobby with other people goes on at the server's pace, and keys do nothing behind the screen. After 15 seconds with nothing more loaded, the screen gives up, and the game shows with pawns for the models still missing. Later, a unit drawn before its model has loaded stands as a pawn, and its file jumps the queue, as 2★ and 3★ models do (`viewer-spec.md` section 4). Browsers keep the files between visits (`server-spec.md` section 9, Caching).

### 12.16 About

The About link, after the versions at the bottom of the menu (`server-spec.md` section 10, Menu), opens the About panel in the menu's place. It has the notice that the game is an unofficial, non-commercial fan project, not affiliated with or endorsed by the owners of the names it uses; links to the source code, its licence and its credits, each in a new tab; and Back, as Escape does. Leaving the menu shuts it. The text and links are in `packages/client/src/brand.json` (`docs/ip-swap.md`).

### 12.17 Errors

An error the page doesn't catch becomes an error report (`server-spec.md` section 13.3), logged to the console and sent with `POST /report`. The server adds its own, with the match record (`pnpm replay`). Each different error is sent once, and at most 5 in all, so one that repeats every frame doesn't flood the server.

- **The error panel,** over everything, the loading screen too: "Something went wrong", whether the report reached the server, Copy report and close. It holds the first report, the likeliest cause. Without the clipboard, Copy report shows the report to copy by hand.
- **An error in the match** ends that game (`server-spec.md` section 13.2): the person is back at the menu with "Something went wrong with this game, and it has ended."

### 12.18 Testing

- **Test starts:** `play.html#bots&seed=7&round=3-2&gold=50` starts a game against bots at round 3-2. Bots play every seat, the person's too, until that round begins, at its Council if it has one; then the person gets 50 gold more. `round` defaults to `1-1` and `gold` to 0. Only a server that takes chosen seeds plays one (`server-spec.md` sections 5.4 and 9), and the same seed and test start give the same start. A round or gold that can't be read, such as `round=3` or `gold=-5`, asks for none.
- **Test mode:** `&test` in a `#bots` link adds the fight's speed (1×, 2×, 4×), kept from fight to fight, and Skip to the top bar, so testers needn't wait. Skip fight jumps to the results, leaving the fight on the board as it was; Skip results ends them (`server-spec.md` section 10). At 2× or 4× the finished fight's results open after its hold without waiting for the round's other fights to end. Neither changes the game, since the fights are decided before they are shown. Only a dev build has it. A page that rejoins keeps its tab's test mode; leaving for the menu, or a `#bots` link without `&test`, turns it off. A test of fight timing, the results or the match steps between rounds leaves it off.

### 12.19 The first game

A game against bots that teaches a new player (`design.md` section 9, The first game), run on the server as a first game (`server-spec.md` section 5.5).

- **Starting one:** until the page remembers an answer (below), Play asks "First game?", saying it has no timers, gentler bots and lessons: Learn as I play starts a first game, Normal game the usual game against bots. Learn to play, under Play, starts one at any time. `play.html#first` starts one straight away, and takes `&seed`, `&round`, `&gold` and `&test` as `#bots` does (12.18). New game at its end starts a normal game.
- **Answered:** the page remembers in local storage (`lotr-tactics-first-game-done`) once its person chooses Normal game there, or gets a final place in any game but a test start. Without local storage, Play asks every time.
- **The clock:** planning, the person's Council turn and their Gift offer have no time limit: the timer tile is the Ready button with no drain, the Council's chip has no seconds, and no last seconds tick. The fight step waits until the fight and its results have played.
- **The mentor:** Gandalf, with his unit's name and portrait. `packages/client/src/mentor.json` names the mentor's unit and holds the lessons' lines (`docs/ip-swap.md`); a line names content and numbers through placeholders filled from the data, so a rename or a new number reaches it. Each line is at most 2 sentences and 150 characters, in his voice: plain, warm and a little dry, with at most a short phrase from the books.
- **A lesson** is a card with the mentor's portrait, name and line, Got it, No more lessons, and for some a link that opens the Compendium at its entry. No more lessons first asks, pointing at the mentor's button: Carry on alone stops them, Keep lessons goes back. Its body lets clicks and drags through to what is under it; only its buttons and link take them. It hides while something is dragged, another board is viewed or the Recipes grid is open.
- **Where the card goes:** where the layout leaves room, never over what it points at, the person's board half or bench with their units' labels, the top bar, bottom tiles, shop bar, trait tracker, or a Gift offer's or Council's options, pick order and titles. Of its places (`lesson-dock.ts`) covering none of those, it takes the one nearest what it points at; with none, the one covering least, the players list counting for little. A tooltip that would cover it moves beside it.
- **The mentor's mark** points: a dashed frame round an element of the page, kept inside the window, or a dashed ring on the ground under a unit or on a hex, with the mentor's rune at its edge. Dashed and pale, it isn't read as a drop's marker or a trait's sigil, and it holds still under reduced motion.
- **When:** in planning and Councils only, one at a time. As each view comes, the page shows the first lesson below, in order, that it hasn't shown and whose moment holds in the person's own view (`server-spec.md` section 6), never in anything the view hides; what it lacks comes from earlier views: the first planning and Council are the first the page saw, a round cost HP if planning's HP fell, buying is a shop card gone as gold fell, and buying XP is XP or a level gained as gold fell. All but The Council and The One Ring hold in planning only. The first planning has only the first four and Gifts, so a newcomer's first fight isn't put off by the rest. While a Gift offer is unanswered, only Gifts holds. A lesson closes on Got it, or when its moment no longer holds; either way it isn't shown again in that game. Carry on alone closes it and shows none, nor a nudge's line, until the mentor's button; the game stays a first game.
- **Calling him back:** once a lesson has been shown, the top bar has the mentor's button, his rune. It shows the last lesson shown again, pointing as it did while its moment holds, until Got it or the button again; with lessons off, it turns them back on first. A lesson whose moment comes takes its place.
- **Kept:** what the lessons and nudges remember is kept in session storage with the seat, so a reload or a rejoin repeats nothing; each first game starts afresh.
- **Nudges:** while a step waits for the person (`StepView.ms` null) with no lesson showing, 15 seconds *(placeholder)* after it began, a lesson closed or their last message, the mentor points at the next step: in planning, the Gift offered, then a bench unit to place while the board has room, as The board does, then a unit they can buy, then Ready; in their Council turn, a pick. Got it quiets him until the next step. With the Ready nudge, or with lessons off, Ready pulses gold (a still gold rim under reduced motion). Nudges stop once the person has pressed Ready before one in 3 plannings. But after a planning that left room on the board its bench wouldn't fill, with the gold to buy for it, the place and buy nudges come at once in the next, even then, until the board is no longer short: one who only presses Ready would never see them otherwise.

| Lesson | Its moment | Points at | Compendium |
|---|---|---|---|
| Welcome | The game's first planning | The players list | — |
| The shop | Planning, with a unit they can buy, until the person first buys one | The shop | — |
| The board | Planning, with a unit on the bench and room on the board | That unit, and a free hex near the middle: in the back row for Range 3 or more, else in the front row | — |
| Ready | The game's first planning | Ready | — |
| HP | Planning after a round that cost the person HP | HP | Rules, Rounds |
| Front and back | A unit of Range 3 or more on the person's board no further back than one of less | One of each | — |
| Items | A component in the person's items | The item tray | Items |
| Merging | Two 1★ copies of a unit owned | Both copies | Rules, Units |
| Traits | A trait active on the person's board, or from 1-3 any trait on it, the furthest along | Its line in the trait tracker | The trait |
| Gifts | A Gift offer | The offer, or Choose a Gift while it is put away | — |
| Levels and interest | Planning, with Buy XP allowed and affordable, until the person first buys XP | Buy XP, then the gold | Rules, Gold |
| Rising stakes | Planning from stage 4, after a round that cost the person HP | Buy XP and Reroll | — |
| The carry | Planning from 3-1, with an item in the person's items and a unit on the board to take it | The item tray, and that unit: not a Tank or Support, the one with the most items below the limit, then worth the most | — |
| Rerolls | Planning from 3-5, with Reroll affordable and two 1★ copies of a unit owned | Reroll | — |
| Selling | Planning, with a full bench | The shop bar | — |
| The Council | The person's first Council, until their pick | The options, or Back to the Council while it is put away | — |
| Captains | A Captain on the person's board | That Captain | Captain |
| The One Ring | A Council whose options included the One Ring at its start, whether or not it is still there | Its option, or once taken the seal of whoever took it | — |

- **No lesson:** streaks, the lock, Smith's Tongs, the Recipes grid, other players' boards, trait rules but the Captain's file, each Ring of Power, the One Ring's Corruption and exits, ghost fights and the damage meter: their tooltips, cues and Compendium entries teach them.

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

**The first game**
- First-game bots play by `FIRST_GAME_BOTS` laid over `BOT`, and the person's seat's bot by `BOT`; `versus --first-game` prints the lone bot's figures against its target.
- Lessons, worked out without the DOM from a run of views: each shows at its moment, in order, one at a time, never in a fight step or twice in a game, and closes when its moment ends; none after No more lessons, nor again after a reload; and none outside a first game.
- Play asks "First game?" until Normal game is chosen or a final place is remembered, and Learn to play and `#first` start one.
