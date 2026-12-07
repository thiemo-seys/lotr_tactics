# Content checklist

When a new unit, trait, item, Gift of Lothlórien, monster or summon is done, and the complexity budget it has to fit. `CLAUDE.md` (Agents) says who does each part; this says what "done" means for each kind of content, with the files and commands in this repo. It applies to changed content too, for the parts the change touches, and to each slice of `roster-plan.md`. Terms are used as `glossary.md` defines them.

Content is **done** when every line of its kind's list below holds. Work can land in several pull requests, in the order of the Agents pipeline, and each keeps `pnpm check` passing. While content is in the game but still lacks a piece the client can stand in for (a portrait, a model, a chosen ability sound, item art), or is over the budget for a reason the pull request gives, it is **pending**: it is listed in `packages/client/test/pending.ts` with why and what will close the gap, and the pull request says so. The tests skip what is listed and fail on an entry whose piece has landed, so the list only shrinks.

---

## 1. What the tests check

These run in `pnpm check`, so a gap there fails CI unless it is listed in `packages/client/test/pending.ts`:

| Check | Test |
|---|---|
| Every unit has a portrait, its 1★, 2★ and 3★ scripts and models, and an ability sound chosen in the study; every monster and summon its 1★ script and model; every item its art and a pick in `picks.json` | `packages/client/test/content.test.ts` |
| Abilities, traits and units keep to the complexity budget (section 2) | `packages/client/test/content.test.ts` |
| The models themselves: one mesh, a `team` material, a rig with its clips timed to the sim, within the size limits; 2★ gear models on the 1★ model's rig | `packages/client/test/models.test.ts` |
| Portraits are square 384 px WebP files | `packages/client/test/portraits.test.ts` |
| Item art is a standalone 64-unit SVG, different for each item, with nothing else in `public/items` | `packages/client/test/item-art.test.ts` |
| Every unit, monster and summon has a livery, every origin a faction colour | `packages/client/test/livery.test.ts` |
| Every unit has an ability sound and a level (the typecheck too: `ABILITY_SOUNDS` and `ABILITY_LEVELS` are keyed by unit id), the chosen takes as the study has them | `packages/client/test/ability-sounds.test.ts` |
| Every ability has a look, with a projectile if it flies or is lobbed; every ranged unit and monster a basic-attack shot | `packages/client/test/effects.test.ts` |
| Every ability's text reads without gaps, at every star level | `packages/client/test/abilities.test.ts` |
| Every trait's text comes from its data; every trait has an icon and a colour (the typecheck: `TRAIT_ICONS`, `TRAIT_COLOURS`) | `packages/client/test/traits.test.ts`, `icons.test.ts` |
| Every Gift's sentences come from its data | `packages/client/test/gifts.test.ts` |
| The roster's ids match `sim-spec.md` section 7.1, the units per cost and each trait's units match `design.md` | `packages/sim/test/data.test.ts` |
| Fights and bot games give the same results as before; every crest, fight Gift and PvE round is in a fight | `packages/sim/test/golden.test.ts` |

What no test can check is in the lists below: the design, the behaviour's own tests, the art's look, the bots' play, the balance run and the changelogs.

---

## 2. Complexity budget

A ceiling, not a target: most content should sit well inside it. Going over needs the user's say, recorded in `design.md` section 12 (Still to define) until it is settled, and the content listed in `pending.ts` with why. The numbers come from today's content: none of it is over them but the Witch-king's text, which is pending.

### Units

- **At most one new mechanic.** A mechanic is engine work the content needs that the sim or the game doesn't have yet: a building block (a selector or effect in `sim-spec.md` section 10.3), a status (section 12.1), a passive, a trait's rule or a rule outside fights. Everything else in the ability is built from blocks that exist. The roster plan keeps to this (New mechanics the sim needs): each new verb has one unit to bring it, and Shelob, whose poison brings Wounded with it, has a slice of her own. A passive is a mechanic, so a unit with a passive brings nothing else new; the Witch-king's is the only one.
- **At most 2 ability steps and 3 effects**, counting a dash and a delayed step's effects. Today's most are Boromir's, Éowyn's, Khamûl's, Théoden's and the Witch-king's 3, and every ability in `roster-plan.md` fits.
- **Ability text of at most 130 characters, in at most 2 lines**, as the unit card shows it: each number that grows with the star level as its three values ("270/405/608"), and a line for each sentence the card sets as its own paragraph (`describeAbility` in `packages/client/src/abilities.ts`). This is what fits the compact layout's unit card on the smallest screen, 568 × 300 (`game-spec.md` section 12, Phones and tablets: every unit's card fits before a fight without scrolling). Measured in Chromium with the card's own CSS, the ability text is 260 px wide at 12 px, about 40 characters a line, and the card before a fight, with no items, is 255 px tall with 4 lines of text in one paragraph and 276 px with 5 lines in two, in a tooltip at most 284 px tall; 130 characters in 2 paragraphs wrap to at most 5. Gimli's 129 is the longest that fits today. The Witch-king's 214, with his passive, wraps to 6 lines and a 292 px card, so it scrolls: he is pending.
- **At most 3 traits**, an origin and up to two classes: the compact card shows three traits on one line as their icons, and the roster plan has 12 such units.
- **Plain words.** The ability reads as one line of text a player understands (`.claude/agents/game-designer.md`, Readable in play), using the glossary's terms for its effects.

### Traits

- **At most 3 breakpoints.** Every class has 2/4/6; origins have 2/4/6 (Hobbit, Mordor), 2/4 (Elf, Rohan, Isengard), 2/3 (Dwarf, Gondor, Nazgûl) or 2 (Istari); a unique trait has one unit and one breakpoint, 1 (Ent, Dark Lord).
- **A spare:** at least one member more than the top breakpoint, so two players can both build the trait (`roster-plan.md`, Goals 1). The Nazgûl are the exception by design, filled by the Ring of the Nine and their crest. Every other trait but the unique ones has one.
- **One rule.** A trait gives stats, or one rule with numbers that grow by breakpoint, or both, and its rule brings at most one mechanic.
- **Text no longer than today's longest,** in words, in its tooltip (`traitInfo` in `packages/client/src/traits.ts`): its rule 36 (the Nazgûl's hunt), the sentence its levels share 22 (Rohan's tide of battle), each breakpoint's own numbers 7 (the Nazgûl's "+40%, or +80% on the Ring's bearer"), and a trait with one level its whole text 20 (the Istari's growing power). Numbers that are the same at every level go in the sentence, so each breakpoint is its numbers alone (`game-spec.md` section 12, Trait tracker).

### Items, Gifts, monsters and summons

- At most one new mechanic each, as for a unit.
- A component is stats alone; a combined item is its components' stats, with any of its own, and at most one effect, as `ItemDef` holds one.
- A monster's ability keeps to a unit's ability budget, text included; its card shows its numbers without the star levels.

---

## 3. Every kind of content

Whatever the kind, content is done when:

- **Design.** It is in `design.md`, in the section its kind's list names, in the doc's plain style, with *(placeholder)* numbers compared with like content. Each new term is in `glossary.md`, in the same change. A new building block is in `sim-spec.md` section 10.3, with its parameters (10.5), timing (10.6), events (14) and acceptance criteria (15); a rule outside fights is in `game-spec.md`; anything some players see and others don't is in `server-spec.md`; what the client shows is in `viewer-spec.md` or `game-spec.md` section 12. The game designer writes it and the design keeper checks it against the other docs.
- **Data.** Its numbers are in `packages/sim/src/data/`, as whole-number percents and durations in seconds, with no number in logic (`CLAUDE.md`, Conventions).
- **Tests.** Each new rule or mechanic has a test that would fail if it broke, written from the spec (the spec test writer), beside the tests of its kind in `packages/sim/test/`, or in a file of its own named after it, as `forge.test.ts`, `hunters.test.ts` and `stout-hearts.test.ts` are. `data.test.ts`'s counts match `design.md`.
- **Golden coverage.** A new mechanic is in a golden case (`packages/sim/test/golden.test.ts`): on one of the boards in `packages/sim/test/helpers.ts` (`BOARDS`), or a case of its own, as the One Ring's and the Rings of Power's are. The hashes are updated with `pnpm --filter @lotr-tactics/sim exec vitest run golden -u`, and the pull request says which moved and why. New content changes the pool, so the bot games' hashes move with every new unit; any other hash that moves is one the change means to alter.
- **Determinism.** Nothing in it breaks the review's first check (`CLAUDE.md`, When reviewing): no `Math.random`, time, trig or `Math.pow`; every choice among units or hexes ends in a full tie-break; geometric choices in the acting team's perspective; a random draw added to a generator stream only on purpose. The determinism auditor reviews changes to `packages/sim/src` and the browser-safe server.
- **Bots.** Bots can play it (`game-spec.md` section 11). They read units by template, Range, traits and cost, and Gifts by kind, so most content needs nothing; a rule that asks where units stand or when to start a trait gets its play in `packages/sim/src/bots/bot.ts`, its numbers in `data/bots.ts` and a test in `bots.test.ts`, as the Nazgûl's prey (`guardPrey`), the Captain's file (`captainLead`) and the forge (`dwarfEarly`) did. A change to how bots play is compared with `pnpm --filter @lotr-tactics/sim versus [games] [first seed] '[json changes]'`.
- **Balance run.** `pnpm balance 200` before and after, with the new content's rows (average place, top 4, wins) and anything else that moved pasted into the pull request. Numbers are placeholders until the balance analyst tunes them; the run is there to show nothing is broken, such as a unit nobody buys or a trait that always wins.
- **Played.** The playtester has played it in a browser (`pnpm dev`, `/play.html`), on the desktop and in an emulated phone in the compact layout, and what they found is fixed or listed in the pull request.
- **Changelogs.** A line in `CHANGELOG.md` under the unreleased version, in its area (**Units**, **Traits**, **Items**, **Gifts of Lothlórien**, **The One Ring and the Rings of Power**, **PvE rounds**), tagged **New** or **Changed**; and a **Content** line under the unreleased protocol version in `PROTOCOL-CHANGELOG.md`, since a new content id changes the protocol, raising `PROTOCOL_VERSION` in `packages/server/src/protocol.ts` if there is no unreleased version yet. A changed ability or rule is a **Fights** or **Rules** line there.
- **Roster plan.** If it is part of `roster-plan.md`, its slice's line in the plan's Status is ticked once the whole slice is done.
- **The pull request** fills in the template's content line (`.github/pull_request_template.md`) and names anything left pending.

---

## 4. A unit

1. **Design:** its row in `design.md` section 5, in its cost's table: origin, classes, template, Range if its own, ability, and wind-up and delivery (Ability timing); its traits' members in section 4; the units per cost and the pool in section 8 (Unit pool) if the tiers change. Its id in `sim-spec.md` section 7.1, and its ability in section 10.5 if that lists it.
2. **Data:** its id in `UNIT_ORDER` (`packages/sim/src/data/units.ts`), which gives the `UnitId` union and the order of `UNITS`, and its entry in its origin's file in `data/units/`: name, cost, origin, classes, template, Range, stat tweak and ability (name, `windupSeconds`, `delivery`, steps). A new template in `data/templates.ts` and its role's name in `ROLES` (`packages/client/src/tips.ts`).
3. **Sim:** a new building block, its type in `data/ability-types.ts` and its rule in `combat/abilities.ts` (selectors and placement), `combat/cast.ts` (what a cast locks and claims at the cast) or `combat/combat.ts` (effects as they land), its events in `combat/events.ts`, with tests; `data.test.ts`'s counts; golden coverage for a new mechanic.
4. **Text:** `describeAbility` (`packages/client/src/abilities.ts`) says every effect, with a phrase for a new one, and the text is within the budget; an event-log line for each new event (`log.ts`); a mark or effect for a new status or effect (`effects.ts`, drawn in `fx.ts`, its numbers in `look.ts`).
5. **Looks in a fight:** its ability's colour, and its projectile if it flies or is lobbed, in `ABILITY_LOOKS`, and its basic-attack shot in `SHOT_LOOKS` if it has Range 2 or more on a ranged template (`packages/client/src/unit-looks.ts`).
6. **Models:** three Blender 4.5 LTS scripts in `packages/client/art/units/` (`art/README.md`, Star levels): `<id>.py`, the 1★ model, rigged with its seven clips from the clip library (`art/rig.py`, `art/clips.py`) and its own `idle` and `victory` in `art/character/<id>.py` (a hyphen in the id becomes an underscore); `<id>-2.py`, the 2★ gear model on the 1★ model's rig; `<id>-3.py`, the 3★ book model. Built with `pnpm models <id>` into `packages/client/public/models/` and committed, with the unit's row in `art/README.md`'s Units table and renders in the pull request (`art/preview.py`, `art/board.mjs`); a rigged model's clips checked for clashes (`art/clash.py`). A Rider rides a horse from `art/mounts.py`; a new kind of rig follows `docs/animation-plan.md`.
7. **Livery:** its entry in `packages/client/src/livery.json`, its faction's name or a colour of its own (`viewer-spec.md` section 4).
8. **Portrait:** `pnpm portraits <id>`, into `packages/client/public/portraits/<id>.webp`, reframed in `art/portraits/framing.ts` if the bones frame it badly, after its 1★ model and its livery are done.
9. **Ability sound:** a round for it in the ability-sound study (`packages/client/art/sound-study/takes.ts`, its README), with the take picked marked `chosen`; that take copied into `packages/client/src/ability-sounds.ts`; its level measured into `src/ability-levels.ts` with `node packages/client/art/sound-study/levels.mjs`. Until a take is chosen, `ability-sounds.ts` holds a stand-in, such as the take chosen for the nearest ability, and the unit is pending.
10. **Bots, balance, changelogs and roster plan** as in section 3.

## 5. A trait

1. **Design:** `design.md` section 4, with its members, breakpoints and what each gives; its crest in section 9 (Gifts of Lothlórien: a Gold crest for a class, a Mithril one for an origin; none for a unique trait); its rule's term in `glossary.md` section 8. `sim-spec.md` sections 12.2 and 12.3 for what it does in fights; `game-spec.md` for anything it keeps across rounds, such as the forge's heat (section 5 for the player's field, 9.4 for when it changes), and `server-spec.md` for a field other players see.
2. **Data:** its id, kind, breakpoints and levels in `packages/sim/src/data/traits.ts`; its crest in `data/gifts.ts`; its members in `data/units.ts`; a Ring of Power's kin in `data/items.ts` if it changes.
3. **Sim:** counting and static bonuses in `combat/traits.ts`, the rest in `combat/combat.ts`, with a test file named after its rule; game state in `game/player.ts` and `game/game.ts`. Its crest is in the golden crests' fights without more work.
4. **Client:** its colour in `TRAIT_COLOURS` (`packages/client/src/traits.ts`), its icon in `TRAIT_ICONS` (`icons.ts`), its tooltip's text from its data within the budget (`traitInfo`), and for an origin its faction's colour in `livery.json`. Anything the trait tracker shows beyond the count, as the forge's heat, in `traits.ts` and `play/`; marks and effects for what it does in fights (`effects.ts`, `fx.ts`, `look.ts`); event-log lines (`log.ts`).
5. **Bots:** a bot weighs focus traits by the units it owns, so a trait whose worth depends on when it starts or where its units stand gets its play and tuning (section 3, Bots).
6. **Balance, changelogs and roster plan** as in section 3. A trait's new members follow section 4.

## 6. An item

Components, combined items and Rings of Power.

1. **Design:** `design.md` section 6 (Components, Combined items and their recipes, Rules), or section 9 for a Ring of Power; `sim-spec.md` section 12.4, or 12.7 for a ring; `game-spec.md` section 7.7 if it changes what a unit can hold.
2. **Data:** its id, stats, recipe and effect in `packages/sim/src/data/items.ts`; stats and recipes in `combat/items.ts`, its effect in `combat/combat.ts`, with tests in `items.test.ts` or `rings.test.ts`.
3. **Golden coverage:** an item that acts in fights on a golden board: `BOARDS.items` in `packages/sim/test/helpers.ts`, or `STACKED` or `RINGS_OF_POWER` in `golden.test.ts`.
4. **Bots:** a new component's or ring's role in `itemRoles` (`data/bots.ts`, keyed by id, so the typecheck asks for it); a combined item goes where its first component does.
5. **Client:** its tooltip from its data (`itemTip` in `packages/client/src/tips.ts`); a new component's colour in `COMPONENT_COLOURS`, a ring's in `RING_COLOURS` (`items.ts`); a mark or effect for what it does in fights.
6. **Art:** three designs for it in `packages/client/art/items/designs/`, the pick in `art/items/picks.json`, and `pnpm items` to write `packages/client/public/items/<id>.svg` (`pnpm items --gallery` to compare the designs in `art/items/gallery.html`).
7. **Balance and changelogs** as in section 3.

## 7. A Gift of Lothlórien

1. **Design:** its tier and effect in `design.md` section 9 (Gifts of Lothlórien); `game-spec.md` section 9.10 for offers, records and what it gives; `sim-spec.md` section 12.5 if it acts in fights.
2. **Data:** its entry in `packages/sim/src/data/gifts.ts`; its play in `game/player.ts`, `game/gifts.ts` or `combat/combat.ts`, with tests (`gifts.test.ts`, `gift-offers.test.ts`, `gift-records.test.ts`). A Gift that acts in fights, and a crest, are in the golden fights without more work; their hashes move.
3. **Bots:** a bot scores a Gift as a crest, a combat Gift or an economy Gift (`gifts` in `data/bots.ts`); one that is none of these needs its own score.
4. **Client:** its sentences from its data (`packages/client/src/gifts.ts`), its HUD badge if it lasts, its reward arriving if it gives something at once, and its look in fights in `GIFT_FX` (`look.ts`) if it shows there (`game-spec.md` section 12, Gifts).
5. **Balance and changelogs** as in section 3.

## 8. A monster or a summon

1. **Design:** a monster in `design.md` section 9 (PvE rounds), `sim-spec.md` section 7.6 and `game-spec.md` sections 9.7 and 9.8; a summon in `sim-spec.md` section 7.5 or 12.6 and with the ability or trait that summons it.
2. **Data:** a monster in `packages/sim/src/data/monsters.ts` and the rounds it fights in, in `data/pve.ts`; a summon in `SUMMONS` (`data/units.ts`). Tests in `monsters.test.ts`; every PvE round is in the golden fights without more work.
3. **Client:** its ability's text within the budget and its look in `ABILITY_LOOKS`, a ranged one's shot in `SHOT_LOOKS` (`unit-looks.ts`); its livery in `livery.json` (a monster its own colour, a summon its faction's).
4. **Model:** one script, `packages/client/art/units/<id>.py`, always 1★, rigged from the start with six clips, or seven with an ability (`art/README.md`, Monsters and summons; `docs/animation-plan.md`, Workflow 3), built with `pnpm models <id>`. No portrait and no ability sound: a defeat shows the round's icon for a monster, and monsters' casts are silent.
5. **Balance and changelogs** as in section 3 (**PvE rounds** in `CHANGELOG.md`).

## 9. Roster slice B

Built in the sim and the game (`roster-plan.md`, slice B): the rules are in `design.md` sections 4, 5, 7, 8 and 9, `sim-spec.md`, `game-spec.md` and `server-spec.md`, and the terms in `glossary.md`. What the client shows of it is designed in `viewer-spec.md` and `game-spec.md` section 12, in blocks marked "With roster slice B", and still to build, with the models, portraits and ability sounds `packages/client/test/pending.ts` lists. Bots value Isengard for the pits (`game-spec.md` section 11). How each piece fits the budget, with each ability's text as the unit card would show it:

| Content | New mechanic | Steps, effects | Card text (characters) | Traits | Left to do, beyond the usual lists |
|---|---|---|---|---|---|
| Gríma (new, 1-cost) | `drainMana`, with `highestManaEnemy` counted as part of it, since the selector does nothing without the drain: one, within the budget (the user's call, `design.md` section 12, item 5) | 1, 2 | "Whispers to the enemy with the most mana: 160/240/360 magic damage, and it loses 40 mana" (88) | 3: Isengard, Sorcerer, Sage | the `drain` event, its log line and its mark |
| Shagrat (new, 2-cost) | a `buff` with no `seconds`, lasting the fight | 2, 3 | "175/263/394 to adjacent enemies, and he gains +20 Armor and Magic Resist for the rest of the fight (stacks)" (107) | 3: Mordor, Guardian, Captain | |
| Olog-hai (new, 4-cost, Large) | `pull` | 1, 2 | "Seizes the farthest enemy within 3 hexes, drags it next to him and smashes it for 420/630/945" (93) | 2: Mordor, Guardian | the pull in `sim-spec.md` section 10.6 and its look; a Large model |
| Mouth of Sauron (new, 4-cost) | Despair | 1, 2 | "280/420/630 magic damage to the target and enemies next to it, and they fall into Despair for 4s: they deal 25% less damage" (123) | 3: Mordor, Sorcerer, Sage | the Despair icon and mark |
| Uglúk (changed) | none | 1, 2 | "Isengard allies within 2 hexes, Uglúk included, can't be stunned for 3s and gain +25% Attack Speed for 4s" (105) | 3: Isengard, Archer, Captain | a bow on his models, a `muzzle`, a shot look; a new ability sound round |
| Gothmog (changed) | none | 2, 2 | "Summons 2 Orc grunts; Mordor allies within 2 hexes gain +25% Attack Damage for 5s" (81) | 2: Mordor, Captain | |
| Frodo (changed) | none | 2, 2 | "Untargetable for 2s, then strikes the target with Sting for 525/788/1181, ×1.5 against Mordor and Isengard units" (112) | 2: Hobbit, Burglar | |
| Isengard (new origin, 2/4, 5 units, a spare) | the breeding pits: player state raised before the fight and read in it, one rule | | rule about 32 words, its levels' sentence and each breakpoint's "1" / "2" within the budget | | `pitsStacks` in the game, the view and the tracker; bots' `isengardEarly` and `isengardPerStack`; a faction colour; its icon; the crest moved to it |
| Mordor (the Orc origin renamed, 2/4/6, 6 units, no spare) | none | | as Orc's | | ids, names, livery faction and icon renamed; a new Mithril crest, The Black Gate (`black-gate`) |
| Sage (new class, 2/4/6, 6 units, no spare) | feeding the carry, one rule | | rule about 21 words; each breakpoint's "10" / "20" / "35" | | the `feed` event, its thread and log line; `fedUnitOf` and the tooltip line; a Gold crest, The Red Book (`red-book`) |
| Dark Lord, Istari, Hobbit (changed words) | none | | within today's | | |

Saruman, Lurtz, Sharku, Bilbo, Elrond and Galadriel change traits only. The numbers are the plan's, *(placeholders)*, compared there with their cost tiers.

## 10. Roster slice C

Built in the sim and the game (`roster-plan.md`, slice C): the rules are in `design.md` sections 4, 5, 7, 8 and 9, with the user's calls on Grace in section 12 (items 6 and 7), `sim-spec.md` (sections 1, 2, 3, 7.1, 9.1, 9.2, 10.3, 10.5, 12.1, 12.6, 14 and 15) and `game-spec.md` sections 11 and 13, and the terms in `glossary.md` sections 7 and 11. `server-spec.md` needs nothing: the slice adds no player state and nothing some players see and others don't. What the client shows of it is in `viewer-spec.md` sections 4 to 8, built, with the models and portraits; the ability sounds are still borrowed, as `packages/client/test/pending.ts` lists. Each piece goes through its kind's list above. How each fits the budget, with each ability's text as the unit card would show it, the numbers at 1★, 2★ and 3★ with 100 Ability Power:

| Content | New mechanic | Steps, effects | Card text (characters) | Traits | Left to do, beyond the usual lists |
|---|---|---|---|---|---|
| Glóin (new, 1-cost) | none: true damage, as Saruman's | 1, 1 | "Deals 180/270/405 true damage to its target." (44) | 2: Dwarf, Captain | a Dwarf model on Gimli's pattern |
| Bandobras (new, 2-cost) | none: `knockback`, as Sauron's | 1, 2 | "Deals 300/450/675 physical damage to its target and knocks it back 2 hexes." (75) | 2: Hobbit, Rider | a mounted Hobbit on a smaller horse |
| Arwen (new, 3-cost) | Grace: a status and its effect, `grace`, with the save in the damage pipeline, as Despair is a status and its effect; her selector, `lowestHealthPctAllyWithin` with `self`, came with slice A2 | 1, 1 | "Gives the ally with the lowest Health % within 2 hexes, itself included, 5s of Grace: survives fatal damage and heals 300/450/675." (130), one sentence: `describeAbility` names the caster as included, since its old words for the selector with `self` ("the unit, itself or an ally, with …") took it to 133 | 3: Elf, Rider, Sage | the `grace` status and `savedBy` (`sim-spec.md` section 14); the gem, the save and the card's Grace line; the log's lines; a mounted model on white Asfaloth |
| Alatar (new, 3-cost) | none: `bounce`, as Pippin's, with magic damage | 1, 1 | "Deals 180/270/405 magic damage to its target, bouncing to up to 3 more enemies." (79) | 2: Istari, Sorcerer | a robed model; his own livery colour, a sea blue |
| Hobbit (7 units, 2/4/6, a spare) | none | | unchanged | | |
| Elf (5 units, 2/4, a spare) | none | | unchanged | | |
| Dwarf (4 units, 2/3, a spare) | none | | unchanged | | |
| Istari (3 units, 2, a spare) | none | | unchanged | | |
| Rider (8 units, 2/4/6, two spare) | none | | unchanged | | |
| Sage (7 units, 2/4/6, a spare) | none | | unchanged | | |
| Captain (10 units), Sorcerer (8 units) | none | | unchanged | | |

The numbers are the plan's, *(placeholders)*, against like content: Glóin's 0.9 D with Beregond's 1.0 D and a stun and Háma's 0.8 D and Armor; Bandobras's 1.2 D with the 2-cost Ringwraith's 1.2 D and a silence; Alatar's 4 hops of 0.6 D with Pippin's 3 of 0.7 D; Arwen's 1.0 H with Elrond's 1.0 H on two allies at 4-cost. After the slice, Mordor and Burglar are the only traits still without a spare, until slice D, and the Nazgûl by design.

## 11. Roster slice D

Built in the sim and the game (`roster-plan.md`, slice D): the rules are in `design.md` sections 2, 4, 5, 7, 8 and 13, with the user's two calls in section 12 (items 8 and 9), `sim-spec.md` (sections 1, 2, 3, 6.4, 7.1, 9.1, 9.2, 10.2, 10.3, 10.5, 10.6, 12.1, 12.6, 14 and 15) and `game-spec.md` sections 11 and 13, and the terms in `glossary.md` sections 3, 5, 6, 7 and 11. `server-spec.md` needs nothing: the slice adds no player state and nothing some players see and others don't. What the client shows of it is designed in `viewer-spec.md` sections 2 and 4 to 8, in blocks marked "With roster slice D", and still to build, apart from her models and portrait, built as `docs/animation-plan.md` (Shelob) says, with her ability sound, as `packages/client/test/pending.ts` lists. Each piece goes through its kind's list above. How each fits the budget, with the ability's text as the unit card would show it, the numbers at 1★, 2★ and 3★ with 100 Ability Power:

| Content | New mechanic | Steps, effects | Card text (characters) | Traits | Left to do, beyond the usual lists |
|---|---|---|---|---|---|
| Shelob (new, 5-cost, Large) | the poison, `poison`, an effect with its `poison` status and damage through the queue, which brings the Wounded status with it: counted as one, as Gríma's selector is counted as part of his drain: the user's call (`design.md` section 12, item 8). Large and the stun exist | 1, 2 (stun, poison) | "Stuns its target for 1.5s and poisons it for 4s: 160/240/360 true damage a second, and it is Wounded (50% less healing)." (120), one sentence | 2: Mordor, Burglar | the `poison` and `wounded` statuses and the damage event's `poison` (`sim-spec.md` section 14); Wounded's cut in every heal (section 9.2); `describeAbility`'s words for a poison; the drops, the poison's damage numbers, the Wounded icon and the card's lines; the log's lines; the `lair` preset; her models, rigged at 1★ and 2★ on the Watcher's kind, `'large-creature'`, with 30 bones and clips all her own (`docs/animation-plan.md`), and her portrait framed by hand, built; her own livery colour, a placeholder until the user chooses it |
| Mordor (7 units, 2/4/6, a spare) | none | | unchanged | | |
| Burglar (7 units, 2/4/6, a spare, a 5-cost) | none | | unchanged | | |

The numbers are the plan's, *(placeholders)*, against like content: the poison's 0.4 D a second for 4 seconds, 1.6 D of true damage in all on one unit, with Saruman's 1.0 D true on a small area and Aragorn's 1.4 D with a heal at 5-cost, and Gandalf's 2 s stun with his 1.0 D area beside her 1.5 s; Wounded's 50% *(placeholder, chosen with the slice, since the plan gives none)* with overtime's cut of up to 70% and the Mouth of Sauron's 25% Despair, which reaches an area where Wounded reaches one unit. After the slice every non-unique trait has a spare but the Nazgûl, by design, and every cost tier 9 units.
