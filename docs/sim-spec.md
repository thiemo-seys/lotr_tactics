# Combat Simulation Spec

Implementation spec for the `sim` package's combat simulation. It turns the rules in [`design.md`](design.md) (sections 4 to 7) into exact behaviour.

- `design.md` is the source of truth for game rules and content. This spec adds the implementation detail and the defaults needed to build it.
- Every number here is a *placeholder* to be tuned during balancing. Keep numbers in data files, not in logic.

---

## 1. Scope

**In scope for the first milestone**

- Simulating one fight between two boards, from placement to result.
- Hex board, movement, targeting, basic attacks, crit and dodge, damage, mana, abilities, statuses.
- All 16 traits and all 36 unit abilities.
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
| Melee blows | Land 7 ticks (0.22 s) after the attack fires, if the attacker is alive and the target still targetable and in range |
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
| Mana Gifts' `gift` events | A Gift's mana reaches the team's units whose starting mana is below their max mana; with more than one mana Gift, each lists every such unit, whichever of them fills it to the cap. A Gift with stats and mana (Wisdom of the Istari) lists the units either reaches (section 12.5, Gift events) |

---

## 3. Package and tooling

- TypeScript monorepo; this milestone only creates `packages/sim`.
- Tooling: pnpm workspaces, TypeScript `strict`, ES modules, Vitest, and ESLint, which enforces the section 4 rules in `packages/sim/src`.
- `sim` has **no runtime dependencies** and uses no DOM or Node APIs, so the same code runs in the browser and on the server.
- Suggested layout:

```
packages/sim/
  src/
    hex.ts            coordinates, distance, neighbours, lines, cones, mirroring
    rng.ts            seeded random generator
    types.ts          shared types such as Team and Star
    data/
      rules.ts        combat numbers not tied to a unit or trait (timing, mana, limits, ability scaling)
      templates.ts    stat templates
      traits.ts       trait definitions and numbers
      units.ts        unit definitions and abilities
      items.ts        item components, combined items and their numbers
      gifts.ts        Gifts of Lothlórien and their numbers
      ring.ts         the One Ring's numbers
    combat/
      combat.ts       createCombat / step / result
      fighters.ts     units as they start a fight: stats with static bonuses, origins, item effects
      modifiers.ts    damage amps and reductions, crit immunity, auras and the Ring's grip
      stats.ts        stat derivation and modifiers
      targeting.ts
      movement.ts
      damage.ts
      statuses.ts     stuns, slows, buffs, reductions and shields on one unit
      abilities.ts    ability executor (selectors and effects)
      traits.ts       trait hooks
      items.ts        item stats and the items a unit holds
      events.ts       event types
    index.ts
  test/
```

---

## 4. Determinism rules

The server runs the fight with authority, and the client replays it from the same input, so both must produce identical results.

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

A roll succeeds when `rng() < chance`. Only dodge and crit rolls use the generator, besides picking the first team each tick (section 6.3).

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

As a result, a board fighting its own mirror image behaves identically on both sides.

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

1. Create units with derived stats (section 7), including static trait, item and Gift bonuses, and Gift mana. After the `spawn` events, a `gift` event for each Gift that gave the team's units stats or mana, team A's first, each team's in the order of its Gifts (section 12.5).
2. **Gondor:** front-row bonus for allies in their team's row 3.
3. **Guardian:** shields.
4. **Gifts, items and the Ring at combat start**, unit by unit in action-slot order, team A's first, after a `gift` event for each team's Light of Valinor, team A's first: the team's Light of Valinor shield, then the unit's Star of Elendil and Nenya shields, King's Banner buffs and Miruvor stun immunity, in the order it holds them, then the Ring's invisibility on its bearer (sections 12.4 to 12.7).
5. **Orc:** spawn grunts, team A's first. Then **the Eye's Nazgûl**, if the other team bears the Ring (section 12.6).
6. **Burglar:** leaps, in action order. Each sets off at once and lands later (section 12.3).
7. **Rider:** charges, in action order. Each sets off at once, and its bonus damage lands when it arrives (section 12.3).
8. **Elven Rope:** stuns, in action order.
9. **Horn of Helm Hammerhand:** stuns every enemy, team A's Horn first, each Horn's `gift` event before its stuns (section 12.5).
10. **Nazgûl, the Phial of Galadriel and Narya:** set the slow and the Magic Resist reduction on enemies within their radius, and Narya's Attack Speed on allies within its radius (sections 12.3, 12.4 and 12.7).

Tick 0 takes one number from the generator to pick the first team for the leaps, charges and Elven Rope stuns (section 6.3), whether or not anyone leaps or charges.

### 6.3 Action order

- Each unit has an **action slot** (`slot`): its rank within its team.
  - Initial units are ranked by own-perspective row (front first), then by column.
  - Summons get the next free action slot when they spawn.
- Each tick, before anything else, the seeded generator picks the team that goes first within each action slot: team A if `rng() < 0.5`, otherwise team B. Units then act sorted by action slot, with the first team's unit before the other team's. Tick 0's leaps and charges use the same rule.
  - Why not a fixed alternation: units with the same attack speed attack on ticks of the same parity (a 50-tick cooldown fires on ticks 1, 51, 101, …), so the same team would always strike first. With team B first on odd ticks, B won 68% of mirrored 1 v 1 duels and 88% of mirrored archer fights.
- Each unit also has a unique numeric `id` for identity and events. Ids are given in creation order: team A's starting units by action slot, then team B's, then summons as they spawn.

### 6.4 Each tick (from tick 1)

First, pick the team that goes first this tick (section 6.3). Then:

1. **Expire** statuses and shields whose `expiresTick` is the current tick; on each full second of overtime, recompute every living unit's stats for its Attack Speed (section 6.1); then update the Nazgûl slow, the Phial of Galadriel's Magic Resist reduction and Narya's Attack Speed from the units' current hexes (sections 12.3, 12.4 and 12.7).
2. **Resolve the queue:** everything due this tick, ordered by due tick, then by creation order: melee blows and projectiles (section 9), abilities' landings, dashes setting off and arriving, charges reaching each hex, Athelas and delayed steps (section 10.6), and Rider charge damage (section 12.3).
3. **Every second**, on ticks 30, 60, 90, …: Istari mana, Ent, Elven Cloak and Hands of the King healing, Dragon-helm damage, and Nenya and Vilya when theirs are due (sections 12.3 to 12.5 and 12.7).
4. **Act:** each living unit in action order. A unit that is stunned or busy (moving, winding up or recovering from a cast, dashing or recovering from a dash) does nothing. Otherwise:
   1. If mana ≥ max mana: cast its ability (section 10).
   2. Else make sure it has a target (section 8).
   3. If the target is in range: basic attack when its cooldown is up (section 9).
   4. Else: move one hex (section 11).
5. **End check:** after every death, check whether a team has no living units left (section 13).

---

## 7. Units and stats

### 7.1 Unit definitions

From `design.md` section 5. Use plain ASCII ids:

`sam, merry, pippin, beregond, hama, grishnakh, sharku, gorbag, frodo, haldir, faramir, gamling, balin, lurtz, radagast, ringwraith, bilbo, gollum, gimli, boromir, eomer, eowyn, ugluk, khamul, legolas, elrond, aragorn, theoden, dain, saruman, gothmog, gandalf, galadriel, witch-king, treebeard, sauron`

Plus the summons `orc-grunt` and `eye-nazgul` (section 12.6).

Each definition holds:

- id, display name, cost
- origin and classes
- template: the role of its first class
- `large` flag: Treebeard and Sauron. Large units take up one hex like every other unit.
- optional stat tweaks, for the per-unit ±10% from `design.md` (none are set yet)
- ability

### 7.2 Stat templates

1★ values for a 1-cost unit:

| Template | Classes | Health | Attack Damage | Attack Speed | Range | Armor | Magic Resist | Mana start / max |
|---|---|---|---|---|---|---|---|---|
| Tank | Guardian | 650 | 45 | 0.60 | 1 | 40 | 40 | 30 / 90 |
| Fighter | Rider, Captain | 600 | 55 | 0.70 | 1 | 30 | 30 | 0 / 60 |
| Skirmisher | Burglar | 500 | 55 | 0.80 | 1 | 20 | 20 | 0 / 50 |
| Archer | Archer | 450 | 46 | 0.75 | 4 | 15 | 15 | 0 / 60 |
| Caster | Sorcerer | 450 | 35 | 0.65 | 4 | 15 | 15 | 20 / 70 |

Every unit also has Ability Power 100, Crit Chance 25%, Crit Damage 140% and Dodge 0%.

### 7.3 Deriving base stats

- **Health and Attack Damage:** template × (1 + 0.15 × (cost − 1)) × 1.8^(star − 1). Round to whole numbers.
  - Compute 1.8^(star − 1) as a lookup `[1, 1.8, 3.24]`, not with `Math.pow`.
- **Armor and Magic Resist:** template + 5 × (cost − 1).
- **Attack Speed, Range and Mana:** taken from the template unchanged.
- Apply stat tweaks last, before rounding.

### 7.4 Final stats with modifiers

| Stat | Formula |
|---|---|
| Max Health | base + flat bonuses (e.g. Hobbit, Lembas) |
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

- Orc origin, no classes, no ability, no mana
- Health 300 + 100 × (stage − 1)
- Attack Damage 30 + 10 × (stage − 1)
- Attack Speed 0.7, range 1, Armor and Magic Resist 20

Grunts don't count toward traits and don't count as survivors for player damage. They do count as living units for ending the fight, and they receive the Dark Lord bonus.

### 7.6 Monsters

PvE monsters (`data/monsters.ts`, from `game-spec.md` section 9.8) can be placed like units:

- They have no origin or classes, so they have no traits, don't count toward traits, and get no trait bonuses. They do get statuses, and other units' damage amps and damage reductions apply to them as usual.
- They are always 1★. Their stats are given directly, not from a template, and their ability values scale like a unit of their listed cost.
- A monster can grow by a percent of Health and Attack Damage for each stage after a given one (the Balrog).
- Some are Large, so Dwarves deal bonus damage to them.
- They count as survivors for player damage, as 1★ units.
- Their abilities (`game-spec.md` section 9.8) have a wind-up and delivery like units' (section 10.6), in `data/monsters.ts`:

  | Monster | Ability | Wind-up | Delivery |
  |---|---|---|---|
  | Cave Troll | Smash | 0.5 s | strike |
  | Watcher in the Water | Tentacles | 0.5 s | strike |
  | Mûmak | Trample | 0.35 s | strike, charge |
  | The Balrog | Whip of flame | 0.5 s | strike |

---

## 8. Targeting

### Choosing a target

- **Default:** the nearest targetable enemy by hex distance, with the tie-break from section 5.
- **Burglars**, while their team's Burglar trait is active: the farthest targetable enemy, with the same tie-break.
- **Hobbit rule**, while the Hobbits' team has the Hobbit trait active:
  - While choosing, enemies skip any Hobbit that currently has a non-Hobbit ally next to it. Any living ally counts, including summons and untargetable units.
  - If every candidate would be skipped, ignore the rule.
- Without their trait, Burglars and Hobbits follow the default rules.

### Keeping a target

A unit keeps its target until the target dies or becomes untargetable.

### Unreachable targets

If a unit can't find a path to any hex within range of its target, it switches to the target it would choose (by the rules above) among the enemies it can reach: those already in range, and those with a path to a hex in range. If the new target is in range, the unit doesn't move this tick. If it can't reach any enemy, it waits and tries again next tick.

### Abilities

Abilities that dash to a specific enemy (Grishnákh, the Witch-king) make that enemy the caster's new target, at the cast.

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
- **Melee (Range 1):** a blow, which lands at `hitTick = now + Math.round(0.22 × 30)` = `now + 7` (`ATTACKS.meleeHitSeconds`), as the swing connects.
  - It lands only if, at that tick, the attacker is alive, the target is alive and targetable, and the target is within the attacker's Range of its hex (hexes as claimed, section 11). Otherwise it is wasted and emits nothing.
  - "Targetable" is from the attacker's side: an ally the One Ring's bearer attacks in Betrayal is always targetable to it, and the Eye's Nazgûl's blows at the bearer land through its invisibility (section 12.6).
  - The swing doesn't hold the attacker: it isn't busy, and may cast or move before the blow lands, as a ranged attacker may after it shoots.
- **Ranged (Range ≥ 2):**
  - Fires a projectile that resolves at `now + ceil(distance × 30 / 12)`.
  - If the target is dead or untargetable on arrival, the projectile is wasted.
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
             trait (Rider charge): flat value
             item: the item's value (section 12.4)
amplified  = raw × (1 + sum of damage amps) × overtime
reduced    = physical: amplified × 100 / (100 + Armor)
             magic:    amplified × 100 / (100 + MagicResist)
             true:     amplified
final      = Math.round(reduced × (1 − target's damage reductions)), at least 0
```

- **Damage amps** add together:
  - the One Ring's Corruption, on its bearer
  - Captain adjacency
  - Dark Lord
  - Dwarf against a Large target
  - Black Arrow, against a target with more max Health than the source
  - The Last Alliance and The Fellowship, for the source's team
- **Overtime** = 1 + 0.1 × floor((tick − 900) / 30) during overtime, otherwise 1 (section 6.1).
- **Target's damage reductions** add together, up to 100%: the Witch-king's passive (50% against Gondor and Rohan sources other than Éowyn) and the Mithril Shirt.
- **Shields** absorb `final` first, earliest-expiring shield first, then the oldest. The rest comes off Health.
- **Defender mana gain:**
  - `Math.floor(final × 6 / 100)`, where `final` is absorbed plus health damage, capped at 15 per hit.
  - Nobody gains mana from any source while casting: from the cast tick until the caster is ready again (section 10.6).
- **Death:** at Health ≤ 0 the unit dies immediately.
  - Its hex is freed.
  - Emit `death` and run on-death hooks: Rohan, then Andúril for the source (section 12.4).
- **After the damage**, if the fight isn't over:
  - a target that is still alive checks its Orcrist and Herugrim (section 12.4);
  - a source holding Glamdring heals (section 12.4).

### 9.2 Healing

- Applies to every heal: `heal`, `healFromDamage`, Ent regeneration and item heals.
- In overtime, the amount is cut first (section 6.1).
- Round to a whole number when applied (section 4), then cap at max Health. Anything above max Health is lost.
- The `heal` event's `amount` is the Health actually restored. Emit no event if that is 0.

---

## 10. Mana and abilities

### 10.1 Casting

- Mana is always a whole number: start and max values, +10 per attack, damage mana rounded down (section 9.1) and Istari mana in whole amounts (section 12.3).
- Mana is capped at max mana; anything beyond is lost.
- **When mana ≥ max:** when it acts, a unit that isn't stunned or busy casts, even if its target is out of range.
  - Mana resets to 0, the ability's targets and areas are chosen and locked, and a `cast` event is emitted.
  - The effects land after the ability's wind-up, or later if they travel, through the queue. Athelas heals as the wind-up ends (section 10.6).
  - The unit is busy until its part of the cast is done plus a short recovery, and gains no mana from the cast tick until then (section 10.6).
  - The attack cooldown is unchanged.
- **Interrupts:** a stun that takes hold during the wind-up interrupts the cast. Nothing of it happens, its mana goes back to max mana, and the unit casts again, afresh, at its first act once the stun has ended (section 10.6, Interrupts).
- **Missing target:** if the ability uses the current target and the unit has none, it first picks one (section 8). If no enemy can be targeted, those steps select nothing; the cast still happens and the mana is spent.
- **Delayed steps** go into the queue (section 6.4), for example Frodo's strike, timed from the end of the wind-up. They don't run if the caster has died by then (section 10.6).

### 10.2 Ability values

From `design.md` section 5. Each ability number in the table in section 10.5 is a multiple of one of three base values:

| Token | Meaning | Base |
|---|---|---|
| D | Damage | 200 |
| S | Shield | 250 |
| H | Heal | 200 |

- Value = multiple × base × cost factor × star factor × AbilityPower / 100.
  - Cost factor = 1 + 0.25 × (cost − 1).
  - Star factor = `[1, 1.5, 2.25]` for 1★ / 2★ / 3★.
- Ability Power is applied here only; the damage pipeline (section 9.1) does not apply it again.
- Durations, stun lengths and buff sizes do **not** scale with star level.
- Ability damage can't crit unless the ability says so, or the caster holds Sting (section 12.4).
- Ability shields last 4 seconds unless stated otherwise, from when they land.

### 10.3 Building blocks

Model abilities as data: a list of **ability steps** (*steps* for short in sections 10.3 to 10.6 and the aims), each with a **selector** (who or where) and **effects** (what happens), plus the ability's **wind-up** (`windupSeconds`) and **delivery** (`delivery`: `strike`, `projectile` or `lob`), whose timing is in section 10.6. Only use custom code for something that genuinely doesn't fit.

**Selectors**

- `self`
- `target`
- `farthestEnemy`
- `lowestHealthEnemy`: lowest current Health
- `highestHealthEnemy`: highest current Health
- `nearestEnemies(n)`
- `nearestAlly`: excludes self
- `lowestHealthPctAllies(n)`
- `allAllies`
- `alliesWithin(r, origin?)`: includes self; with an origin, only allies of that origin (Gothmog)
- `adjacentAllies`
- `adjacentEnemies`
- `enemiesWithin(r)`: around self
- `area(r)`: around the selected hex or unit
- `line(n | edge)`
- `cone`
- `bounce(n, jump)`
- `bestClusterHex(r)`

How selectors pick:

- **Unit and hex selectors.** Selectors pick at the cast, and lock what they pick until the step lands (section 10.6):
  - **unit selectors** lock units: `self`, `target`, `farthestEnemy`, `lowestHealthEnemy`, `highestHealthEnemy`, `nearestEnemies`, `nearestAlly`, `lowestHealthPctAllies`, `allAllies` and `bounce` (the whole chain);
  - **hex selectors** lock the hexes on the board that they cover, and reach the units standing on them when the step lands: `area`, `line`, `cone`, `enemiesWithin`, `adjacentEnemies`, `alliesWithin` and `adjacentAllies`.
- Enemy selectors only consider targetable enemies, so untargetable units are never hit by enemy abilities. The Hobbit rule and Burglar targeting (section 8) only apply when a unit chooses its target, so they affect `target` but no other selector.
- **Ties:**
  - `farthestEnemy`, `nearestEnemies` and `nearestAlly`: the section 5 tie-break in the caster's perspective.
  - `lowestHealthEnemy` and `highestHealthEnemy`: the enemy nearer the caster, then the section 5 tie-break.
  - `lowestHealthPctAllies` includes the caster and compares Health / max Health exactly; ties go to the ally nearer the caster, then the section 5 tie-break.
  - `bounce`: the enemy nearer the last one hit, then the section 5 tie-break.
- **Order:** a multi-unit selection is in action-slot order, except `nearestEnemies` (nearest first), `lowestHealthPctAllies` (lowest first), `line` (from the caster outwards) and `bounce` (in hit order).

**Effects**

A step applies each effect in turn to every selected unit before the next effect, skipping units that have died. With timing (section 10.6), "every selected unit" is every unit the step reaches on the tick it lands; a step that reaches units on several ticks, such as a bounce, a piercing arrow or a charge, applies its effects in turn on each of those ticks.

- `damage(mult, type, hits = 1, canCrit = false)`: each hit runs the damage pipeline (section 9.1) and emits its own `damage` event, and with `canCrit` rolls its own crit. A crit against a Mithril Shirt holder deals normal damage. The hits come 3 ticks apart (section 10.6, Multi-hit) and stop if the target dies.
- `stun(s)`
- `slow(pct, s)`: reduces Attack Speed
- `shield(mult, s = 4)`
- `heal(mult)` and `healFromDamage(pct)`: capped at max Health (section 9.2). `healFromDamage` heals the caster `pct`% of each hit's damage as that hit lands, including any part shields absorbed (section 10.6, Multi-hit).
- `buff(stat, amount, s)`
- `reduce(stats, pct, s)`: lowers Armor and/or Magic Resist
- `untargetable(s)`
- `stunImmune(s)`
- `dashAdjacentTo(unit)`: the step's later effects, and the ability's later steps, land when the dash arrives (sections 10.4 and 10.6)
- `dashThroughLine`: with a `line(n)` selector; the step's other effects land on each enemy as the charge reaches its hex (sections 10.4 and 10.6)
- `summon(unitId, count)`: placed like Orc trait grunts (section 12.3), each on a free hex next to the caster on its own half, otherwise the nearest free hex on its own half. A summon with no free hex on its own half doesn't appear.
  - Neighbours are tried in the caster's perspective direction order. The fallback takes the free hex nearest the caster, then the section 5 tie-break.
  - A summon takes the team's next action slot and the next id (section 6.3), and acts from the next tick.
- `delay(s, steps)`: a step of its own that runs `steps` `s` seconds after the end of the wind-up, through the queue (section 10.6)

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

**Dashes** (abilities' dashes and charges, and the Burglar leaps and Rider charges at tick 0, section 12.3):
- The destination is chosen and **claimed** at once: from then on it isn't free to any other unit, for moving, dashing or summoning. A dash from an ability is chosen at the cast and sets off at the end of the wind-up; the caster stays on its own hex until then (section 10.6).
- When the dash sets off, the unit's hex becomes the destination and its old hex is freed, as when a move starts (section 11).
- It arrives `ceil(distance × 30 / 6)` ticks later: 5 ticks per hex, at `MOVEMENT.dashHexesPerSecond` (6).
- A stun doesn't stop a dash under way, nor what lands when it arrives. A stun during an ability's wind-up interrupts the cast before its dash sets off, and frees the claimed destination at once (section 10.6, Interrupts).
- `dash` is emitted when the destination is claimed. A unit that stays put emits nothing.

**dashThroughLine(n)**
- The destination is the farthest free hex among the first `n` line hexes, or the caster's own hex if none is free.
- The charge strikes every enemy on those `n` hexes as it reaches each one, including any beyond the destination (section 10.6).

**Free hex:** on the board, with no living unit on it and not claimed by a moving or dashing unit, nor by a dash still winding up.

### 10.5 Ability parameters

The same numbers as `design.md` section 5, written as selectors and effects. Wind-up and delivery are timed in section 10.6; "dash" and "charge" mark a `strike` timed by its `dashAdjacentTo` or `dashThroughLine`.

| Unit | Wind-up | Delivery | Steps |
|---|---|---|---|
| **Sam** | 0.4 s | strike | `self` and `nearestAlly`: shield 0.6 S |
| **Merry** | 0.4 s | strike | `target`: damage 1.0 D physical; reduce Armor and Magic Resist by 30% for 4s |
| **Pippin** | 0.4 s | projectile | `bounce(3, 3)` from target: damage 0.7 D physical each |
| **Beregond** | 0.4 s | strike | `target`: damage 1.0 D physical; stun 1s |
| **Háma** | 0.4 s | strike | `self`: shield 0.8 S; +30 Armor for 5s |
| **Grishnákh** | 0.35 s | strike, dash | `lowestHealthEnemy`: dash next to it; damage 1.4 D physical |
| **Sharku** | 0.4 s | strike | `target`: damage 1.0 D physical; slow 30% for 3s |
| **Gorbag** | 0.4 s | projectile | `target`: damage 0.4 D physical × 3 hits |
| **Frodo** | 0.4 s | strike | `self`: untargetable 2s; after 2s, `target`: damage 1.3 D physical |
| **Haldir** | 0.4 s | projectile | `nearestEnemies(3)`: damage 0.7 D physical each |
| **Faramir** | 0.4 s | projectile | `farthestEnemy`: damage 1.5 D physical |
| **Gamling** | 0.4 s | strike | `alliesWithin(2)`: +30% Attack Speed for 4s |
| **Balin** | 0.4 s | strike | `self` and `adjacentAllies`: shield 0.6 S each |
| **Lurtz** | 0.4 s | projectile | `line(edge)` through target: damage 1.0 D physical to each enemy |
| **Radagast** | 0.5 s | lob | `area(1)` around target: damage 0.8 D magic; slow 25% for 3s |
| **Ringwraith** | 0.5 s | projectile | `target`: damage 1.2 D magic; stun 1.5s |
| **Bilbo** | 0.4 s | strike | `target`: stun 2s; damage 1.0 D physical |
| **Gollum** | 0.4 s | strike | `target`: damage 0.4 D physical × 3 hits; heal self for 50% of the damage dealt |
| **Gimli** | 0.4 s | strike | `adjacentEnemies`: damage 0.9 D physical; `self`: shield 0.6 S |
| **Boromir** | 0.4 s | strike | `alliesWithin(2)`: +25 Armor and Magic Resist for 5s; `self`: shield 1.0 S |
| **Éomer** | 0.4 s | strike | `line(4)` through target: damage 1.0 D physical |
| **Éowyn** | 0.4 s | strike | `self`: shield 0.6 S; `target`: damage 1.2 D physical, ×2 against Nazgûl-origin targets |
| **Uglúk** | 0.4 s | strike | `self`: shield 1.0 S; stun immunity for 4s |
| **Khamûl** | 0.35 s | strike, charge | `dashThroughLine(3)`: damage 0.9 D magic; slow 25% for 3s |
| **Legolas** | 0.4 s | projectile | `target`: damage 0.3 D physical × 5 hits; each hit can crit |
| **Elrond** | 0.5 s | strike | `lowestHealthPctAllies(2)`: heal 1.0 H; +30 Magic Resist for 4s |
| **Aragorn** | 0.4 s | strike | `target`: damage 1.3 D physical; `alliesWithin(2)`: +25% Attack Damage for 4s |
| **Théoden** | 0.35 s | strike, charge | `dashThroughLine(3)`: damage 1.0 D physical; stun 1s |
| **Dáin** | 0.4 s | strike | `adjacentEnemies`: damage 0.9 D physical; stun 1.5s |
| **Saruman** | 0.5 s | lob | `area(1)` around `farthestEnemy`: damage 1.2 D magic |
| **Gothmog** | 0.4 s | strike | `summon(orc-grunt, 2)` (placement in section 10.3); Orc-origin `alliesWithin(2)`: +25% Attack Damage for 5s |
| **Gandalf** | 0.6 s | strike | `area(2)` around target: damage 1.0 D magic; stun 2s |
| **Galadriel** | 0.6 s | strike | `allAllies`: shield 0.5 S; `enemiesWithin(3)`: damage 0.8 D magic |
| **Witch-king** | 0.35 s | strike, dash | `highestHealthEnemy`: dash next to it; `adjacentEnemies`: damage 1.0 D magic; slow 30% for 3s. **Passive:** takes 50% less damage from Gondor- and Rohan-origin sources, except Éowyn |
| **Treebeard** | 0.5 s | lob | `area(1)` around `bestClusterHex(1)`: damage 1.0 D physical; stun 1.5s |
| **Sauron** | 0.5 s | strike | `cone`: damage 1.2 D physical; stun 1s |

### 10.6 Wind-up and delivery

Every ability has a wind-up and a delivery (section 10.5; monsters' in section 7.6). The numbers are in `data/rules.ts` (`ABILITIES`, `MOVEMENT`, `ATTACKS`), and each ability's own in its definition in `data/units.ts` or `data/monsters.ts`, all in seconds.

**Ticks**, for a cast on tick `t`:

- **Wind-up** `W = Math.round(windupSeconds × 30)`: 0.35 s is 11 ticks (10.5, rounded up), 0.4 s is 12, 0.5 s is 15 and 0.6 s is 18.
- **Release** at `t + W`: the wind-up ends, effects at the strike land, projectiles and lobs leave, and a dash or charge sets off.
- **The caster's part** ends at the release, or when its dash arrives, or when its charge reaches its last hex, or, for a step with several hits, when the last of them is struck or loosed (Multi-hit below).
- **Ready** at the end of the caster's part plus the recovery, `Math.round(ABILITIES.recoverySeconds × 30)` = 3 ticks (0.1 s). The caster acts again on that tick.
- **Projectile flight:** `ceil(d × 30 / 12)` ticks for `d` hexes (`ATTACKS.projectileHexesPerSecond`, as ranged attacks).
- **Lob flight:** `Math.round(ABILITIES.lobSeconds × 30)` = 23 ticks (0.75 s is 22.5, rounded up), whatever the distance.
- **Dash or charge:** `ceil(d × 30 / 6)` ticks for `d` hexes, so 5 a hex (`MOVEMENT.dashHexesPerSecond`).

A test checks these tick counts, since they are what `Math.round` gives on the data's decimals. With the common 0.4 s wind-up, a strike leaves the caster busy for 15 ticks, as long as a cast did before wind-ups.

**At the cast** (tick `t`, as the caster acts, section 6.4, step 4):
1. Mana resets to 0.
2. Each step that isn't delayed selects in turn, and what it selects is locked: units for unit selectors, hexes for hex selectors (section 10.3). A dash or charge chooses and claims its destination (section 10.4), and the steps after it measure from that hex, as if the caster stood there: the Witch-king's `adjacentEnemies` are the hexes round where he will land.
3. The `cast` event is emitted, with what each step locked and when it lands (section 14), then the `dash` event of any dash or charge.
4. The landings go into the queue (section 6.4, step 2), after the cast's setting off and leaving: first the dash's or charge's departure and each projectile's or lob's leaving, each of which happens only if the caster is alive when it resolves; then the steps' landings in step order, and within a step in the selection's order (for a charge, hex by hex from the caster); then Athelas, then any delayed steps. So entries due on one tick resolve in that order.

**During the wind-up** the caster is busy and stays on its hex.
- A stun that takes hold in the wind-up interrupts the cast (Interrupts below).
- If the caster dies before the release, the ability does nothing more: nothing lands, no dash or charge sets off and its claim is freed, Athelas doesn't heal and delayed steps don't run. The mana stays spent.

**Interrupts.** A cast on tick `t` is **interrupted** by a stun that takes hold on its caster on any tick from `t` to `t + W − 1`, the ticks of the wind-up.
- **Takes hold:** the stun is put on the caster, with its `status` event. A stun that stun immunity blocks (section 12.1), from Miruvor, Uglúk's Bred for war or anything else, emits nothing and interrupts nothing. A unit is never stunned as it starts a wind-up, since a stunned unit doesn't cast, so any stun that lands in a wind-up and isn't blocked takes hold.
- **The release tick** isn't in the wind-up. A stun that lands on `t + W` doesn't interrupt the cast, whether it resolves before or after the release in that tick's queue: the ability goes off, and the stun holds the caster once it is ready, as below. So whether a cast is interrupted depends only on ticks, never on the order within one.
- In practice the first such tick is `t + 1`: stuns land through the queue or at tick 0, never in the act step in which a unit casts (section 6.4).
- **What an interrupt does,** at once as the stun takes hold, before the stunning step's next effect or the next entry in the queue:
  1. The `interrupt` event is emitted, right after the stun's `status` event (section 14).
  2. The caster's mana goes back to its max mana, what it spent at the cast. This is not a mana gain, so the rule of no mana while casting doesn't stop it.
  3. Everything of the cast still in the queue is dropped: the dash's or charge's departure, the projectiles and lobs leaving, every landing, Athelas and the delayed steps. All of it is due on the release or later, so none of it is due on the tick of the interrupt. Nothing of it happens, and it emits no more events. The crit rolls its landings would have made (Flurry's, Sting's) are never made, as for a caster that dies in its wind-up; the interrupt itself takes nothing from the generator.
  4. Its locks lapse, and the destination its dash or charge claimed is free again from then on (section 10.4), so another unit can move onto it later that tick. The caster stays on its own hex.
  5. The caster is no longer busy or casting from that tick, so the stun alone holds it. The `cast` event's `releaseTick`, `readyTick` and `aims`, and the `dash` event of its dash or charge, no longer hold.
  6. It keeps its target, including one its ability made its target at the cast (section 8, Abilities), and its attack cooldown is unchanged.
- **While stunned,** the caster is at full mana. What it would gain, from damage taken or the Istari trait, is lost to the cap (section 10.1), as for any unit at full mana.
- **When the stun ends,** on its `expiresTick`, the caster casts at its first act, as any unit at full mana that isn't stunned or busy does (section 10.1): a new cast with its own wind-up, which chooses and locks afresh from where things then stand, and its own `cast` event. A stun that takes hold in that wind-up interrupts it too; each interrupt costs the caster only the time it spent winding up.
- **Several stuns:** the first that takes hold interrupts the cast. Later ones on the stunned caster extend the stun only if they last longer (section 12.1) and interrupt nothing more, as there is no cast left to interrupt.
- **Not interrupted:**
  - anything from the release on: a dash or charge under way and what lands when it arrives or reaches each hex, the later hits of a multi-hit step, delayed steps (Frodo's strike), and projectiles and lobs that have left. A stun still stops the caster acting once it is ready, as any stun does;
  - Rider charges and Burglar leaps at tick 0, which aren't casts and have no wind-up (section 12.3);
  - basic attacks: a melee blow already swung still lands (section 9).
- **Counting casts:** a cast counts as one only once it goes off at its release. An interrupted cast triggers nothing that comes after a cast (Athelas, section 12.4), and anything that counts casts counts only those that went off. Nothing in the game counts casts today.
- **With a death:** if the step that would stun the caster kills it first, the stun skips it (section 10.3), so the cast isn't interrupted: the caster died in its wind-up, and its mana stays spent, as above. A caster that is interrupted and then dies is simply dead.

**Example:** Gandalf casts You shall not pass on tick 200. His wind-up is 18 ticks, so the release would be on 218. Beregond's Shield bash lands on him on 210, stunning him until 240: the `status` event, then `interrupt`, both on 210. Gandalf's mana is full again, nothing of the cast lands, and he isn't busy. On 240 the stun ends and he casts again, choosing his target and area afresh, and releases on 258, unless he is stunned again before then. Had the bash landed on 218, his ability would have gone off that tick and the stun would have held him from his ready tick, 221, to 248.

**When a step lands**, its damage, heals, shields and statuses are worked out on that tick, from the caster's stats and the target's then (or the caster's as they were when it died, for a projectile or lob in flight), with that tick's overtime; shields and statuses last from that tick. Sting's crit rolls are made then. The step reaches:
- a **locked unit** if it is still alive and, for an enemy, still targetable, wherever it now stands; otherwise that unit is missed. A locked ally doesn't need to be targetable. Abilities don't check range, as before.
- on a **locked hex**, the units of the step's side standing on it then: targetable enemies for enemy selectors, living allies for ally selectors (and only Orcs for Gothmog's). A unit stands on the hex it has claimed (section 11), so one in the middle of a move stands on its destination. A unit that has moved out of the hexes is missed, and one that has moved in is reached.
- each unit at most once per step, even if it moves on into a later hex of a line or charge.

**Deliveries**

| Delivery | When it lands |
|---|---|
| `strike` | At the release. After a `dashAdjacentTo`, when the dash arrives. With `dashThroughLine`, as the charge reaches each hex (below). |
| `projectile` | It leaves at the release at 12 hexes a second. Distances `d` are measured at the cast, so every landing tick is known then. **Units:** one projectile per locked unit, which follows it wherever it goes, as a ranged attack does (section 9), and lands at `release + ceil(d × 30 / 12)`, `d` from the caster to that unit. With several hits (`hits`), each is its own projectile, the next leaving 3 ticks after the one before (Multi-hit below). **Bounce:** one projectile hopping along the locked chain: hop `k` lands at `release + ceil((d₀ + … + d_k) × 30 / 12)`, `d₀` from the caster to the first unit and each later `d` from one unit to the next. A hop whose unit is missed does nothing, and the rest still fly. **Line:** one projectile flying along the locked hexes, reaching each at `release + ceil(d × 30 / 12)`, `d` its distance from the caster. |
| `lob` | It leaves at the release and lands on all its locked hexes 23 ticks later, whatever the distance. |

- **The caster and its allies:** steps that select the caster or its allies always land as a `strike`, whatever the ability's delivery. A delivery is how an ability reaches enemies.
- **In flight:** a projectile or lob that has left still lands if the caster dies, as a ranged attack does (section 9).
- `projectile` goes with unit selectors and lines, and `lob` with hex selectors; a `lob` ability with a step on enemies chosen by a unit selector is invalid data.

**Multi-hit** (`damage` with `hits` above 1: Volley, Flurry, My precious):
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

**Charges** (`dashThroughLine` with `line(n)`):
- At the cast, the line's `n` hexes are locked (on the board or off it) and the destination is chosen and claimed (section 10.4). The charge sets off at the release.
- It reaches the line hex at distance `i` from the caster at `release + 5i`, for `i` from 1 to `n`, and the step's other effects land then on the targetable enemies standing on that hex. It rides through the units on the way, and strikes those on hexes past its destination from where it stops, as if ramming them.
- The caster's hex becomes its destination at the release, and it arrives at `release + 5 × distance(from, to)`. Its part ends when the charge reaches its last hex, at `release + 5n`, wherever it stopped.
- If the caster dies during the charge, the hexes it hasn't reached aren't struck.

**Delayed steps** (`delay(s, steps)`) are due `Math.round(s × 30)` ticks after the release, so Frodo strikes as his untargetability ends. They select when they run, not at the cast, and land at once, with no wind-up or delivery of their own. They don't run if the caster has died by then.

**Athelas** heals at the release, after the effects that land then, and not if the caster died during the wind-up or its cast was interrupted (section 12.4).

**Busy and mana:** the caster is busy from the cast until it is ready, or until it is interrupted. It gains no mana from any source on ticks `t` to `ready − 1`, the Istari trait's included (section 12.3), or for an interrupted cast to the tick it is interrupted. The attack cooldown is unchanged.

**Example:** Théoden casts on tick 100, with an enemy on the second hex of his line and the third hex free. He locks the 3 line hexes and claims the third. His wind-up is 11 ticks, so on tick 111 he sets off and his hex becomes the third; the charge reaches the first hex on tick 116, the second on 121 (striking and stunning the enemy there, if it is still on it), and the third on 126, when he arrives. He is ready on tick 129.

---

## 11. Movement

- A unit out of range of its target moves one hex at a time. Each move takes 15 ticks, and the unit is busy for that time: a move started on tick `t` arrives on tick `t + 15`, when the unit acts again.
- **Pathfinding:**
  - Breadth-first search over free hexes from the unit's hex.
  - Neighbours are visited in perspective direction order.
  - The goal is the first hex found, at the smallest depth, that is within Range of the target.
  - The unit moves to the first hex on that path.
- **Claiming:** when a move starts, the unit's position becomes the destination immediately. The old hex is freed and the new hex is occupied, so two units can never move onto the same hex. The renderer animates over the 15 ticks. A hex claimed by a dash or charge (section 10.4), including one still winding up, isn't free either, so pathfinding goes round it.
- **Re-planning:** the path is recomputed at every move, because targets move.
- **No path:** see section 8.

---

## 12. Statuses, traits, items, Gifts and rings

### 12.1 Statuses

| Status | Rule |
|---|---|
| Stun | No moving, attacking or casting. A new stun extends the current one only if it lasts longer. A stun that takes hold during a wind-up interrupts the cast: nothing of it happens and its mana goes back to max (section 10.6, Interrupts). A move already in progress completes, and so does an ability that has gone off at its release: a dash or charge, later hits, delayed steps, and projectiles and lobs in flight, with all that lands from them (section 10.6). A melee blow already swung still lands (section 9). |
| Stun immunity | New stuns are ignored, so they interrupt no wind-up either; a stun already in place runs its course. A new one extends the current one only if it lasts longer. |
| Slow | Only the strongest active slow applies. |
| Armor / Magic Resist reduction | Only the strongest active reduction per stat applies. |
| Buff | Buffs add together; each has its own duration. |
| Shield | Separate instances, each with its own amount and expiry. Damage takes the earliest-expiring shield first, then the oldest (section 9.1). |
| Untargetable | Can't be chosen as a target. Enemies currently targeting it drop it at once and choose again when they next act. While it lasts, projectiles and melee blows at it are wasted, and enemy abilities that locked it miss it (sections 9 and 10.6), apart from the Eye's Nazgûl's blows at the Ring's bearer (section 12.6). A new one extends the current one only if it lasts longer. |

- **Timing:** a status applied on tick `t` for `s` seconds has `expiresTick = t + Math.round(s × 30)` and is removed at the start of that tick (section 6.4, step 1). A unit stunned for 1 s on tick 10 acts again on tick 40. A status or shield from an ability is applied when the ability lands on the unit, not at the cast (section 10.6).
- **Stats** are recomputed whenever a buff, slow, or Armor or Magic Resist reduction starts or ends (section 7.4). An attack's cooldown uses the Attack Speed at the moment it fires.
- **Shields** are cut in overtime (section 6.1), then rounded to a whole number when applied (section 4). A shield that rounds to 0 isn't added.
- **Overtime** shortens stuns and slows applied in it (section 6.1).

### 12.2 Trait counting

- At tick 0, count **distinct unit ids** per trait among non-summon units. Each unit counts once per trait however many copies are on the board.
- Each crest Gift adds one to its trait's count, if the count is at least 1 (section 12.5).
- A unit id also counts towards Nazgûl if a copy of it on the board wears a Ring of the Nine (section 12.7).
- The highest breakpoint reached is active.
- Trait values do not scale with Ability Power.
- `teamTraitCounts(units, gifts)` gives these counts for a team's units (anything with a `unitId` and `items`, so placements or a player's owned units) and Gifts, and `traitLevelsOf(counts)` the active trait level of each trait. A fight takes its teams' traits from them (`teamSetup` in `combat/fighters.ts`), and the client's trait tracker shows them (`game-spec.md` section 12), so the two always agree. Both are exported from the package.

### 12.3 Trait behaviour

Numbers are from `design.md` section 4. Where a trait lists several values, they apply at each breakpoint in turn.

| Trait | When | Behaviour |
|---|---|---|
| Hobbit | Tick 0; targeting | Hobbits gain flat max Health and start at full Health. The targeting rule is in section 8. |
| Elf | Static | Elves gain Attack Speed %; at 4, also +20% Dodge. |
| Dwarf | Static; damage | Dwarves gain flat Armor and a damage amp against Large targets. |
| Gondor | Tick 0 | All allies placed in their team's row 3, Gondor or not, gain flat Armor and Magic Resist for the whole fight. Summons don't. |
| Rohan | On death | When a non-summon Rohan unit dies, every other living Rohan ally gains a permanent Attack Speed % buff (stacks). Right after the `death` event, each buff emits a `status` event with `expiresTick` null. |
| Istari | Every 30 ticks | Istari gain the trait's mana per second in one go, on ticks 30, 60, 90, …, in action order. A unit that is casting on that tick gets none: from its cast tick until it is ready again, wind-up and recovery included (section 10.6). |
| Orc | Tick 0 | Spawn 1 / 2 / 4 grunts. Spread them round-robin across Orc units in action-slot order, each on a free hex next to that Orc on its own half. Otherwise use the nearest free hex on its own half. |
| Nazgûl | Continuous | Enemies within 2 hexes of any living Nazgûl are slowed. It doesn't stack with itself; the strongest-slow rule applies. It is updated at the start of each tick (section 6.4, step 1) and at the end of tick 0, emits no events, and shows in the unit's stats. |
| Ent | Every 30 ticks | Treebeard heals 2% of max Health, in action order with the Istari. He is Large. |
| Dark Lord | Damage | Allies with Orc or Nazgûl origin, including grunts, get a +15% damage amp. Sauron is Large. |
| Guardian | Tick 0 | Guardians gain a shield that lasts 8 seconds. |
| Archer | On attack | Each basic attack an Archer fires gives it an Attack Speed % stack for the rest of the fight, up to 15 stacks. Each stack emits a `status` event with `expiresTick` null. |
| Rider | Tick 0 | Each Rider picks its target (section 8, so the nearest enemy) and dashes next to it (section 10.4), with no wind-up: it claims its destination and sets off at tick 0, its hex becoming the destination at once, and arrives `5 × distance` ticks later. If the destination is next to the target, the bonus physical damage lands when it arrives, through the queue, on that target if it is still alive and targetable, wherever it now stands, and if the Rider is still alive, since one that dies on the way never arrives; a Rider already next to its target doesn't move and deals it at once, at tick 0. This trait damage can't crit or be dodged. A stun doesn't stop the charge or its damage. The Rider is busy until it arrives plus 3 ticks (`MOVEMENT.dashRecoverySeconds`, 0.1 s), even if it couldn't move. |
| Burglar | Tick 0; targeting | Each Burglar picks its target (section 8, so the farthest enemy) and leaps next to it (section 10.4), as a Rider charges: no wind-up, setting off at tick 0 and arriving `5 × distance` ticks later. It is busy until it arrives plus 3 ticks, even if it couldn't move. Burglars gain Crit Damage and use farthest-enemy targeting. |
| Captain | Damage | A unit, summons included, that deals damage while standing next to a living allied Captain (not itself) gets the damage amp. It is checked when the damage is dealt, from the unit's hex at that moment. Several Captains don't stack. |
| Sorcerer | Static | Sorcerers gain flat Ability Power. |

### 12.4 Items

Numbers are from `design.md` section 6, in `data/items.ts`.

- **Holding items:** a placed unit's `items` lists up to 3 item ids, components, combined items or Rings of Power (section 12.7). Monsters carry none, and summons have none. The sim doesn't combine anything: two components on a unit are just two components.
- **Stats:** each item adds its stats to the unit's bonuses for the whole fight, like static trait bonuses (section 7.4). A combined item's stats are both its components' stats plus any of its own.
- **Copies:** every copy of an item on a unit works on its own. Two Black Arrows are a 60% amp, two Gronds give two stacks per attack, two Herugrims trigger twice.
- **Values** don't scale with Ability Power or star level.
- **Item damage** (Oakenshield, Dragon-helm) runs the damage pipeline (section 9.1) with kind `item`. It can't crit or be dodged.
- **Fight-long buffs** from items (Andúril, Orcrist, Herugrim, Grond, King's Banner) are buffs that last the rest of the fight. Each emits a `status` event with `expiresTick` null.

| Item | When | Behaviour |
|---|---|---|
| Andúril | On a kill | When the holder deals the damage that kills a unit, it gains +15% Attack Damage for the rest of the fight. |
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
| Phial of Galadriel | Continuous | Enemies within 2 hexes of any living holder have their Magic Resist reduced by 30%. It is a Magic Resist reduction, so only the strongest one counts (section 12.1). It is updated with the Nazgûl slow, emits no events, and shows in the unit's stats. |
| Ent-draught | Static | Its stats include +300 Health. |
| Athelas | After a cast | At the release of the holder's ability, the end of its wind-up, after the effects that land then, the ally with the lowest Health % at that tick, the holder included, heals 200. It doesn't wait for projectiles, lobs, dashes or charges, and doesn't heal if the holder died during the wind-up or its cast was interrupted (section 10.6). The tie-break is `lowestHealthPctAllies`'s (section 10.3). |
| Wizard's Staff | Static | Its stats include +40 Ability Power. |

- **Order:** where several items act at once, they act in the order the unit holds them. Every second, a unit does its Istari mana, then its Ent healing, then its items, then its team's Hands of the King, before the next unit.
- **Low Health:** Orcrist and Herugrim check after every damage the holder takes, not after a heal or a shield expiring.

### 12.5 Gifts of Lothlórien

Gifts are in `data/gifts.ts`, from `design.md` section 9. `CombatInput.gifts` lists each team's Gifts. The sim acts on the ones below and ignores the rest, which act outside the fight (`game-spec.md` section 9.10).

- **The team's units** are its non-summon units, placed at the start. The front row is the team's row 3 and the back row its row 0, where the units are placed.
- A team has each Gift at most once in a game, but the sim stacks copies like items.
- Values don't scale with Ability Power or star level. Stats are added to the units' static bonuses, like items.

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
- **Invisibility:** at tick 0 (section 6.2, step 4) the bearer becomes untargetable for 3 seconds.
- **Burden**, from drawback level 4: the bearer's max Health is lowered by 5% per point above 3, when it is created, after every other bonus: a flat bonus of `−round(max Health × pct / 100)`. It starts at full Health.
- **Grip**, from drawback level 7: heals and shields from any source other than the bearer itself do nothing to it, and emit no event.
- **Betrayal**, at drawback level 9: for the first 3 seconds (ticks 1 to 90), the bearer neither casts nor moves, nor chooses an enemy target. When its cooldown is up and an ally (not itself) is within its Range, it attacks the nearest ally, by the section 5 tie-break, as a basic attack (section 9). Otherwise it waits.
- **The Eye's Nazgûl:** when one team has a bearer and the other team placed at least one unit that isn't a monster, the other team gets the summon `eye-nazgul` at tick 0, step 5, after its grunts.
  - It is placed like a summon of the bearer (section 10.3), but on its own team's half: the first free hex next to the bearer on that half, in its team's neighbour order, otherwise the free hex on its half nearest the bearer. It doesn't appear if its half is full.
  - Nazgûl origin, no classes and no ability. It counts as a living unit, like a grunt, but not for traits or player damage.
  - Health 500 + 100 per point of Corruption, Attack Damage 40 + 10 per point, Attack Speed 0.8, Range 1, Armor and Magic Resist 30.
  - While the bearer is alive, the bearer is its target, even while untargetable. Its attacks on the bearer land as usual: its blows aren't wasted for the bearer's invisibility (section 9). Once the bearer dies, it targets like any unit.

### 12.7 Rings of Power

Rings of Power are items in `data/items.ts`, from `design.md` section 9. A placed unit wears one by listing it in its `items`, where it counts towards the 3 items. A unit wears at most one Ring of Power. The rings have no stats; the sim acts on the Three and the Nine, and the Seven act outside the fight (`game-spec.md` section 9.12).

- **Kin:** on a bearer whose origin is Elf or Istari, the Three's Attack Speed, shield and heal are 150% of those listed.
- Values don't scale with Ability Power or star level.

| Ring | When | Behaviour |
|---|---|---|
| Narya | Continuous | Allies within 2 hexes of a living bearer, the bearer and summons included, gain +20% Attack Speed. With two Naryas on a team, only the strongest counts. It is updated with the Nazgûl slow, emits no events, and shows in the unit's stats. |
| Nenya | Tick 0; every 6 seconds | At tick 0 (section 6.2, step 4) and on ticks 180, 360, 540, …, the bearer and its allies within 2 hexes, in action-slot order, gain a 120 shield that lasts 6 seconds. |
| Vilya | Every 2 seconds | On ticks 60, 120, 180, …, the ally with the lowest Health %, the bearer included, heals 80. The tie-break is `lowestHealthPctAllies`'s (section 10.3). |
| Ring of the Nine | Trait counting; continuous; damage | The bearer is a Nazgûl as well as its own origin, for everything that asks whether a unit is a Nazgûl: trait counting (section 12.2), the Nazgûl slow it spreads, the Dark Lord amp, Éowyn's bonus against Nazgûl and The Fellowship's origin count. While `CombatInput.oneRingCorruption` is set, the bearer gets a damage amp of 5% per point of it (section 9.1). |

- **Order:** Nenya and Vilya act among the unit's items, in the order it holds them (section 12.4).
- **Grip:** Nenya's shields and Vilya's heals don't reach the One Ring's bearer at Grip unless it wears the ring itself (section 12.6).

---

## 13. End of combat and result

- After every death, if a team has no living units (summons count), the fight ends immediately and the other team wins. Nothing else is processed.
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
}

interface CombatResult {
  outcome: Team | 'draw';
  survivors: { A: { unitId: string; star: number }[]; B: { unitId: string; star: number }[] };
  finalTick: number;
  events: CombatEvent[];
}

interface Combat {
  readonly tick: number;           // the last tick processed; creating the combat processes tick 0
  readonly state: CombatState;     // units, positions, health, mana, statuses (read-only for the renderer)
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
// The part of a unit's damage amp that holds for every hit (section 9.1): Dark Lord on an Orc or Nazgûl, Gifts, the One Ring's Corruption on its bearer and the Nine.
// damageAmpPct adds the Captain, Dwarf and Black Arrows to it in a fight; the client shows it on a unit's card.
function standingAmpPct(source: AmpSource, context: { traits: TraitLevels; giftAmpPct: number; oneRingCorruption: number }): number;
function ampSourceOf(origin: OriginId | null, items: ItemId[], ring: number | null): AmpSource;   // what a unit brings to it, as a fight counts it
```

The client creates the same combat, plays tick 0's events from `events`, then calls `step()` once per tick, reading `state` for health and mana bars and using events for animations.

Invalid input throws: an unknown unit id, a star level other than 1–3 (other than 1 for a monster), an unknown item id, more than 3 items, more than one Ring of Power on a unit, items on a monster, an unknown Gift id, more than one Ring bearer, a Ring on a monster, a Corruption outside 0–9 (on a bearer or in `oneRingCorruption`), a placement outside the team's half, two units of one team on the same hex, a seed that isn't an integer, or a stage below 1.

### Events

Every event has a `tick`.

| Event | Fields |
|---|---|
| `spawn` | unit, unitId, team, hex, star, summon, owner (for a summon, the id of the unit it is credited to: the Orc a trait grunt was spread to, or the caster of a `summon` ability; null for placed units and the Eye's Nazgûl) |
| `move` | unit, from, to, arriveTick |
| `dash` | unit, from, to, departTick (when the unit's hex becomes `to` and it sets off), arriveTick. Emitted when the destination is chosen and claimed (section 10.4): at the cast for an ability's dash or charge, right after the `cast` event, with `departTick` its release; at tick 0 for a Burglar leap or Rider charge, with `departTick` 0. A unit that stays put emits none. |
| `attack` | unit, target, ranged, hitTick (a melee blow's, 7 ticks after the attack, or a ranged attack's projectile's arrival; section 9). A blow or projectile that is wasted emits nothing more; one that lands emits its `dodge` or `damage` on `hitTick`. |
| `dodge` | unit (defender), source |
| `damage` | source, target, amount (the final damage, including any absorbed part), absorbed, damageType, crit, kind (`attack`, `ability`, `trait` or `item`) |
| `heal` | source, target, amount, gift (the Gift that gave it, or null; section 12.5) |
| `shield` | source, target, amount, expiresTick, gift (the Gift that gave it, or null; section 12.5) |
| `gift` | team, gift (its id), units (the units it acts on, by id in action-slot order). Emitted at tick 0 for the Gifts that act then (section 12.5, Gift events). |
| `cast` | unit, ability (its name), releaseTick (the end of the wind-up), readyTick (when the caster acts again), aims (what each step locked, below; section 10.6) |
| `interrupt` | unit (the caster), source (the source of the stun that interrupted it), castTick (the tick of the `cast` event it interrupts). Emitted when a stun takes hold in a cast's wind-up, right after that stun's `status` event (section 10.6, Interrupts). Nothing of that cast happens: its `releaseTick`, `readyTick` and `aims`, and the `dash` event of its dash or charge, no longer hold, and the caster's mana is back at max. A unit has at most one cast winding up, so `unit` and `castTick` name it. |
| `status` | source, target, status (`stun`, `stunImmune`, `untargetable`, `slow`, `reduce` or `buff`), stat (for `reduce` and `buff`, otherwise null), value (the slow or Armor or Magic Resist reduction percent, or the buff amount, otherwise null), expiresTick (null for the Rohan, Archer and item buffs that last the rest of the fight). A reduction of both Armor and Magic Resist emits one event per stat. A stun, stun immunity or untargetable that doesn't outlast the current one emits nothing. |
| `death` | unit |
| `end` | outcome |

**Aims.** A `cast` event's `aims` has one entry for each of the ability's steps that isn't delayed, in step order, so the client can show where an ability will land while it winds up and travels:

| Field | Meaning |
|---|---|
| step | The step's index in the ability's steps. Delayed steps have no aim. |
| select | The selector's kind (section 10.3): `self`, `target`, `area`, `line`, `bounce` and so on. |
| side | `enemy` or `ally`: whom the step affects. |
| delivery | How the step lands: `strike` (at the release, or when a dash before it arrives), `projectile`, `lob`, `dash` (a step with `dashAdjacentTo`, its unit the one dashed to) or `charge` (a step with `dashThroughLine`). Steps on the caster and allies are always `strike` (section 10.6). |
| units | For a unit selector, the locked units in the selection's order (section 10.3), each as `{ unit, landTick }`: the tick the step reaches it, or for a step whose unit is dashed to, the dash's arrival. Empty for a hex selector. |
| hexes | For a hex selector, the locked hexes on the board, in board coordinates, each as `{ hex, landTick }`: a line's or charge's from the caster outwards, a cone's in the order of section 10.4, others by board row, then column. Off-board hexes of a `line(n)` are left out. Empty for a unit selector. |
| hits | The number of hits of a `damage` with `hits` in the step (1 otherwise). The hits after the first reach each unit `hitGap` ticks apart after its `landTick`. |
| hitGap | Ticks between hits: 3 (section 10.6, Multi-hit), or 0 for a step with one hit. |
| centre | For `area`, the hex it is around; for `enemiesWithin`, `alliesWithin`, `adjacentEnemies` and `adjacentAllies`, the caster's hex or, after a dash, its destination. Null otherwise. |

- `landTick` is when the step would reach that unit or hex. The `damage`, `heal`, `shield` and `status` events of what it reaches come on that tick; a unit or hex it misses has none.
- If the caster dies before `releaseTick`, nothing in the cast lands, and its `dash` never sets off. If it dies during a dash or charge, nothing still to land from it does. Projectiles and lobs that have left land anyway.
- If the cast is interrupted, an `interrupt` event with its `castTick` comes before `releaseTick`, and nothing in the cast lands or sets off. Its caster's next `cast` event is a new cast with aims of its own.

---

## 15. Tests and acceptance criteria

**Hex maths**
- Offset ↔ axial conversion, distance and neighbours.
- The B mirror mapping is a rotation: it preserves adjacency and distance.
- Lines and cones produce the expected hexes.

**Movement**
- Pathing around blockers.
- No two units on one hex.
- Switching target when the current target is unreachable; waiting when nothing is reachable.

**Targeting**
- Nearest enemy, with tie-breaks.
- Hobbit rule, including the fallback when every candidate is skipped.
- Burglar farthest-enemy targeting.
- Choosing again after the target becomes untargetable.

**Attacks and damage**
- Attack cooldown timing.
- Projectile travel and wasted projectiles.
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
- Istari gain mana only on ticks 30, 60, 90, …, and none if they are casting on that tick, from the cast tick to the tick before they are ready, wind-up included.
- No gain while casting, from the cast tick until the caster is ready.
- Casting at full mana, resetting to 0 at the cast, busy until ready: release plus 3 ticks for a strike, projectile or lob (15 ticks with a 0.4 s wind-up), arrival plus 3 for a dash, the charge's last hex plus 3 for a charge.

**Stars and stats**
- Derived stats for a sample unit at each star level match section 7.

**Traits**
- Each trait at each breakpoint.
- Rider charges and Burglar leaps at tick 0: no wind-up, the hex claimed and taken at tick 0, arrival 5 ticks a hex later, busy until 3 ticks after that; the Rider's damage lands on arrival, on its tick-0 target wherever it now is if it is alive and targetable, or at tick 0 for a Rider already next to it; a Horn of Helm Hammerhand stun doesn't stop it.
- Duplicate units count once; summons don't count.
- `teamTraitCounts` counts crests and the Nine's Nazgûl, never monsters, and with `traitLevelsOf` gives exactly the levels a fight's teams start with.

**Abilities**
- Ability values for a sample unit at each star level match section 10.2, and extra Ability Power scales them once (+80 Ability Power → ×1.8).
- Selector tie-breaks and order, dash and summon placement, and the same results in team B's mirrored perspective.
- Casting even out of range, waiting out a stun at full mana, skipping delayed steps of a dead caster, and never hitting untargetable enemies.
- Only abilities that say so can crit; the Witch-king's passive halves damage from Gondor and Rohan sources other than Éowyn.
- Healing stops at max Health, and the `heal` event reports only the Health restored.
- Gothmog's grunts go next to him on his own half, fall back to the nearest free hex on his half, and don't appear when his half is full.
- One scripted scenario per unit, checking targets, damage and statuses, and the ticks they land on.

**Ability timing**
- Every ability's and monster ability's wind-up and delivery match sections 10.5 and 7.6, and the tick counts match section 10.6: wind-ups of 11, 12, 15 and 18 ticks, a 3-tick recovery, a 23-tick lob, 5 ticks a hex for dashes and charges.
- Nothing lands at the cast: a strike's effects land at the release, a projectile at `release + ceil(d × 2.5)` with `d` from the cast, following a target that has moved, and a lob 23 ticks after the release.
- A caster killed during its wind-up: nothing lands, no dash or charge sets off and its claimed hex is free again, no Athelas, no delayed steps, and its mana stays spent.
- A projectile or lob that has left lands after its caster dies, with the caster's stats at its death; a dash's or charge's effects still to land don't.
- Locked single targets: one that has died or become untargetable by the landing is missed, and a missed bounce hop doesn't stop the later ones; one that has moved away is still reached, out of range or not.
- Locked hexes (area, line, cone, within, adjacent): an enemy that moves out before the landing is missed, and one that moves in is reached; a unit in the middle of a move counts on its destination; each unit is reached at most once per step.
- Haldir's three arrows land on their own ticks by distance; Pippin's hops land at cumulative distances; Lurtz's arrow reaches each line hex by its distance; Gorbag's and Legolas's arrows leave 3 ticks apart and land 3 ticks apart, and Gollum's stabs land 3 ticks apart, healing him from each; the caster is busy until its last hit has gone, a caster that dies loses the hits not yet struck or loosed, and the hits stop when the target dies.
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
- A stun on the release tick doesn't interrupt, whether its landing resolves before or after the caster's release in the queue; a stun after the release doesn't either: a dash or charge goes on, the later hits of Volley, Flurry and My precious are still struck or loosed, Frodo's delayed strike still comes, and projectiles and lobs land. The stun holds the caster from its ready tick.
- A stun-immune caster (Miruvor, a recast Bred for war) isn't interrupted, and emits no `status` or `interrupt`.
- Several stuns in one wind-up give one `interrupt`; a caster stunned again in its next wind-up is interrupted again, with its mana back at max each time.
- A step that kills the caster before its stun lands gives a death in the wind-up, with the mana spent, not an interrupt.
- While stunned after an interrupt, mana from damage taken and the Istari trait is lost to the cap.
- Rider charges and Burglar leaps at tick 0 aren't interrupted by tick 0's stuns (Elven Rope, Horn of Helm Hammerhand).
- **Existing tests this changes,** on purpose: in `test/ability-timing.test.ts`, "a caster interrupted", the cases "isn’t interrupted by a stun during its wind-up" and "dashes and strikes on arrival though stunned during its wind-up and its dash" now expect the opposite, an interrupt, and are rewritten as tests of it. Every fight in which a stun lands in a wind-up plays out differently from that tick, so `test/golden.test.ts`'s hashes of fights and of bot games change, and any scripted scenario or client test built on a real fight (`packages/client/test/animation.test.ts`, `effects.test.ts`, `playback.test.ts`) in which a stun lands in a wind-up needs its pinned events checked. Fights with no stun in a wind-up don't change.

**Monsters**
- No traits for monsters, while the units next to them keep theirs.
- Only 1★; the Balrog's growth per stage; Dwarf bonus damage against Large monsters.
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
- A Ring of the Nine counting towards Nazgûl, spreading the slow, getting the Dark Lord amp and Éowyn's bonus, and its damage amp by the One Ring's Corruption.
- The Seven change nothing in the fight; two Rings of Power on a unit and a bad `oneRingCorruption` throw.

**End of combat**
- A team wipe ends the fight immediately.
- Draw at the time limit.
- Overtime: each full second adds 10% Attack Speed, and cuts healing and shields received and the duration of new stuns and slows by 10%, up to 70%; other statuses keep their duration.
- Survivor list excludes summons.

**Determinism**
- The same input gives an identical event log; compare a hash of the log.
- A different seed can give a different result when crits or dodges are involved.

**Fairness**
- A board fighting its own mirror wins close to 50% over 1,000 seeds: between 45% and 55% of the fights that aren't draws, for each test board.

**Performance**
- A 9 v 9 fight to completion should take well under 10 ms in Node, so bots can run thousands of games for balancing.
