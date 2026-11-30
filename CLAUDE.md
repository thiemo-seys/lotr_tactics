# LOTR Tactics

Browser-based, 8-player auto battler in the style of Teamfight Tactics, with Lord of the Rings characters. Three.js rendering, low-poly 3D, TypeScript monorepo.

## Docs

- `docs/design.md`: game design, the source of truth for rules and content.
- `docs/sim-spec.md`: implementation spec for the combat simulation, including defaults not yet in the design doc.
- `docs/viewer-spec.md`: spec for the fight viewer in `packages/client`.
- `docs/game-spec.md`: implementation spec for the game around the fights: shop, economy, rounds and bots.
- `docs/server-spec.md`: spec for online play: lobbies, the match runner, the protocol and the Node server in `packages/server`.
- `docs/animation-plan.md`: the plan for rigging and animating the units, in two workflows, with where it has got to.
- `docs/glossary.md`: the terms the design doc and the specs use, each with one meaning, and how to say the words that need a qualifier (its section 11).

## Status

Design is done for combat, units, traits, items, Gifts of Lothlórien, the One Ring, the Rings of Power, economy and rounds. The combat simulation in `packages/sim` (`docs/sim-spec.md`) is done: hex maths (`hex.ts`), the seeded generator (`rng.ts`), the data files (`data/`), stat calculation (`combat/stats.ts`), the combat loop (`combat/combat.ts`: tick 0, action order, events, end of combat; units as they start a fight in `combat/fighters.ts`, and damage amps, reductions and auras in `combat/modifiers.ts`), targeting and movement (`combat/targeting.ts`, `combat/movement.ts`), basic attacks, damage and mana (`combat/damage.ts`), statuses (`combat/statuses.ts`: stuns, slows, buffs, reductions, shields, untargetable), abilities (`combat/abilities.ts` for selectors and placement, `combat/combat.ts` for casting and effects), traits (`combat/traits.ts` for counting and static bonuses, `combat/combat.ts` for the rest), items (`data/items.ts`; `combat/items.ts` for stats and recipes, `combat/combat.ts` for the effects), the Gifts of Lothlórien that act in fights (`data/gifts.ts`, `combat/combat.ts`), the One Ring's bearer and the Eye's Nazgûl (`data/ring.ts`, `combat/combat.ts`), and the Rings of Power that act in fights, the Three and the Nine (`data/items.ts`, `combat/combat.ts`). That covers everything in scope in `docs/sim-spec.md` section 1. Wind-up and travel times for abilities, with melee blows that land as the swing connects (`docs/sim-spec.md` sections 9 and 10.6), are built in the sim (`combat/combat.ts`, with the numbers in `data/rules.ts` and each ability's wind-up and delivery in `data/units.ts` and `data/monsters.ts`), and the client follows their timing (dashes from their release, the lunge on the blow) and gives wind-ups, abilities, hits and statuses their punchy look (`docs/viewer-spec.md` section 5, Effects): telegraphs and aim lines, projectiles, lobs and charge ribbons, impacts, hit pushes and squashes and the health bar's draining chunk, shakes and hit-stops for big moments, status marks and shard deaths, worked out without Three.js in `effects.ts` (each ability's colour and projectile, and each ranged unit's basic-attack shot, an arrow, stone or bolt leaving from its model's muzzle, in `look.ts`) and drawn as instanced meshes in `fx.ts`. A stun that lands in a wind-up interrupts the cast, which spends no mana, with an `interrupt` event and a fizzle in the client (`docs/design.md` section 7, Mana and abilities; `docs/sim-spec.md` section 10.6, Interrupts; `docs/viewer-spec.md` section 5): built in the sim (`combat/combat.ts`, the event in `combat/events.ts`) and in the client: `stun` taking over from the cast and its dash never setting off (`playback.ts`, `animation.ts`), its telegraph, aim lines and glow dropping away and the fizzle (`effects.ts`, drawn in `fx.ts`, the numbers in `look.ts`), and its line in the event log (`log.ts`).

`packages/client` is the fight viewer (`docs/viewer-spec.md`): Vite and Three.js, running a fight with the sim and playing it back. Its play page (`play.html`, `docs/game-spec.md` section 12, `docs/server-spec.md` section 10) has a menu, lobbies, and whole games online or against 7 bots offline, in which the person can look at other players' boards and traits, through a connection (`connection.ts`) to the server or to a match running in the page; its steps, from menu to results, are in `flow.ts`, without the DOM. Both pages share one design system (`style.css`, with Cinzel and Inter bundled) and an inline SVG icon set (`icons.ts`). A game waits behind a loading screen until the models, the arena and the art it draws have loaded (`loading.ts`, drawn by `ui/loading-screen.ts`). The play page has sound (`docs/game-spec.md` section 12, Sound): interface sounds made with Web Audio from the tones in `sound.ts`, which also decides which sound goes with what and which music track plays, played by `audio.ts`, with its settings in `ui/sound-panel.ts`; the music is two tracks in `public/music/`, played only if their files are there: battle, composed as a score in `art/music/battle.py` and rendered with FluidSynth, and calm, still to be generated with an AI music tool. Fights are silent for now. The play page works on phones and tablets too, by touch and in landscape only (`docs/game-spec.md` section 12, Phones and tablets): the page's size decides the portrait cover and the compact layout for phones (`screen.ts`, applied by `play/compact.ts`, with the compact sizes in `style.css`'s tokens and the compact camera in `look.ts`), and touches become taps, long presses, drags and camera moves in `gestures.ts`, read by `ui/touch.ts`; it has been checked in emulated phones and tablets, not yet on real devices. What the page shows is worked out without the DOM in `traits.ts` (the trait tracker, from the sim's `teamTraitCounts`), `tips.ts` (tooltips, with `abilities.ts` for what abilities do), `hud.ts`, `players.ts` and `meter.ts` (the damage meter, both pages), and drawn by the DOM pieces in `ui/` (tooltips, the units' own cards in `unit-card.ts`, chips, unit labels, the meter's panel) and the play page's parts in `play/` (HUD, shop bar, side panels, the bar over another player's board, centre panels, a round's results with their HP and gold animation, menu, drag and drop).

The art style is chosen: Faceted low-poly (`docs/viewer-spec.md` section 4), from a study that built Gimli in five styles in Blender (`packages/client/art/style-study/`). The roster's 36 units have models at every star level (`packages/client/art/`, Blender scripts exported to `packages/client/public/models/`): the 1★ model, a gear model at 2★ and a book model at 3★. The 19 units furthest from their film versions were remade after the films, at every star level, from a study (`packages/client/art/film-study/`). Both pages load them and draw them in fights and planning (`models.ts`) in each unit's livery, its faction's colour or its own, the same on both sides (`livery.ts`, from `livery.json`, which the art tools read too), with trim and growth for the star level and a health bar framed in its colour (`stars.ts`, chosen in `packages/client/art/star-study/` and rolled out by `star-study/ROLLOUT.md`), with pawns only for models that are missing or still loading. The shop's unit cards show each unit's portrait, rendered from its 1★ model by `packages/client/art/portraits/` (`pnpm portraits`) into `packages/client/public/portraits/`. Item chips show each item's own art, and the One Ring's at its Corruption tier (`item-art.ts`, `docs/viewer-spec.md` section 2, Item art), drawn as SVG by `packages/client/art/items/`, which holds three designs per item and the pick for each in `picks.json`, and written by `pnpm items` into `packages/client/public/items/`. The 1★ models are rigged, with seven clips each from the rig kit (`art/rig.py`) and the clip library (`art/clips.py`), and so are the 2★ models, each its 1★ model with the gear on and the same rig; the client plays them from the fight's events (`animation.ts`, `docs/viewer-spec.md` section 5), and the 3★ models are static for now. Gimli was the pilot, and workflow 2 of `docs/animation-plan.md` rigged the other 35, Riders on rigged mounts among them, then checked full boards and clashes (`art/clash.py`); the plan lists what is still open, such as smoothness on a real GPU and rigging the 3★ models. Workflow 3 of the plan gave the PvE monsters and the summons rigged models of their own, always 1★, with six clips for those without an ability: the goblin, the goblin archer, the Orc grunt, the Eye's Nazgûl, the warg and the Mûmak (beasts, rigged with a mount's bones; the warg built in `art/beasts.py` on the warg Sharku rode before his remake), the Cave Troll and the Balrog (Large figures), and the Watcher (a creature of tentacle chains). The board stands in an arena (`docs/viewer-spec.md` section 3, Arena): the ruins, a Blender script in `packages/client/art/arenas/` exported to `packages/client/public/arenas/` with baked occlusion, loaded by `arena.ts`, under warm lights and fog, with a blur round the board, a grade and a vignette laid over each frame (`post.ts`), and the camera held within limits; the numbers are in `look.ts`.

The game around the fights (`docs/game-spec.md`), the shop, economy, rounds and bots, is in `packages/sim`: the pool and shop rolls (`game/pool.ts`), and each player's bench, board, merging, items, Gifts, gold and XP (`game/player.ts`, with places on the bench and board in `game/places.ts` and Gift offers in `game/gifts.ts`), with the numbers in `data/economy.ts` and `data/gifts.ts`; PvE monsters in the combat (`data/monsters.ts`, `sim-spec.md` section 7.6); and the rounds (`game/game.ts`: `createGame`, actions, fights, damage, eliminations; whether an action is allowed, which bots and the client also ask, in `game/rules.ts`; `game/matchmaking.ts`, `game/council.ts`, `game/schedule.ts`; data in `data/rounds.ts` and `data/pve.ts`); the One Ring (its state and changes in `game/ring.ts`, driven by `game/game.ts`, numbers in `data/ring.ts`); the Rings of Power (their supply in `game/ring-supply.ts`, Council offers and fate with the One in `game/game.ts`, the Seven's gold in `game/player.ts`, numbers in `data/items.ts` and `data/rounds.ts`); bots (`bots/bot.ts`, tuned in `data/bots.ts`, driven through a game by `bots/autopilot.ts`, which the server's matches use too) with a balance runner (`scripts/balance.ts`); and the client's play page. That covers it apart from tuning.

Online play (`docs/server-spec.md`), lobbies with bots in the empty seats, is in `packages/server`: the match runner (`match.ts`: steps, timers, Ready votes, bots in empty and disconnected seats), per-seat views (`view.ts`), lobbies (`lobby.ts`, `lobbies.ts`) and the protocol (`protocol.ts`), with timers and limits in `config.ts`; the Node server (`server.ts`, `main.ts`: WebSockets at `/ws`, and the built client); and the client's menu, lobby screen and online games. That covers the milestone. It deploys with Docker: the `Dockerfile`, and `compose.yaml` with Caddy for HTTPS (`Caddyfile`). Everything in `packages/server/src` apart from `server.ts` and `main.ts` also runs in the browser, so it takes time and randomness from a `Host` and uses no Node APIs; ESLint enforces this.

## Commands

- `pnpm install`
- `pnpm dev`: serve the client and the game server: the fight viewer at `/`, the play page at `/play.html`; Vite passes `/ws` on to the game server on port 8080
- `pnpm start`: build the client, then serve it and the game server on one port (`PORT`, default 8080)
- `pnpm check`: lint, typecheck, tests and build, the same checks CI runs
- `docker compose up -d --build`: build and run the game behind Caddy with HTTPS for `DOMAIN` (in `.env`); `docker build -t lotr-tactics .` builds the image alone (`README.md`, Deploying)
- `pnpm balance [games] [first seed]`: play 8-bot games and print balance statistics
- `pnpm models [ids]`: rebuild the models' and arenas' `.glb` files from their scripts with Blender 4.5 LTS, which CI doesn't have
- `pnpm portraits [ids]`: render the shop cards' unit portraits from the 1★ models into `packages/client/public/portraits/`, with the Playwright installed on the machine
- `pnpm items [--gallery]`: write the item chips' art from the picked designs into `packages/client/public/items/`; `--gallery` also writes `packages/client/art/items/gallery.html` with every design
- `pnpm music`: render the battle track from its score into `packages/client/public/music/battle.mp3`, with FluidSynth, the FluidR3 GM soundfont and ffmpeg installed on the machine
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: one at a time

## Conventions

- `sim` is pure and deterministic: no `Math.random`, no time APIs, no DOM or Node APIs, and no trig or `Math.pow` in game logic. Use the seeded generator. See `docs/sim-spec.md` section 4. ESLint and the TypeScript settings enforce this in `packages/sim/src`; tests are exempt.
- Text on screen earns its place: tooltips, captions and other helper text give only what isn't already shown or easy to read off the screen, such as a breakdown, a cost, a rule or why something can't be done. No line that restates a number its tile or a panel shows, says how to use the page, or states the obvious; an element with nothing to add gets no tooltip (`docs/game-spec.md` section 12, Tooltips).
- `client` only displays what the sim decides; it never changes a fight. Keep logic without Three.js or the DOM in its own modules, such as `playback.ts`, so it can be tested.
- Functions that make a geometric choice take the acting team and work in its own perspective (`docs/sim-spec.md` section 5).
- Game numbers live in data files (`packages/sim/src/data/`), not hard-coded in logic. All numbers are placeholders until balancing.
- In data, percentages and multipliers are whole-number percents (25 for 25%, 70 for 0.7 D) and durations are in seconds (`docs/sim-spec.md` section 4).
- When a rule or number changes, update `docs/design.md` (and `docs/sim-spec.md` if it affects the sim) in the same change.
- In the docs, use terms as `docs/glossary.md` defines them. A new term, or a new meaning for one, goes into the glossary in the same change.
- Pull requests are merged by rebase only. Each commit lands on `main` as it is, so give each one a clear message and keep it passing `pnpm check`. To bring a branch up to date, rebase it on `main`; don't merge `main` into it. If you merge a pull request, use the rebase method.
- Rebase a branch on the latest `main` just before opening its pull request. GitHub runs no workflows for a pull request opened with a merge conflict, and the automated review (`.github/workflows/claude-code-review.yml`) runs only when a pull request is opened, reopened or marked ready for review, not on later pushes, so one opened with a conflict misses it. If a pull request has no review from it, comment `@claude review` on the pull request to start one, from an account with write access to the repository: the workflow ignores comments from bots, and comments posted by GitHub Actions start no workflow.

## When reviewing

The automated review (`.github/workflows/claude-code-review.yml`) follows this section, and so should anyone reviewing a pull request. Check, most important first:

1. **Determinism.** In `packages/sim/src` and the browser-safe parts of `packages/server/src`, the same input must give the same result:
   - no `Math.random`, time APIs, trig or `Math.pow` in game logic;
   - no outcome that depends on the iteration order of unordered data, or on a sort without a full tie-break;
   - no random draw added to, removed from or moved within a generator stream unless the change means to, since it shifts every later draw;
   - geometric choices made in the acting team's perspective.
   A sim change that alters fights it shouldn't is a bug; say which fights.
2. **Rules match the docs.** Behaviour matches `docs/design.md` and the spec it implements. A changed rule or number is updated in `docs/design.md` (and the spec) in the same change. Numbers live in `packages/sim/src/data/`, with whole-number percents and durations in seconds. New or changed doc text uses terms as `docs/glossary.md` defines them, and a new term is added to it.
3. **Bugs.**
   - wrong results and crashes;
   - broken invariants, such as unit copies and item and ring counts being conserved;
   - player actions or fight input that aren't validated;
   - `client` code that changes a fight instead of showing it;
   - helper text or tooltips that repeat what is already on screen;
   - Node APIs in `packages/server/src` outside `server.ts` and `main.ts`.
4. **Tests.** A new rule or behaviour has a test that would fail if it broke.

Not worth a comment: style and naming, anything lint, the typecheck or the tests already catch, numbers (they are placeholders until balancing), and problems the pull request doesn't touch.

## Agents

Subagents in `.claude/agents/`, each with its own area. They start without this conversation's context and work from the docs, so the docs are how they stay in step.

- `game-designer`: new rules and content, written into `docs/design.md` and the specs.
- `design-keeper`: keeps the docs consistent with each other and with the code; edits docs only.
- `spec-test-writer`: tests from a spec, without reading the implementation.
- `sim-implementer`: the combat and the game layer in `packages/sim`.
- `bot-strategist`: how bots play (`bots/`, `data/bots.ts`).
- `balance-analyst`: balance runs, and the numbers in `data/` with the docs to match.
- `client-engineer`: `packages/client`.
- `low-poly-artist`: the 3D look in `packages/client`: models for units, monsters and summons built in Blender 4.5 LTS from Python scripts in `packages/client/art/`, plus the board, lighting and effects, checked with renders and screenshots.
- `server-engineer`: `packages/server`.
- `determinism-auditor`: reviews sim and browser-safe server changes for anything that breaks determinism; read-only.
- `playtester`: plays the game in a browser and reports bugs; changes no code.

A new feature usually goes: game-designer, then design-keeper to check the docs, then spec-test-writer and the engineers for each package, with low-poly-artist for anything new on screen, then determinism-auditor and playtester, then balance-analyst.
