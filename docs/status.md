# What Is Built

Where each part of the game has got to, and where it lives: the doc and section that specify it, and its main files. The rules are in `design.md` and the specs; this file only says whether they are built, and anything about the work that no spec says, such as which study chose what. Update it in the same change that builds or changes a feature.

**State:** *built*; *chosen*, for a study's pick, which the specs now describe; *designed*, in `design.md` but not built; or *open*, neither. What is still to do is in Open, at the end.

Paths are within the package's `src/`, unless they start with `art/` (`packages/client/art/`) or `public/` (`packages/client/public/`), or are given from the repository's root.

Design is done for combat, units, traits, items, Gifts of Lothlórien, the One Ring, the Rings of Power, economy, rounds and the first game (`design.md`). The roster has 45 units and 18 traits, added in slices A1 to D.

---

## Combat simulation (`packages/sim`)

Everything in scope in `sim-spec.md` section 1 is built.

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Hex maths | built | `sim-spec.md` 5 | `hex.ts` |
| Seeded generator | built | `sim-spec.md` 4 | `rng.ts`, `sha256.ts` |
| Data files | built | `sim-spec.md` 2, 7 | `data/` |
| Stats | built | `sim-spec.md` 7 | `combat/stats.ts` |
| Combat loop: tick 0, action order, events, end of combat | built | `sim-spec.md` 6, 13, 14 | `combat/combat.ts`, `combat/events.ts`; its input, result and state types in `combat/interface.ts`, checking its input in `combat/validate.ts`, the queue and what a cast sets up in `combat/queue.ts`; units as they start a fight in `combat/fighters.ts`; damage amps, reductions and auras in `combat/modifiers.ts` |
| Targeting and movement | built | `sim-spec.md` 8, 11 | `combat/targeting.ts`, `combat/movement.ts` |
| Basic attacks, damage and mana | built | `sim-spec.md` 9, 10 | `combat/damage.ts` |
| Statuses: stuns, slows, buffs, reductions, shields, untargetable | built | `sim-spec.md` 12.1 | `combat/statuses.ts` |
| Abilities | built | `sim-spec.md` 10 | `data/ability-types.ts` (the selectors, effects and steps abilities are written in), `combat/abilities.ts` (selectors, placement), `combat/slide.ts`, `combat/combat.ts` (casting, effects) |
| Wind-up and travel times, melee blows that land as the swing connects | built | `sim-spec.md` 9, 10.6 | `combat/combat.ts`; numbers in `data/rules.ts`, each ability's wind-up and delivery in `data/units.ts` and `data/monsters.ts` |
| Interrupts: a stun in a wind-up stops the cast, spending no mana | built | `design.md` 7, Mana and abilities; `sim-spec.md` 10.6, Interrupts | `combat/combat.ts`, the `interrupt` event in `combat/events.ts` |
| Traits | built | `sim-spec.md` 12.2, 12.3 | `combat/traits.ts` (counting, static bonuses); a module for each trait that acts in the fight, such as `combat/guardian.ts`, `combat/rohan.ts` and `combat/rider.ts`, called from `combat/combat.ts` (`sim-spec.md` 3, Where new code goes) |
| Items | built | `sim-spec.md` 12.4 | `data/items.ts`, `combat/items.ts` (stats, recipes), `combat/item-effects.ts` (effects, by the moment they act), `combat/modifiers.ts` (amps, reductions and auras) |
| Gifts of Lothlórien in fights | built | `sim-spec.md` 12.5 | `data/gifts.ts`, `combat/gift-effects.ts`, `combat/fighters.ts` (stats, mana and amps) |
| The One Ring's bearer and the Eye's Nazgûl | built | `sim-spec.md` 12.6 | `data/ring.ts`, `combat/combat.ts` |
| Rings of Power in fights: the Three and the Nine | built | `sim-spec.md` 12.7 | `data/items.ts`, `combat/item-effects.ts` (Nenya, Vilya), `combat/modifiers.ts` (Narya, the Nine's amp), `combat/fighters.ts` (the Nine's Nazgûl) |
| PvE monsters | built | `sim-spec.md` 7.6 | `data/monsters.ts` |
| Roster slice A1: templates and ranges, long melee, cost moves, the rewritten traits | built, untuned | `design.md` 4, 5 (Stat templates) | `data/units.ts`, `data/traits.ts`, `data/templates.ts`, `combat/` |
| Roster slice A2: knockbacks, swaps and throws, taunts, silences and executes, which Large units resist and stout hearts shrug, and the seven abilities that use them | built, untuned | `design.md` 7, Control effects; `sim-spec.md` 10.6 | `combat/combat.ts` (the `displace` event, claims), `combat/statuses.ts`, `combat/targeting.ts`, `knockbackPath` in `hex.ts`, `data/units.ts`; shown in the client by `playback.ts`, `effects.ts`, `fx.ts`, `ui/labels.ts`, `tips.ts` and `log.ts` |
| Roster slice B: Isengard and its breeding pits, Mordor in the Orc origin's place, the Sage class and feeding the carry, Gríma, Shagrat, the Mouth of Sauron and the Olog-hai, the pull, the mana drain, Despair, a fight-long ability buff and `highestManaEnemy` | built in the sim, the game layer, the server's view and the client, untuned: in the client, its words, trait icons, colours and livery, the new units' models and portraits, the pull's chain, the drain's chunk and wisp, the Despair circlet and status, the Sages' threads, log lines, the pits on the tracker, the Sage's and the prey's tooltip lines, the viewer's shadow preset and Pits fields; the new units' ability sounds; bots value Isengard for the pits (`game-spec.md` 11) | `design.md` 4, 5, 7, 8, 9, 12 (item 5); `sim-spec.md` 2, 3, 6.2, 7.1, 7.5, 9.1, 10.2 to 10.6 (Pulls), 12.1, 12.3 (The breeding pits, Feeding the carry), 14, 15; `game-spec.md` 2, 5, 9.4, 11, 12, 13; `server-spec.md` 6; `viewer-spec.md` 4 to 7; `content-checklist.md` 9 | `data/units/isengard.ts`, `data/units/mordor.ts`, `data/traits.ts` (`PITS`), `combat/cast.ts` (the pull's claim), `combat/abilities.ts` (`highestManaEnemy`, `pullHex`), `combat/isengard.ts`, `combat/sage.ts` (`fedUnitOf`), `combat/statuses.ts` (Despair), `combat/modifiers.ts`, `combat/combat.ts` (drain, feed, the fight-long buff), `game/game.ts` and `game/player.ts` (`pitsStacks`), `bots/focus.ts` with `data/bots.ts` (`isengardEarly`, `isengardPerStack`); in the client `tethers.ts`, `fx-tethers.ts`, `tether-looks.ts`, `label-marks.ts`, `traits.ts` (`pitsNote`, `fedNote`, `huntNote`) |
| Roster slice C: Glóin, Alatar, Bandobras and Arwen, and the Grace status her Evenstar gives, which saves a unit from fatal damage at 1 Health and which an execute goes through | built in the sim, the game layer and the client, untuned: the Grace gem and label icon, the save's sliver, rays and hit-stop, the card's Grace line, the four units' ability words and looks, the log's Grace and save lines, the meter's counts and the viewer's `gaps` board, with their models and portraits; the units' ability sounds | `design.md` 4, 5, 7, 8, 9, 12 (items 6 and 7); `sim-spec.md` 1, 2, 3, 7.1, 9.1, 9.2, 10.3, 10.5, 12.1, 12.6, 14, 15; `game-spec.md` 11, 13; `viewer-spec.md` 4 to 8; `glossary.md` 7, 11; `content-checklist.md` 10 | `data/units/` (by origin), `data/names.ts`, `combat/grace.ts` (`giveGrace`, `save`), `combat/statuses.ts` (Grace, `grace()`), `combat/combat.ts` (`dealDamage`, the `grace` effect); client `graces.ts`, `fx-graces.ts`, `grace-looks.ts`, `log.ts`, `status-lines.ts`, `abilities.ts`, `boards.ts` (`gaps`) |
| Roster slice D: Shelob, a Large Mordor Burglar at 5-cost, whose Sting of Shelob stuns and poisons, the poison bringing the Wounded status, which cuts healing received; Mordor and Burglar reach their spares and every cost tier 9 units | built in the sim and the game layer, untuned; her models, rigged at every star level on the Watcher's kind of rig with clips all her own, and her portrait are built, her 2★ and 3★ designs approved and her livery, venom green, picked; the client shows the poison's drops of venom and its damage numbers with their drop, the Wounded icon on the label, the card's poisoned and Wounded lines, Sting of Shelob's words and the log's poison, Wounded and poison-damage lines, and has the `lair` preset; her ability sound, and her play-test is done | `design.md` 2, 4, 5, 7, 8, 12 (items 8, 9), 13; `sim-spec.md` 1, 2, 3, 6.4, 7.1, 9.1, 9.2, 10.2, 10.3, 10.5, 10.6, 12.1, 12.6, 14, 15; `game-spec.md` 11, 13; `viewer-spec.md` 2, 4 to 8; `glossary.md` 3, 5, 6, 7, 11; `content-checklist.md` 11 | `data/units/mordor.ts`, `data/names.ts`, `combat/poison.ts` (`poison`), `data/rules.ts` (`ABILITIES.poisonTickSeconds`, how far apart its damage comes), `combat/statuses.ts` (poisons and Wounded, `poisons()`, `wounded()`), `combat/combat.ts` (`heal`, the `poison` effect and entry), `combat/drain.ts` and `freeTo` in `combat/movement.ts`, moved out of `combat.ts` to make room; `art/units/shelob.py`, `shelob-2.py`, `shelob-3.py`; client `poisons.ts`, `fx-poisons.ts`, `poison-looks.ts`, `status-lines.ts`, `log.ts`, `icons.ts` (`wounded`, `poison`), `boards.ts` (`lair`), with `team-halves.ts` and `fx-types.ts` moved out of `effects.ts` and `fx.ts` to make room |

## Game layer and bots (`packages/sim`)

All of `game-spec.md` is built, apart from tuning.

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Pool and shop rolls, a player's 3★ units left out of their rolls and Gift units | built | `game-spec.md` 6, 9.10 | `game/pool.ts` (`leftOutOfShop`), called from `game/player.ts` |
| Bench, board, merging, items, gold and XP | built | `game-spec.md` 7, 8 | `game/player.ts`, `game/places.ts`; numbers in `data/economy.ts` |
| Smith's Tongs | built | `design.md` 6, Smith's Tongs; `game-spec.md` 7.7 | `game/player.ts`, `game/rules.ts`, `game/game.ts`; numbers in `data/rounds.ts`, `data/pve.ts` |
| Gifts of Lothlórien: offers and lasting Gifts | built | `game-spec.md` 9.10 | `game/gifts.ts`, `game/player.ts`, `data/gifts.ts` |
| Rounds: `createGame`, actions, fights, damage, eliminations | built | `game-spec.md` 9, 10 | `game/game.ts`, `game/schedule.ts`, `game/matchmaking.ts`, `game/council.ts`; data in `data/rounds.ts`, `data/pve.ts` |
| Whether an action is allowed (asked by bots and the client too) | built | `game-spec.md` 10 | `game/rules.ts` |
| The One Ring | built | `game-spec.md` 9.11 | `game/ring.ts`, driven by `game/game.ts`; `data/ring.ts` |
| Rings of Power: supply, Council offers, fate with the One, the Seven's gold | built | `game-spec.md` 9.12 | `game/ring-supply.ts`, `game/game.ts`, `game/player.ts`; `data/items.ts`, `data/rounds.ts` |
| Bots, Smith's Tongs among their choices | built | `game-spec.md` 11 | `bots/bot.ts`, the focus traits in `bots/focus.ts`, tuned in `data/bots.ts` (the Tongs' threshold too); `bots/autopilot.ts` drives them through a game, for the server's matches too |
| Balance runner and bot-versus-bot comparison | built | `game-spec.md` 11 | `packages/sim/scripts/balance.ts`, `packages/sim/scripts/versus.ts` |
| Tuning | open | `design.md` 12 | numbers are *(placeholder)* |

## Online play (`packages/server`)

The milestone in `server-spec.md` is built. Everything here but `server.ts`, `main.ts` and `node/` also runs in the browser, taking time and randomness from a `Host` and using no Node APIs (`server-spec.md` 4).

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Match runner: steps, timers, Ready votes, bots in empty and handed over seats, waiting games | built | `server-spec.md` 5 | `match.ts`, timers and limits in `config.ts` |
| Per-seat views | built | `server-spec.md` 6 | `view.ts` |
| Lobbies, with bots in the empty seats | built | `server-spec.md` 7 | `lobby.ts`, `lobbies.ts` |
| Open lobbies: the lobby host opens the lobby, and the menu lists it for anyone to join | built | `server-spec.md` 7, 8 and 10 | `open-lobbies.ts`, `lobby.ts`; the client's `lobby-watch.ts` (the list's connection and its count, without the DOM), `play/open-lobbies.ts`, `styles/open-lobbies.css` |
| Protocol | built | `server-spec.md` 8; `PROTOCOL-CHANGELOG.md` | `protocol.ts` |
| Node server: WebSockets at `/ws`, the built client | built | `server-spec.md` 9 | `server.ts`, `main.ts` |
| Caching: the client's files kept by browsers between visits, for good where their URL carries a hash of their content and revalidated otherwise, and text and models gzipped | built | `server-spec.md` 9, Caching | `server.ts`; the client's `assets.ts` and `vite.config.ts` |
| Match records, logs and error reports: each match keeps its inputs, the server logs one line of JSON per event, an error closes only its own lobby with a report that plays the game again, and pages send their own reports with `POST /report`, shown in an error panel | built | `server-spec.md` 13; `game-spec.md` 12, Errors; `viewer-spec.md` 6 | `match.ts`, `report.ts`, `log.ts`, `lobbies.ts`, `server.ts`; `pnpm replay` in `scripts/replay.ts`; the client's `report.ts` and `ui/error-panel.ts` |
| Chosen seeds: a server started with `--chosen-seeds`, as `pnpm dev`'s is, plays `play.html#bots&seed=7` from the same start | built | `server-spec.md` 9 | `server.ts`, `main.ts`, `lobbies.ts` |
| Test starts: on such a server, `play.html#bots&seed=7&round=3-2&gold=50` starts a game against bots at round 3-2, the bots having played every seat up to it, with 50 gold more for the person | built | `game-spec.md` 12, Test starts; `server-spec.md` 5.4 | `match.ts`, `lobbies.ts`, `protocol.ts`, `Game.grantGold` in the sim, `connection.ts` |
| Test mode: in a dev build, `play.html#bots&seed=7&test` adds the fight's speed (1×, 2×, 4×) and Skip, for the fight and then its results, to the play page's top bar; players' builds have neither | built | `game-spec.md` 12, Test mode | `test-mode.ts`, `play.ts`, `connection.ts` |
| Deploying with Docker and Caddy, and Postgres beside them | built | `README.md`, Deploying | `Dockerfile`, `compose.yaml`, `Caddyfile` |
| Game data and the owner's statistics: every game's summary and the page's counts in Postgres, three pages of numbers behind a password | built | `data-spec.md` | `chronicle.ts`, `fought.ts`, `stats/`, `node/`; the client's `page-counter.ts`, `play/page-counts.ts`, `stats.html`, `stats/` and `privacy.html` |
| Accounts: signing in with Discord, a name of one's own, a profile picture from a fixed list, and adding a game played as a guest | built | `accounts-spec.md` | `account.ts`, `node/accounts.ts`, `node/account-api.ts`, `node/discord.ts`; the client's `play/account.ts`, `play/picture-picker.ts`, `pictures.ts`, `keep-game.ts`, `styles/account.css`, `profile.css` |
| Match history: an account's past games, each in the end screen's look | built | `accounts-spec.md` 8 | `past-games.ts`, `node/past-games-queries.ts`; the client's `play/match-history.ts`, `past-game.ts`, `past-content.ts`, `play/menu-screens.ts`, `styles/match-history.css` |
| Leaderboard: ratings from the games people play together | built | `ratings-spec.md` | `leaderboard.ts`, `node/skill.ts`, `node/rating-book.ts`, `node/ratings.ts`; the client's `play/leaderboard-rail.ts` (on the menu), `play/leaderboard.ts` (the full table), `play/game-rating.ts`, `rating-words.ts`, `styles/leaderboard.css` |
| Backups of the database | open | `data-spec.md` 1 | |

## Client pages (`packages/client`)

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Fight viewer, with Vite and Three.js: runs a fight with the sim and plays it back | built | `viewer-spec.md` | `packages/client/index.html`, `main.ts`, `playback.ts`, `scene.ts` |
| Play page: menu, lobbies, whole games on the game server, with other people or against 7 bots (a lobby with the person alone in it, started at once), looking at other players' boards and traits | built | `game-spec.md` 12; `server-spec.md` 10 | `packages/client/play.html`, `play.ts`, `connection.ts`, `flow.ts` (the steps from menu to results, without the DOM), `round-change.ts`, `play/` |
| Fight links: the Settings copy a link to the fight on screen, which the fight viewer plays again | built | `viewer-spec.md` 6, Fight links | `fight-link.ts` |
| The camera: locked where it starts on the play page unless the Free camera switch in the Settings frees it, remembered in the browser; always free in the viewer | built | `viewer-spec.md` 3, Camera; `game-spec.md` 12 | `camera-hold.ts`, `ui/free-camera.ts` |
| Performance stats on both pages, switched on in the play page's Settings or by the viewer's icon button after its clock, remembered in the browser: frame rate and times with a graph, frames drawn, the 1% low, the GPU's time where the browser offers timer queries, what the renderer draws and holds, each part of a frame's CPU time, the JS heap, the play page's connection with the round trip of `ping`, the fight or game on screen, and Copy stats as JSON | built | `viewer-spec.md` 6, Performance stats; `server-spec.md` 8 | `perf-stats.ts`, `net-stats.ts`, `perf-rows.ts`, `gpu-timer.ts`, `ui/perf-panel.ts`, `ui/perf-graph.ts`, `ui/perf-switch.ts`, `styles/perf-panel.css`; `ping` and `pong` in `packages/server/src/protocol.ts` and `lobbies.ts`, counted in `connection.ts` |
| Design system | built | `visual-design.md`, `viewer-spec.md` 2 | `style.css`, `styles/surfaces.css`, `styleguide.html`, `icons.ts` |
| Loading screen, waiting only for what a game's opening shows, with the rest loading behind it in order | built | `game-spec.md` 12, Loading | `loading.ts`, `load-order.ts`, `load-queue.ts`, `ui/loading-screen.ts`, `ui/preload.ts` |
| Trait tracker and highlights, tooltips, HUD, players and damage meter | built | `game-spec.md` 12; `viewer-spec.md` 8 | `traits.ts`, `tips.ts`, `abilities.ts`, `hud.ts`, `players.ts`, `meter.ts`; styled in `styles/surfaces.css` and `style.css`, drawn by `ui/` (tooltips, `unit-card.ts`, chips, labels, the meter's panel) and `play/` (HUD, shop bar, side panels, the trait highlight's shop and hover in `play/trait-highlight.ts`, viewing bar, centre panels, results, the end, menu, drag and drop); the end's standings, boards and MVP in `end.ts`, drawn by `play/over.ts`; the highlight's units in the scene on sigils by `sigils.ts` |
| The Compendium: a drawer of every unit, trait, item and status and the rules from the data, with a search, in the codex or Lórien look chosen in the Settings | built | `game-spec.md` 12, The Compendium | `packages/client/src/compendium.ts` (what it says, without the DOM), `ui/compendium.ts`, `ui/compendium-choice.ts`, `styles/compendium.css`, `styles/compendium-codex.css`, `styles/compendium-lorien.css`, `styles/compendium-lorien-lists.css` |
| The Council on the play page, full screen: the pick order as seals, options led by portraits, each pick stamped as it comes, bots picking one at a time, put away to see the board by its button or B | built | `game-spec.md` 12, Council; `server-spec.md` 5.1 | `packages/client/src/play/council.ts`, `council.ts` (the order and new picks, without the DOM), `see-board.ts` (putting it away, without the DOM), `styles/council.css`, `styles/council-cards.css`, `styles/see-board.css`; `packages/server/src/council-pace.ts`, `match.ts` |
| Gift offers: illustrated cards with tier borders over the dimmed board, picked by click or keys 1 to 3 | built | `game-spec.md` 12, Gifts | `packages/client/src/play/gift-offer.ts`, `gift-art.ts` (each Gift's art, kind and when it acts, without the DOM), `styles/gift-offer.css`, `styles/gift-art.css` |
| The Recipes button and panel by the item tray: a grid of every pair of components and the item it makes, with the person's components counted and the items they can make ticked | built | `game-spec.md` 12, Shop bar | `recipes.ts` (the grid and what the person can make, without the DOM), `play/recipe-panel.ts`, `styles/tray.css`, `styles/recipe-panel.css` |
| Smith's Tongs on the play page | built | `game-spec.md` 12 | their rack beside the item tray (`play/shop-bar.ts`, `styles/tongs-rack.css`), `tray.ts` (the tray's order and drops), `ui/chips.ts`, art from `art/items/designs/tongs.mjs`, the `unequip` sound in `sound.ts` |
| Effects: telegraphs, aim lines, projectiles, lobs, charge ribbons, impacts, hit pushes, the health bar's draining chunk, shakes, hit-stops, status marks, shard deaths | built | `viewer-spec.md` 5, Effects | `effects.ts` (without Three.js), `fx.ts` (instanced meshes), `look.ts`, `unit-looks.ts` (each ability's colour and projectile, each ranged unit's shot from its model's muzzle); `warm-up.ts` (compiles their shaders and draws each kind once, unseen, as the scene starts) |
| What moves on the page: labels and floating numbers in layers of their own, and pulses that only fade what is painted | built | `viewer-spec.md` 2, What moves on the page | `styles/layers.css` |
| Dashes at release, blended move transitions and planted melee steps | built | `viewer-spec.md` 5 | `playback.ts`, `animation.ts`, `footwork.py` |
| Watching other players' fights | built | `game-spec.md` 12.6 | `watching.ts`, `flow.ts`, `play/viewing-bar.ts`, `styles/watching.css` |
| The lead-in: a fight's board stands still for a second before tick 0, then each side's Gifts take their turns, on both pages, with the fight step longer for it | built | `viewer-spec.md` 5, The lead-in; `server-spec.md` 5.3 | `opening.ts`, `playback.ts`, `animation.ts`, `effects.ts`, `callouts.ts`, `flow.ts`, `main.ts`, `fightLeadSeconds` in `packages/server/src/config.ts`, `match.ts` |
| Who the fight is against: the versus card and the opponent's mark in the players list | built | `game-spec.md` 12.6, 12.9 | `versus.ts`, `play/versus.ts`, `play/side-panels.ts`, `styles/versus.css` |
| Interrupts in the client: `stun` taking over the cast, the dash never setting off, the telegraph dropping away, the fizzle, the log line | built | `viewer-spec.md` 5 | `playback.ts`, `animation.ts`, `effects.ts`, `fx.ts`, `look.ts`, `log.ts` |
| The first game, for teaching: no timers, gentler bots (`FIRST_GAME_BOTS`), Gandalf's lessons and nudges, offered by Play until a final place or Normal game, and by Learn to play | built, untuned | `design.md` 9; `game-spec.md` 11, 12.19; `server-spec.md` 5.5, 10 | `packages/sim/src/data/bots.ts`, `packages/server/src/match.ts`; client `lessons.ts`, `placing.ts`, `nudges.ts`, `mentor.ts`, `mentor.json`, `mentor-ring.ts`, `first-game.ts`, `fights.ts`, `play/lesson-card.ts`, `play/first-game-menu.ts`, `styles/first-game.css` |
| Coming back to a game, and on touch devices keeping the screen awake and Back in the game | built, tried only in an emulated phone | `server-spec.md` 5.2, 10; `phone-spec.md` 6 | `match.ts`, `lobbies.ts`; the client's `connection.ts`, `step-clock.ts`, `play/presence.ts`, `play/back-guard.ts`, `ui/device.ts` |
| The play page on phones: a layout and touch controls of its own. An earlier one was taken out; until this is built, phones get the desktop's page | designed | `phone-spec.md` | |

## Sound (play page only; the fight viewer is silent)

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Interface sounds, made with Web Audio | built | `game-spec.md` 12, Sound | `sound.ts` (the tones, and which sound goes with what), `audio.ts` |
| Ability sounds in the person's fight, in three parts, each at a level that evens out the takes | built | `game-spec.md` 12, Sound | `ability-sounds.ts`, `ability-watch.ts`, `ability-levels.ts`; takes chosen in `art/sound-study/`, levels measured by `art/sound-study/levels.mjs` |
| Music: calm, the call to arms, Clash and Gallop, with crossfades, and music for a won or lost fight in place of its sting | built | `game-spec.md` 12, Sound | `sound.ts` (which track), `outcome-music.ts`, `audio.ts`; scores in `art/music/` (`calm.py`, `fight_start.py`, `victory.py` and `defeat.py` sharing `outcome.py`, `battle_clash.py`, `battle_gallop.py`, all sharing `score.py`), the Victory and Defeat music picked in `art/music-study/`, rendered into `public/music/` by `pnpm music` |
| Speaker, Settings | built | `game-spec.md` 12.1, 12.14 | `ui/sound-panel.ts`, `ui/settings-tabs.ts`, `styles/settings.css` |
| Attack sounds by family, with crit, dodge and shield cues | built | `game-spec.md` 12, Sound | `attack-families.ts`, `attack-watch.ts`, `attack-sounds.ts`; takes chosen in `art/attack-study/` |

## Art and models (`packages/client/art`, `public/models/`)

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Art style: Faceted low-poly | chosen | `viewer-spec.md` 4, Models | `art/style-study/` (Gimli in five styles) |
| The 36 units' models at every star level: 1★, a gear model at 2★, a book model at 3★ | built | `viewer-spec.md` 4, Models and Star levels | `art/units/`, `art/kit.py`, exported to `public/models/` by `pnpm models`; star levels from `art/star-study/` |
| Slice B's models: Gríma, Shagrat, the Mouth of Sauron and the Olog-hai at every star level, rigged, and Uglúk with the bow | built, timed from the sim's data, with their portraits, Uglúk's aim and Sharku on the Isengard livery | `viewer-spec.md` 4, Models and Portraits | `art/units/`, `art/character/`, `art/rig.py`, `public/portraits/`, `src/aim.ts`, `src/livery.json` |
| Slice C's models: Glóin, Alatar, Bandobras on his horse and Arwen on Asfaloth, at every star level, rigged, with their portraits and liveries | built, timed from the sim's data | `viewer-spec.md` 4, Models and Livery | `art/units/` (`gloin`, `alatar`, `bandobras`, `arwen`), `art/character/`, `art/mounts.py` (`horse(..., scale=...)`), `public/models/`, `public/portraits/` |
| The 19 units furthest from their films remade after them, at every star level | built | `viewer-spec.md` 4, Models | `art/film-study/` |
| Units remade on design a, at every star level, with their portraits | built | `viewer-spec.md` 4, Models | `art/aragorn-study/` (design a) |
| Drawing models in fights and planning, liveries, trim and growth by star level, health bar framed in its colour | built | `viewer-spec.md` 4 | `models.ts`, `livery.ts` and `livery.json` (which the art tools read too), `stars.ts` |
| Rigs at every star level with seven clips, and `moment` at 3★, individual idles and victories, and Sauron’s forward blow | built | `viewer-spec.md` 4, Rigs and clips; 5, Animation | `art/rig.py`, `art/clips.py`, `art/character/` (chosen in `art/anim-study/`), `art/clash.py`; played by `animation.ts` |
| Book models' own idles and victories, and the book pose struck at the star-up | built | `viewer-spec.md` 4, Rigs and clips and Star-up | `art/book.py`, `art/character/book/`; played by `starup.ts` and `animation.ts` |
| Monsters and summons, always 1★, rigged: seven clips for those with an ability (the Mûmak, the Cave Troll, the Balrog, the Watcher), six without `cast` for the rest | built | `viewer-spec.md` 4, Models | `art/README.md`, Monsters and summons; the warg in `art/beasts.py` |
| Shop portraits from the 1★ models | built | `viewer-spec.md` 4, Portraits | `art/portraits/`, written to `public/portraits/` by `pnpm portraits` |
| The menu as a landing screen: key art from the 3★ models, two ways to play, the leaderboard and the person's picture, with lobbies, the profile menu and the news behind buttons | built | `server-spec.md` 10, Menu | `play.html`, `play/menu.ts`, `play/menu-panels.ts`, `play/news-panel.ts`, `news.ts`, `styles/menu.css`, `menu-popups.css`, `menu-news.css`; `art/key-art/`, written to `public/key-art/` by `pnpm key-art` |
| Item art, the One Ring's at its Corruption tier | built | `viewer-spec.md` 2, Item art | `item-art.ts`; `art/items/` (three designs an item, the pick in `picks.json`), written to `public/items/` by `pnpm items` |
| Effects look: punchy | chosen | `viewer-spec.md` 5, Effects | `art/effects-study/` |
| Polish for the effects that still look like placeholders: shields, heals, lifesteal, buffs and debuffs, horns, signature strikes, spell bolts, untargetable, stun immunity and summons | built: picked from a study of five options each: the AAA look for all ten, with Eruption for the summons' pit (the study's README); shields' aegis of light, heals' Grace of Imladris, lifesteal's Precious hunger, buffs' and debuffs' Living auras, horns' Call of Gondor, signature strikes' Cataclysm, spell bolts' Living blue fire, untargetable's Into the Unseen, stun immunity's Iron skin and the summons' Eruption | `viewer-spec.md` 5, Effects | `art/polish-study/`, `shields.ts`, `fx-shields.ts`, `shield-looks.ts`, `heals.ts`, `fx-heals.ts`, `heal-looks.ts`, `lifesteal.ts`, `fx-lifesteal.ts`, `lifesteal-looks.ts`, `auras.ts`, `fx-auras.ts`, `aura-skins.ts`, `aura-looks.ts`, `horns.ts`, `fx-horns.ts`, `horn-looks.ts`, `strikes.ts`, `fx-strikes.ts`, `strike-looks.ts`, `bolts.ts`, `fx-bolts.ts`, `bolt-looks.ts`, `unseen.ts`, `unseen-skins.ts`, `fx-unseen.ts`, `unseen-looks.ts`, `irons.ts`, `iron-skins.ts`, `fx-iron.ts`, `iron-looks.ts`, `eruptions.ts`, `fx-eruption.ts`, `eruption-looks.ts` |

Gimli was the pilot for the rigs, and a second pass rigged the other 35, the Riders on rigged mounts among them, then checked full boards and clashes (`art/clash.py`). Each 2★ model is its 1★ model with the gear on and the same rig. A third pass rigged the PvE monsters and the summons. The models are listed in `art/README.md`.

## Arenas (`art/arenas/`, `public/arenas/`)

| Feature | State | Specified in | Main files |
|---|---|---|---|
| Six arenas, picked in the settings: the ruins, Osgiliath, Edoras, Moria, Lothlórien and Mordor (the default, its painting in 3D), with shadows and a back light on units | built | `viewer-spec.md` 3, Arena | one script each in `art/arenas/`, sharing `art/arena.py`, Mordor in `art/mordor/`; `arena.ts`, `painted-arena.ts`, `ui/arena-choice.ts`, `post.ts` (blur at half size, grade, vignette, in one pass over the canvas); `ground-shadows.ts`, `back-light.ts`; numbers in `look.ts` |
| Mordor's ambience: embers off its fire, falling ash, the fire breathing, the Eye flickering, heat shimmer over it, and smoke and steam, all on a wind, kept clear of the board, still under reduced motion, and switched off with the Ambience switch in the settings | built | `viewer-spec.md` 3, Ambience | `ambient-looks.ts` (its numbers), `ambient.ts`, `ambient-layers.ts`, `ambient-lava.ts`; the shimmer in `post.ts`; the switch in `ui/ambience-choice.ts`; picked in `art/motes-study/` |

The other five arenas have no ambience yet; each gets one with an entry in `ambient-looks.ts`. The fifth layer tried in the study, ash gusts along the ground, wasn't picked.

The five arenas after the ruins were chosen in `art/arena-study/`. Mordor, once the high-poly design 2b of `art/mordor-study/`, is now its painting in 3D; the other five still show their paintings only to the locked camera.

---

## Open

- **Tuning:** every number is *(placeholder)* until balancing (`design.md` 12).
- **More traits that carry something across rounds, and Bonds,** once the roster has been played and tuned (`design.md` 13).
- **Smoothness on a real GPU:** full boards have only been checked with software WebGL, in which rigging the 2★ models cost about 5 to 7% of the frame rate and 1.5 to 2.3 ms more of the main thread a frame. The playtester or the user plays both pages with full boards on a machine with a GPU.
- **Phones:** build `phone-spec.md`, in its section 9's order.
- **An `attack` cut short by a `cast`:** the swing doesn't hold the attacker (`sim-spec.md` 9), so an `attack` one or two ticks before a `cast` is cut short by it, and its blow lands unseen. Which clip wins is for the user.
- **Cross-fades out of a clip's room:** a cross-fade between two clips, or a hit-stop's catch-up, can take a Large model a little past its room for a tick, or up to 3 cm into the board (the Mûmak from `move` into `idle`).
- **More clips:** reactions to hits, a second attack and channelled casts.
- **`design.md` 12, Still to define:** PvE enemies' stats and loot tables, and whether Riders stay mounted; leap speed and chained interrupts are chosen for now, to look at again.
