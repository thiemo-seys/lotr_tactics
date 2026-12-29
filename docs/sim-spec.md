# Combat Simulation Spec

Implementation spec for the `sim` package's combat simulation. It turns the rules in [`design.md`](design.md) (sections 4 to 7) into exact behaviour.

- `design.md` is the source of truth for game rules and content. This spec adds the implementation detail and the defaults needed to build it.
- Every number here is a *placeholder* to be tuned during balancing. Keep numbers in data files, not in logic.
- Tables between `<!-- data:… -->` markers are generated from the data files or checked against them (`design.md`'s header).

---

## 1. Scope

**In scope for the first milestone**

- Simulating one fight between two boards, from placement to result.
- Hex board, movement, targeting, basic attacks, crit and dodge, damage, mana, abilities, statuses.
- All 18 traits and all 45 unit abilities, with the Grace, poison and Wounded statuses (section 12.1).
- The six item components and all 21 combined items (section 12.4).
- The Gifts of Lothlórien that act in the fight (section 12.5).
- The One Ring's bearer and the Eye's Nazgûl (section 12.6).
- The Rings of Power that act in the fight: the Three and the Nine (section 12.7).
- Star levels.
- Determinism and a per-tick event log for rendering.
- Headless tests.

**Out of scope (later milestones)**

- Shop, economy, levels and rounds (`design.md` sections 8–9). These also live in `sim`; see [`game-spec.md`](game-spec.md).
- PvE enemies: not designed yet. A PvE round is a board of monsters (section 7.6), with placeholder stats from [`game-spec.md`](game-spec.md) section 9.8.
- Rendering (`client`) and networking (`server`).

---

## 2. Defaults set by this spec

These are not in `design.md` yet. They were chosen to remove ambiguity and can be changed.

| Topic | Default |
|---|---|
| Hex layout | Odd-r offset grid, 7 columns × 8 rows |
| Action order | Units act one at a time in action-slot order; each tick, the seeded generator picks which team goes first within each action slot |
| Movement | 15 ticks per hex; position updates at the start of the move |
| Projectiles | Ranged attacks and projectile abilities; 12 hexes per second, following their target |
| Blows | Land 7 ticks (0.22 s) after the attack fires, if the attacker is alive and the target still targetable and in range |
| Flank charge | The charge is the Rider's whole act, even at full mana; a Rider that can't choose a target waits and charges at a later act (section 12.3) |
| Growing power | Comes at the release, after the effects that land then and Athelas, so the cast's own strikes don't have it (section 12.3) |
| A trait acting for both teams at once | Where a rule acts for both teams at once (the tide of battle, the prey at tick 0), team A's units first, each team in action-slot order |
| Mana from damage taken | 6% of post-reduction damage taken, rounded down, max 15 per hit |
| Casting | Targets and areas are locked at the cast; effects land after the ability's wind-up (0.35–0.6 s), or later if they travel (section 10.6); the caster is busy until its part is done, plus 3 ticks (0.1 s) of recovery |
| Lobs | Lobbed abilities land 23 ticks (0.75 s) after they leave, whatever the distance |
| Interrupts | A stun that takes hold on the caster from the cast tick to the tick before `releaseTick` interrupts the cast; one on the release tick doesn't, whichever resolves first in the queue that tick. The interrupted cast's mana goes back to max mana, everything of it still in the queue is dropped, and the caster is free of the cast at once, held only by the stun (section 10.6) |
| A cast in the queue | Its dash's departure and its projectiles' and lobs' leaving go into the queue at the cast, before its landings, and each happens only if the caster is alive when it resolves (section 10.6) |
| Multi-hit | An ability's hits come 3 ticks (0.1 s) apart, each arrow its own projectile; the caster is busy until the last has gone (section 10.6) |
| Monsters' wind-ups | 0.5 s, or 0.35 s for the Mûmak's charge (section 7.6) |
| Dashes, leaps and charges | 6 hexes per second (5 ticks per hex); the destination is claimed when it is chosen, and the unit's position becomes it when it sets off; busy until it arrives plus 3 ticks (0.1 s) |
| Overtime | Per full second of overtime: +10% damage, +10% Attack Speed, −10% healing and shielding received (at most −70%) and −10% to the duration of stuns and slows (at most −70%) |
| Attack Speed limits | Minimum 0.2, maximum 5.0 |
| Dodge limit | Maximum 60% |
| Orc grunts | Health 300 + 100 per stage after 1; Attack Damage 30 + 10 per stage after 1 |
| Random generator | mulberry32 |
| Knockback direction | The neighbour direction whose vector has the largest dot product with the vector from the knockback's origin to the unit, worked out in whole numbers in axial coordinates; ties to the earlier direction in the caster's perspective order (section 10.4) |
| Knockback order | Within one landing, the units a knockback reaches move farthest from its origin first, then by the section 5 tie-break in the caster's perspective, so a unit behind doesn't block one in front (section 10.4) |
| A displacement with no room | A knockback that can't move a unit even one hex does nothing: no `displace` event, and a Hobbit spends no shrug on it (sections 10.4 and 12.3) |
| Displaced units | Move at dash speed, 5 ticks a hex; a throw takes the lob's 23 ticks. The unit's hex becomes its new hex as it sets off, and it is busy until it arrives, with no recovery, whatever else happens to it meanwhile. A move, dash or charge under way is cut short, the unit displaced from the hex it had claimed; what the dash or charge lands still lands at its ticks (section 10.6, Displacement) |
| A displacement in a wind-up | The cast keeps everything it worked out at the cast: its locks, its landing ticks, `releaseTick`, `readyTick` and its dash's or charge's destination and arrival, which sets off from the caster's hex at the release (section 10.6, Displacement) |
| Swap | The caster claims the ally's hex at the cast and the hex it stands on is held for the ally; at the release both set off, each arriving `5 × d` ticks later with `d` their distance at the cast. With the ally dead by the release, nothing moves and the claims lapse (section 10.6, Swaps) |
| Two swaps at once | A swap's caster whose own hex another cast's swap has claimed or holds, as a second Sam's that the first is swapping with, selects no ally: nothing moves and nothing is healed. An ally whose hex another swap has claimed or holds isn't a candidate either (section 10.3) |
| Throw | The landing hex is chosen and claimed at the cast: the free hex nearest `bestClusterHex(r)` counted without the unit thrown. The unit is lifted at the release, if the step reaches it then, and lands with the lob, 23 ticks later; otherwise the claim lapses at the release and the lob lands alone (section 10.6, Throws) |
| Taunt | Checked at each act: a taunted unit's target is its taunter if the taunter is targetable to it and it can reach it. A taunt ends at its expiry, or early when the taunter dies or becomes untargetable to the taunted unit; either way the unit's target is cleared as it ends, and it chooses afresh by the usual rules at its next act (section 8, Keeping a target) |
| Silence and taunt in overtime | Not shortened: overtime shortens only stuns and slows (section 6.1) |
| Execute | No `damage` event: the unit's Health goes to 0 and its `death` event names the executor in `executedBy`; the on-death hooks run with the caster as the killer (section 10.3) |
| Mana Gifts' `gift` events | A Gift's mana reaches the team's units whose starting mana is below their max mana; with more than one mana Gift, each lists every such unit, whichever of them fills it to the cap. A Gift with stats and mana (Wisdom of the Istari) lists the units either reaches (section 12.5, Gift events) |
| Pull | The unit and the hex next to the caster it will be dragged to, the free one nearest the unit, are chosen and the hex claimed at the cast; the unit sets off at the release from where it stands then and arrives `5 × d` ticks later, `d` its distance from that hex at the cast; the effects after the pull in its step land as it arrives. A unit already next to the caster, a Large one, one that shrugs it off and one with no free hex for it isn't moved, and those effects still land, at the tick worked out at the cast (section 10.6, Pulls) |
| Mana drain | Applied after the damage before it in the step, and so after the mana that damage gives; mana never goes below 0, and a drain of 0 emits no event (section 10.3) |
| Most mana | `highestManaEnemy` compares current mana, not the share of max mana; ties go to the nearer unit, then the section 5 tie-break in the caster's perspective (section 10.3) |
| Despair | A status like a slow: on several, the strongest acts. It is subtracted from the attacker's damage amps, `max(0, 100 + amps − despair)`, so it cuts all damage the unit deals; it isn't a control effect and overtime doesn't shorten it (sections 9.1 and 12.1) |
| A buff for the rest of the fight | An ability `buff` with no `seconds` lasts the rest of the fight and stacks with its own earlier casts (section 10.3) |
| Feeding the carry | Comes at the release with growing power, after Athelas; the unit fed is chosen then, among the living units, by the prey's comparison; its mana comes through the usual gain, so a unit casting or at max mana gains none; a `feed` event is emitted even then (section 12.3) |
| Breeding pits | Stacks come in `CombatInput.pits`, raised by the game layer before the fight; they act only with Isengard active and change no draw (section 12.3) |
| A pull of a unit still moving | A unit still moving from an earlier knockback, swap, throw or pull is pulled as a knockback moves it: from its hex, which is already that displacement's destination, with the destination and `d` worked out from it at the cast (section 10.6, Displacement) |
| Grace's heal | Worked out as the `grace` effect lands, from the caster's Ability Power then, and held on the status; it heals at the save even if the caster has died since, cut by overtime as of the save's tick, as any heal is when it is applied (sections 9.2 and 12.1) |
| A new Grace | Replaces the Grace in place, with its own heal and expiry and its own `status` event, whatever their sizes (`design.md` section 12, item 7) |
| The save | The damage that would take a unit with Grace to 0 Health or below takes it to 1: its `damage` event's `amount` is what it actually took, its absorbed part and the Health down to 1, with `savedBy` set; the heal follows at once, before the defender's mana and the after-damage checks (section 9.1) |
| Grace at Grip | Grace takes hold on the One Ring's bearer at Grip and saves it, but its heal does nothing and emits no event unless the bearer is the Grace's source (`design.md` section 12, item 6) |
| Grace's `status` event | `stat` and `trait` null; `value` the heal as the Grace holds it, not rounded, since it is rounded only as it heals (sections 4 and 9.2) |
| Event order at a save | The `damage` event with `savedBy`, the Grace's `heal`, then, with no events, the defender's mana; then Orcrist and Herugrim's check, the source's Glamdring and the rest of the step (section 9.1) |
| Poison's ticks | A poison landing on tick `t` for `s` seconds queues one damage entry every `p` = `ABILITIES.poisonTickSeconds` (1 s), `s / p` of them, due on `t + 30pk` for `k` from 1 to `s / p`, each dealing `p` times its damage a second; a poison's `s` is a whole number of `p`, and `p` a whole number of ticks (`data.test.ts`); its `poison` status and the Wounded it brings expire on `t + 30s`, at the start of that tick, before the last entry resolves in the queue (sections 6.4 and 10.6) |
| Poison's value | Worked out as the effect lands, as a `damage` hit's raw value would be then (section 10.2), and held; each entry runs the damage pipeline on its own tick with the source's amps and Despair then, or as they were at its death: a dead unit's statuses no longer expire, so a Despair on the source when it died still cuts every later entry, even past that Despair's own expiry, as for a projectile in flight (section 9.1) |
| A poison after its source | Its entries resolve whether the source lives, has died or was stunned, as a projectile in flight does; only the target's death drops them. A kill is the source's as for any damage it deals, a dead source's too, as for a projectile in flight (section 9), with the on-death hooks in their order: the `death`, the tide of battle, Andúril, then the next prey; Glamdring and Andúril act only for a living source (sections 9.1 and 12.4) |
| A poison on an untargetable unit | Its entries still resolve: the poison is already in the unit, so untargetability, which keeps abilities from reaching a unit, doesn't stop it (section 12.1) |
| Several poisons | Each runs its own entries and has its own `poison` status; they add up (section 12.1) |
| Poison and the generator | A poison's damage never crits, Sting or not, and can't be dodged, so it draws nothing (section 9.1) |
| Wounded | One per unit: a new one takes the larger of the two percents and the later of the two expiries, with a `status` event of the result (section 12.1) |
| Wounded and overtime | Multiplied, in whole-number percents: `amount × (100 − overtime cut) × (100 − wounded) / 10000`, rounded once (section 9.2; `design.md` section 12, item 9) |
| Wounded and Grace | A save happens as before; the Grace's heal is cut by Wounded as any heal is (section 9.2) |
| Poison's and Wounded's `status` events | `stat` and `trait` null; a `poison`'s `value` the damage a second it holds, not rounded, as Grace's heal isn't; a `wounded`'s its percent, its `source` the poisoner whose poison gave or renewed it. Both come as the `poison` effect lands, `poison` first (section 14) |

---

## 3. Package and tooling

- TypeScript monorepo; this milestone only creates `packages/sim`.
- Tooling: pnpm workspaces, TypeScript `strict`, ES modules, Vitest, and ESLint, which enforces the section 4 rules in `packages/sim/src`.
- `sim` has **no runtime dependencies** and uses no DOM or Node APIs, so the same code runs in the browser and on the server.
- Suggested layout:

```
packages/sim/
  src/
    hex.ts            coordinates, distance, neighbours, lines, cones, files, mirroring
    rng.ts            seeded random generator
    types.ts          shared types such as Team and Star
    data/
      rules.ts        combat numbers not tied to a unit or trait (timing, mana, limits, ability scaling)
      templates.ts    stat templates
      traits.ts       trait definitions and numbers
      units.ts        the units gathered in the order of section 7.1, with the summons
      units/          unit definitions and abilities, a file for each origin, and build.ts, the building blocks they are written with
      monsters.ts     PvE monsters and their abilities (section 7.6)
      items.ts        item components, combined items and their numbers
      gifts.ts        Gifts of Lothlórien and their numbers
      ring.ts         the One Ring's numbers
      names.ts        the display names of units, abilities, summons, monsters, traits, items and Gifts, which the files above read (`docs/ip-swap.md`)
    combat/
      combat.ts       createCombat / step / result
      order.ts        action slots and which team goes first each tick (section 6.3)
      time.ts         ticks from seconds, overtime's start and the last tick (section 6.1)
      fighters.ts     units as they start a fight: stats with static bonuses, origins, item effects
      modifiers.ts    damage amps and reductions, crit immunity, auras and the Ring's grip
      stats.ts        stat derivation and modifiers
      targeting.ts
      movement.ts
      damage.ts
      statuses.ts     stuns, slows, buffs, reductions and shields on one unit
      abilities.ts    ability selectors and the geometry behind them
      cast.ts         a cast as set up at its tick: locks, landing ticks, aims and claimed hexes (section 10.6)
      traits.ts       trait hooks
      isengard.ts     the breeding pits' Health and damage amp (section 12.3)
      sage.ts         feeding the carry: the fed unit and its mana (section 12.3)
      rider.ts        the flank charge: when it is due and the enemy it goes for (section 12.3)
      guardian.ts     Guardian shields (section 12.3)
      mordor.ts       Orc grunts (section 12.3)
      ent.ts          the Ents' healing each second (section 12.3)
      archer.ts       the Archers' Attack Speed for each attack (section 12.3)
      rohan.ts        the tide of battle (section 12.3)
      istari.ts       growing power (section 12.3)
      item-effects.ts what a unit's items do at each moment of a fight (sections 12.4 and 12.7)
      gift-effects.ts what Gifts do in a fight, with their events (section 12.5)
      happenings.ts   what those modules return for combat.ts to apply: buffs, shields, statuses, heals, damage, summons and `gift` events
      items.ts        item stats and the items a unit holds
      events.ts       event types
      credit.ts       whose damage and healing it is
    index.ts
  test/
```

### Where new code goes

`combat/combat.ts` runs the fight: the tick loop, the queue, and the primitives that change a unit and emit the event for it. It is not where a trait's, item's, Gift's or ring's rules go. The size ratchet (`scripts/size-ratchet.mjs`, which `pnpm lint` runs) fails a source file of more than 500 lines unless `scripts/size-budget.json` lists it, and holds each file it lists, `combat.ts` among them, to its count there, which only goes down (`pnpm size --update` lowers it once a file shrinks).

A new trait, item, Gift or ring effect, or a change to one that would add more than a line or two to `combat.ts`, goes like this:

1. **Numbers** in `data/`, as always.
2. **Rules** in a module of their own in `combat/`, named for what they are (one trait, such as `combat/rohan.ts`, or a family, such as `combat/rings.ts` for the Rings of Power). Its functions are pure queries over the fight's units and what the moment needs (the tick, the team's trait levels through `activeTrait`, a unit's item effects through `effectsOf`), and they return what happens, each with its source and target, in the order it happens: the buffs, shields, heals, damage, statuses or summons, as a list of `Happening`s (`combat/happenings.ts`). Where one depends on the one before having been applied, such as a heal pulse that picks its ally after the unit's own regeneration, the function is a generator that yields them one at a time instead (`itemsEachSecond`, `lowHealthEffects` and `castHeals` in `item-effects.ts`). A count a rule keeps on a unit, such as an Archer's stacks or the uses of an item's effect, is raised where the rule is worked out. A selection comes through the `UnitsFor` the fight passes in, which chooses as an ability's selector does (section 10.3). The traits' modules (`guardian.ts`, `mordor.ts`, `ent.ts`, `archer.ts`, `rohan.ts`, `istari.ts`), `item-effects.ts` and `gift-effects.ts` work this way, as do `modifiers.ts` (damage amps, damage reductions and auras), `preyAmong` in `fighters.ts` and `select` in `abilities.ts`.
3. **The call** from `combat.ts`, at the hook point for the moment the rule names (the table below): a line or two that call the module and hand what it returns to `applyAll`, which applies each `Happening` before it asks for the next, with the fight's primitives, which emit the events: `addPermanentBuff`, `addShield`, `applyStatus`, `heal`, `dealDamage` and `summon`, and emits a `gift` event itself. Once the fight is over, `applyAll` asks for and applies nothing more, so no event follows the `end` (section 13), and damage from a `Happening` lands only on a living unit. Anything due on a later tick is a `QueueEntry`, resolved in `resolve`.
4. **Tests** of the module on its own, and of the rule in a fight.

| Moment | Where `combat.ts` calls it | What it calls there now |
|---|---|---|
| A unit is made: static stats, mana, shrugs | `start`, through `teamSetup` and `createUnit` in `fighters.ts`, `traitModifiers` in `traits.ts` and `itemModifiers` in `items.ts` | Gondor, item stats, Gift stats and mana |
| Tick 0, in the numbered steps of section 6.2 | `start` | the Gifts' `gift` events for stats and mana (`giftsReaching` in `gift-effects.ts`), Guardian (`guardianShields` in `guardian.ts`), Light of Valinor (`startShieldGifts` and `giftStartShields`), Star of Elendil, King's Banner, Miruvor and Nenya (`itemsAtStart` in `item-effects.ts`), Orc grunts (`orcGrunts` in `mordor.ts`), the Eye's Nazgûl, the prey, leaps, Elven Rope (`opensWithStun` and `openingStuns`), the Horn (`giftStuns`) |
| Each tick, step 1 of section 6.4 | `expireStatuses`, `rampOvertime`, `updateAuras` (`auraField` in `modifiers.ts`) | the Phial of Galadriel, Narya |
| Each second, step 3 of section 6.4 | `regenerate` | Ent (`entRegen` in `ent.ts`), Elven Cloak, Dragon-helm, Nenya and Vilya (`itemsEachSecond`), Hands of the King (`giftRegen`) |
| A unit's act, before it casts | `act` | the flank charge (`flankDue` and `flankEnemy` in `combat/rider.ts`, made by `flankCharge`), Betrayal (`betray`) |
| A basic attack fires | `attack` | Palantír (`attackMana`), Archer (`archerStack` in `archer.ts`), Grond (`attackStacks`), Bows of the Galadhrim (`extraAttacks`) |
| A basic attack lands | `hit` | Oakenshield (`reflections`) |
| A cast, at the cast tick | `cast`, queueing what comes at the release | Athelas (`healsOnCast`, then `castHeals` at the release), growing power (`growsPower`, then `growingPower` in `istari.ts`) |
| Ability damage | `abilityDamage` | Sting (`critsAbilities`) |
| Any damage | `dealDamage`, with `damageAmpPct` and `damageReductionPct` from `modifiers.ts`, `save` from `grace.ts`, then `lowHealthEffects` and `healsFromDamage` | the amps from traits, Gifts and rings; Grace; Orcrist and Herugrim; Glamdring |
| A status taking hold | `applyStatus` | Stout hearts (`shrugsOff`), interrupts |
| A heal | `heal`, for every heal of section 9.2 | overtime's cut, then Wounded's (`statuses.ts`) |
| The queue | `resolve`, for an entry of kind `poison` | the poison's damage (`combat/poison.ts`) |
| A death | `kill` | the tide of battle (`tideOfBattle` in `rohan.ts`), Andúril (`killBuffs`), an ability step's kill buff, the next prey |
| Targeting | `targetingRules`, `targetableTo` | the hunt, the Ring's bearer |

Roster slice B's rules are in their own modules and hook in at these points:

- **The breeding pits** in `combat/isengard.ts`: the Health at "A unit is made", through `traitModifiers`, and the damage amp at "Any damage", through `damageAmpPct` (section 12.3, The breeding pits).
- **Feeding the carry** in `combat/sage.ts`, at "A cast", queued for the release after growing power as a `feed` entry. It picks the unit with the same comparison as `preyAmong`, `compareCarry`, which `fighters.ts` exports, rather than a copy (section 12.3, Feeding the carry).
- **Despair** in `statuses.ts`, as a status, and `modifiers.ts`, where it is subtracted from the amps at "Any damage" (section 12.1).
- **The pull, the mana drain, `highestManaEnemy` and the fight-long buff** as building blocks: the selector and the hex a pull drags its unit to (`pullHex`) in `abilities.ts`, the pull's claim in `combat/cast.ts` beside the throw's, and its setting off as the throw's lift entry, with `how: 'pull'` (section 10.6, Pulls). A pull asks `shrugsOff` before it moves its unit, as a knockback and a throw do, and moves it through `displace`, with kind `pull`. The drain and the fight-long buff are effects in `applyEffects`.
- **Mordor** is the Orc trait renamed, with its grunts' origin; the grunts' rules stay where they are.

Roster slice C's Grace and roster slice D's poison and Wounded go the same way:

- **Grace** in `statuses.ts`, as a status holding its heal (`StatusState.grace()`), and its save in a module of its own, `combat/grace.ts`, at "Any damage": `dealDamage` asks it (`save`), once the shields have absorbed their part and before the death check, how much Health the damage may take and what heals after, and applies the heal with `heal` (section 9.1, Grace). The `grace` effect is in `applyEffects`, as the drain is, with `giveGrace` working out its heal and its event.
- The four units are data alone (`data/units/` by origin), built from blocks that exist: true damage, `knockback`, `bounce` and `lowestHealthPctAllyWithin` with `self`.
- **The poison** in a module of its own, `combat/poison.ts`: the `poison` effect is in `applyEffects`, as Grace is, and `poison` works out its value, puts its `poison` and `wounded` statuses on the unit and returns their events and its entries; each is a `QueueEntry` of kind `poison`, resolved in `resolve` at "The queue", that deals its damage with `dealDamage`, kind `ability`, `poison` set and no crit roll (sections 9.1 and 10.6).
- **Wounded** in `statuses.ts`, as a status (`StatusState.wounded()`), and its cut in `heal`, at "A heal", next to overtime's.
- The lines these add to `combat.ts` were paid for by moving others out of it, as roster slice C's build did: the mana drain to `combat/drain.ts` (`drainMana`) and the free-hex test to `movement.ts` (`freeTo`), moves that alone alter no fight. They are in the build's own change, as a change of their own would have lowered `combat.ts`'s budget below what the build needs.
- Shelob is data alone apart from these (`data/units/mordor.ts`), `large` set.

Such a module keeps to section 4 as the rest of the sim does, and also:

- It returns what happens in action order or action-slot order, team A's first, as tick 0 and the tick loop do, and the call applies it in that order. It sorts nothing without a full tie-break.
- It takes the fight's generator only for a rule that draws a number, passed in, at the point in the stream the rule's section says. Moving a rule into a module moves no draw.
- It keeps nothing between calls. What lasts through the fight, such as a stack count or a once-a-fight use, is on the `Unit` (as `archerStacks` and `flankCharged` are) or its `ItemEffectState` (`uses`), so the fight owns it.
- A call that can deal damage applies what the module returns one piece at a time and stops once the fight is over, as the existing loops check `outcome`.

A rule already in `combat.ts` moves out into its module when it next changes: first in a change of its own that alters no fight (`test/golden.test.ts`'s hashes stay as they are), then the change to the rule. The ratchet then lowers `combat.ts`'s budget. A table in `data/` that grows with the roster, such as `data/units.ts`, splits into a folder by origin or kind, gathered by the file it came from, rather than growing past its budget. A budget is raised only by hand, for a change that can't be split, and its pull request says why.

---

## 4. Determinism rules

The server runs the fight with authority, and the client replays it from the same input, so both must produce identical results. The server runs in Node and the client in the person's browser, so this holds in every JavaScript engine: V8, SpiderMonkey (Firefox) and JavaScriptCore (Safari), which the tests check (section 15, Determinism).

- Never use `Math.random`, `Date`, `performance.now` or anything time-based. Use only the seeded generator.
- In game logic, use only `+ - * /`, `Math.floor/ceil/round/trunc/min/max/abs/sqrt` and `Math.imul`. Do **not** use `Math.sin/cos/tan/atan2/exp/log/pow` (their results can differ between JavaScript engines).
- Every sort must have a complete tie-break, so no two items ever compare as equal.
- Iterate units in the defined action order (section 6.3), never in an incidental order.
- Round damage, healing and shields to whole numbers when they are applied.
- Mana is always a whole number (section 10.1).
- Data stores percentages and multipliers as whole-number percents: 25 for 25%, 180 for ×1.8, 70 for 0.7 D. Formulas multiply the whole numbers and divide once at the end. A result that should be exactly x.5 then is exactly x.5 and rounds as it would by hand; with decimals such as 1.15 it can come out as x.4999… and round down.

### Random generator

mulberry32, seeded with the combat's 32-bit `seed`:

```ts
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

A roll succeeds when `rng() < chance`, and always takes one number. Only dodge and crit rolls use the generator, besides picking the first team each tick (section 6.3).

The game layer's helpers in `rng.ts` take a fixed count of numbers too: `randomInt` and `randomSeed` one; `pickWeighted` one, or none and `-1` when every weight is 0; and `shuffle`, Fisher–Yates from the end, one for each item after the first. Game-layer streams are SHA-256 instead (`game-spec.md` section 4). mulberry32 reads its seed as unsigned: -1 and `0xffffffff` are the same seed.

---

## 5. Board and coordinates

### Layout

- 7 columns × 8 rows, odd-r offset (odd rows are shifted half a hex to the right).
- Team A holds board rows 0–3; team B holds board rows 4–7. Rows 3 and 4 are the front lines.

### Placement input

Each team places units in its **own perspective**: column 0–6 from left to right, row 0 = back row, row 3 = front row.

| Team | Own (col, row) → board (col, row) |
|---|---|
| A | (c, r) → (c, r) |
| B | (c, r) → (6 − c, 7 − r) |

The B mapping is a 180° rotation of the hex grid, so adjacency and distances are preserved and both sides are exact mirrors.

### Axial coordinates

Use axial (q, r) internally for maths:

- offset → axial: `q = col − (row − (row & 1)) / 2`, `r = row`
- axial → offset: `col = q + (r − (r & 1)) / 2`, `row = r`
- distance: `(|dq| + |dr| + |dq + dr|) / 2`
- neighbour directions, in order: `(+1, 0), (+1, −1), (0, −1), (−1, 0), (−1, +1), (0, +1)`

### Perspective rule

**All geometric choices are made in the acting team's own perspective.** For team B, convert positions into its mirrored coordinates, make the choice, then convert back. This applies to:

- tie-breaks
- neighbour order in pathfinding
- facing direction
- lines and cones
- knockback direction (section 10.4)

As a result, a board fighting its own mirror image behaves identically on both sides.

### File

A Captain lifts the allies in its **file** (section 12.3): the hexes in front of its hex and behind it, in its team's own perspective and across the whole board, whose centres are no more than half a hex to its left or right.

- **In axial coordinates,** hex `h` is in the file of hex `c` if `h.r ≠ c.r` and `|2 × (h.q − c.q) + (h.r − c.r)| ≤ 1`, and `h` is on the board.
- So one row away the file is the two hexes ahead or behind, two rows away the one hex straight ahead or behind, three rows away the two beyond that, and so on: a band one or two hexes wide that zigzags. In team A's perspective the forward neighbour directions are `(0, +1)` and `(−1, +1)` and the back ones `(0, −1)` and `(+1, −1)`; a hex `k` rows away is in the file if a path of `k` of them leads to it, using the leftward and rightward one equally often, or one of them once more.
- A front-row Captain's file is 5 hexes on its own half, and runs on into the enemy's.
- The hex itself isn't in its file, nor is any other hex in its row.
- The condition is unchanged by the 180° turn that maps team B's perspective onto the board (`dq` and `dr` both change sign), so team B's files are mirrors of team A's, and the same test in board coordinates gives the same answer for both teams.
- `hex.ts` gives it, as `inFile(c, h)`. It takes no team, unlike the other geometric functions, because of that symmetry.

### Tie-break order

When candidates tie, prefer in this order:

1. lower row, then lower column, in the acting team's perspective
2. lower action slot (`slot`, section 6.3)

---

## 6. Time and tick loop

### 6.1 Timing

- 30 ticks per second. Data stores durations in seconds; convert with `Math.round(seconds × 30)`.
- Normal time: ticks 0–899 (30 s). Overtime: ticks 900–1349 (15 s).
- If the fight hasn't ended after tick 1349, the outcome is a draw.
- **Overtime ramp.** Let `n = floor((tick − 900) / 30)` during overtime, otherwise 0: the full seconds of overtime, 0 on ticks 900–929 and 14 on the last. On each tick, `n` gives (numbers in `OVERTIME` in `data/rules.ts`):
  - damage × (1 + 0.1 × n) (section 9.1);
  - +10 × n % Attack Speed, added to the unit's other % bonuses (section 7.4). Every living unit's stats are recomputed in step 1 of ticks 930, 960, …, 1320 (section 6.4), and a summon that spawns in overtime has the bonus from the start;
  - healing and shields received × (1 − min(0.1 × n, 0.7)) (sections 9.2 and 12.1);
  - stuns and slows applied that tick last `Math.round(s × 30 × (1 − min(0.1 × n, 0.7)))` ticks instead of `s × 30` (section 12.1). Other statuses keep their full duration, and statuses already in place aren't shortened.

### 6.2 Tick 0: combat start

Tick 0 only sets up the fight; units start acting at tick 1.

1. Create units with derived stats (section 7), including static trait, item and Gift bonuses, and Gift mana, and give each Hobbit its shrugs (section 12.3, Stout hearts). After the `spawn` events, a `gift` event for each Gift that gave the team's units stats or mana, team A's first, each team's in the order of its Gifts (section 12.5).
2. **Gondor:** front-row bonus for allies in their team's row 3.
3. **Guardian:** shields.
4. **Gifts, items and the Ring at combat start**, unit by unit in action-slot order, team A's first, after a `gift` event for each team's Light of Valinor, team A's first: the team's Light of Valinor shield, then the unit's Star of Elendil and Nenya shields, King's Banner buffs and Miruvor stun immunity, in the order it holds them, then the Ring's invisibility on its bearer (sections 12.4 to 12.7).
5. **Mordor:** spawn grunts, team A's first. Then **the Eye's Nazgûl**, if the other team bears the Ring (section 12.6).
6. **Nazgûl:** each team with the trait active chooses its prey, team A's first, each with a `prey` event (section 12.3, Hunters of the Ring).
7. **Burglar:** leaps, in action order. Each sets off at once and lands later (section 12.3).
8. **Elven Rope:** stuns, in action order.
9. **Horn of Helm Hammerhand:** stuns every enemy, team A's Horn first, each Horn's `gift` event before its stuns (section 12.5).
10. **The Phial of Galadriel and Narya:** set the Magic Resist reduction on enemies within their radius, and Narya's Attack Speed on allies within its radius (sections 12.4 and 12.7).

Tick 0 takes one number from the generator to pick the first team for the leaps and Elven Rope stuns (section 6.3), whether or not anyone leaps. The Riders' flank charges no longer come at tick 0 (section 12.3), but the draw stays, so a fight without Riders takes the same numbers as before.

### 6.3 Action order

- Each unit has an **action slot** (`slot`): its rank within its team.
  - Initial units are ranked by own-perspective row (front first), then by column.
  - Summons get the next free action slot when they spawn.
- Each tick, before anything else, the seeded generator picks the team that goes first within each action slot: team A if `rng() < 0.5`, otherwise team B. Units then act sorted by action slot, with the first team's unit before the other team's. Tick 0's leaps use the same rule.
  - Why not a fixed alternation: units with the same attack speed attack on ticks of the same parity (a 50-tick cooldown fires on ticks 1, 51, 101, …), so the same team would always strike first. With team B first on odd ticks, B won 68% of mirrored 1 v 1 duels and 88% of mirrored archer fights.
- Each unit also has a unique numeric `id` for identity and events. Ids are given in creation order: team A's starting units by action slot, then team B's, then summons as they spawn.

### 6.4 Each tick (from tick 1)

First, pick the team that goes first this tick (section 6.3). Then:

1. **Expire** statuses and shields whose `expiresTick` is the current tick, `poison` and `wounded` among them; on each full second of overtime, recompute every living unit's stats for its Attack Speed (section 6.1); then update the Phial of Galadriel's Magic Resist reduction and Narya's Attack Speed from the units' current hexes (sections 12.4 and 12.7).
2. **Resolve the queue:** everything due this tick, ordered by due tick, then by creation order: blows and projectiles (section 9), abilities' landings, dashes and swaps setting off and arriving, thrown units lifted, charges reaching each hex, Athelas, growing power and delayed steps (section 10.6), flank charge damage (section 12.3), and poisons' damage (section 10.6, Poisons).
3. **Every second**, on ticks 30, 60, 90, …: Ent, Elven Cloak and Hands of the King healing, Dragon-helm damage, and Nenya and Vilya when theirs are due (sections 12.3 to 12.5 and 12.7).
4. **Act:** each living unit in action order. A unit that is stunned or busy (moving, winding up or recovering from a cast, dashing or recovering from a dash, or being displaced) does nothing. Otherwise:
   1. If it is a Rider whose flank charge is due (from tick 60, section 12.3): the flank charge, and nothing else this act.
   2. If mana ≥ max mana and it isn't silenced: cast its ability (section 10).
   3. Else make sure it has a target (section 8; a taunted unit's is its taunter).
   4. If the target is in range: basic attack when its cooldown is up (section 9).
   5. Else: move one hex (section 11).
5. **End check:** after every death, check whether a team has no living units left (section 13).

---

## 7. Units and stats

### 7.1 Unit definitions

From `design.md` section 5. Use plain ASCII ids:

`sam, merry, pippin, beregond, hama, grishnakh, sharku, gorbag, frodo, haldir, faramir, gamling, balin, lurtz, radagast, ringwraith, bilbo, gollum, gimli, boromir, eomer, eowyn, ugluk, khamul, legolas, elrond, aragorn, theoden, dain, saruman, gothmog, gandalf, galadriel, witch-king, treebeard, sauron, grima, shagrat, olog-hai, mouth-of-sauron, gloin, bandobras, arwen, alatar, shelob`

Plus the summons `orc-grunt` and `eye-nazgul` (section 12.6).

Roster slice B's four ids come after the first 36, then roster slice C's four, `gloin, bandobras, arwen, alatar`, and roster slice D's `shelob` at the end, the 45th. The Orc trait of earlier versions is `mordor`; the grunt keeps its id, `orc-grunt`, and its name. Bandobras Took's display name is Bandobras, as Gríma's isn't Gríma Wormtongue, to fit the shop card. Shelob's ability's display name is Sting of Shelob, in full, so it isn't read as the Sting item (`glossary.md` section 11). Of the nine, only Shelob is Large.

Each definition holds:

- id, display name, cost
- origin and classes
- `template`: its stat template (section 7.2), named by the unit, as `design.md` section 5's unit tables give it. The classes don't choose it.
- `range`: optional, the unit's own Range, from 1 to 4, in place of its template's (`design.md` section 5: 3 for Pippin and Radagast, 2 for Éomer, Treebeard and Sauron; 3 for Uglúk)
- `large` flag: Treebeard, Sauron, the Olog-hai and Shelob. Large units take up one hex like every other unit. They can't be displaced (section 10.6, Displacement); no other fight rule reads it.
- optional stat tweaks, for the per-unit ±10% from `design.md` (none are set yet)
- ability

### 7.2 Stat templates

1★ values for a 1-cost unit:

<!-- data:stat-templates -->

| Template | Health | Attack Damage | Attack Speed | Range | Armor | Magic Resist | Mana start / max | Attacks with |
|---|---|---|---|---|---|---|---|---|
| Tank | 650 | 45 | 0.60 | 1 | 40 | 40 | 30 / 90 | blows |
| Bruiser | 700 | 55 | 0.65 | 1 | 30 | 30 | 10 / 80 | blows |
| Fighter | 600 | 55 | 0.70 | 1 | 30 | 30 | 0 / 60 | blows |
| Skirmisher | 450 | 50 | 0.80 | 1 | 20 | 20 | 0 / 50 | blows |
| Archer | 450 | 46 | 0.75 | 4 | 15 | 15 | 0 / 60 | projectiles |
| Caster | 450 | 35 | 0.65 | 4 | 15 | 15 | 20 / 70 | projectiles |
| Support | 500 | 35 | 0.60 | 3 | 20 | 20 | 40 / 80 | projectiles |

<!-- /data:stat-templates -->

- Tank, Bruiser, Fighter and Skirmisher are the **melee templates**: their units strike with blows whatever their Range (section 9). Archer, Caster and Support are the **ranged templates**: their units fire projectiles.

Every unit also has Ability Power 100, Crit Chance 25%, Crit Damage 140% and Dodge 0%.

### 7.3 Deriving base stats

- **Health and Attack Damage:** template × (1 + 0.15 × (cost − 1)) × 1.8^(star − 1). Round to whole numbers.
  - Compute 1.8^(star − 1) as a lookup `[1, 1.8, 3.24]`, not with `Math.pow`.
- **Armor and Magic Resist:** template + 5 × (cost − 1).
- **Attack Speed and Mana:** taken from the template unchanged.
- **Range:** the unit's own `range` if it has one, otherwise the template's.
- Apply stat tweaks last, before rounding.

### 7.4 Final stats with modifiers

| Stat | Formula |
|---|---|
| Max Health | base + flat bonuses (e.g. Hobbit, Lembas, the breeding pits' stacks) |
| Attack Damage | base × (1 + sum of % bonuses) |
| Attack Speed | base × (1 + sum of % bonuses, overtime's included) × (1 − strongest slow), clamped to 0.2–5.0 |
| Armor / Magic Resist | (base + flat bonuses) × (1 − strongest reduction) |
| Ability Power | 100 + flat bonuses |
| Crit Chance | 25% + bonuses, max 100% |
| Crit Damage | 140% + bonuses |
| Dodge | 0% + bonuses, max 60% |

Bonuses come from traits (section 12.3), items (section 12.4), Gifts (section 12.5) and statuses (section 12.1). Units start each fight at full health, including any bonus Health.

### 7.5 Orc grunt

A summon with:

- Mordor origin, no classes, no ability, no mana
- Health 300 + 100 × (stage − 1)
- Attack Damage 30 + 10 × (stage − 1)
- Attack Speed 0.7, range 1, Armor and Magic Resist 20

Grunts don't count toward traits and don't count as survivors for player damage. They do count as living units for ending the fight, and they receive the Dark Lord bonus. Their origin is Mordor, so Gothmog's buff for Mordor allies and Frodo's Sting against Mordor units reach them too.

### 7.6 Monsters

PvE monsters (`data/monsters.ts`, from `game-spec.md` section 9.8) can be placed like units:

- They have no origin or classes, so they have no traits, don't count toward traits, and get no trait bonuses. They do get statuses, and other units' damage amps and damage reductions apply to them as usual.
- They are always 1★. Their stats are given directly, not from a template, and their ability values scale like a unit of their listed cost. That cost only scales their abilities: they have no shop cost, and no other rule reads it, the Nazgûl's prey included (section 12.3).
- Their basic attacks are blows at Range 1 and projectiles at Range 2 or more (section 9).
- A monster can grow by a percent of Health and Attack Damage for each stage after a given one (the Balrog).
- Some are Large (`design.md` section 4), and can't be displaced. Every monster, Large or not, can be stunned, silenced, taunted and executed.
- They count as survivors for player damage, as 1★ units.
- Their abilities (`game-spec.md` section 9.8) have a wind-up and delivery like units' (section 10.6), in `data/monsters.ts`:

  <!-- data:monster-timing -->

  | Monster | Ability | Wind-up | Delivery |
  |---|---|---|---|
  | Cave Troll | Smash | 0.5 s | strike |
  | Watcher in the Water | Tentacles | 0.5 s | strike |
  | Mûmak | Trample | 0.35 s | strike, charge |
  | The Balrog | Whip of flame | 0.5 s | strike |

  <!-- /data:monster-timing -->

---

## 8. Targeting

### Choosing a target

The first of these that applies:

- **A taunted unit** targets its taunter, while the taunt holds (section 12.1, Taunt) and the taunter is targetable to it. This comes ahead of every rule below, the Eye's Nazgûl's and the prey included. When the taunt takes hold, the unit's target becomes the taunter at once; while it holds, the unit's target is the taunter whenever the unit makes sure of it (section 6.4, step 4.3), and whenever a rule asks for its target: a cast's `target` selector and a flank charge (section 12.3). A bearer in Betrayal still attacks its allies for its 3 seconds (section 12.6), and a taunt that outlasts them holds from then.
- **The Eye's Nazgûl** targets the One Ring's bearer while it lives, and a bearer in Betrayal chooses no enemy target in its first 3 seconds (section 12.6).
- **Nazgûl**, while their team's Nazgûl trait is active: their team's prey (section 12.3, Hunters of the Ring), if it is targetable to them. This comes ahead of the Burglar rule, so a Nazgûl Burglar's leap at tick 0 goes to the prey.
- **A Burglar's leap** at tick 0, while its team's Burglar trait is active (section 12.3): the farthest targetable enemy, with the tie-break from section 5. After it, Burglars follow the default rule.
- **Default:** the nearest targetable enemy by hex distance, with the same tie-break.

Without their trait, Nazgûl follow the default rule. "Targetable" is from the chooser's side (section 9): to a Nazgûl hunting it, the One Ring's bearer is targetable while it is invisible (section 12.3).

### Keeping a target

A unit keeps its target until the target dies, becomes untargetable, or is out of range when the unit would move (below). While the target is in range, neither a nearer enemy nor one hitting the unit draws it away. Once the prey dies, the Nazgûl that targeted it choose again, and take the new prey. A taunt is the exception: when it ends, at its `expiresTick` (section 6.4, step 1) or early as its taunter dies or becomes untargetable to the unit (section 12.1), the unit's target is cleared, whatever it then is, and it chooses afresh by the rules above at its next act (section 6.4, step 4.3), so a unit that has been taunted doesn't stay on its taunter. A taunt replaced by a newer one hasn't ended: the target becomes the new taunter.

### Letting go of a target

A unit whose target is out of range when it acts chooses again before it moves, so it doesn't chase one enemy past others it could fight. It counts the moves to each targetable enemy: 0 for one in range, else the length of the path to a hex in range (section 11). An enemy with no path is out of reach. It takes the first of these that it can reach:

1. its taunter, or for the Eye's Nazgûl the bearer;
2. for a Nazgûl hunting a prey, the prey;
3. the enemy that takes the fewest moves. Its current target wins a tie, so units don't waver; then the nearest by hex distance, with the section 5 tie-break.

If the enemy it takes is in range, it doesn't move this tick. If it can reach none, it waits, keeping its target, and tries again next tick. A taunted unit goes back to its taunter as soon as it can reach it, since each act makes the taunter its target again.

### Abilities and the flank charge

Abilities that dash to a specific enemy (Grishnákh, the Witch-king) make that enemy the caster's new target, at the cast; a taunted caster's target is its taunter again at its next act. A Rider's flank charge makes the enemy it charges the Rider's target (section 12.3), and a taunted Rider charges its taunter.

---

## 9. Basic attacks

- **In range:** hex distance to the target ≤ Range.
- **Cooldown:**
  - The cooldown is first up at tick 1.
  - After each attack, it is up again at `now + 30 / AttackSpeed` ticks.
  - Keep this as a fraction and compare with `≥`.
- **When an attack fires:**
  - The attacker gains 10 mana, plus 5 for each Palantír it holds, even if the attack is later wasted.
  - Archers gain a stack (section 12), and so does a Grond holder (section 12.4). The cooldown after that attack already counts them.
  - A holder of the Bow of the Galadhrim fires extra attacks at other enemies (section 12.4).
  - Nothing else happens yet: dodge, crit, damage and on-hit effects wait for the hit (below).
- **Blows or projectiles:** a unit on a melee template (section 7.2) strikes with blows whatever its Range, so one with Range 2 strikes from 2 hexes (**long melee**: Éomer, Treebeard and Sauron); a unit on a ranged template fires projectiles. Monsters (section 7.6) and summons have no template: they strike with blows at Range 1 and fire projectiles at Range 2 or more. *Melee* and *ranged* below mean the unit that strikes with blows and the one that fires projectiles.
- **Melee:** a blow, which lands at `hitTick = now + Math.round(0.22 × 30)` = `now + 7` (`ATTACKS.meleeHitSeconds`), as the swing connects.
  - It lands only if, at that tick, the attacker is alive, the target is alive and targetable, and the target is within the attacker's Range of its hex (hexes as claimed, section 11). Otherwise it is wasted and emits nothing.
  - "Targetable" is from the attacker's side: an ally the One Ring's bearer attacks in Betrayal is always targetable to it, and the blows of the Eye's Nazgûl (section 12.6) and of the Nazgûl hunting the bearer (section 12.3) land on the bearer through its invisibility.
  - The swing doesn't hold the attacker: it isn't busy, and may cast or move before the blow lands, as a ranged attacker may after it shoots.
- **Ranged:**
  - Fires a projectile that resolves at `now + ceil(distance × 30 / 12)`.
  - If the target is dead or untargetable to the attacker on arrival, the projectile is wasted.
  - If the attacker has died, the projectile still lands, using the attacker's stats as they were when it died.
- A blow or projectile resolves through the queue (section 6.4, step 2), and the hit is worked out then, with the attacker's stats at that tick.

### Resolving a hit

1. **Dodge:** if the target's Dodge > 0, roll. On success, emit `dodge` and stop. The attack deals no damage and triggers no on-hit effects.
2. **Crit:** roll against Crit Chance. On success, multiply the damage by Crit Damage, unless the target holds a Mithril Shirt: then the roll is made but the attack doesn't crit.
3. **Damage:** run the damage pipeline (section 9.1) with the attacker's Attack Damage as physical damage.
4. **Defender mana:** the defender gains mana from the damage it took.
5. **On hit:** the Oakenshield deals damage back (section 12.4).

### 9.1 Damage pipeline

The same pipeline is used for attacks, abilities, and trait and item damage.

```
raw        = attack: AttackDamage × (crit ? CritDamage : 1)
             ability: value (section 10.2, already includes Ability Power) × ability-specific multiplier (e.g. Éowyn ×2 vs Nazgûl)
             trait (the flank charge): flat value
             item: the item's value (section 12.4)
amplified  = raw × (1 + sum of damage amps) × overtime
reduced    = physical: amplified × 100 / (100 + Armor)
             magic:    amplified × 100 / (100 + MagicResist)
             true:     amplified
final      = Math.round(reduced × (1 − target's damage reductions)), at least 0
```

- **Damage amps** add together:
  - the One Ring's Corruption, on its bearer
  - Captain, for a source in a Captain's file (section 12.3)
  - Dark Lord, for a Mordor or Nazgûl source, Orc grunts included, and not an Isengard one unless it bears a Ring of the Nine and so is a Nazgûl too
  - Hunters of the Ring, for a Nazgûl source against its team's prey (section 12.3)
  - Black Arrow, against a target with more max Health than the source
  - The Last Alliance and The Fellowship, for the source's team
  - the Ring of the Nine, on its bearer, per point of the One Ring's Corruption (section 12.7)
  - the breeding pits: +1% per stack for an Isengard source while its team's Isengard trait is active (section 12.3, The breeding pits)
- **Despair** (section 12.1) is subtracted from the sum, and the sum can't go below 0: `amplified = raw × max(0, 1 + sum of damage amps − despair) × overtime`, worked out in whole-number percents as `max(0, 100 + amps − despair) / 100`. `despair` is the source's strongest Despair at the tick the damage lands, 0 without one. It cuts every kind of damage the source deals, attacks, abilities, the flank charge and items alike, and so the mana the target gains from it. A projectile whose source has died uses the source's Despair as it was when it died, as it uses its stats.
- **Overtime** = 1 + 0.1 × floor((tick − 900) / 30) during overtime, otherwise 1 (section 6.1).
- **Target's damage reductions** add together, up to 100%: the Witch-king's passive (50% against Gondor and Rohan sources other than Éowyn) and the Mithril Shirt.
- **Shields** absorb `final` first, earliest-expiring shield first, then the oldest. The rest comes off Health.
- **Grace** (section 12.1): if what is left after the shields would bring a unit with Grace to 0 Health or below, it comes off only down to 1 Health. `final` becomes what the unit actually took, the absorbed part plus its Health less 1, and the `damage` event reports that, with `savedBy` the Grace's source (section 14). Then, at once: the Grace ends, and the unit heals the Grace's heal from the Grace's source (section 9.2), with its `heal` event. The rest of the pipeline goes on with the cut `final`: the defender's mana, the after-damage checks below (a unit healed back above 50% doesn't trigger Orcrist or Herugrim) and the source's Glamdring. There is no death and no kill, so no on-death hook runs. Any damage counts, of every kind and from either team. A unit with Health 1 is saved too, taking no Health. Nothing is drawn from the generator.
- **Defender mana gain:**
  - `Math.floor(final × 6 / 100)`, where `final` is absorbed plus health damage, capped at 15 per hit.
  - Nobody gains mana from any source while casting: from the cast tick until the caster is ready again (section 10.6).
- **Death:** at Health ≤ 0 the unit dies immediately, or when an execute kills it (section 10.3, `execute`). A unit with Grace never reaches 0 from damage (Grace above), but an execute still kills it.
  - Its hex is freed, with any claim it holds, and the taunts it has put on enemies end (section 12.1).
  - Emit `death` and run on-death hooks: the tide of battle (section 12.3), then Andúril for the source (section 12.4), then a kill buff of the ability step that killed it (Gimli's, section 10.3), then, if the unit was a prey, the next prey (section 12.3).
- **After the damage**, if the fight isn't over:
  - a target that is still alive checks its Orcrist and Herugrim (section 12.4);
  - a source holding Glamdring heals (section 12.4).
- **A poison's damage** (section 10.3, `poison`):
  - `raw` is the value the poison holds, worked out as it landed (section 10.6, Poisons), of the poison's damage type, kind `ability`.
  - It runs the rest of the pipeline on its own tick, as a projectile's damage does when it lands: the source's damage amps and Despair at that tick, or as a projectile whose source has died has them; overtime at that tick; the target's resists for its type, its damage reductions, its shields and its Grace.
  - It never crits, even if the source holds Sting, and can't be dodged, so it rolls nothing (section 4). The `damage` event has `poison` true (section 14).
  - The target gains mana from it, and the after-damage checks run (Orcrist, Herugrim, and the source's Glamdring, which heals only a living source). A unit it kills is the source's kill, with the on-death hooks as for any, in their order above (Andúril on a living source).

### 9.2 Healing

- Applies to every heal: `heal`, `healFromDamage`, Ent regeneration and item heals, and a Grace's heal at a save (section 9.1).
- In overtime, the amount is cut first (section 6.1).
- Round to a whole number when applied (section 4), then cap at max Health. Anything above max Health is lost.
- The `heal` event's `amount` is the Health actually restored. Emit no event if that is 0.
- **Wounded** (section 12.1) cuts every heal the unit receives, of every kind above, from any source, its own included, after overtime's cut: `amount × (100 − overtime cut) × (100 − wounded) / 10000`, in whole-number percents, rounded once, then capped at max Health (`design.md` section 12, item 9). `wounded` is the unit's Wounded percent at that tick, 0 without one. A heal the One Ring's Grip stops (section 12.6) does nothing as before; one it lets through is cut. At a save, the Grace still leaves the unit at 1 Health, and its heal is cut. Wounded doesn't touch shields.

---

## 10. Mana and abilities

### 10.1 Casting

- Mana is always a whole number: start and max values, +10 per attack and damage mana rounded down (section 9.1).
- Mana is capped at max mana; anything beyond is lost.
- **When mana ≥ max:** when it acts, a unit that isn't stunned, silenced or busy casts, even if its target is out of range. A silenced unit at full mana acts as a unit below full mana does: it makes sure of its target, attacks and moves (section 6.4, step 4); its mana stays at max, and what it would gain is lost to the cap. It casts at its first act once the silence has ended (section 12.1).
  - Mana resets to 0, the ability's targets and areas are chosen and locked, and a `cast` event is emitted.
  - The effects land after the ability's wind-up, or later if they travel, through the queue. Athelas heals as the wind-up ends (section 10.6).
  - The unit is busy until its part of the cast is done plus a short recovery, and gains no mana from the cast tick until then (section 10.6).
  - The attack cooldown is unchanged.
- **Interrupts:** a stun that takes hold during the wind-up interrupts the cast. Nothing of it happens, its mana goes back to max mana, and the unit casts again, afresh, at its first act once the stun has ended (section 10.6, Interrupts).
- **Missing target:** if the ability uses the current target and the unit has none, it first picks one (section 8). If no enemy can be targeted, those steps select nothing; the cast still happens and the mana is spent.
- **Delayed steps** go into the queue (section 6.4), for example Frodo's strike, timed from the end of the wind-up. They don't run if the caster has died by then (section 10.6).

### 10.2 Ability values

From `design.md` section 5. Each ability number in the table in section 10.5 is a multiple of one of three base values:

<!-- data:ability-values -->

| Token | Meaning | Base |
|---|---|---|
| D | Damage | 200 |
| S | Shield | 250 |
| H | Heal | 200 |

<!-- /data:ability-values -->

- Value = multiple × base × cost factor × star factor × AbilityPower / 100.
  - Cost factor = 1 + 0.25 × (cost − 1).
  - Star factor = `[1, 1.5, 2.25]` for 1★ / 2★ / 3★.
- Ability Power is applied here only; the damage pipeline (section 9.1) does not apply it again.
- Durations, stun lengths, buff sizes, knockback distances, execute thresholds, mana drained, Despair's percent and Wounded's percent do **not** scale with star level. A poison's damage a second is a D value and scales as above.
- Ability damage can't crit unless the ability says so, or the caster holds Sting (section 12.4).
- Ability shields last 4 seconds unless stated otherwise, from when they land.
- A poison's damage never crits, Sting or not (section 9.1).

### 10.3 Building blocks

Model abilities as data: a list of **ability steps** (*steps* for short in sections 10.3 to 10.6 and the aims), each with a **selector** (who or where) and **effects** (what happens), plus the ability's **wind-up** (`windupSeconds`) and **delivery** (`delivery`: `strike`, `projectile` or `lob`), whose timing is in section 10.6. Only use custom code for something that genuinely doesn't fit.

**Selectors**

- `self`
- `target`
- `farthestEnemy`
- `lowestHealthEnemy`: lowest current Health
- `highestHealthEnemy`: highest current Health
- `nearestEnemies(n)`
- `farthestEnemyWithin(r)`: the farthest enemy within `r` hexes of the caster: the Olog-hai's Troll's grip, and the flank charge (section 12.3). With no enemy within `r` it selects nothing, and the step does nothing
- `highestManaEnemy` (Gríma): the enemy with the most current mana, a number, not a share of its max mana; a unit with no mana, a summon or a monster without an ability, has 0
- `nearestAlly`: excludes self
- `lowestHealthPctAllies(n)`
- `lowestHealthPctAllyWithin(r, self)`: the ally with the lowest Health % within `r` hexes of the caster; with `self` false the caster is left out (Sam's swap), with `self` true it is one of the candidates (Arwen's Evenstar). For a `swap`, an ally whose hex another cast has claimed or holds for its own swap (a second Sam's) isn't a candidate, and a caster whose own hex another cast has claimed or holds for its swap has no candidate at all, so two swaps never send two units to one hex
- `allAllies`
- `alliesWithin(r, origin?)`: includes self; with an origin, only allies of that origin (Gothmog's Mordor allies, Uglúk's Isengard allies, Balin's Dwarves)
- `adjacentAllies`
- `adjacentEnemies`
- `enemiesWithin(r)`: around self
- `area(r)`: around the selected hex or unit, or around `throwLanding`, the hex an earlier step's `throw` chose to land its unit on (section 10.4, Throw)
- `line(n | edge)`
- `cone`
- `bounce(n, jump)`
- `nearSlide(r)`: the enemies within `r` hexes of the path of the step's `slide` (section 10.4, Slide)
- `bestClusterHex(r)`

How selectors pick:

- **Unit and hex selectors.** Selectors pick at the cast, and lock what they pick until the step lands (section 10.6):
  - **unit selectors** lock units: `self`, `target`, `farthestEnemy`, `farthestEnemyWithin`, `lowestHealthEnemy`, `highestHealthEnemy`, `highestManaEnemy`, `nearestEnemies`, `nearestAlly`, `lowestHealthPctAllies`, `lowestHealthPctAllyWithin`, `allAllies`, `bounce` (the whole chain) and `nearSlide`;
  - **hex selectors** lock the hexes on the board that they cover, and reach the units standing on them when the step lands: `area`, `line`, `cone`, `enemiesWithin`, `adjacentEnemies`, `alliesWithin` and `adjacentAllies`.
- Enemy selectors only consider enemies targetable to the caster, so untargetable units are never hit by enemy abilities, apart from the One Ring's bearer by the Nazgûl hunting it (section 12.3). The Nazgûl's prey and Burglar targeting (section 8) only apply when a unit chooses its target, so they affect `target` but no other selector.
- **Ties:**
  - `farthestEnemy`, `farthestEnemyWithin`, `nearestEnemies` and `nearestAlly`: the section 5 tie-break in the caster's perspective.
  - `lowestHealthEnemy`, `highestHealthEnemy` and `highestManaEnemy`: the enemy nearer the caster, then the section 5 tie-break.
  - `lowestHealthPctAllies` includes the caster and compares Health / max Health exactly; ties go to the ally nearer the caster, then the section 5 tie-break. `lowestHealthPctAllyWithin` uses the same order among the living allies within its radius, measured from the caster's hex (or its dash's destination, section 10.6), the caster among them only with `self`.
  - `bounce`: the enemy nearer the last one hit, then the section 5 tie-break.
  - `nearSlide`: the caster's target first if it is near enough, then the enemy nearer the path, then nearer the slide's end, then the section 5 tie-break.
- **Order:** a multi-unit selection is in action-slot order, except `nearestEnemies` (nearest first), `lowestHealthPctAllies` (lowest first), `nearSlide` (as its ties say), `line` (from the caster outwards) and `bounce` (in hit order).

**Effects**

A step applies each effect in turn to every selected unit before the next effect, skipping units that have died. With timing (section 10.6), "every selected unit" is every unit the step reaches on the tick it lands; a step that reaches units on several ticks, such as a bounce, a piercing arrow or a charge, applies its effects in turn on each of those ticks.

- `damage(mult, type, hits = 1, canCrit = false, bonusVs?, killBuff?)`: each hit runs the damage pipeline (section 9.1) and emits its own `damage` event, and with `canCrit` rolls its own crit. A crit against a Mithril Shirt holder deals normal damage. The hits come 3 ticks apart (section 10.6, Multi-hit) and stop if the target dies.
  - `bonusVs(origins, pct)`: against a target of any of the listed origins, the raw damage is multiplied by `pct`% (section 9.1): Éowyn's 200 against Nazgûl, Frodo's 150 against Mordor and Isengard units. A Ring of the Nine's bearer counts as a Nazgûl (section 12.7), and Orc grunts are Mordor units (section 7.5).
  - `killBuff(stat, amount)`: each unit the step's damage kills gives the caster a buff of `amount` to `stat` for the rest of the fight, as the unit dies (section 9.1, Death), with a `status` event with `expiresTick` null: Gimli's +15% Attack Damage. Kills by anything else, the caster's basic attacks included, don't count.
- `stun(s)`
- `slow(pct, s)`: reduces Attack Speed
- `shield(mult, s = 4)`
- `heal(mult)` and `healFromDamage(pct)`: capped at max Health (section 9.2). `healFromDamage` heals the caster `pct`% of each hit's damage as that hit lands, including any part shields absorbed (section 10.6, Multi-hit).
- `buff(stat, amount, s?)`. `s` may be left out: the buff then lasts the rest of the fight, with a `status` event with `expiresTick` null, and each cast adds its own, so they stack (Shagrat's Captain of the Tower)
- `reduce(stats, pct, s, bonusVs?)`: lowers Armor and/or Magic Resist. With `bonusVs(origins, pct)`, a target of any of those origins gets that percent instead: Merry's 60 against a Nazgûl
- `untargetable(s)`
- `stunImmune(s)`
- `dashAdjacentTo(unit)`: the step's later effects, and the ability's later steps, land when the dash arrives (sections 10.4 and 10.6)
- `dashThroughLine`: with a `line(n)` selector; the step's other effects land on each enemy as the charge reaches its hex (sections 10.4 and 10.6)
- `slide(n)`: with a `nearSlide(r)` selector, the caster dashes up to `n` hexes away from its enemies, and the step's `damage` looses its `hits` arrows on the way, dealt round the units selected (sections 10.4 and 10.6, Slides)
- `summon(unitId, count)`: placed like the Mordor trait's grunts (section 12.3), each on a free hex next to the caster on its own half, otherwise the nearest free hex on its own half. A summon with no free hex on its own half doesn't appear.
  - Neighbours are tried in the caster's perspective direction order. The fallback takes the free hex nearest the caster, then the section 5 tie-break.
  - A summon takes the team's next action slot and the next id (section 6.3), and acts from the next tick.
- `delay(s, steps)`: a step of its own that runs `steps` `s` seconds after the end of the wind-up, through the queue (section 10.6)
- `taunt(s)`: the unit is taunted by the caster for `s` seconds (section 12.1): its target is the caster until the taunt ends, and then it chooses afresh (section 8, Keeping a target)
- `silence(s)`: the unit can't start a cast for `s` seconds (section 12.1)
- `knockback(n)`: each unit the step reaches is pushed up to `n` hexes away from the knockback's origin, the caster's hex as the step lands or, in a charge, the hex the charge's line starts from (section 10.4, Knockback). It applies to every unit the step reaches on that tick, in the knockback's own order (section 10.4), not the selection's. A Large unit isn't moved, nor one with no room; a Hobbit may shrug it off (section 12.3).
- `swap`: with a `lowestHealthPctAllyWithin` selector (or any unit selector that picks one ally), the caster and that ally trade hexes (section 10.6, Swaps). A Large ally isn't moved, and the step's other effects still land on it.
- `throw(near)`: with a unit selector that picks one enemy (Treebeard's `target`), lifts it at the release and lands it with the lob on the hex `near` gives, `bestClusterHex(r)` (sections 10.4 and 10.6, Throws). A later step of the ability strikes the area round that hex with `area(r)` around `throwLanding`. A Large unit isn't lifted; a Hobbit may shrug it off (section 12.3).
- `execute(pct)`: each unit the step reaches that is still alive when this effect comes, after the step's damage, with `Health × 100 < max Health × pct`, dies (section 9.1, Death): past any shield, with no `damage` event, its `death` event naming the caster in `executedBy`, and the on-death hooks run with the caster as the killer, so it is the caster's kill (Andúril, section 12.4). It isn't damage and isn't a control effect: nothing shrugs or blocks it, and it reaches Large units, monsters and summons alike. (So nothing that acts on damage stops it; Grace stops only damage, so an execute goes through it.) It doesn't run on a unit the step missed.

- `pull`: with a unit selector that picks one enemy (the Olog-hai's `farthestEnemyWithin(3)`), drags it to a hex next to the caster, chosen and claimed at the cast (sections 10.4 and 10.6, Pulls). The step's effects after the `pull` land as it arrives. A Large unit isn't moved, nor one already next to the caster; a Hobbit may shrug it off (section 12.3). It is a displacement and a control effect, as a knockback is.
- `drainMana(amount)`: each unit the step reaches loses `amount` mana, not going below 0, with a `drain` event naming the caster, the unit and the mana it lost (section 14); a unit that loses none, at 0 mana, emits nothing. It comes after the step's damage, as effects come in turn, so after the mana that damage gave the unit (section 9.1). A unit casting loses mana as any other does: its mana is already 0 from the cast, so it loses none, and an interrupt still gives it back its max mana. It isn't damage, a status or a control effect, so nothing shrugs or blocks it, and it reaches Large units and monsters alike. Gríma's 40 doesn't scale with star level (section 10.2).
- `despair(pct, s)`: the unit falls into **Despair** for `s` seconds: the damage it deals is cut by `pct` (sections 9.1 and 12.1). It isn't a control effect, so stout hearts don't shrug it and stun immunity doesn't block it.
- `grace(mult, s)`: the unit gains **Grace** for `s` seconds (section 12.1), holding a heal of `mult` × H, worked out as the step lands, as `heal(mult)` would be then (section 10.2: the caster's cost, star level and Ability Power), before overtime, which cuts it as it heals at the save (section 9.2), with a `status` event of `grace` whose `value` is that heal. The next damage that would bring the unit to 0 Health or below leaves it at 1 and spends the Grace, which heals it (section 9.1, Grace). It goes with an ally selector: Arwen's Evenstar, with `lowestHealthPctAllyWithin(2, self)` and `self` true, so she is one of the candidates and, everyone being at full Health, the nearest. It isn't damage, a heal, a shield or a control effect, so nothing shrugs or blocks it; it lands as a strike, at the release, as any step on an ally does (section 10.6). The execute note above holds: an execute isn't damage, so it kills a unit with Grace and leaves the Grace unspent. In data, `{ kind: 'grace', pct, seconds }`, `pct` the H multiple as a whole-number percent, as `heal`'s is (100 for 1.0 H).
- `poison(mult, s, type, wounded)`: the unit is **poisoned** for `s` seconds (section 12.1): it takes `mult` × D damage of `type` once a second, `s` times, through the queue (section 10.6, Poisons), and is **Wounded** by `wounded`% while it lasts. As the step lands on a unit, in turn with the step's other effects:
  1. the poison's value is worked out as a `damage(mult, type)` hit's raw value would be then (section 10.2: the caster's cost, star level and Ability Power), and held, not rounded, since it is rounded only as each damage is dealt (section 4);
  2. the unit gains a `poison` status with that value, its source the caster and its `expiresTick` the landing tick plus `30 × s`, with a `status` event of `poison`;
  3. it becomes Wounded, or its Wounded is renewed: the larger of its percent and `wounded`, to the later of its expiry and the poison's, with a `status` event of `wounded` with the result (section 12.1);
  4. the poison's damage entries go into the queue, one every `ABILITIES.poisonTickSeconds` (section 10.6, Poisons).

  It isn't a control effect: stout hearts don't shrug it and stun immunity doesn't block it, and it reaches Large units, monsters and summons alike. Its damage is the ability's (kind `ability`), never crits and can't be dodged (section 9.1). Shelob's Sting of Shelob, with `target` and a stun before it, so a Hobbit that shrugs the stun is poisoned all the same. In data, `{ kind: 'poison', pct, seconds, type, woundedPct }`, `pct` the D multiple a second as a whole-number percent (40 for 0.4 D), as `damage`'s is.

Each effect's numbers are on it in `data/units.ts`: `{ kind: 'taunt', seconds }`, `{ kind: 'silence', seconds }`, `{ kind: 'knockback', hexes }`, `{ kind: 'swap' }`, `{ kind: 'throw', near: { kind: 'bestClusterHex', radius } }`, `{ kind: 'execute', belowPct }`, `{ kind: 'pull' }`, `{ kind: 'drainMana', amount }`, `{ kind: 'despair', pct, seconds }`, `{ kind: 'grace', pct, seconds }`, `{ kind: 'poison', pct, seconds, type, woundedPct }` and a `buff` whose `seconds` is optional; the selectors are `{ kind: 'lowestHealthPctAllyWithin', radius, self }` and `{ kind: 'highestManaEnemy' }`, and the area's centre `{ kind: 'throwLanding' }`.

**Passives:** always-on rules attached to the unit (the Witch-king).

### 10.4 Geometry definitions

All of these are computed in the caster's perspective (section 5).

**Line**
- Draw the hex line from the caster towards the target and extend it past the target.
- Use cube linear interpolation: step `i` of `N` is the rounded cube coordinate of `lerp(C, T', i / N)`.
  - `T' = C + (T − C) × k` with `k = ceil(16 / distance)`.
  - Add a small fixed nudge (`+1e-6, +2e-6, −3e-6`) before rounding.
- Take the hexes after the caster in order:
  - `line(n)` takes the first `n`, including any off the board (they hold no units).
  - `line(edge)` takes every hex that is on the board. A line running along the board's jagged side edge can step off the board and back on, so an off-board hex is skipped rather than ending the line.

**Facing direction**
- The neighbour direction whose hex is closest to the target.
- Ties go to the earlier direction in perspective order.

**Cone**
- With caster `C` and facing direction `f`, the cone is 6 hexes:
  - at distance 1: `C + Df`, `C + D(f−1)`, `C + D(f+1)`
  - at distance 2: `C + 2·Df`, `C + Df + D(f−1)`, `C + Df + D(f+1)`

**Bounce(n, jump)**
- Hits the current target first.
- Each next hit is the nearest enemy not yet hit within `jump` hexes of the last enemy hit.
- Stops after `n` hits or when no enemy is in range.

**bestClusterHex(r)**
- Every hex on the board, scored by the number of targetable enemies within `r`.
- The highest score wins. Ties go to the hex closest to the caster's target, then the section 5 tie-break.

**dashAdjacentTo(unit)**
- The destination is the free hex next to that unit that is closest to the caster.
- If none is free, it is the nearest free hex to that unit.
- If nothing is free, the caster stays.
- Ties go to the hex closer to the caster, then the section 5 tie-break. The caster's own hex counts as free, so a caster already next to the unit stays.

**Dashes** (abilities' dashes and charges, the Burglar leaps at tick 0 and the Riders' flank charges, section 12.3):
- The destination is chosen and **claimed** at once: from then on it isn't free to any other unit, for moving, dashing or summoning. A dash from an ability is chosen at the cast and sets off at the end of the wind-up; the caster stays on its own hex until then (section 10.6).
- When the dash sets off, the unit's hex becomes the destination and its old hex is freed, as when a move starts (section 11).
- It arrives `ceil(distance × 30 / 6)` ticks later: 5 ticks per hex, at `MOVEMENT.dashHexesPerSecond` (6).
- A stun doesn't stop a dash under way, nor what lands when it arrives. A stun during an ability's wind-up interrupts the cast before its dash sets off, and frees the claimed destination at once (section 10.6, Interrupts).
- `dash` is emitted when the destination is claimed. A unit that stays put emits nothing.

**dashThroughLine(n)**
- The destination is the farthest free hex among the first `n` line hexes, or the caster's own hex if none is free.
- The charge strikes every enemy on those `n` hexes as it reaches each one, including any beyond the destination (section 10.6).

**Slide** (`slide(n)`, at the cast):
- **The destination,** among the caster's own hex and the free hexes within `n` of it, is the one that, in order:
  1. is the fewest hexes out of the caster's Range of its target, 0 if in it;
  2. is farthest from its nearest targetable enemy;
  3. is farthest from the caster's hex;
  4. wins the section 5 tie-break in the caster's perspective.
- With no target the caster stays. It passes over units on the way, as any dash does.
- **The path** is the caster's hex and the hexes of the line (Line above) from it to the destination.

**Knockback** (`knockback(n)`, as the step lands on a unit `U` standing on hex `H`):
- **Origin `O`:** the caster's hex as the step lands; for a step with `dashThroughLine`, the hex the charge's line starts from, the caster's hex at the cast. A unit on `O` itself isn't moved.
- **Direction:** of the six neighbour directions, the one closest to the line from `O` through `H`: in the caster's perspective (section 5), with `v = H − O` and each direction `d` in axial coordinates, the one with the largest `2·d.q·v.q + 2·d.r·v.r + d.q·v.r + d.r·v.q` (twice the dot product of their vectors on the plane, in whole numbers, since every direction is as long); ties go to the earlier direction in perspective order, as for facing. No trig, so it is the same on every engine.
- **Path:** the hexes `H + k·d` for `k` = 1, 2, …, `n`, taken one by one, stopping before the first that is off the board or isn't free to `U` (Free hex below). The unit moves `m` hexes, from 0 to `n`. With `m` = 0 it isn't moved, emits nothing, and isn't displaced, so it spends no shrug.
- **Order:** within one landing, the units reached are moved one at a time, farthest from `O` first, then by the section 5 tie-break in the caster's perspective, each path worked out after the units before it have moved, so a unit behind clears the way for one in front. The step's earlier effects (its damage) have all landed first, on every unit, as for any effect (section 10.3); a unit they killed isn't moved.
- Then the unit is displaced along its path (section 10.6, Displacement).

**Throw** (`throw(near)`, at the cast):
- **The centre:** `bestClusterHex(r)` (above), scoring every hex by the targetable enemies within `r` other than the step's unit, the one to be thrown (Large or not, so a boulder flies to the same place), with the same ties: the hex closest to the caster's target, then the section 5 tie-break.
- **The landing hex:** the free hex nearest the centre, then by the section 5 tie-break in the caster's perspective, the centre itself if it is free. Neither the thrown unit's hex nor the caster's counts as free for it, though each is free to its own unit for a move. It is claimed at once, as a dash's destination is (Dashes above), unless the step selected no unit or a Large one, which isn't lifted: then the landing hex is chosen the same way and nothing is claimed, so the boulder lands on the hexes a thrown unit would have. If no hex is free, the landing hex is the centre itself and nothing is claimed.
- `area(r)` around `throwLanding`, in a later step of the ability, locks the hexes within `r` of the landing hex, so the aims show where the unit and the blow will land.

**Swap** (`swap`, at the cast): the caster claims the hex its ally stands on, and the caster's own hex, which it stands on until the release, is held for the ally, so neither is free to any other unit until the release. A Large ally claims nothing. When the claims lapse is in section 10.6, Swaps.

**Pull** (`pull`, at the cast): with `U` the unit the step selected and `P` its hex at the cast:
- **The destination:** of the hexes next to the caster, the free one nearest `P`, then by the section 5 tie-break in the caster's perspective. `P` itself is free to it (a unit's own hex), so a unit already next to the caster has its own hex as the destination, at distance 0.
- **Claimed** at once, as a dash's destination is (Dashes above), by the pull for `U`: from then on it isn't free to any other unit, `U` included, which can't walk onto it before the release. Nothing is claimed if the destination is `P`, if `U` is Large (no destination is chosen for it), if the step selected no unit, or if no hex next to the caster is free; in the last three cases there is no destination.
- `d` is the distance from `P` to the destination, 0 without one. It times the pull (section 10.6, Pulls).

**Free hex:** on the board, with no living unit on it and not claimed by a moving or dashing unit, nor by a dash, swap, throw or pull still to set off. A unit's own hex and its own claim are free to it, as for any move or dash.

### 10.5 Ability parameters

The same numbers as `design.md` section 5, written as selectors and effects. Wind-up and delivery are timed in section 10.6; "dash" and "charge" mark a `strike` timed by its `dashAdjacentTo` or `dashThroughLine`, and "swap" and "throw" a `strike` or `lob` that also moves units (section 10.6, Swaps and Throws); "slide" marks a `projectile` loosed during its `slide` (section 10.6, Slides); "pull" marks a `strike` timed by its `pull`, which also moves a unit (section 10.6, Pulls).

<!-- data:ability-parameters -->

| Unit | Wind-up | Delivery | Steps |
|---|---|---|---|
| **Sam** | 0.4 s | strike | `lowestHealthPctAllyWithin(2)`, without self: swap; heal 0.8 H |
| **Merry** | 0.4 s | strike | `target`: damage 1.0 D physical; reduce Armor and Magic Resist by 30% for 4s, `bonusVs(nazgul, 60)` |
| **Pippin** | 0.4 s | projectile | `bounce(3, 3)` from target: damage 0.7 D physical each |
| **Beregond** | 0.4 s | strike | `target`: damage 1.0 D physical; stun 1s |
| **Háma** | 0.4 s | strike | `self`: +40 Armor for 5s; `target`: damage 0.8 D physical |
| **Grishnákh** | 0.35 s | strike, dash | `lowestHealthEnemy`: dash next to it; damage 1.2 D physical; execute below 15% |
| **Sharku** | 0.4 s | strike | `target`: damage 1.0 D physical; slow 30% for 3s |
| **Gorbag** | 0.4 s | projectile | `target`: damage 0.4 D physical × 3 hits |
| **Frodo** | 0.4 s | strike | `self`: untargetable 2s; after 2s, `target`: damage 1.5 D physical, `bonusVs(mordor, isengard, 150)` |
| **Haldir** | 0.4 s | projectile | `nearestEnemies(3)`: damage 0.7 D physical each |
| **Faramir** | 0.4 s | projectile | `farthestEnemy`: damage 1.5 D physical |
| **Gamling** | 0.4 s | strike | `alliesWithin(2)`: +30% Attack Speed for 4s |
| **Balin** | 0.4 s | strike | `target`: damage 1.0 D physical; Dwarf-origin `alliesWithin(2)`: +30% Attack Speed for 4s |
| **Lurtz** | 0.4 s | projectile | `line(edge)` through target: damage 1.0 D physical to each enemy |
| **Radagast** | 0.5 s | lob | `area(1)` around target: damage 0.8 D magic; slow 25% for 3s |
| **Ringwraith** | 0.5 s | projectile | `target`: damage 1.2 D magic; silence 3s |
| **Bilbo** | 0.4 s | strike | `target`: stun 2s; damage 1.0 D physical |
| **Gollum** | 0.4 s | strike | `target`: damage 0.4 D physical × 3 hits; heal self for 50% of the damage dealt |
| **Gimli** | 0.4 s | strike | `adjacentEnemies`: damage 0.9 D physical, `killBuff(attackDamage, +15%)` |
| **Boromir** | 0.4 s | strike | `enemiesWithin(2)`: taunt 2s; `alliesWithin(2)`: +25 Armor and Magic Resist for 5s |
| **Éomer** | 0.4 s | strike | `line(4)` through target: damage 1.0 D physical |
| **Éowyn** | 0.4 s | strike | `target`: damage 1.3 D physical, `bonusVs(nazgul, 200)`; `self`: +30 Armor and Magic Resist for 4s |
| **Uglúk** | 0.4 s | strike | Isengard-origin `alliesWithin(2)`: stun immunity for 3s; +25% Attack Speed for 4s |
| **Khamûl** | 0.35 s | strike, charge | `dashThroughLine(3)`: damage 0.9 D magic; slow 25% for 3s |
| **Legolas** | 0.4 s | projectile, slide | `nearSlide(4)`: `slide(3)`; damage 0.3 D physical × 5 hits, an arrow each; each can crit |
| **Elrond** | 0.5 s | strike | `lowestHealthPctAllies(2)`: heal 1.0 H; +30 Magic Resist for 4s |
| **Aragorn** | 0.4 s | strike | `target`: damage 1.4 D physical; `lowestHealthPctAllies(2)`: heal 0.6 H |
| **Théoden** | 0.35 s | strike, charge | `dashThroughLine(3)`: damage 1.0 D physical; knockback 1 hex |
| **Dáin** | 0.4 s | strike | `adjacentEnemies`: damage 0.9 D physical; slow 40% for 3s |
| **Saruman** | 0.5 s | lob | `area(1)` around `farthestEnemy`: damage 1.0 D true (Fire of Orthanc) |
| **Gothmog** | 0.4 s | strike | `summon(orc-grunt, 2)` (placement in section 10.3); Mordor-origin `alliesWithin(2)`: +25% Attack Damage for 5s |
| **Gandalf** | 0.6 s | strike | `area(2)` around target: damage 1.0 D magic; stun 2s |
| **Galadriel** | 0.6 s | strike | `allAllies`: shield 0.5 S; `enemiesWithin(3)`: damage 0.8 D magic |
| **Witch-king** | 0.35 s | strike, dash | `highestHealthEnemy`: dash next to it; `adjacentEnemies`: damage 1.0 D magic; slow 30% for 3s. **Passive:** takes 50% less damage from Gondor- and Rohan-origin sources, except Éowyn |
| **Treebeard** | 0.5 s | lob | `target`: throw near `bestClusterHex(1)`; `area(1)` around `throwLanding`: damage 1.0 D physical (Hoom, hom!) |
| **Sauron** | 0.5 s | strike | `cone`: damage 1.2 D physical; knockback 2 hexes |
| **Gríma** | 0.5 s | strike | `highestManaEnemy`: damage 0.8 D magic; drain 40 mana |
| **Shagrat** | 0.4 s | strike | `adjacentEnemies`: damage 0.7 D physical; `self`: +20 Armor and Magic Resist for the rest of the fight |
| **Olog-hai** | 0.5 s | strike, pull | `farthestEnemyWithin(3)`: pull next to self; damage 1.2 D physical |
| **Mouth of Sauron** | 0.5 s | strike | `area(1)` around target: damage 0.8 D magic; Despair 25% for 4s |
| **Glóin** | 0.4 s | strike | `target`: damage 0.9 D true |
| **Bandobras** | 0.4 s | strike | `target`: damage 1.2 D physical; knockback 2 hexes |
| **Arwen** | 0.5 s | strike | `lowestHealthPctAllyWithin(2)`, with self: Grace for 5s, healing 1.0 H |
| **Alatar** | 0.5 s | projectile | `bounce(4, 2)` from target: damage 0.6 D magic each |
| **Shelob** | 0.5 s | strike | `target`: stun 1.5s; poison 0.4 D true a second for 4s, Wounded 50% |

<!-- /data:ability-parameters -->

- **Uglúk's** stun immunity reaches the Isengard allies on the locked hexes as the step lands, Uglúk among them; the Attack Speed buff is the same step's, so it reaches the same units.
- **Shagrat's** buffs are two `buff` effects with no `seconds`, one for Armor and one for Magic Resist, as Boromir's are with theirs; his first step strikes and the second buffs him, both at the release.
- **The Olog-hai's** step is a single unit's: the smash lands on the unit he pulled, not on whatever stands next to him. The Olog-hai is Large, so he can't himself be displaced in his wind-up.

- **Bandobras's** knockback is measured from his hex as the step lands (section 10.4, Knockback), so his target, next to him, is pushed straight away from him; a unit with no room stays and the damage has landed either way.
- **Alatar's** bounce flies as Pippin's does (section 10.6, Deliveries): one projectile hopping along the chain locked at the cast, each hop's landing from the distances added up.
- **Arwen's** step is a single ally's, locked at the cast and reached at the release wherever it stands, alive (section 10.6, When a step lands); an ally that has died by then is missed, and nothing else gains Grace.
- **Shelob's** step is a single unit's, locked at the cast: the stun and the poison land on it at the release, the stun first. A target missed at the release, dead or untargetable, is neither stunned nor poisoned. She is Large, so she can't herself be displaced in her wind-up.

### 10.6 Wind-up and delivery

Every ability has a wind-up and a delivery (section 10.5; monsters' in section 7.6). The numbers are in `data/rules.ts` (`ABILITIES`, `MOVEMENT`, `ATTACKS`), and each ability's own in its definition in `data/units.ts` or `data/monsters.ts`, all in seconds.

**Ticks**, for a cast on tick `t`:

- **Wind-up** `W = Math.round(windupSeconds × 30)`: 0.35 s is 11 ticks (10.5, rounded up), 0.4 s is 12, 0.5 s is 15 and 0.6 s is 18.
- **Release** at `t + W`: the wind-up ends, effects at the strike land, projectiles and lobs leave, and a dash or charge sets off.
- **The caster's part** ends at the release, or when its dash arrives, or when its charge reaches its last hex, or when its pull's unit is due to arrive (Pulls below), or, for a step with several hits, when the last of them is struck or loosed (Multi-hit below).
- **Ready** at the end of the caster's part plus the recovery, `Math.round(ABILITIES.recoverySeconds × 30)` = 3 ticks (0.1 s). The caster acts again on that tick.
- **Projectile flight:** `ceil(d × 30 / 12)` ticks for `d` hexes (`ATTACKS.projectileHexesPerSecond`, as ranged attacks).
- **Lob flight:** `Math.round(ABILITIES.lobSeconds × 30)` = 23 ticks (0.75 s is 22.5, rounded up), whatever the distance.
- **Dash or charge:** `ceil(d × 30 / 6)` ticks for `d` hexes, so 5 a hex (`MOVEMENT.dashHexesPerSecond`).

A test checks these tick counts, since they are what `Math.round` gives on the data's decimals. With the common 0.4 s wind-up, a strike leaves the caster busy for 15 ticks, as long as a cast did before wind-ups.

**At the cast** (tick `t`, as the caster acts, section 6.4, step 4):
1. Mana resets to 0.
2. Each step that isn't delayed selects in turn, and what it selects is locked: units for unit selectors, hexes for hex selectors (section 10.3). A dash or charge chooses and claims its destination (section 10.4), and the steps after it measure from that hex, as if the caster stood there: the Witch-king's `adjacentEnemies` are the hexes round where he will land. A swap claims its two hexes, and a throw chooses and claims its landing hex, which the later `area` around `throwLanding` locks round (section 10.4). A pull chooses and claims its destination (section 10.4, Pull).
3. The `cast` event is emitted, with what each step locked and when it lands (section 14), then the `dash` event of any dash or charge.
4. The landings go into the queue (section 6.4, step 2), after the cast's setting off and leaving: first the dash's or charge's departure, the swap's setting off, the throw's lift, the pull's setting off and each projectile's or lob's leaving, each of which happens only if the caster is alive when it resolves; then the steps' landings in step order, and within a step in the selection's order (for a charge, hex by hex from the caster); then Athelas, then growing power, then feeding the carry (section 12.3), then any delayed steps. So entries due on one tick resolve in that order.

**During the wind-up** the caster is busy and stays on its hex, unless it is displaced (Displacement below).
- A stun that takes hold in the wind-up interrupts the cast (Interrupts below). No other control effect does: a silence, a taunt or a displacement in the wind-up leaves the cast to go off at its release.
- If the caster dies before the release, the ability does nothing more: nothing lands, no dash, charge or swap sets off and no unit is thrown or pulled, their claims are freed, Athelas doesn't heal and delayed steps don't run. The mana stays spent.

**Interrupts.** A cast on tick `t` is **interrupted** by a stun that takes hold on its caster on any tick from `t` to `t + W − 1`, the ticks of the wind-up.
- **Takes hold:** the stun is put on the caster, with its `status` event. A stun that stun immunity blocks (section 12.1), from Miruvor, Uglúk's Bred for war or anything else, emits nothing and interrupts nothing, and nor does one a Hobbit's stout heart shrugs off (section 12.3), which emits its `shrug` event. A unit is never stunned as it starts a wind-up, since a stunned unit doesn't cast, so any stun that lands in a wind-up and isn't blocked takes hold.
- **The release tick** isn't in the wind-up. A stun that lands on `t + W` doesn't interrupt the cast, whether it resolves before or after the release in that tick's queue: the ability goes off, and the stun holds the caster once it is ready, as below. So whether a cast is interrupted depends only on ticks, never on the order within one.
- In practice the first such tick is `t + 1`: stuns land through the queue or at tick 0, never in the act step in which a unit casts (section 6.4).
- **What an interrupt does,** at once as the stun takes hold, before the stunning step's next effect or the next entry in the queue:
  1. The `interrupt` event is emitted, right after the stun's `status` event (section 14).
  2. The caster's mana goes back to its max mana, what it spent at the cast. This is not a mana gain, so the rule of no mana while casting doesn't stop it.
  3. Everything of the cast still in the queue is dropped: the dash's or charge's departure, a pull's setting off, the projectiles and lobs leaving, every landing, Athelas, growing power, feeding the carry and the delayed steps. All of it is due on the release or later, so none of it is due on the tick of the interrupt. Nothing of it happens, and it emits no more events. The crit rolls its landings would have made (Shield-surf's, Sting's) are never made, as for a caster that dies in its wind-up; the interrupt itself takes nothing from the generator.
  4. Its locks lapse, and the destination its dash or charge claimed, the hexes its swap claimed, the landing hex its throw claimed and the hex its pull claimed are free again from then on (section 10.4), so another unit can move onto them later that tick. The caster stays on its own hex.
  5. The caster is no longer busy or casting from that tick, so the stun alone holds it. The `cast` event's `releaseTick`, `readyTick` and `aims`, and the `dash` event of its dash or charge, no longer hold.
  6. It keeps its target, including one its ability made its target at the cast (section 8, Abilities and the flank charge), and its attack cooldown is unchanged.
- **While stunned,** the caster is at full mana. What it would gain, from damage taken, is lost to the cap (section 10.1), as for any unit at full mana.
- **When the stun ends,** on its `expiresTick`, the caster casts at its first act, as any unit at full mana that isn't stunned or busy does (section 10.1): a new cast with its own wind-up, which chooses and locks afresh from where things then stand, and its own `cast` event. A stun that takes hold in that wind-up interrupts it too; each interrupt costs the caster only the time it spent winding up.
- **Several stuns:** the first that takes hold interrupts the cast. Later ones on the stunned caster extend the stun only if they last longer (section 12.1) and interrupt nothing more, as there is no cast left to interrupt.
- **Not interrupted:**
  - anything from the release on: a dash or charge under way and what lands when it arrives or reaches each hex, a pull under way and the smash that lands as it arrives, the later hits of a multi-hit step, delayed steps (Frodo's strike), and projectiles and lobs that have left. A stun still stops the caster acting once it is ready, as any stun does;
  - Burglar leaps at tick 0 and the Riders' flank charges, which aren't casts and have no wind-up (section 12.3);
  - basic attacks: a melee blow already swung still lands (section 9).
- **Counting casts:** a cast counts as one only once it goes off at its release. An interrupted cast triggers nothing that comes after a cast (Athelas, section 12.4), and anything that counts casts counts only those that went off. Growing power counts them, and so does feeding the carry (section 12.3).
- **With a death:** if the step that would stun the caster kills it first, the stun skips it (section 10.3), so the cast isn't interrupted: the caster died in its wind-up, and its mana stays spent, as above. A caster that is interrupted and then dies is simply dead.

**Example:** Gandalf casts You shall not pass on tick 200. His wind-up is 18 ticks, so the release would be on 218. Beregond's Shield bash lands on him on 210, stunning him until 240: the `status` event, then `interrupt`, both on 210. Gandalf's mana is full again, nothing of the cast lands, and he isn't busy. On 240 the stun ends and he casts again, choosing his target and area afresh, and releases on 258, unless he is stunned again before then. Had the bash landed on 218, his ability would have gone off that tick and the stun would have held him from his ready tick, 221, to 248.

**When a step lands**, its damage, heals, shields and statuses are worked out on that tick, from the caster's stats and the target's then (or the caster's as they were when it died, for a projectile or lob in flight), with that tick's overtime; shields and statuses last from that tick. Sting's crit rolls are made then. The step reaches:
- a **locked unit** if it is still alive and, for an enemy, still targetable to the caster, wherever it now stands; otherwise that unit is missed. A locked ally doesn't need to be targetable. Abilities don't check range, as before.
- on a **locked hex**, the units of the step's side standing on it then: enemies targetable to the caster for enemy selectors, living allies for ally selectors (and only allies of the origin for Gothmog's and Balin's). A unit stands on the hex it has claimed (section 11), so one in the middle of a move stands on its destination. A unit that has moved out of the hexes is missed, and one that has moved in is reached.
- each unit at most once per step, even if it moves on into a later hex of a line or charge.

**Deliveries**

| Delivery | When it lands |
|---|---|
| `strike` | At the release. After a `dashAdjacentTo`, when the dash arrives. With `dashThroughLine`, as the charge reaches each hex (below). After a `pull`, when the pulled unit is due to arrive (Pulls below). |
| `projectile` | It leaves at the release at 12 hexes a second. Distances `d` are measured at the cast, so every landing tick is known then. **Units:** one projectile per locked unit, which follows it wherever it goes, as a ranged attack does (section 9), and lands at `release + ceil(d × 30 / 12)`, `d` from the caster to that unit. With several hits (`hits`), each is its own projectile, the next leaving 3 ticks after the one before (Multi-hit below). **Bounce:** one projectile hopping along the locked chain: hop `k` lands at `release + ceil((d₀ + … + d_k) × 30 / 12)`, `d₀` from the caster to the first unit and each later `d` from one unit to the next. A hop whose unit is missed does nothing, and the rest still fly. **Line:** one projectile flying along the locked hexes, reaching each at `release + ceil(d × 30 / 12)`, `d` its distance from the caster. |
| `lob` | It leaves at the release and lands on all its locked hexes 23 ticks later, whatever the distance. |

- **The caster and its allies:** steps that select the caster or its allies always land as a `strike`, whatever the ability's delivery. A delivery is how an ability reaches enemies.
- **In flight:** a projectile or lob that has left still lands if the caster dies, as a ranged attack does (section 9).
- `projectile` goes with unit selectors and lines, and `lob` with hex selectors; a `lob` ability with a step on enemies chosen by a unit selector is invalid data, unless that step's only effect is a `throw` (Throws below).

**Multi-hit** (`damage` with `hits` above 1: Volley, My precious; Shield-surf's arrows go by Slides below):
- The hits are `G = Math.round(ABILITIES.multiHitSeconds × 30)` = 3 ticks (0.1 s) apart. Hit `k`, from 0, is struck, or loosed as its own projectile, at `release + kG`, and lands `kG` ticks after the step's landing on that unit: at `release + kG` for a strike, and at `release + ceil(d × 30 / 12) + kG` for a projectile, `d` measured at the cast as for the first.
- The step's other effects land with its first hit, apart from `healFromDamage`, which heals from each hit as it lands.
- The caster's part ends when its last hit is struck or loosed, at `release + (hits − 1) × G`.
- If the caster dies before a hit is struck or loosed, that hit and the rest are lost; arrows already loosed still land. If the target dies, or is missed, the hits after that do nothing.

**Dashes** (`dashAdjacentTo`):
- At the cast, the destination is chosen and claimed (section 10.4). The caster stays on its hex until the release, when the dash sets off and the caster's hex becomes the destination.
- It arrives at `release + ceil(distance(from, to) × 30 / 6)`. The step's effects after the `dashAdjacentTo`, and the ability's later steps, land then, on their locked units and hexes, and the caster's part ends.
- A caster that stays put (its destination is its own hex) arrives at the release.
- The dash goes ahead even if the unit it dashes to has died or become untargetable by the release; the effects on that unit are then missed, and the caster chooses a new target when it is ready.
- If the caster dies before it arrives, nothing after the dash lands.

**Slides** (`slide(n)` with `nearSlide(r)`):
- At the cast, the destination is chosen and claimed, then the enemies near the path are locked (sections 10.3 and 10.4). The slide sets off at the release and arrives as a dash does, with a `dash` event of kind `slide`; a caster that stays put has none and looses its arrows from where it stands.
- The step's `hits` arrows are dealt round the locked units in their order, starting again from the first when each has one. Arrow `k`, from 0, is loosed at `release + kG` and lands at `release + kG + ceil(d × 30 / 12)`, `d` from the destination to its unit at the cast. Each arrow is a projectile of its own, with its own crit. With no unit near, none is loosed.
- The caster's part ends when it has arrived and its last arrow is loosed, whichever is later.
- If the caster dies on the way, the arrows already loosed still land and the rest are lost.

**Charges** (`dashThroughLine` with `line(n)`):
- At the cast, the line's `n` hexes are locked (on the board or off it) and the destination is chosen and claimed (section 10.4). The charge sets off at the release.
- It reaches the line hex at distance `i` from the caster at `release + 5i`, for `i` from 1 to `n`, and the step's other effects land then on the targetable enemies standing on that hex. It rides through the units on the way, and strikes those on hexes past its destination from where it stops, as if ramming them.
- The caster's hex becomes its destination at the release, and it arrives at `release + 5 × distance(from, to)`. Its part ends when the charge reaches its last hex, at `release + 5n`, wherever it stopped.
- If the caster dies during the charge, the hexes it hasn't reached aren't struck.

**Displacement** (`knockback`, `swap`, `throw` and `pull`): an ability moving a unit to another hex, not by the unit's own move or dash. A knockback, a throw or a pull is an enemy's, a control effect (section 12.3, Stout hearts); a swap is an ally's.
- **Large first:** a Large unit is never displaced. A `knockback`, `swap`, `throw` or `pull` leaves it where it is, emits nothing and claims nothing, and the step's other effects land on it as usual. This comes before stout hearts, so it spends no shrug.
- **Stout hearts:** a knockback, throw or pull that would move a Hobbit with a shrug left is shrugged off instead (section 12.3): it doesn't move, and a `shrug` event comes in place of the `displace` event. A knockback that would move it 0 hexes, or a pull of a Hobbit already next to the caster, isn't a displacement and spends nothing (section 10.4, Knockback and Pull). A swap is never shrugged. Stun immunity blocks only stuns, so it doesn't stop a displacement.
- **Moving:** as the unit sets off, its hex becomes its new hex and the old one is freed, as when a move starts (section 11). It arrives `5 × m` ticks later for `m` hexes moved (`MOVEMENT.dashHexesPerSecond`), or with the lob, 23 ticks after the release, for a throw, or at the tick worked out at the cast for a swap or a pull. A `displace` event is emitted as it sets off, with its path (section 14).
- **Busy:** the unit is busy from setting off until it arrives, with no recovery, so it acts again on its arrival tick if nothing else holds it. Its busy time becomes the later of its arrival and what it already had: a caster displaced in its wind-up or recovery stays busy until its cast's ready tick too, and an interrupt, which frees a caster from its cast, doesn't free it from its displacement.
- **What it keeps:** its target, its mana (a displacement gives and takes none), its attack cooldown and its statuses. A blow it has swung lands if the target is within its Range of its new hex when the blow lands (section 9). A move under way is cut short: the unit already stood on the move's destination (section 11) and is displaced from there. So is a dash or charge under way, whose destination it already stood on; what lands when the dash arrives or the charge reaches each hex still lands at those ticks on its locked units and hexes, since abilities don't check range, and so does a flank charge's damage on its enemy. A unit still moving from an earlier displacement is displaced from its hex, which is already that displacement's destination: a knockback is measured from it, and a pull's destination and `d` are worked out at the cast from it, as for a unit standing there.
- **In a wind-up:** a displacement isn't a stun, so it interrupts nothing. The cast keeps everything worked out at the cast: its locked units and hexes (the hexes round the caster stay round the hex it stood on), the `landTick`s of its aims, its `releaseTick` and `readyTick`, and its dash's or charge's claimed destination and arrival tick. At the release the dash or charge sets off from the hex the caster then stands on; projectiles and lobs leave from it, with their flight times from the cast.
- **Where it stands:** from the tick it sets off, a displaced unit stands on its new hex for every rule, as a moving unit stands on the hex it has claimed: hex selectors, ranges, adjacency, the Captain's file and Gondor's front row, which was set at tick 0 and doesn't change.
- None of this draws from the generator.

**Example:** Sauron casts Sweep on tick 300. On 315 his cone lands on two enemies: Éomer next to him and Legolas 2 hexes away behind Éomer, both in the cone's middle direction. The damage lands on both, then the knockback, Legolas first as the farther: the two hexes beyond him are free, so he is pushed 2 hexes, setting off on 315 and arriving on 325; then Éomer, whose first hex beyond is now free, as Legolas has left it, and whose second Legolas only passes through, since a pushed unit takes only its last hex, so he is pushed 2 hexes too, arriving on 325 next to Legolas. Had a unit stood on Legolas's second hex beyond, Legolas would have been pushed 1 hex and Éomer 1 behind him. Each is busy until he arrives.

**Swaps** (`swap`: Sam's Loyal):
- **At the cast:** the step locks its ally. Unless it is Large, the caster claims the hex `A` the ally stands on and holds its own hex `S` for the ally (section 10.4), and with `d` the distance from `S` to `A`, the caster's part ends at `release + 5d`. With a Large ally, or no ally within the radius, nothing is claimed and the caster's part ends at the release, as for any strike.
- **At the release,** if the caster and the ally are alive: the caster sets off from the hex it stands on for `A`, and the ally from the hex it stands on for `S`, each with a `displace` event of kind `swap`, the caster's first. Both arrive at `release + 5d`, as worked out at the cast, wherever they set off from. The ally is busy until then (Displacement above); the caster is busy until its ready tick.
- **Then** the step's other effects land, as a strike on an ally does: Sam's heal, on the ally where it is going.
- If the ally has died by the release, nothing moves and both claims lapse; a Large ally is never moved, and the heal lands on it where it stands. The caster's ready tick stays as the cast worked it out.
- The ally's own claims, such as its dash's in its own wind-up, are unaffected: it sets off for its dash's destination from `S` at its own release.

**Throws** (`throw(near)`: Treebeard's Hoom, hom!):
- **At the cast:** the throw's step locks its unit, the target; the landing hex is chosen and claimed (section 10.4, Throw), and the later `area(1)` around `throwLanding` locks the hexes round it.
- **At the release,** as the lob leaves: the unit is lifted if the step reaches it (alive and targetable to the caster), it isn't Large, a landing hex was claimed for it, and it doesn't shrug the throw off. Then its hex becomes the landing hex, with a `displace` event of kind `throw` whose path is its hex and the landing hex, and it arrives with the lob, 23 ticks later, busy until then. Otherwise it stays where it is and the claim on the landing hex lapses, and the lob flies alone, as a boulder.
- **At the landing,** 23 ticks after the release, the area's step reaches the targetable enemies standing on its hexes, as any lob's does. The thrown unit has stood on the landing hex since the release, so it is among them, and is reached once, like any unit. So the target takes the damage only if it was thrown, or if it stands in the area anyway.
- The caster's part ends at the release, as for any lob. A unit thrown before the caster dies still lands, and the lob still lands, as a lob in flight does.

**Pulls** (`pull`: the Olog-hai's Troll's grip):
- **At the cast:** the step locks its unit `U`, and the destination is chosen and claimed (section 10.4, Pull), with `d` worked out. The step's landing, and so the effects after the `pull` and the caster's part, are due at `release + 5d`; with no destination, at the release. The aim's `landTick` says so (section 14).
- **At the release,** if the caster is alive (an entry that sets off, as a dash's departure does): `U` is pulled if the step reaches it (alive and targetable to the caster), it isn't Large, it has a destination other than its own hex, and it doesn't shrug the pull off (section 12.3). Then it sets off from the hex it stands on then, its hex becoming the destination, with a `displace` event of kind `pull` whose path is its hex and the destination, and arrives at `release + 5d`, as worked out at the cast, wherever it set off from, as a swap's ally does. It is busy until then (Displacement above). Otherwise it isn't moved, and the claim lapses at the release.
- **On arrival,** at `release + 5d`, the step's effects after the `pull` land on `U`, if it is still alive and targetable to the caster, wherever it stands, and if the caster is alive: the smash. So a unit that isn't moved, because it was already next to the caster, Large or shrugged the pull off, still takes the smash, at the tick the cast worked out. If the caster dies after the release, `U` still arrives, as a displaced unit does, but nothing more lands, as for a dash.
- **The caster** stays on its hex throughout. Its part ends at `release + 5d`, and it is ready 3 ticks later. A stun on it after the release stops neither the pull nor the smash (Interrupts above).
- **A pulled unit in its own wind-up** keeps its cast (Displacement above); one in the middle of a move or dash is pulled from the hex it had claimed, and one still moving from an earlier knockback, swap, throw or pull from that displacement's destination, its hex.
- None of this draws from the generator.

**Example:** the Olog-hai casts Troll's grip on tick 400, with Legolas 3 hexes away the farthest enemy within 3. The free hex next to him nearest Legolas is 2 hexes from Legolas, so it is claimed, `d` = 2, and the smash is due on 415 + 10 = 425. On 415 Legolas sets off and his hex becomes the claimed one; he arrives on 425, and the smash lands. The Olog-hai is ready on 428. Had Legolas been Pippin with a shrug left, Pippin would have shrugged the pull off on 415, the claim would have lapsed, and the smash would still have landed on him where he stood, on 425.

**Poisons** (`poison(mult, s, type, wounded)`: Shelob's Sting of Shelob):
- **As it lands,** on tick `t` (at the release, for Shelob's strike), the poison's value is worked out and its `poison` and `wounded` statuses put on the unit (section 10.3), and its damage entries go into the queue, one every `p` = `ABILITIES.poisonTickSeconds` (1 s, so 30 ticks), `s / p` of them, due on `t + 30p`, `t + 60p`, …, `t + 30s`, after the landing's other entries in creation order. Each entry holds `p` times the poison's damage a second, worked out as the value is, its D multiple `mult × 30p / 30` dividing once (section 4), so at 1 s apart it is the value itself; the `poison` status keeps the damage a second.
- **Each entry** resolves in the queue on its tick (section 6.4, step 2) if the unit is alive, targetable or not, and deals its held share of the value as a poison's damage (section 9.1). It doesn't ask whether the caster is alive, stunned or interrupted since, nor where it stands: the poison is the unit's once it has landed, as a projectile in flight is its own. A unit that has died drops its entries, which emit nothing.
- **The last entry** is due on `t + 30s`, the tick the `poison` status expires, at the start of the tick (section 12.1), so it lands just after the status has gone; a Wounded that expires with it no longer cuts a heal later in that tick's queue.
- **Not the cast's:** the entries are made at the landing, after the wind-up, so no interrupt can drop them (Interrupts above), and they aren't part of the caster's part: Shelob is ready 3 ticks after her release, as for any strike.
- **Several poisons** on one unit each run their own entries; on a tick two are due, they resolve in creation order.
- None of this draws from the generator.

**Example:** Shelob casts Sting of Shelob on tick 300; her wind-up is 15 ticks, so on 315 the stun and the poison land on her target, Elrond: a `status` of `stun` until 360, a `status` of `poison` with value 160 (0.4 D at 5-cost, 1★, 100 Ability Power) until 435, and a `status` of `wounded` with value 50 until 435. His poison's damage comes on 345, 375, 405 and 435, 160 true damage each before amps and overtime, `poison` set. If Aragorn heals him for 240 on 380, Elrond heals 120. If Shelob dies on 350, the damage on 375, 405 and 435 still comes. She is ready on 318.

**Delayed steps** (`delay(s, steps)`) are due `Math.round(s × 30)` ticks after the release, so Frodo strikes as his untargetability ends. They select when they run, not at the cast, and land at once, with no wind-up or delivery of their own. They don't run if the caster has died by then.

**Athelas** heals at the release, after the effects that land then, and not if the caster died during the wind-up or its cast was interrupted (section 12.4).

**Growing power** acts at the release, after Athelas, and not if the caster died during the wind-up or its cast was interrupted (section 12.3).

**Feeding the carry** acts at the release, after growing power, on the same terms (section 12.3). A Sage that is also Istari (none is: Saruman is Isengard) would give both, growing power first.

**Busy and mana:** the caster is busy from the cast until it is ready, or until it is interrupted. It gains no mana from any source on ticks `t` to `ready − 1`, or for an interrupted cast to the tick it is interrupted. The attack cooldown is unchanged.

**Example:** Théoden casts on tick 100, with an enemy on the second hex of his line and the third hex free. He locks the 3 line hexes and claims the third. His wind-up is 11 ticks, so on tick 111 he sets off and his hex becomes the third; the charge reaches the first hex on tick 116, the second on 121 (striking the enemy there, if it is still on it, and knocking it back 1 hex if the hex beyond it, away from his starting hex, is free; on a straight line that is the third, which Théoden has stood on since 111, so the enemy stays), and the third on 126, when he arrives. He is ready on tick 129.

---

## 11. Movement

- A unit out of range of its target moves one hex at a time. Each move takes 15 ticks, and the unit is busy for that time: a move started on tick `t` arrives on tick `t + 15`, when the unit acts again.
- **Pathfinding:**
  - Breadth-first search over free hexes from the unit's hex.
  - Neighbours are visited in perspective direction order.
  - The goal is the first hex found, at the smallest depth, that is within Range of the target.
  - The unit moves to the first hex on that path.
- **Claiming:** when a move starts, the unit's position becomes the destination immediately. The old hex is freed and the new hex is occupied, so two units can never move onto the same hex. The renderer animates over the 15 ticks. A hex claimed by a dash or charge (section 10.4), including one still winding up, or by a swap or throw still to set off, isn't free either, so pathfinding goes round it.
- **Displaced:** a knockback, swap or throw moves a unit at dash speed, or with a lob, taking its new hex as it sets off; a move under way is cut short, and the unit moves on from the hex it had claimed (section 10.6, Displacement).
- **Re-planning:** the path is recomputed at every move, because targets move.
- **No path:** see section 8.

---

## 12. Statuses, traits, items, Gifts and rings

### 12.1 Statuses

| Status | Rule |
|---|---|
| Stun | No moving, attacking or casting. A new stun extends the current one only if it lasts longer. A Hobbit with shrugs left shrugs it off instead (section 12.3, Stout hearts). A stun that takes hold during a wind-up interrupts the cast: nothing of it happens and its mana goes back to max (section 10.6, Interrupts). A move already in progress completes, and so does an ability that has gone off at its release: a dash or charge, later hits, delayed steps, and projectiles and lobs in flight, with all that lands from them (section 10.6). A melee blow already swung still lands (section 9). |
| Stun immunity | New stuns are ignored, so they interrupt no wind-up either; a stun already in place runs its course. It comes before a Hobbit's stout heart, so a stun it blocks spends no shrug. A new one extends the current one only if it lasts longer. |
| Silence | The unit can't start a cast (section 10.1): at full mana it makes sure of its target, attacks and moves instead, its mana held at max, and it casts at its first act once the silence has ended. It stops nothing already started: a cast in its wind-up still goes off at its release, with all that comes after it. A new silence extends the current one only if it lasts longer. Stun immunity doesn't block it. A Hobbit with shrugs left shrugs it off instead (section 12.3, Stout hearts). It has no effect on a unit with no ability, but takes hold all the same. |
| Taunt | The unit's target is its **taunter**, the taunt's source, while the taunt holds (section 8). A new taunt replaces the current one, whatever their lengths or taunters, with its own `status` event. The taunt ends at its `expiresTick` (section 6.4, step 1), or early, with no event, the moment its taunter dies or becomes untargetable to the taunted unit, as targets are dropped (Untargetable below). However it ends, the unit's target is cleared then, and it chooses afresh by the usual rules at its next act (section 8, Keeping a target). A taunt whose taunter is already untargetable to the unit doesn't take hold, emits nothing and spends no shrug. Stun immunity doesn't block it. A Hobbit with shrugs left shrugs it off instead (section 12.3, Stout hearts). `combat.state` gives each unit's taunter, as `taunter`, while a taunt holds, and null otherwise. |
| Slow | Only the strongest active slow applies. |
| Armor / Magic Resist reduction | Only the strongest active reduction per stat applies. |
| Buff | Buffs add together; each has its own duration, or, with `expiresTick` null, lasts the rest of the fight. |
| Despair | The unit's damage amps are cut by the status's percent (section 9.1), for all the damage it deals. Only the strongest active Despair applies, as for slows; a weaker one still takes hold with its own expiry and acts once the stronger ends. Overtime doesn't shorten it, and nothing blocks or shrugs it: it isn't a control effect. It emits a `status` event with `status` `despair` and its percent as `value`. |
| Poison | The unit takes the poison's held value (`value`) once a second until it expires, through the queue (section 10.6, Poisons), and is Wounded while it lasts. Each poison is its own, with its own value, source and `expiresTick`, so several add up. It ends at its `expiresTick` with no event, and with the unit's death, which drops its entries. Overtime doesn't shorten it, and nothing blocks or shrugs it: it isn't a control effect. Untargetability doesn't stop it. It emits a `status` event with `status` `poison`, its value and its source. `combat.state` lists it among the unit's statuses: `statuses.poisons()` gives each, oldest first, with its `source`, `value` and `expiresTick`. |
| Wounded | Every heal the unit receives is cut by the status's percent, after overtime's cut (section 9.2). A unit has at most one: a new one takes the larger percent and the later `expiresTick`, with its own `status` event of the result, its source the unit whose poison gave or renewed it. It ends at its `expiresTick` with no event. Overtime doesn't shorten it, and nothing blocks or shrugs it: it isn't a control effect. It doesn't touch shields. It emits a `status` event with `status` `wounded` and its percent as `value`. `statuses.wounded()` gives its `source`, its percent as `pct` and its `expiresTick`, or null without one. Only a poison gives it today, but the status is its own, so a later source can give it alone. |
| Shield | Separate instances, each with its own amount and expiry. Damage takes the earliest-expiring shield first, then the oldest (section 9.1). |
| Grace | The unit holds a heal (`value`), worked out as the `grace` effect landed. The next damage that would bring it to 0 Health or below takes it to 1 instead, and the Grace ends and heals it (section 9.1, Grace). Only damage spends it: an execute kills the unit past it, leaving it unspent (section 10.3). A new Grace replaces the one in place, with its own heal and `expiresTick`, and its own `status` event, whatever their sizes. It ends at its `expiresTick` unspent with no event. Overtime doesn't shorten it, and nothing blocks or shrugs it: it isn't a control effect. On the One Ring's bearer at Grip it takes hold and saves, but its heal does nothing unless the bearer is its source (section 12.6). `combat.state` lists it among the unit's statuses: `statuses.grace()` gives its source, its heal and its `expiresTick`, or null without one. |
| Untargetable | Can't be chosen as a target. Enemies currently targeting it drop it at once and choose again when they next act, and the taunts it put on them end. While it lasts, projectiles and melee blows at it are wasted, and enemy abilities that locked it miss it (sections 9 and 10.6). The One Ring's bearer is the exception: to the Eye's Nazgûl (section 12.6) and the Nazgûl hunting it (section 12.3) it stays targetable. A new one extends the current one only if it lasts longer. |

- **Timing:** a status applied on tick `t` for `s` seconds has `expiresTick = t + Math.round(s × 30)` and is removed at the start of that tick (section 6.4, step 1). A unit stunned for 1 s on tick 10 acts again on tick 40. A status or shield from an ability is applied when the ability lands on the unit, not at the cast (section 10.6).
- **Stats** are recomputed whenever a buff, slow, or Armor or Magic Resist reduction starts or ends (section 7.4). An attack's cooldown uses the Attack Speed at the moment it fires.
- **Shields** are cut in overtime (section 6.1), then rounded to a whole number when applied (section 4). A shield that rounds to 0 isn't added.
- **Overtime** shortens stuns and slows applied in it (section 6.1), not silences, taunts, Despair, poisons or Wounded. A poison's damage rises with overtime as any damage does (section 9.1).
- **Control effects:** stuns, silences, taunts and an enemy's displacements, knockbacks, throws and pulls (section 10.6, Displacement), are the control effects a Hobbit's stout heart shrugs off (section 12.3). A displacement isn't a status: it has no duration, and shows as a `displace` event.

### 12.2 Trait counting

- At tick 0, count **distinct unit ids** per trait among non-summon units. Each unit counts once per trait however many copies are on the board.
- Each crest Gift adds one to its trait's count, if the count is at least 1 (section 12.5).
- A unit id also counts towards Nazgûl if a copy of it on the board wears a Ring of the Nine (section 12.7).
- The highest breakpoint reached is active.
- Trait values do not scale with Ability Power.
- `teamTraitCounts(units, gifts)` gives these counts for a team's units (anything with a `unitId` and `items`, so placements or a player's owned units) and Gifts, and `traitLevelsOf(counts)` the active trait level of each trait. A fight takes its teams' traits from them (`teamSetup` in `combat/fighters.ts`), and the client's trait tracker shows them (`game-spec.md` section 12), so the two always agree. Both are exported from the package.

### 12.3 Trait behaviour

Numbers are from `design.md` section 4. Where a trait lists several values, they apply at each breakpoint in turn.

<!-- data:trait-behaviour -->

| Trait | When | Behaviour |
|---|---|---|
| Hobbit | Tick 0; control effects | Hobbits gain flat max Health and start at full Health, and get the trait level's shrugs (Stout hearts below). |
| Elf | Static | Elves gain Attack Speed %; at 4, also +20% Dodge. |
| Dwarf | Static | Dwarves gain flat Armor. The forge of Erebor acts outside the fight (`game-spec.md` sections 9.4 and 9.9); the sim does nothing for it. |
| Gondor | Tick 0 | All allies placed in their team's row 3, Gondor or not, gain flat Armor and Magic Resist for the whole fight. Summons don't. |
| Rohan | On death | The tide of battle (below). |
| Istari | At a release | Growing power (below). |
| Isengard | Static; damage | The breeding pits (below): Isengard units gain flat max Health and a damage amp for each of the team's stacks. |
| Mordor | Tick 0 | Spawn 1 / 2 / 4 grunts. Spread them round-robin across Mordor units in action-slot order, each on a free hex next to that unit on its own half. Otherwise use the nearest free hex on its own half. |
| Nazgûl | Tick 0; targeting; damage | Hunters of the Ring (below). |
| Ent | Every 30 ticks | Treebeard heals 2% of max Health, in action order. He is Large. |
| Dark Lord | Damage | Allies with Mordor or Nazgûl origin, including grunts, and Ring of the Nine bearers, get a +15% damage amp. Sauron is Large. |
| Guardian | Tick 0 | Guardians gain a shield that lasts 8 seconds. |
| Archer | On attack | Each basic attack an Archer fires gives it an Attack Speed % stack for the rest of the fight, up to 15 stacks. Each stack emits a `status` event with `expiresTick` null. |
| Rider | From tick 60 | The flank charge (below). |
| Burglar | Tick 0 | Each Burglar picks its target (section 8, so the prey for a Nazgûl hunting one, otherwise the farthest enemy) and leaps next to it (section 10.4), with no wind-up: it claims its destination and sets off at tick 0, its hex becoming the destination at once, and arrives `5 × distance` ticks later. It is busy until it arrives plus 3 ticks (`MOVEMENT.dashRecoverySeconds`, 0.1 s), even if it couldn't move. Burglars gain Crit Damage. |
| Captain | Damage | A unit, summons included, that deals damage while standing in the file (section 5, File) of a living allied Captain (not itself) gets the damage amp. It is checked when the damage is dealt, from both units' hexes at that moment, so a file moves with its Captain. Several Captains don't stack. |
| Sorcerer | Static | Sorcerers gain flat Ability Power. |
| Sage | At a release | Feeding the carry (below). |

<!-- /data:trait-behaviour -->

The numbers, such as the flank charge's 2 seconds and 3 hexes and the shrugs at each breakpoint, are in `data/traits.ts`.

**Stout hearts** (Hobbit)

- **Shrugs:** at tick 0, step 1, each Hobbit on a team whose Hobbit trait is active gets the trait level's shrugs: 1, 2 or 3. Each Hobbit has its own. A Hobbit is a unit with the Hobbit origin, whatever ring it wears. `combat.state` gives each unit's shrugs left as its `shrugs` field (0 for any other unit).
- **Control effects:** a stun, a silence, a taunt, a knockback, a throw or a pull (section 12.1). A swap is an ally's, and never shrugged. Despair and a mana drain aren't control effects.
- **When a control effect would take hold** on a Hobbit (sections 10.6 and 12.1), in this order:
  1. If an immunity stops it, it is ignored, as for any unit, and spends no shrug: stun immunity (Miruvor, Bred for war) for a stun. No Hobbit is Large, the immunity to displacement. A knockback that would move it 0 hexes, a pull of a Hobbit already next to the caster or with no destination (section 10.4, Pull), or a taunt whose taunter is untargetable to it, isn't one, so it spends nothing either.
  2. Otherwise, if it has a shrug left, one is spent and the effect doesn't take hold: no stun, silence or taunt and no `status` event, no move and no `displace` event, and no interrupt of a wind-up (section 10.6). A `shrug` event is emitted in their place (section 14), naming what it shrugged off. The rest of the ability step, its damage and other effects, lands as usual; a thrown Hobbit that shrugs stays where it is, and the lob still lands on its area (section 10.6, Throws); a pulled one stays where it is, and the smash still lands on it (section 10.6, Pulls).
  3. With no shrug left, the effect takes hold as usual.
- **Every control effect counts:** from an ability or a monster's ability, Elven Rope and the Horn of Helm Hammerhand alike, all of them from the enemy team. Only an effect whose source is on the other team is shrugged: no rule puts a control effect on an ally, but one applied from the Hobbit's own team, as tests do, takes hold. A Hobbit with a shrug left is never stunned, silenced or taunted, so a shrug is never spent on one that would only fail to outlast one in place. An effect shortened by overtime is shrugged like any other.
- **Several in one step:** each control effect is shrugged on its own, one shrug each, in the order the step applies them (section 10.3).

**The tide of battle** (Rohan)

- **On death:** when a non-summon unit dies, on either team, monsters included, every living Rohan unit on each team whose Rohan trait is active gains the trait level's Attack Speed % as a buff for the rest of the fight (stacks, no cap). Summons dying, Orc grunts and the Eye's Nazgûl, give nothing.
- It comes right after the `death` event (section 9.1, Death): team A's Rohan units first, each team in action-slot order, each buff with a `status` event with `expiresTick` null, `trait` `rohan` and `source` the unit that died (section 14).
- **The death that ends the fight** gives its stacks like any other, with their `status` events, before the fight ends (section 13).

**Growing power** (Istari)

- **At a release:** when an Istari's cast goes off at its release, while its team's Istari trait is active, every living Istari on its team, the caster included, gains the trait's Ability Power as a buff on the `abilityPower` stat for the rest of the fight (stacks, no cap), in action-slot order, each with a `status` event with `expiresTick` null, `trait` `istari` and `source` the caster.
- **Only casts that go off** count (section 10.6, Counting casts): an interrupted cast, or one whose caster dies in its wind-up, gives nothing. It goes into the queue at the cast, after Athelas, due on the release tick, and is dropped with the rest of an interrupted cast.
- **Timing:** it comes after the effects that land at the release and after Athelas, so the cast's own strikes don't have it. Its projectiles and lobs, whose values are worked out when they land (section 10.6), do.
- An Istari is a unit with the Istari origin. No ring makes a unit one.

**The breeding pits** (Isengard)

- **Stacks** come in the fight's input, `CombatInput.pits` (section 14): a whole number of at least 0 for each team, 0 if it is left out, as the game layer has raised them before the fight (`game-spec.md` section 9.4). The sim never changes them, and for a ghost the game layer passes its owner's.
- **While the team's Isengard trait is active** (section 12.2), each Isengard unit, a unit with the Isengard origin, gets, for each of its team's stacks:
  - +15 max Health, a flat bonus added as it is made at tick 0, step 1, with its other static bonuses (section 7.4), so it starts at full Health with it;
  - +1% damage amp on all damage it deals, of any kind (section 9.1).
  With the trait inactive, the stacks do nothing. Summons have no origin of Isengard, so none gets them.
- The numbers are `PITS` in `data/traits.ts` (`healthPerStack`, `ampPctPerStack`), and the stacks each fight raises are the trait level's (`pitsStacks`). Nothing is drawn from the generator.

**Feeding the carry** (Sage)

- **At a release:** when a Sage's cast goes off at its release, while its team's Sage trait is active, the **fed unit** gains the trait level's mana (`mana` in `data/traits.ts`: 10 / 20 / 35). It goes into the queue at the cast, after Athelas and growing power, due on the release tick, and is dropped with the rest of an interrupted cast; a caster that dies in its wind-up gives nothing (section 10.6, Counting casts).
- **The fed unit,** chosen as the entry resolves, among the caster's team's living non-summon units that aren't Sages: the one holding the most items (the ids in its `items`, as for the prey), ties to the higher cost, then the higher star level, then the higher max Health as the unit started the fight, then the lower action slot, the prey's comparison (section 12.3, Hunters of the Ring), on the caster's own team. It can be anywhere on the board. With no such unit, nothing happens and nothing is emitted. A Sage is a unit with the Sage class.
- **The mana** is gained as any mana is: none while the fed unit is casting (section 10.6, Busy and mana), and none above its max mana (section 10.1). A `feed` event is emitted all the same, with `amount` the mana it actually gained, 0 included (section 14), so the viewer can show the thread.
- `fedUnitOf(units, gifts, pits = 0)`, exported from the package, gives the unit a team's Sages would feed from a placement or a player's owned units on the board, before any fight, for the trait's tooltip (`game-spec.md` section 12): the same comparison over the non-Sage units, with their max Health as a fight would start them with those Gifts and stacks, as `teamSetup` works it out. It returns none with the trait inactive or no such unit. The fight itself chooses at each release among the living, so the unit can change as units die.

**Hunters of the Ring** (Nazgûl)

While a team's Nazgûl trait is active, its Nazgûl hunt a **prey** on the other team. A Nazgûl is any unit that counts as one (section 12.7): the Nazgûl-origin units, a Ring of the Nine's bearer and the Eye's Nazgûl.

- **Choosing the prey,** among the other team's living non-summon units:
  1. the One Ring's bearer, if it is among them;
  2. else the one holding the most items: the ids in its `items`, so components, combined items and Rings of Power (the One Ring takes no item slot and doesn't count);
  3. ties to the higher cost, then the higher star level, then the higher max Health as the unit started the fight (section 7.4, with its trait, item and Gift bonuses and any Burden), then the lower action slot.
  - Monsters hold no items, and their cost only scales their abilities (section 7.6), so among monsters the prey is the one with the most max Health, then the lower action slot.
  - Summons are never prey.
- **When:** at tick 0, step 6, for each team with the trait active, team A's first. Again when the prey dies: right after its `death` event and the other on-death hooks (section 9.1), among the units then living, if the fight isn't over. With no non-summon enemy left there is no prey. Each new prey emits a `prey` event (section 14); the prey doesn't change for anything else, such as becoming untargetable.
- **Going for it:** a Nazgûl choosing a target chooses the prey if it is targetable to it, ahead of the Burglar rule (section 8), and goes for another enemy only if it can't reach the prey (section 8, Letting go of a target). A Nazgûl Rider's flank charge goes to the prey if it qualifies (The flank charge below). The Witch-king's Morgul mace still dashes to the `highestHealthEnemy` and makes it his target (section 8, Abilities and the flank charge).
- **The damage amp:** all damage a Nazgûl deals to its team's prey, of any kind (`attack`, `ability`, `trait` or `item`), gets the trait level's amp (section 9.1), or the larger amp while the prey bears the One Ring.
- **Seeing through:** the One Ring's bearer is targetable to the Nazgûl of a team whose trait is active, as it is to the Eye's Nazgûl (section 12.6): they can choose it while it is invisible, their blows and projectiles at it aren't wasted, and their abilities' selectors and landings reach it (sections 9 and 10.6). As for the Eye's Nazgûl, this holds while the bearer is untargetable for any reason.
- **The Eye's Nazgûl** is a Nazgûl, so it has the amp too. Its own rule comes first in targeting (section 12.6), and while the bearer lives, the bearer is the prey anyway.

**The flank charge** (Rider)

While its team's Rider trait is active, each Rider charges once a fight, at its first act from tick 60 (2 seconds) on at which it isn't stunned or busy (section 6.4, step 4). A bearer in Betrayal charges at its first such act after its 3 seconds of Betrayal (section 12.6). The charge is the whole act: the Rider doesn't cast, attack or move in it, even at full mana, and casts at its first act once it is ready.

1. **Whom:** the farthest enemy within 3 hexes of the Rider that is targetable to it and has a free hex next to it (`farthestEnemyWithin(3)` with that condition, and `farthestEnemy`'s tie-break: the section 5 tie-break in the Rider's perspective). The Rider's own hex counts as free, so an enemy next to it qualifies. A Nazgûl Rider on a team whose Nazgûl trait is active takes its team's prey instead, if the prey meets the same conditions. A taunted Rider takes its taunter, ahead of the prey, if the taunter meets them; if it doesn't, step 2 charges the taunter, its target (section 8).
2. **Otherwise** it charges its current target, first choosing one (section 8, Choosing a target) if it has none. If it can't choose one, it doesn't charge in this act and tries again at its next.
3. **The charge:** the enemy becomes the Rider's target. The Rider dashes next to it (section 10.4, `dashAdjacentTo`): it claims the destination and sets off at once, its hex becoming the destination, with a `dash` event of kind `flank` and `departTick` this tick, and arrives `5 × distance` ticks later. It is busy until it arrives plus 3 ticks (`MOVEMENT.dashRecoverySeconds`, 0.1 s), even if it couldn't move.
4. **The damage:** if the destination is next to the enemy, which it always is for an enemy chosen in step 1, the trait's bonus physical damage lands when the Rider arrives, through the queue (section 6.4, step 2), on that enemy if it is still alive and targetable to the Rider, wherever it now stands, and if the Rider is still alive, since one that dies on the way never arrives. A Rider already next to the enemy doesn't move, emits no `dash`, and deals the damage at once, in its act; it is still busy for the 3 ticks of step 3, so a charge at tick 60 lets it attack at tick 63 at the earliest. This trait damage can't crit or be dodged.
5. **Not an ability:** it has no wind-up, gives no mana and leaves the attack cooldown as it is. A stun doesn't stop it once it has set off, nor its damage, and nothing interrupts it.

### 12.4 Items

Numbers are from `design.md` section 6, in `data/items.ts`.

- **Holding items:** a placed unit's `items` lists up to 3 item ids, components, combined items or Rings of Power (section 12.7). Monsters carry none, and summons have none. The sim doesn't combine anything: two components on a unit are just two components.
- **Stats:** each item adds its stats to the unit's bonuses for the whole fight, like static trait bonuses (section 7.4). A combined item's stats are both its components' stats plus any of its own.
- **Copies:** every copy of an item on a unit works on its own. Two Black Arrows are a 60% amp, two Gronds give two stacks per attack, two Herugrims trigger twice.
- **Values** don't scale with Ability Power or star level.
- **Item damage** (Oakenshield, Dragon-helm) runs the damage pipeline (section 9.1) with kind `item`. It can't crit or be dodged.
- **Fight-long buffs** from items (Andúril, Orcrist, Herugrim, Grond, King's Banner) are buffs that last the rest of the fight. Each emits a `status` event with `expiresTick` null.

<!-- data:item-behaviour -->

| Item | When | Behaviour |
|---|---|---|
| Andúril | On a kill | When the holder kills a unit, by dealing the damage that kills it or by executing it (section 10.3), it gains +15% Attack Damage for the rest of the fight. |
| Black Arrow | Damage | A 30% damage amp when the target's max Health is higher than the holder's. |
| Orcrist | After damage | The first time the holder is alive with Health below 50% of its max Health after taking damage, it becomes untargetable for 1s and gains +40% Attack Speed for the rest of the fight. |
| Sting | Static; casting | Its stats include +25% Crit Chance. Each hit of the holder's ability damage rolls a crit, as if it had `canCrit`, when it lands (section 10.6). |
| Herugrim | After damage | The first time the holder is alive with Health below 50% of its max Health after taking damage, it gains a shield of 30% of its max Health for 5s and +30% Attack Damage for the rest of the fight. |
| Glamdring | After damage | After each damage the holder deals, it heals 20% of it, including any part shields absorbed. |
| Bow of the Galadhrim | On attack | Each basic attack the holder fires also fires one at the nearest other targetable enemy within its Range, with the section 5 tie-break; with two bows, at the two nearest. The extra attacks fire after the main one, while the holder is alive. Each emits its own `attack` event and lands like a basic attack (melee as a blow 7 ticks later, ranged as a projectile, section 9) for 50% damage, with its own dodge and crit rolls. A melee holder's blows land in the order they fired, so if an Oakenshield's damage back kills it on its first blow, the rest are wasted. It gives the holder no mana and no Archer, Grond or Palantír stacks. |
| Grond | On attack | Each basic attack the holder fires gives it +5% Attack Speed for the rest of the fight, up to 20 stacks. |
| Miruvor | Tick 0 | The holder gains stun immunity for 15s. |
| King's Banner | Tick 0 | The holder and its adjacent allies gain +20% Attack Speed for the rest of the fight. |
| Palantír | On attack | Each basic attack the holder fires gives it 5 more mana. |
| Oakenshield | On hit | After a basic attack hits the holder and deals damage, the attacker takes 30% of that damage as magic item damage, if it is alive. |
| Mithril Shirt | Damage | A 15% damage reduction on the holder. Crits against the holder deal normal damage (sections 9 and 10.3). |
| Dragon-helm | Every 30 ticks | Each adjacent targetable enemy takes magic item damage of 2% of the holder's max Health, in action-slot order. |
| Star of Elendil | Tick 0 | The holder and its adjacent allies gain a 300 shield that lasts 8 seconds. |
| Elven Cloak | Every 30 ticks | The holder heals 2% of its max Health. |
| Elven Rope | Tick 0 | The farthest targetable enemy from the holder, with the section 5 tie-break, is stunned for 3s. |
| Phial of Galadriel | Continuous | Enemies within 2 hexes of any living holder have their Magic Resist reduced by 30%. It is a Magic Resist reduction, so only the strongest one counts (section 12.1). It is updated at the start of each tick (section 6.4, step 1) and at the end of tick 0, emits no events, and shows in the unit's stats. |
| Ent-draught | Static | Its stats include +300 Health. |
| Athelas | After a cast | At the release of the holder's ability, the end of its wind-up, after the effects that land then, the ally with the lowest Health % at that tick, the holder included, heals 200. It doesn't wait for projectiles, lobs, dashes or charges, and doesn't heal if the holder died during the wind-up or its cast was interrupted (section 10.6). The tie-break is `lowestHealthPctAllies`'s (section 10.3). |
| Wizard's Staff | Static | Its stats include +40 Ability Power. |

<!-- /data:item-behaviour -->

- **Order:** where several items act at once, they act in the order the unit holds them. Every second, a unit does its Ent healing, then its items, then its team's Hands of the King, before the next unit.
- **Low Health:** Orcrist and Herugrim check after every damage the holder takes, not after a heal or a shield expiring.

### 12.5 Gifts of Lothlórien

Gifts are in `data/gifts.ts`, from `design.md` section 9. `CombatInput.gifts` lists each team's Gifts. The sim acts on the ones below and ignores the rest, which act outside the fight (`game-spec.md` section 9.10).

- **The team's units** are its non-summon units, placed at the start. The front row is the team's row 3 and the back row its row 0, where the units are placed.
- A team has each Gift at most once in a game, but the sim stacks copies like items.
- Values don't scale with Ability Power or star level. Stats are added to the units' static bonuses, like items.

<!-- data:gift-behaviour -->

| Gift | When | Behaviour |
|---|---|---|
| Beorn's Honey, Swift as the Wind, Lore of the Wise, March of the Ents | Static | Stats for every one of the team's units. |
| Shield Wall | Static | Armor and Magic Resist for the team's units in the front row. |
| High Ground | Static | Attack Damage for the team's units in the back row. |
| Gandalf's Fireworks, Wisdom of the Istari | Tick 0 | The team's units start with more mana, capped at their max mana. Wisdom also gives Ability Power. |
| Light of Valinor | Tick 0 | Each of the team's units gains a 200 shield that lasts 8 seconds (section 6.2, step 4). |
| Horn of Helm Hammerhand | Tick 0 | Every living enemy unit, summons included, is stunned for 1.5 seconds (section 6.2, step 9). Stun immunity blocks it. |
| Hands of the King | Every 30 ticks | Each of the team's units heals 1% of its max Health. |
| The Last Alliance | Damage | A damage amp of 8% for every unit of the team, summons included. |
| The Fellowship | Damage | A damage amp of 4% for each distinct origin among the team's units at tick 0, for every unit of the team, summons included. Monsters have no origin. |
| Crests | Trait counting | One more unit towards the crest's trait, if the team counts at least one (section 12.2). |

<!-- /data:gift-behaviour -->

**Gift events.** So the client can say which Gift did what (`viewer-spec.md` section 5, Effects), the sim names the Gifts that act at tick 0 and the heals and shields that Gifts give. These are events only: they take nothing from the generator and change no fight.

- A `gift` event (section 14) for each Gift that acts at tick 0, listing the units it acts on, by id in action-slot order (section 6.3):
  - **stats and mana** (Beorn's Honey, Swift as the Wind, Shield Wall, High Ground, Lore of the Wise, March of the Ents, Gandalf's Fireworks, Wisdom of the Istari): the team's units that got them, after the `spawn` events (section 6.2, step 1), team A's first, each team's in the order of its Gifts. A Gift that reached no unit, such as Shield Wall with nobody in the front row, emits none.
  - **Light of Valinor:** the team's units, before the shields of section 6.2, step 4, team A's first.
  - **Horn of Helm Hammerhand:** every living enemy unit, summons included, just before its stuns (section 6.2, step 9), stun-immune ones too; only those it stuns get a `status` event.
- Gifts that act through the fight (Hands of the King, The Last Alliance, The Fellowship) and crests emit no `gift` event.
- Every `heal` and `shield` event has a `gift` field: `hands-of-the-king` on Hands of the King's heals, `light-of-valinor` on Light of Valinor's shields, and null on all others.

### 12.6 The One Ring

Numbers are from `design.md` section 9, in `data/ring.ts`. A placed unit with `ring` set is the Ring's bearer, and `ring` is the Ring's Corruption, from 0 to 9. At most one unit in a fight bears it.

- **Drawback level:** the Corruption the drawbacks use. It is the Corruption, or 2 lower if Sam is placed next to the bearer on its team.
- **Damage:** the bearer gets a damage amp of 10% per point of Corruption (section 9.1). Sam doesn't change it.
- **Invisibility:** at tick 0 (section 6.2, step 4) the bearer becomes untargetable for 3 seconds, apart from to the Eye's Nazgûl (below) and the Nazgûl hunting it (section 12.3), who see through it. Against a team with the Nazgûl trait active, the bearer is that team's prey.
- **Burden**, from drawback level 4: the bearer's max Health is lowered by 5% per point above 3, when it is created, after every other bonus: a flat bonus of `−round(max Health × pct / 100)`. It starts at full Health.
- **Grip**, from drawback level 7: heals and shields from any source other than the bearer itself do nothing to it, and emit no event. Grace is neither, so another unit's Grace takes hold on the bearer and saves it at 1 Health, and only the heal that follows does nothing (`design.md` section 12, item 6). A Wounded bearer at Grip has its own heals cut as any Wounded unit's are (section 9.2); heals from other units do nothing, as above.
- **Betrayal**, at drawback level 9: for the first 3 seconds (ticks 1 to 90), the bearer neither casts nor moves, nor chooses an enemy target. When its cooldown is up and an ally (not itself) is within its Range, it attacks the nearest ally, by the section 5 tie-break, as a basic attack (section 9). Otherwise it waits.
- **The Eye's Nazgûl:** when one team has a bearer and the other team placed at least one unit that isn't a monster, the other team gets the summon `eye-nazgul` at tick 0, step 5, after its grunts.
  - It is placed like a summon of the bearer (section 10.3), but on its own team's half: the first free hex next to the bearer on that half, in its team's neighbour order, otherwise the free hex on its half nearest the bearer. It doesn't appear if its half is full.
  - Nazgûl origin, no classes and no ability. It counts as a living unit, like a grunt, but not for traits or player damage. Being a Nazgûl, it gets the Dark Lord amp and, on a team whose Nazgûl trait is active, the hunt's amp on the prey (section 12.3).
  - Health 500 + 100 per point of Corruption, Attack Damage 40 + 10 per point, Attack Speed 0.8, Range 1, Armor and Magic Resist 30.
  - While the bearer is alive, the bearer is its target, even while untargetable. Its attacks on the bearer land as usual: its blows aren't wasted for the bearer's invisibility (section 9). Once the bearer dies, it targets like any unit.

### 12.7 Rings of Power

Rings of Power are items in `data/items.ts`, from `design.md` section 9. A placed unit wears one by listing it in its `items`, where it counts towards the 3 items. A unit wears at most one Ring of Power. The rings have no stats; the sim acts on the Three and the Nine, and the Seven act outside the fight (`game-spec.md` section 9.12).

- **Kin:** on a bearer whose origin is Elf or Istari, the Three's Attack Speed, shield and heal are 150% of those listed.
- Values don't scale with Ability Power or star level.

<!-- data:ring-behaviour -->

| Ring | When | Behaviour |
|---|---|---|
| Narya | Continuous | Allies within 2 hexes of a living bearer, the bearer and summons included, gain +20% Attack Speed. With two Naryas on a team, only the strongest counts. It is updated with the Phial of Galadriel (section 12.4), emits no events, and shows in the unit's stats. |
| Nenya | Tick 0; every 6 seconds | At tick 0 (section 6.2, step 4) and on ticks 180, 360, 540, …, the bearer and its allies within 2 hexes, in action-slot order, gain a 120 shield that lasts 6 seconds. |
| Vilya | Every 2 seconds | On ticks 60, 120, 180, …, the ally with the lowest Health %, the bearer included, heals 80. The tie-break is `lowestHealthPctAllies`'s (section 10.3). |
| Ring of the Nine | Trait counting; continuous; damage | The bearer is a Nazgûl as well as its own origin, for everything that asks whether a unit is a Nazgûl: trait counting (section 12.2), Hunters of the Ring (it hunts the prey, section 12.3), the Dark Lord amp, Éowyn's and Merry's bonuses against Nazgûl and The Fellowship's origin count. While `CombatInput.oneRingCorruption` is set, the bearer gets a damage amp of 5% per point of it (section 9.1). |

<!-- /data:ring-behaviour -->

- **Order:** Nenya and Vilya act among the unit's items, in the order it holds them (section 12.4).
- **Grip:** Nenya's shields and Vilya's heals don't reach the One Ring's bearer at Grip unless it wears the ring itself (section 12.6).

---

## 13. End of combat and result

- After every death, if a team has no living units (summons count), the fight ends immediately and the other team wins. Nothing else is processed. The `end` event is the last in the log: what the same unit would still have done in that step, such as the Elven Cloak's healing after its Dragon-helm killed the last enemy (section 6.4, step 3), doesn't happen.
- The same check runs once at the end of tick 0, so a team with no units loses at once. If neither team has units, the outcome is a draw.
- If tick 1349 finishes with both teams alive, the outcome is a draw. Both players take damage outside the sim.
- **The result contains:**
  - the outcome: `A`, `B` or `draw`
  - for each team, the surviving **non-summon** units (monsters included) with unit id and star level, in action-slot order (the round system uses this for player damage)
  - the final tick
  - the event log

---

## 14. API

```ts
type Team = 'A' | 'B';

interface PlacedUnit {
  unitId: string;     // a unit or a monster (section 7.6)
  star: 1 | 2 | 3;    // always 1 for monsters
  col: number;        // 0–6, own perspective
  row: number;        // 0 = back, 3 = front, own perspective
  items: ItemId[];    // up to 3 components, combined items or Rings of Power (sections 12.4 and 12.7); none for a monster
  ring?: number;      // set on the One Ring's bearer: the Ring's Corruption, 0–9 (section 12.6)
}

interface CombatInput {
  seed: number;       // 32-bit integer
  stage: number;      // affects Orc grunt stats
  teams: { A: PlacedUnit[]; B: PlacedUnit[] };
  gifts?: { A: GiftId[]; B: GiftId[] };   // each team's Gifts of Lothlórien (section 12.5); none if left out
  oneRingCorruption?: number;              // the One Ring's Corruption, 0–9, while a player holds it; strengthens the Nine (section 12.7)
  pits?: { A: number; B: number };         // each team's breeding pits stacks, whole numbers ≥ 0; 0 if left out (section 12.3)
}

interface CombatResult {
  outcome: Team | 'draw';
  survivors: { A: { unitId: string; star: number }[]; B: { unitId: string; star: number }[] };
  finalTick: number;
  events: CombatEvent[];
}

interface Combat {
  readonly tick: number;           // the last tick processed; creating the combat processes tick 0
  readonly state: CombatState;     // units, positions, health, mana, statuses (silence among them), shrugs left as `shrugs`, the taunter of a taunted unit as `taunter` (read-only for the renderer)
  readonly events: CombatEvent[];  // every event so far, including tick 0's
  step(): CombatEvent[];           // process the next tick and return its events; throws once the fight is over
  isOver(): boolean;
  result(): CombatResult;          // throws until the fight is over
}

function createCombat(input: CombatInput): Combat;           // throws on invalid input
function simulateCombat(input: CombatInput): CombatResult;   // runs to the end

// Trait counts and levels as a fight works them out (section 12.2), for showing a board's traits.
function teamTraitCounts(units: { unitId: string; items: ItemId[] }[], gifts: GiftId[]): Partial<Record<TraitId, number>>;
function traitLevelsOf(counts: Partial<Record<TraitId, number>>): Partial<Record<TraitId, number>>;   // 0 at a trait's first breakpoint

// What a team's Gifts give as a fight works it out (section 12.5), for showing a board before a fight.
function giftStatModifiers(gifts: GiftId[], row: number): StatModifiers;   // the stats they give a unit placed in `row`, own perspective (3 front, 0 back)
function teamGiftAmpPct(gifts: GiftId[], units: { unitId: string; items: ItemId[] }[]): number;   // The Last Alliance and The Fellowship's damage amp for a board's units
// The part of a unit's damage amp that holds for every hit (section 9.1): Dark Lord on a Mordor or Nazgûl unit, the breeding pits on an Isengard one, Gifts, the One Ring's Corruption on its bearer and the Nine.
// damageAmpPct adds the Captain's file, the Nazgûl's hunt and Black Arrows to it in a fight; the client shows it on a unit's card.
function standingAmpPct(source: AmpSource, context: { traits: TraitLevels; giftAmpPct: number; oneRingCorruption: number; pits?: number }): number;   // `pits`: the team's stacks, 0 if left out
function ampSourceOf(origin: OriginId | null, items: ItemId[], ring: number | null): AmpSource;   // what a unit brings to it, as a fight counts it
// The unit the other team's Nazgûl would make their prey at tick 0 against this team (section 12.3), as an index
// into `units`, or null if it has none: worked out as a fight does, max Health and action slots included.
// `stage` (default 1) scales monsters' max Health as in a fight (section 7.6), and `pits` (default 0), the team's
// breeding pits stacks, an Isengard unit's (section 12.3). Exported from the package.
function preyOf(units: PlacedUnit[], gifts: GiftId[], stage?: number, pits?: number): number | null;
// The unit this team's Sages would feed (section 12.3, Feeding the carry), as an index into `units`,
// or null with the Sage trait inactive or no non-Sage unit. Exported from the package.
function fedUnitOf(units: PlacedUnit[], gifts: GiftId[], pits?: number): number | null;
```

`preyOf` takes the team's stacks, as `pits` after `stage`, as `fedUnitOf` does, since they raise an Isengard unit's max Health, which breaks the prey's ties. `standingAmpPct`'s context takes them too, so the amp it gives an Isengard unit includes the breeding pits' while the trait is active. Despair isn't in it: it comes and goes in a fight, and the client shows it as a status (`viewer-spec.md` section 4).

The client creates the same combat, plays tick 0's events from `events`, then calls `step()` once per tick, reading `state` for health and mana bars and using events for animations.

Invalid input throws: an unknown unit id, a star level other than 1–3 (other than 1 for a monster), an unknown item id, more than 3 items, more than one Ring of Power on a unit, items on a monster, an unknown Gift id, more than one Ring bearer, a Ring on a monster, a Corruption outside 0–9 (on a bearer or in `oneRingCorruption`), a placement outside the team's half, two units of one team on the same hex, a seed that isn't an integer, a stage below 1, or a `pits` count that isn't a whole number of at least 0.

### Events

Every event has a `tick`.

| Event | Fields |
|---|---|
| `spawn` | unit, unitId, team, hex, star, summon, owner (for a summon, the id of the unit it is credited to: the Orc a trait grunt was spread to, or the caster of a `summon` ability; null for placed units and the Eye's Nazgûl) |
| `move` | unit, from, to, arriveTick |
| `dash` | unit, from, to, departTick (when the unit's hex becomes `to` and it sets off), arriveTick, kind (`ability`, `slide`, `leap` or `flank`). Emitted when the destination is chosen and claimed (section 10.4): at the cast for an ability's dash or charge, right after the `cast` event, with `departTick` its release; at tick 0 for a Burglar leap, with `departTick` 0; in its act for a Rider's flank charge, with `departTick` that tick. A unit that stays put emits none. If the caster is displaced in its wind-up, it sets off from the hex it then stands on rather than `from`, still on `departTick` and arriving on `arriveTick` (section 10.6, Displacement). |
| `displace` | unit, source (the caster whose ability moved it), kind (`knockback`, `swap`, `throw` or `pull`), path (the hexes it passes, in board coordinates, from the hex it sets off from to the one it ends on: every hex for a knockback, the two ends for a swap, throw or pull), departTick (this tick: the unit's hex is the last of `path` from now), arriveTick. Emitted as it sets off (section 10.6, Displacement): a knockback's as the step lands, a swap's two at the release, the caster's first, a throw's and a pull's at the release. None for a unit that isn't moved: Large, shrugged, a knockback with no room, a pull of a unit already next to the caster, or a throw, swap or pull that didn't happen. |
| `attack` | unit, target, ranged, hitTick (a melee blow's, 7 ticks after the attack, or a ranged attack's projectile's arrival; section 9). A blow or projectile that is wasted emits nothing more; one that lands emits its `dodge` or `damage` on `hitTick`. |
| `dodge` | unit (defender), source |
| `damage` | source, target, amount (the final damage, including any absorbed part; at a save, what the unit actually took), absorbed, damageType, crit, kind (`attack`, `ability`, `trait` or `item`), savedBy (the unit whose Grace saved the target from this damage, so the target was left at 1 Health and its Grace is spent; null for every other damage), poison (true for a poison's damage, one second's of it through the queue, section 9.1; false for every other damage). The Grace's `heal` event, with that unit as its `source`, comes right after a save, unless Grip stops the heal (section 12.6). As `death`'s `executedBy` is how the client knows an execute, `savedBy` is how it knows a save, and `poison` how it tells a poison's damage from a blow. |
| `heal` | source, target, amount, gift (the Gift that gave it, or null; section 12.5) |
| `shield` | source, target, amount, expiresTick, gift (the Gift that gave it, or null; section 12.5) |
| `gift` | team, gift (its id), units (the units it acts on, by id in action-slot order). Emitted at tick 0 for the Gifts that act then (section 12.5, Gift events). |
| `cast` | unit, ability (its name), releaseTick (the end of the wind-up), readyTick (when the caster acts again), aims (what each step locked, below; section 10.6) |
| `interrupt` | unit (the caster), source (the source of the stun that interrupted it), castTick (the tick of the `cast` event it interrupts). Emitted when a stun takes hold in a cast's wind-up, right after that stun's `status` event (section 10.6, Interrupts). Nothing of that cast happens: its `releaseTick`, `readyTick` and `aims`, and the `dash` event of its dash or charge, no longer hold, and the caster's mana is back at max. A unit has at most one cast winding up, so `unit` and `castTick` name it. |
| `status` | source, target, status (`stun`, `stunImmune`, `untargetable`, `silence`, `taunt`, `slow`, `reduce`, `buff`, `despair`, `grace`, `poison` or `wounded`; for a `taunt`, `source` is the taunter, for a `grace` the caster that gave it, for a `poison` the poisoner, and for a `wounded` the poisoner whose poison gave or renewed it), stat (for `reduce` and `buff`, otherwise null), value (the slow, Despair, Wounded or Armor or Magic Resist reduction percent, the buff amount, the heal a Grace holds or the damage a second a poison holds, the last two not rounded; otherwise null), expiresTick (null for the buffs that last the rest of the fight: the tide of battle's, growing power's, the Archer's, Gimli's tally, the items' and an ability `buff` with no `seconds`, Shagrat's), trait (the trait that gave it: `rohan`, `istari` or `archer` for their stacks, otherwise null). A reduction of both Armor and Magic Resist emits one event per stat. A `poison` effect emits a `poison` then a `wounded` as it lands, after the step's earlier effects' events (Shelob's stun's); the `wounded` gives the Wounded as it now is, its `expiresTick` the renewed one. A stun, stun immunity, untargetable or silence that doesn't outlast the current one emits nothing; a taunt always replaces the current one, with its event. A taunt that ends early, as its taunter dies or becomes untargetable to the unit, emits nothing more: `state.taunter` goes to null (section 12.1). |
| `shrug` | unit (the Hobbit), source (the unit whose control effect it shrugged off), status (what it shrugged off: `stun`, `silence`, `taunt`, `knockback`, `throw` or `pull`), left (the shrugs it has left). Emitted in place of the effect's `status` or `displace` event (section 12.3, Stout hearts). |
| `drain` | source (the caster), target, amount (the mana it lost, at least 1). Emitted as a `drainMana` effect takes mana from a unit (section 10.3); none if it had no mana to lose. |
| `feed` | unit (the Sage whose cast went off), target (the fed unit), amount (the mana it gained, 0 if it was casting or already full). Emitted at the release, after growing power's events (section 12.3, Feeding the carry); none with no unit to feed. |
| `prey` | team (the hunting team), unit (its new prey). Emitted at tick 0, step 6, and when a prey dies and another becomes the prey, right after that death's on-death hooks (section 12.3, Hunters of the Ring). |
| `death` | unit, executedBy (the caster whose `execute` killed it, or null for any other death; section 10.3). An execute emits no `damage` event, so its `death` is how the client knows. |
| `end` | outcome |

`combat.state` lists the poisons and the Wounded among a unit's statuses, as `statuses.poisons()` and `statuses.wounded()` (section 12.1).

**Aims.** A `cast` event's `aims` has one entry for each of the ability's steps that isn't delayed, in step order, so the client can show where an ability will land while it winds up and travels:

| Field | Meaning |
|---|---|
| step | The step's index in the ability's steps. Delayed steps have no aim. |
| select | The selector's kind (section 10.3): `self`, `target`, `area`, `line`, `bounce` and so on. |
| side | `enemy` or `ally`: whom the step affects. |
| delivery | How the step lands: `strike` (at the release, or when a dash before it arrives), `projectile`, `lob`, `dash` (a step with `dashAdjacentTo`, its unit the one dashed to), `charge` (a step with `dashThroughLine`), `slide` (a step with `slide`), `throw` (a step with `throw`, its unit the one to be thrown, with the lob's landing as its `landTick`) or `pull` (a step with `pull`, its unit the one to be pulled, with `release + 5d` as its `landTick`, section 10.6, Pulls). Steps on the caster and allies are always `strike` (section 10.6), Sam's swap among them. |
| units | For a unit selector, the locked units in the selection's order (section 10.3), each as `{ unit, landTick }`: the tick the step reaches it, or for a step whose unit is dashed to, the dash's arrival. For a `slide`, one entry per arrow in the order they are loosed, `hitGap` ticks apart from the release, so a unit can come more than once. Empty for a hex selector. |
| hexes | For a hex selector, the locked hexes on the board, in board coordinates, each as `{ hex, landTick }`: a line's or charge's from the caster outwards, a cone's in the order of section 10.4, others by board row, then column. Off-board hexes of a `line(n)` are left out. Empty for a unit selector. |
| hits | The number of hits of a `damage` with `hits` in the step (1 otherwise, and for a `slide`). The hits after the first reach each unit `hitGap` ticks apart after its `landTick`. |
| hitGap | Ticks between hits: 3 (section 10.6, Multi-hit), or 0 for a step with one hit. |
| centre | For `area`, the hex it is around (for `area` around `throwLanding`, the throw's landing hex); for `enemiesWithin`, `alliesWithin`, `adjacentEnemies` and `adjacentAllies`, the caster's hex or, after a dash, its destination. Null otherwise. |

- `landTick` is when the step would reach that unit or hex. The `damage`, `heal`, `shield` and `status` events of what it reaches come on that tick; a unit or hex it misses has none.
- If the caster dies before `releaseTick`, nothing in the cast lands, and its `dash` never sets off. If it dies during a dash or charge, nothing still to land from it does. Projectiles and lobs that have left land anyway.
- If the cast is interrupted, an `interrupt` event with its `castTick` comes before `releaseTick`, and nothing in the cast lands or sets off. Its caster's next `cast` event is a new cast with aims of its own.
- A `throw` aim's unit is lifted at the release only if the throw takes hold then (section 10.6, Throws), with its `displace` event; otherwise nothing comes of that aim, and the area's aim still lands. A swap's moves show only in its `displace` events at the release. A `pull` aim's unit is dragged at the release only if the pull takes hold then, with its `displace` event; either way the smash lands at its `landTick`. The hex it is dragged to shows only in that event.
- A displacement in the wind-up changes none of the aims or ticks (section 10.6, Displacement).

---

## 15. Tests and acceptance criteria

**Hex maths**
- Offset ↔ axial conversion, distance and neighbours.
- The B mirror mapping is a rotation: it preserves adjacency and distance.
- Lines and cones produce the expected hexes.
- A hex's file: two hexes one row away, one two rows away, two three rows away, none in its own row, nothing off the board; 5 hexes on its own half for a front-row hex; the same files in team B's mirrored perspective.

**Movement**
- Pathing around blockers.
- No two units on one hex.
- With the target out of range: switching to an enemy in range, or that takes fewer moves; keeping the target on a tie, or while it is in range; waiting when nothing is reachable.

**Targeting**
- Nearest enemy, with tie-breaks.
- A Burglar leaps to the farthest enemy, then targets the nearest once that one dies.
- Nazgûl with their trait active choose the prey ahead of the Burglar rule, a Nazgûl Burglar leaps to it at tick 0, one that can't reach it switches to the enemy that takes the fewest moves, and those targeting a prey that dies take the new prey; without the trait they follow the default rule.
- No Hobbit targeting rule: enemies target a Hobbit next to a non-Hobbit ally as any other unit.
- Choosing again after the target becomes untargetable.

**Attacks and damage**
- Attack cooldown timing.
- Projectile travel and wasted projectiles.
- Units on melee templates strike with blows and those on ranged templates fire projectiles, whatever their Range: Éomer, Treebeard and Sauron's blows land from 2 hexes, and are wasted if the target is beyond their Range of 2 when they land; monsters and summons by their Range.
- A unit's Range is its own `range` if it has one (Pippin, Radagast, Éomer, Treebeard, Sauron), otherwise its template's; the Bruiser's and Support's stats match section 7.2.
- Melee blows land 7 ticks after the attack, with `hitTick` set to that tick; mana, Archer, Grond and Palantír gains come at the attack, and dodge, crit, damage, defender mana and the Oakenshield at the blow.
- A melee blow is wasted, with no event, if by then the attacker has died, the target has died or become untargetable, or it has moved out of the attacker's Range; one at a target that moved and is still in range lands. The Eye's Nazgûl's blows land on the invisible bearer, and Betrayal's on allies.
- A melee attacker isn't held by its swing: it can cast or move before its blow lands, and the blow still lands if the target is in range.
- Resolution order (dodge → crit → resists → damage → mana).
- Armor and Magic Resist formula; damage amps; overtime multiplier; shields absorbing first; Witch-king reduction.

**Statuses**
- Stuns extend only if longer, stun immunity ignores new stuns, and a move in progress completes, as does an ability from its release on: a dash or charge, later hits, delayed steps and projectiles and lobs in flight.
- Only the strongest slow, and the strongest reduction of each stat, applies; buffs add together.
- Shields absorb earliest-expiring first, then oldest; the damage event reports the absorbed part.
- Untargetable units are dropped as targets, and projectiles at them are wasted.
- Statuses expire at the start of their expiry tick, before the queue resolves.

**Mana**
- Gain per attack and per hit, including rounding down and the cap.
- No gain while casting, from the cast tick until the caster is ready.
- Casting at full mana, resetting to 0 at the cast, busy until ready: release plus 3 ticks for a strike, projectile or lob (15 ticks with a 0.4 s wind-up), arrival plus 3 for a dash, the charge's last hex plus 3 for a charge.

**Stars and stats**
- Derived stats for a sample unit at each star level match section 7.

**Traits**
- Each trait at each breakpoint.
- Burglar leaps at tick 0: no wind-up, the hex claimed and taken at tick 0, arrival 5 ticks a hex later, busy until 3 ticks after that; a Horn of Helm Hammerhand stun doesn't stop them.
- The flank charge: no Rider moves at tick 0; each charges once, at its first act from tick 60 at which it isn't stunned or busy (later if stunned or moving then, after Betrayal for a bearer), even at full mana, casting at its next act; to the farthest enemy within 3 hexes with a free hex next to it, with the section 5 tie-break in each side's perspective, or else its current target; the enemy becomes its target; a `dash` of kind `flank`; the bonus damage on arrival, or at once for a Rider already next to it, on that enemy wherever it now is if alive and targetable, and none for a fallback charge that doesn't end next to its target; a stun after it sets off doesn't stop it; a Nazgûl Rider with Hunters of the Ring active charges the prey if it qualifies.
- Stout hearts: each Hobbit gets 1, 2 or 3 shrugs at tick 0 by the trait level, none without the trait; a stun from an ability, Elven Rope or the Horn of Helm Hammerhand spends one, with a `shrug` event and no `status`, the rest of the step still landing; a shrugged stun in a wind-up interrupts nothing; stun immunity comes first and spends none (Miruvor); once the shrugs are spent, stuns take hold.
- Stout hearts on the other control effects: a silence (the Ringwraith), a taunt (Boromir), a knockback (Théoden, Sauron) and a throw (Treebeard) each spend a shrug, with a `shrug` event naming it and no `status` or `displace`, the rest of the step landing (the thrown Hobbit stays put and the lob still lands on its area); a knockback with no room and a taunt whose taunter is untargetable to it spend none; Sam's swap moves a Hobbit ally with no shrug spent.
- The tide of battle: every non-summon death on either team, monsters included, gives every living Rohan unit on each team with the trait a fight-long Attack Speed stack with its `status` event; a summon's death gives none.
- Growing power: each Istari cast that goes off gives every living Istari ally, the caster included, a fight-long Ability Power stack at the release, after the strike's effects and Athelas, so its own strike doesn't have it and its lob or projectile does; an interrupted cast, or one whose caster dies in its wind-up, gives none; Istari gain no mana from the trait.
- Hunters of the Ring: the prey at tick 0 (the Ring's bearer, then most items, then cost, star level, max Health and action slot; in PvE most max Health, then action slot; never a summon), a `prey` event, a new prey when it dies; the amp on all of a Nazgûl's damage to it, larger on the Ring's bearer, the Eye's Nazgûl's and the Nine's bearers' included; Nazgûl targeting and hitting the invisible bearer with blows, projectiles and abilities; no Nazgûl slow.
- The Captain amp for a unit in a living allied Captain's file, from the hexes when the damage is dealt, and not for one beside it out of the file; summons in the file get it; several Captains don't stack.
- The Dwarf trait gives Armor and no damage against Large units.
- Duplicate units count once; summons don't count.
- `teamTraitCounts` counts crests and the Nine's Nazgûl, never monsters, and with `traitLevelsOf` gives exactly the levels a fight's teams start with.

**Abilities**
- Ability values for a sample unit at each star level match section 10.2, and extra Ability Power scales them once (+80 Ability Power → ×1.8).
- Selector tie-breaks and order, dash and summon placement, and the same results in team B's mirrored perspective.
- Casting even out of range, waiting out a stun at full mana, skipping delayed steps of a dead caster, and never hitting untargetable enemies.
- Only abilities that say so can crit; the Witch-king's passive halves damage from Gondor and Rohan sources other than Éowyn.
- Healing stops at max Health, and the `heal` event reports only the Health restored.
- Gothmog's grunts go next to him on his own half, fall back to the nearest free hex on his half, and don't appear when his half is full.
- One scripted scenario per unit, checking targets, damage and statuses, and the ticks they land on, the changed abilities among them: Háma's buff and blow, Merry's 60% on a Nazgûl, Balin's blow and Attack Speed for Dwarves only, Gimli's buff for each enemy his step kills and none for a kill by his attacks, Dáin's slow, Frodo's ×1.5 against Mordor and Isengard units and grunts, Éowyn's buff, Aragorn's heal on the 2 allies with the lowest Health %, and the Fire of Orthanc's true damage; and slice A2's: Sam's swap and heal, Grishnákh's execute, the Ringwraith's silence, Boromir's taunt and buff, Théoden's and Sauron's knockbacks and Treebeard's throw, none of which stuns any more.
- `preyOf` names the unit a fight makes the prey, for each team, with the team's breeding pits stacks breaking a tie by max Health.

**Control effects, displacement and execute**
- Silence: a silenced unit at full mana doesn't cast but makes sure of its target, attacks and moves, with its mana held at max, and casts at its first act after the silence ends; a silence landing in a wind-up doesn't stop the cast; a new silence extends only if longer, with a `status` event of `silence`; stun immunity doesn't block it.
- Taunt: as it takes hold, the unit's target becomes the taunter, ahead of the prey, the Burglar rule and the Eye's Nazgûl's rule, with a `status` event of `taunt` whose source is the taunter and `state.taunter` set; a newer taunt replaces an older, shorter or not; it ends early, `state.taunter` going null, when the taunter dies or becomes untargetable to the unit (Orcrist), and one whose taunter is already untargetable doesn't take hold; when it ends, at its expiry or early, the unit's target is cleared and it chooses afresh by the usual rules at its next act, so a taunter still alive and targetable is kept only if those rules choose it again (a unit with a nearer enemy turns to it), while a taunt replaced by a newer one moves the target to the new taunter; a taunted unit that can't reach its taunter switches among the enemies it can reach and goes back once it can; a taunted caster's `target` selector picks the taunter; a taunted Grishnákh dashes to his `lowestHealthEnemy` and targets the taunter again at his next act; a taunted Rider's flank charge goes to the taunter.
- Knockback: the direction by the whole-number dot product, ties to the earlier direction, the same in team B's mirrored perspective; the path stops before a hex that is taken, claimed (a dash winding up) or off the board; a unit with no room isn't moved, with no event; within one landing, the farthest unit moves first (the example in section 10.6); the unit's hex changes as it sets off, it arrives 5 ticks a hex later and is busy until then with no recovery; a unit in the middle of a move is knocked on from its destination; Théoden's knockback pushes away from the start of his line; a Large unit takes the damage and isn't moved.
- Swap: Sam claims the ally's hex at the cast and his own is held for it, so no other unit moves, dashes or is summoned onto either; at the release two `displace` events of kind `swap`, Sam's first, both arriving `5d` ticks later with `d` from the cast, and the heal on the ally; an ally that moved in the wind-up goes to Sam's old hex from where it stands; an ally that died leaves Sam where he is, with both claims free; a Large ally is healed and not moved; an interrupted or dead Sam frees both claims; Sam's `readyTick` matches.
- Throw: the landing hex is the free hex nearest `bestClusterHex(1)` counted without the target, claimed at the cast, with an aim of `throw` on the target and the area's hexes round the landing hex; at the release the target is lifted, with a `displace` of kind `throw`, its hex the landing hex from then, and at release + 23 the area's damage reaches it and the enemies next to it, it once; a Large target, or one that has died or become untargetable by the release, isn't lifted, the claim lapses and the same area is struck; the claim is freed if Treebeard is interrupted or dies in his wind-up; a `lob` ability whose unit-selector step has only a `throw` is valid data.
- Displacement in a wind-up: it interrupts nothing; the cast goes off at its release with its locks, `landTick`s and `readyTick` as at the cast, and its dash or charge sets off from the caster's new hex for its claimed destination, arriving on the `dash` event's `arriveTick`; a caster displaced and then interrupted stays busy until its displacement arrives.
- Execute: Grishnákh's stab that leaves its target alive below 15% of its max Health kills it, past a shield, with no `damage` event for it and a `death` with `executedBy` Grishnákh; Andúril on Grishnákh, the tide of battle and a new prey follow as for any kill; at 15% or more, or on a unit the step missed, nothing; Large units, monsters and summons are executed too.
- `lowestHealthPctAllyWithin(r, self)`: the lowest Health % among living allies within `r`, with `lowestHealthPctAllies`'s ties, the caster left out without `self`; none if no ally is within `r`.
- **Existing tests this changes,** on purpose: scenarios and ability-timing tests that used the stuns of Théoden, Sauron, Treebeard and the Ringwraith, or Sam's and Boromir's shields, or Grishnákh's 1.4 D (interrupt tests among them: a stun in a wind-up now comes from Beregond, Bilbo, Gandalf, Elven Rope or the Horn); `test/golden.test.ts`'s hashes of fights and bot games, as every fight with one of the seven units plays differently; and client tests pinned to a real fight's events with one of them.

**Roster slice B**
- Slide: Legolas ends on the free hex within 3 hexes that the order of section 10.4 gives, mirrored for team B, claimed at the cast; his 5 arrows go round the enemies within 4 hexes of the path, his target first, all at a lone one, and none at those farther; with no better free hex he stays and still shoots; an interrupt frees the claim and looses nothing; dying on the way loses only the arrows not yet loosed.
- Pull: the Olog-hai picks the farthest enemy within 3 hexes, with the section 5 tie-break in each side's perspective, and nothing at all with none within 3 (no aim units, no damage, the mana spent); the destination is the free hex next to him nearest the unit, with the tie-break, claimed at the cast so no other unit, the pulled one included, moves, dashes or is summoned onto it; an aim of `pull` with `landTick` `release + 5d`; at the release a `displace` of kind `pull` whose path is the two ends, the unit's hex the destination from then, arriving at `release + 5d` even if it moved in the wind-up; the smash at `release + 5d` on the unit wherever it is; the Olog-hai ready 3 ticks later. A unit already next to him isn't moved and is smashed at the release; a Large unit isn't moved and is smashed at `release`; a Hobbit with a shrug left shrugs it off, with a `shrug` of `pull`, stays put, and is smashed at `release + 5d`; one already next to him spends no shrug; a unit that died or became untargetable by the release isn't moved and the claim lapses; with no free hex next to him nothing is claimed, the unit isn't moved and the smash lands at the release; an interrupted or dead Olog-hai frees the claim and pulls no one; a stun on him after the release stops neither the pull nor the smash; an Olog-hai that dies after the release leaves the unit to arrive, unsmashed; a pulled unit in its own wind-up keeps its cast.
- `drainMana`: Gríma's step lands its damage, the target gains its mana from it, then loses 40, not going below 0, with a `drain` event of the mana lost; none at 0 mana; the same 40 at each star level; an interrupted caster drained in its wind-up still gets back its max mana.
- `highestManaEnemy`: the enemy with the most current mana, not the highest share; ties to the nearer, then the section 5 tie-break; a summon or monster without mana counts as 0; never an untargetable enemy.
- Despair: the Mouth of Sauron's step on the target and enemies next to it gives each a `status` of `despair` with value 25 for 4 s; a unit in Despair deals 25% less of every kind of damage, worked out as `max(0, 100 + amps − 25)` with its amps, so a unit with a +15% amp deals 90%; the strongest Despair applies, a weaker one acting once the stronger ends; overtime doesn't shorten it; stout hearts and stun immunity don't stop it; a projectile in flight from a unit that has since died uses its Despair at its death.
- A buff with no `seconds`: Shagrat's +20 Armor and +20 Magic Resist with `expiresTick` null, adding up over his casts.
- Uglúk's Bred for war reaches Isengard allies within 2 hexes, Uglúk included, and no others: stun immunity for 3 s and +25% Attack Speed for 4 s.
- Frodo's Sting ×1.5 against Mordor and Isengard units, Orc grunts included, and not against others; Gothmog's buff reaches Mordor allies and grunts within 2 hexes, not Isengard ones.
- Mordor's grunts as the Orc trait's were, spread across Mordor units; the Dark Lord amp on Mordor and Nazgûl units, grunts and Nine bearers, and not on Isengard units without a Ring of the Nine.
- The breeding pits: with Isengard active, each Isengard unit has +15 max Health and +1% damage per stack, starting at full Health; nothing with the trait inactive, whatever the stacks; `pits` left out is 0; a negative or fractional `pits` throws; `standingAmpPct` with `pits` matches a fight's amp.
- Feeding the carry: at each Sage cast that goes off, with Sage active, the living non-Sage ally with the most items gains 10 / 20 / 35 mana, with ties by cost, star level, max Health at the start and action slot, chosen among those living at the release, wherever it stands; a `feed` event after growing power's events, with amount 0 for a unit casting or at max mana; nothing for an interrupted cast or a Sage that dies in its wind-up; no event with no non-Sage ally alive; summons never fed. `fedUnitOf` names the unit a fight would feed at its first Sage cast with no deaths.
- **Existing tests this changes,** on purpose: every test that names the `orc` trait, `Orc`-origin selections or Frodo's `bonusVs(orc, 150)`; trait-count tests for Istari (2 units), Orc (now Mordor) and the classes; `data.test.ts`'s ids, per-cost counts, trait counts and Large list; `test/golden.test.ts`'s hashes of fights and bot games, as Saruman, Uglúk, Lurtz, Sharku, Galadriel, Gothmog, Frodo, Elrond and Bilbo play differently and the shop has four more units; and client tests pinned to a real fight's events with one of them.

**Roster slice C**
- Grace: Arwen's Evenstar gives the ally it locked a `status` of `grace` at the release, with `value` its heal (1.0 H at Arwen's cost, star level and Ability Power: 300 at 1★ with 100 Ability Power) and `expiresTick` 150 ticks on; the next damage of any kind (`attack`, `ability`, `trait` or `item`) that would take the unit to 0 Health or below, after its shields, takes it to 1, with a `damage` event whose `amount` is the absorbed part plus its Health less 1 and whose `savedBy` is Arwen; then the Grace is gone from `combat.state` and a `heal` event from Arwen of the held heal, cut in overtime and stopping at max Health; the unit gains mana from the damage it took, not the damage that would have killed it, and an attacker's Glamdring heals from that; no `death`, no tide of battle stack, no Andúril stack and no new prey; the next fatal damage kills it; a Grace that has expired saves nothing; a unit at 1 Health is saved too; the heal lands though Arwen has died since; Orcrist and Herugrim check the Health after the heal.
- An execute and Grace: Grishnákh's stab that leaves a unit with Grace alive below 15% kills it, with a `death` whose `executedBy` is Grishnákh and no `savedBy`; a stab that would kill it outright is a save instead, and the execute then finds it at 1 Health plus the heal, below 15% or not.
- A new Grace on a unit with one replaces it, with its own heal and expiry and its own `status` event; overtime doesn't shorten Grace; stout hearts, stun immunity and Large don't touch it; on the One Ring's bearer at Grip another unit's Grace saves it and its heal does nothing, with no `heal` event, while Arwen's own Grace on herself as the bearer heals her.
- `lowestHealthPctAllyWithin(2)` with `self` true: Arwen among the candidates, the lowest Health % within 2 hexes, ties to the nearer, so herself with everyone at full Health; an ally that dies before the release is missed. Her cast feeds the carry as a Sage's does.
- Glóin's Cleaving blow: 0.9 D true damage, which Armor and Magic Resist don't reduce. Bandobras's Bullroarer: 1.2 D physical, then a knockback of 2 hexes straight away from him, 1 or none with no room, none on a Large unit, shrugged by a Hobbit with a shrug left. Alatar's Blue fire: a bounce of up to 4 hops with jumps of up to 2 hexes, 0.6 D magic each, landing at the distances added up; his cast gives growing power to every living Istari ally.
- `data.test.ts`: 44 ids in section 7.1's order, 9 units at each of costs 1 to 4 and 8 at cost 5, Hobbit 7, Elf 5, Dwarf 4, Istari 3, Rider 8, Captain 10, Sorcerer 8 and Sage 7 units.
- **Existing tests this changes,** on purpose: `data.test.ts`'s ids, per-cost counts and trait counts; `test/golden.test.ts`'s hashes of bot games, as the shop has four more units, and of any fight whose boards gain one of them; and client tests that count the roster. Fights without the four units and without Grace play as before.

**Roster slice D**
- Shelob's Sting of Shelob: at the release, her locked target gets a `status` of `stun` for 1.5 s, then a `status` of `poison` with `value` 0.4 D at her cost, star level and Ability Power (160 at 1★ with 100 Ability Power) and `expiresTick` 120 ticks on, then a `status` of `wounded` with `value` 50 and the same `expiresTick`; a target missed at the release gets none.
- The poison's damage: 4 `damage` events, on the landing tick plus 30, 60, 90 and 120, each of kind `ability`, the poison's type, `poison` true and `crit` false, through the pipeline on its own tick (true damage unreduced by Armor or Magic Resist; overtime's multiplier on a tick in overtime; the Dark Lord's amp and the source's Despair at that tick; shields first); the target gains mana from each; none with Sting on Shelob rolls a crit, and the fight's generator gives the same numbers as without the poison; they still come after Shelob has died, with her amps as at her death, and while the target is untargetable; none after the target's death; a kill by one is Shelob's, with the tide of battle, Andúril on a living Shelob, and a new prey as for any kill, in that order; one that would kill a unit with Grace is a save.
- Several poisons: two on one unit each give their 4 damage events, adding up, with a `poison` status each; the last entry is due on the tick the status expires and lands that tick.
- Wounded: every kind of heal on a Wounded unit (`heal`, `healFromDamage`, Ent regeneration, Elven Cloak, Glamdring, Athelas, Vilya, Hands of the King, a Grace's heal at a save) restores `round(amount × (100 − wounded) / 100)`, and in overtime `round(amount × (100 − overtime cut) × (100 − wounded) / 10000)`, capped at max Health, with the `heal` event's `amount` the Health restored; shields are untouched; a save still leaves the unit at 1 Health; a new Wounded keeps the larger percent and the later expiry, with a `status` event of the result; it expires with no event, after which heals are whole again; overtime shortens neither it nor the poison; on the One Ring's bearer at Grip another unit's heal does nothing, and the bearer's own is cut.
- Not control effects: a Hobbit with a shrug left shrugs Shelob's stun, with a `shrug` of `stun`, and is poisoned and Wounded all the same, spending no shrug on them; stun immunity blocks the stun and not the poison; Large units, monsters and summons are poisoned.
- `data.test.ts`: 45 ids in section 7.1's order, `shelob` last; 9 units at every cost; Mordor 7 and Burglar 7 units; Treebeard, Sauron, the Olog-hai and Shelob Large.
- **Existing tests this changes,** on purpose: `data.test.ts`'s ids, per-cost counts, trait counts and Large list; `test/golden.test.ts`'s hashes of bot games, as the shop has one more unit, and of every fight, as every `damage` event now carries `poison`, as roster slice C's `savedBy` did, with the Mordor and Burglar crest boards gaining her as the last of their traits in section 7.1's order; and client tests that count the roster. Fights without Shelob play out as before, since nothing else poisons or Wounds.

**Ability timing**
- Every ability's and monster ability's wind-up and delivery match sections 10.5 and 7.6, and the tick counts match section 10.6: wind-ups of 11, 12, 15 and 18 ticks, a 3-tick recovery, a 23-tick lob, 5 ticks a hex for dashes and charges.
- Nothing lands at the cast: a strike's effects land at the release, a projectile at `release + ceil(d × 2.5)` with `d` from the cast, following a target that has moved, and a lob 23 ticks after the release.
- A caster killed during its wind-up: nothing lands, no dash or charge sets off and its claimed hex is free again, no Athelas, no delayed steps, and its mana stays spent.
- A projectile or lob that has left lands after its caster dies, with the caster's stats at its death; a dash's or charge's effects still to land don't.
- Locked single targets: one that has died or become untargetable by the landing is missed, and a missed bounce hop doesn't stop the later ones; one that has moved away is still reached, out of range or not.
- Locked hexes (area, line, cone, within, adjacent): an enemy that moves out before the landing is missed, and one that moves in is reached; a unit in the middle of a move counts on its destination; each unit is reached at most once per step.
- Haldir's three arrows land on their own ticks by distance; Pippin's hops land at cumulative distances; Lurtz's arrow reaches each line hex by its distance; Gorbag's arrows leave 3 ticks apart and land 3 ticks apart, as Legolas's do at a lone enemy, dealt round the enemies near his slide when there are more; and Gollum's stabs land 3 ticks apart, healing him from each; the caster is busy until its last hit has gone, a caster that dies loses the hits not yet struck or loosed, and the hits stop when the target dies.
- Ability steps on the caster and allies land at the release even in a projectile or lob ability; `allAllies` reaches only the allies locked at the cast.
- Dashes: the destination is claimed at the cast, so no other unit moves, dashes or is summoned onto it, and pathfinding goes round it; the caster stays on its hex during the wind-up and its hex becomes the destination at the release; the effects after the dash land on arrival; the Witch-king's adjacent hexes are those round his destination.
- Charges: the enemy on line hex `i` is struck at `release + 5i`, including one past the destination; an enemy that leaves the line first is missed; if the charger dies mid-charge, the hexes ahead aren't struck.
- Delayed steps are due from the release, choose their target when they run, and don't run once the caster has died: Frodo strikes on the tick his untargetability ends.
- Athelas heals at the release, after the strike's effects and before any projectile lands.
- Gothmog's grunts, summoned at the release, get his buff.
- Damage, crits (Sting, Legolas), overtime and the Captain amp are worked out at the landing; shields and statuses expire counting from the landing.
- The `cast` event's `releaseTick`, `readyTick` and `aims`, and the `dash` event's `departTick` and `arriveTick`, match what then happens for every cast that isn't interrupted: every `damage`, `heal`, `shield` and `status` from a cast comes on a `landTick` of its aims, and positions in `state` change on `departTick`.

**Interrupts**
- A stun that takes hold on any tick of the wind-up, from the tick after the cast to `releaseTick − 1`, interrupts the cast: `interrupt` comes right after the stun's `status` event on that tick, with the caster, the stun's source and the cast's tick; nothing of the cast lands or leaves, no `damage`, `heal`, `shield` or `status` comes from it, no Athelas heals and no delayed step runs (Frodo is never untargetable from it).
- The interrupted caster's mana is back at max on the tick of the interrupt, it isn't busy, and it casts again, with a new `cast` event and aims chosen afresh, on the tick its stun ends.
- A dash or charge interrupted in its 0.35 s wind-up (Grishnákh, the Witch-king, Khamûl, Théoden, the Mûmak): it never sets off, the caster stays on its hex, and the claimed destination is free from the tick of the interrupt, so another unit can move onto it.
- A stun on the release tick doesn't interrupt, whether its landing resolves before or after the caster's release in the queue; a stun after the release doesn't either: a dash or charge goes on, the later hits of Volley, Shield-surf and My precious are still struck or loosed, Frodo's delayed strike still comes, and projectiles and lobs land. The stun holds the caster from its ready tick.
- A stun-immune caster (Miruvor, a recast Bred for war) isn't interrupted, and emits no `status` or `interrupt`.
- Several stuns in one wind-up give one `interrupt`; a caster stunned again in its next wind-up is interrupted again, with its mana back at max each time.
- A step that kills the caster before its stun lands gives a death in the wind-up, with the mana spent, not an interrupt.
- While stunned after an interrupt, mana from damage taken is lost to the cap.
- Burglar leaps at tick 0 aren't interrupted by tick 0's stuns (Elven Rope, Horn of Helm Hammerhand), and a flank charge isn't by a stun after it sets off.
- **Existing tests this changes,** on purpose: in `test/ability-timing.test.ts`, "a caster interrupted", the cases "isn’t interrupted by a stun during its wind-up" and "dashes and strikes on arrival though stunned during its wind-up and its dash" now expect the opposite, an interrupt, and are rewritten as tests of it. Every fight in which a stun lands in a wind-up plays out differently from that tick, so `test/golden.test.ts`'s hashes of fights and of bot games change, and any scripted scenario or client test built on a real fight (`packages/client/test/animation.test.ts`, `effects.test.ts`, `playback.test.ts`) in which a stun lands in a wind-up needs its pinned events checked. Fights with no stun in a wind-up don't change.

**Monsters**
- No traits for monsters, while the units next to them keep theirs.
- Only 1★; the Balrog's growth per stage; their cost scaling their abilities and nothing else.
- Each monster ability; monsters count as survivors.

**Items**
- Component and combined item stats, and copies of one item adding up.
- Each combined item's effect, including its trigger timing: tick 0 order, once-only low-Health triggers, every-second effects, the extra attacks of the Bow of the Galadhrim (a melee holder's blows wasted after an Oakenshield kills it), Athelas at the release and not after an interrupted cast, and Miruvor's holder not interrupted in its first 15 seconds.
- Crits against a Mithril Shirt holder, abilities critting with Sting, and damage reductions adding up.
- Invalid items, too many items and items on monsters throw.

**Gifts**
- Each combat Gift's effect, for the right units: all, front row or back row; starting mana capped at max mana; the Horn's stuns and stun immunity; damage amps, including The Fellowship's origin count.
- Crests raise a trait's level only when the team has the trait.
- Gifts that act outside the fight change nothing in it.
- Gift events: a `gift` event for each Gift that acts at tick 0, at its place in tick 0, with its units in action-slot order, none for a Gift that reached no unit; `gift` set on Hands of the King's heals and Light of Valinor's shields, null on other heals and shields; and a fight with Gifts plays out the same as before the events were added.

**The One Ring**
- The bearer's invisibility and damage; Burden, Grip and Betrayal at their drawback levels, and Sam lowering them by 2.
- The Eye's Nazgûl: when it appears, where, its stats by Corruption, and it targeting the bearer through invisibility.

**Rings of Power**
- Narya's Attack Speed on allies within its radius as they move, Nenya's shields at tick 0 and every 6 seconds, and Vilya's heals every 2 seconds, each 150% on an Elf or Istari.
- A Ring of the Nine counting towards Nazgûl, hunting the prey, getting the Dark Lord amp and Éowyn's and Merry's bonuses, and its damage amp by the One Ring's Corruption.
- The Seven change nothing in the fight; two Rings of Power on a unit and a bad `oneRingCorruption` throw.

**End of combat**
- A team wipe ends the fight immediately.
- Draw at the time limit.
- Overtime: each full second adds 10% Attack Speed, and cuts healing and shields received and the duration of new stuns and slows by 10%, up to 70%; other statuses keep their duration.
- Survivor list excludes summons.

**Determinism**
- The same input gives an identical event log; compare a hash of the log.
- `test/golden.test.ts`'s hashes of each kind of fight and of whole bot games are the same in V8, SpiderMonkey and JavaScriptCore. `pnpm --filter @lotr-tactics/sim test:engines` runs that file in Chromium, Firefox and WebKit through Vitest's browser mode (`vitest.engines.config.ts`), and CI runs it in a workflow of its own (`.github/workflows/golden-engines.yml`), for a change to `packages/sim`, the dependencies or the TypeScript and Node settings, since nothing else can change what it gives. The browsers only check the hashes, which are updated in Node.
- Golden hashes (`test/golden.test.ts`, and the Gifts' fights from before Gift events in `test/gift-events.test.ts`) pin a hash for each kind of fight, keyed by its name, such as `mirrors`, and one for each of three whole bot games. A change that shouldn't alter fights or games leaves them all as they are. A commit that changes any, by value, or by adding or removing one, carries a golden trailer: a `Golden:` line with its other trailers, in the last paragraph of its message, naming each changed key and saying why they change, such as `Golden: gifts, itemsAgainstTraits, mirrors: Saruman's cast events name Fire of Orthanc again`. The bot games' hashes have no keys, so for them it says only that they change and why. Every inline snapshot and `.snap` entry in the sim's and the server's tests counts as a golden hash; comments, test code, reformatting and a snapshot moved with its values as they were don't. CI checks each commit of a pull request (`scripts/check-golden-trailers.ts`, with the logic and its tests in `scripts/golden-trailer.ts` and `test/golden-trailer.test.ts`), since each lands on `main` as it is; `pnpm --filter @lotr-tactics/sim golden-trailers [base] [head]` runs it locally, from `origin/main` to `HEAD` by default.
- The stat templates, costs, traits and abilities of `design.md` sections 4 and 5 change most fights on purpose, so `test/golden.test.ts`'s hashes of fights and bot games change with them, and client tests pinned to a real fight's events need checking. Tick 0 still takes its one number for the leaps (section 6.2), so a fight's stream moves only where these rules change what happens.
- A different seed can give a different result when crits or dodges are involved.
- Slice A2's control effects, displacements and execute take nothing from the generator, so a fight's stream moves only where they change what happens (a crit or dodge rolled on a different hit), and a fight without the seven changed units plays as before.
- Roster slice B's pull, drain, Despair, pits and feeding take nothing from the generator either, nor do roster slice C's Grace and save, nor roster slice D's poison and Wounded: a poison's damage rolls no crit or dodge.

**Fairness**
- A board fighting its own mirror wins close to 50% over 1,000 seeds: between 45% and 55% of the fights that aren't draws, for each test board.

**Performance**
- A 9 v 9 fight to completion should take well under 10 ms in Node, so bots can run thousands of games for balancing.
