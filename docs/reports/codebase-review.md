# Codebase review

A review of the whole repository on branch `claude/optimistic-babbage-sdthke` at commit `39ed8cd`, with its line references updated after rebasing on `main` at `e348dde`, following the priorities in `CLAUDE.md` (When reviewing). Nothing was changed apart from this report. Throwaway tests and scripts were run from a scratch folder outside the repository; the ones quoted below are described well enough to rebuild.

## Summary

The game itself is in good shape. `pnpm check` passes. The combat simulation and the game layer follow their specs closely and showed no determinism problem under heavy random testing:

- 24,000 random fights each played against their mirror image;
- 3,000 random fights through an invariant checker;
- 200 random 8-player games with about 58,000 random actions, checked for conserved unit copies and rings after every action;
- every fight of six bot games replayed from a JSON round trip of its input.

The serious problems are all in online play:

- **One malformed HTTP request crashes the Node server**, ending every game on it (finding 1).
- **The secret game seed can be worked out in about two seconds** from the fight seeds sent to every player after round 1-1. That reveals every future shop, Council and pairing (finding 2). `docs/server-spec.md` accepts this risk on the belief that it needs "enough patience". It doesn't.
- **One connection can freeze the server for seconds at a time** by creating, starting and leaving lobbies (finding 3). *Fixed in #228.*
- **A Ready vote is not tied to the step it was meant for**, so a late or queued one ends the wrong step (finding 4).

In the simulation there are two smaller issues:

- Item and Gift heals still run after a fight has ended (finding 5).
- `docs/design.md` and `docs/sim-spec.md` disagree on whether a Betrayal bearer's Bow of the Galadhrim hits enemies (finding 6).

## Checks

`pnpm install` and `pnpm check` both succeed:

- **Lint and typecheck:** both pass.
- **Tests:** sim 774 passed, server 41 passed, client 1,713 passed. The client's 148 skipped tests are `it.skipIf` cases that apply only to some kinds of model. After rebasing on `e348dde`, `pnpm check` passes again with server 42 and client 1,730.
- **Build:** the Vite build succeeds.

The only warning is that the root `package.json` asks for Node ≥ 26 and the container has Node 22.23.5. Everything passed on 22.

## Findings

Most severe first.

### 1. A malformed request path crashes the whole server

- **Where:** `packages/server/src/server.ts:66`.
- **What is wrong:** the `upgrade` handler calls `new URL(request.url ?? '/', 'http://host')` with no `try`/`catch`. For paths such as `//[`, `//:99999` or `//%`, `new URL` throws. A throw inside an `'upgrade'` listener is an uncaught exception, so the process exits, and every game on it ends (`docs/server-spec.md` sections 1 and 9). `filePath` (`server.ts:140`) already catches the same error for ordinary requests, but this path doesn't.
- **Case:**
  - **Input:** a raw TCP request `GET //[ HTTP/1.1` with WebSocket upgrade headers, which needs no lobby or account.
  - **What happens:** the process dies with `TypeError: Invalid URL ... at Server.<anonymous> (server.ts:64:9) ... input: '//['`.
  - **What should happen:** the socket is destroyed and the server carries on.
- **Verified:** the real server ran on a spare port, a 10-line `net` script sent the request, and the server log shows the trace above and the process gone. Separately, `new URL('//[', 'http://host')` throws `ERR_INVALID_URL` in Node 22, and so do `//:99999` and `//%`.
- **Not checked:** whether Caddy (`Caddyfile`) passes such a path through to the server unchanged. It probably does (medium confidence). The `restart: unless-stopped` policy in `compose.yaml` brings the container back, but every game is lost each time, and the request can be repeated.
- **Fix:** parse the path inside a `try`/`catch`, or compare `request.url` without `new URL`, and `socket.destroy()` on failure. Add a server test that sends such a path.

### 2. Fight seeds sent to every player give away the game seed in seconds

- **Where:**
  - `packages/server/src/view.ts:124`: `roundRecord` sends each fight's `input`, including `input.seed`, to every seat.
  - `packages/sim/src/game/game.ts:457`: fight seeds are drawn with `randomSeed` from the game generator.
  - `packages/sim/src/rng.ts`: mulberry32 and `deriveSeed`.
- **What is wrong:** `docs/server-spec.md` sections 4 and 6 say the game's seed "is never sent to clients" and is hidden information. Two things make it recoverable anyway:
  - mulberry32 has a 32-bit state, and `randomSeed` returns a whole 32-bit output of it;
  - `deriveSeed` (the murmur3 finaliser) can be inverted.

  So two consecutive fight seeds give the state of the game generator, and from it the game seed. With the seed and the public actions, a client can compute every player's future shops and rerolls, Council options, Gift offers, pairings and fight seeds.
- **The spec's own note:** `docs/server-spec.md` section 11 (Known limits) accepts the leak because "someone with enough patience could search the 2³² seeds". In practice the search takes about 1.5 s, and about 8 s at worst, in Node.
- **Case:**
  - **Input:** the eight fight seeds in the round record of 1-1.
  - **What happens:** a brute force over the 2³² generator states finds the one whose next two outputs are the first two fight seeds. Stepping back over the 24 starting-kit draws and undoing `deriveSeed` then gives the game seed.
  - **What should happen:** nothing the server sends lets a client recover the seed.
- **Verified:** a script made a game with seed `0x5eed1234` and played round 1-1. From the record's fight seeds alone it printed `seconds: 1.423, recoveredSeed: 1592594996, secret: 1592594996, match: true`. A copy of the game made from the recovered seed then rolled seat 3's 1-2 shop exactly: `beregond,sam,haldir,pippin,haldir | beregond,sam,haldir,pippin,haldir`.
- **Fix:** make fight seeds independent of the generator that rolls shops and Councils. Two ways to do it:
  - derive them from a second secret with a one-way keyed mix, as section 11 suggests, so that one fight seed reveals nothing else;
  - draw them from the `Host`'s randomness and record them with the round.

  Either changes fights' seeds, so it is a **Fights** change in `PROTOCOL-CHANGELOG.md`. Update section 11 to say the risk is no longer accepted.

### 3. One connection can freeze the server for seconds, within the message limit (fixed in #228)

- **Status:** fixed in #228, merged as `ce2bb8f`, after this review. A lobby everyone has left now closes without its game being played. A game the bots finish, after its people have dropped out, plays on in slices across `update()` calls, and those games share 20 ms of each update (`SERVER.finishingSeconds`). One connection may create at most 10 lobbies a minute (`LOBBY.creates`, `LOBBY.createSeconds`). On the real server, the attack below now leaves the other connection's round trip under 1 ms. The rest of this finding describes the code before that change.
- **Where:**
  - `packages/server/src/match.ts:116-126` (`leave`), which calls `finish()` at `match.ts:200-205`, and `finish()` runs `autopilot.playUntil()`;
  - reached through `packages/server/src/lobbies.ts:96-98`.
- **What is wrong:** when the last person leaves, the rest of the game is played at once, synchronously, as `docs/server-spec.md` section 5.2 asks ("the bots play the rest of the game at once"). That is a whole 8-bot game, about 330–430 ms of blocked event loop.
  - Creating a lobby, starting it and leaving it costs 3 messages.
  - The rate limit (100 messages in 5 seconds, `config.ts:35-37`) allows about 33 of these per connection every 5 seconds.
  - Nothing limits connections per address.

  While the loop is blocked, every other match's timers and messages stall. This defeats the purpose of the limits in section 9.

  It doesn't need an attacker. Since `main` moved "Play against bots" onto the server, every solo game is a one-person lobby there, so anyone who quits a bot game early stalls every game on the server for a third of a second.
- **Case:**
  - **Input:** one connection sends `create`, `start`, `leave` 30 times (90 messages).
  - **What happens:** another connection's round trip (a malformed message and its `refused` reply) goes from 0.3 ms to 7,327 ms. The attacking connection isn't cut off.
  - **What should happen:** no single connection can stall the server noticeably.
- **Verified:**
  - On the real server, with the numbers above.
  - With a vitest probe through `Lobbies`, which timed one `leave` at 433, 328 and 377 ms.
  - Again after rebasing on `e348dde`, with a script through `Lobbies`: five `create`, `start`, `leave` cycles timed `leave` at 348, 356, 312, 241 and 228 ms. Each finished lobby closed on the next `update()`, so the cap of 200 lobbies never comes into play.
- **Fix:** do one of these, and also limit how many lobbies one connection or address may create and start:
  - don't play a game nobody watches: give out the remaining places without bots, which is a spec change;
  - play it in slices across `update()` calls.

### 4. A Ready vote isn't tied to its step, so a late or queued one ends the wrong step

- **Where:**
  - `packages/server/src/match.ts:88-95` (`ready`) and `194-198` (`endEarly`);
  - `packages/server/src/protocol.ts:20`, where `ready` carries nothing;
  - `packages/client/src/connection.ts:89-93` and `105-107`, which queue messages while the socket is down and send them right after `rejoin`;
  - `packages/client/src/flow.ts:258`, which sends `ready` once the results have shown, whether or not the client is connected.
- **What is wrong:** `docs/server-spec.md` section 5.1 says Ready "applies to the current step and resets when the next one starts". The server resets its votes when a step starts. But a `ready` that was meant for one step and arrives in the next counts for the next one. With one connected person, a single vote ends the step.
- **Cases:**
  - **A Ready sent near the end of planning** that arrives after the timer counts as "finished watching". The fight step ends at once and the person never sees their fight. Probe output: `fight step ms left when late ready arrived 28234 -> step now planning round [1,1] -> [1,2]`.
  - **A fight step's Ready** that arrives in the next planning ends that planning at once. Probe output: `planning of [1,2] ended by stale ready; step now fight`.
  - **The realistic case:** the connection blips while the results show. The client queues `ready` and sends it straight after `rejoin`, ending the new planning before the person has done anything. Checked with the real `SocketConnection` against the real server: after reconnecting, the client saw `state:planning` and then at once `round state:fight`.
  - **Queued `act` messages:** these are replayed after a rejoin in the same way. A queued `buy` for shop slot 2 would buy whatever the refreshed shop now has in that slot. This was not run; it was read only, high confidence.
- **Verified:** vitest probes through `Match` for the first two cases, and the real server and client connection for the third.
- **Fix:**
  - Give `ready` the step it is for (a step counter in `MatchView`, echoed back) and refuse a stale one.
  - Don't replay queued `act` and `ready` messages after a rejoin; drop them, or let the person act again on the fresh state.

  Both are **Messages** changes in `PROTOCOL-CHANGELOG.md`.

### 5. Item and Gift heals run after the fight has ended

- **Where:** `packages/sim/src/combat/combat.ts:551-577` (`regenerate`). The checks are at line 553, once per unit, and at line 567, inside the Dragon-helm's enemy loop. Nothing checks inside the rest of the item loop (line 559) or in the Hands of the King loop (line 573).
- **What is wrong:** `docs/sim-spec.md` section 13 says that when a team has no living units "the fight ends immediately ... Nothing else is processed" (also section 6.4, step 5). When a unit's Dragon-helm burn kills the last enemy, a few things still act after `end`:
  - the items it holds after the Dragon-helm (Elven Cloak, Nenya, Vilya);
  - its team's Hands of the King Gift.

  They change Health or shields and emit `heal` or `shield` events after the `end` event. Survivors and player damage aren't affected, but the event log, `result().events` and the unit states the client shows are.
- **Case:**
  - **Input:** Gimli with `['dragon-helm', 'elven-cloak']` and the Hands of the King, damaged, next to a Sam on 1 HP who is team B's last unit.
  - **What happens:** at tick 30 the events are `damage` (the burn), `death`, `end`, then `heal` 21 (Elven Cloak) and `heal` 11 (`gift: 'hands-of-the-king'`).
  - **What should happen:** nothing follows `end`.
- **Verified:** a vitest test that asserts no event follows `end` fails with exactly those two events. A random-fight fuzz hit the same thing without a set-up, in 3 of 3,000 fights (for example `after end: heal@480`).
- **Fix:** check `this.outcome !== null` before each item effect and before each Hands of the King heal, and add the test. Fixing it changes some fights' event logs, so it needs a **Fights** line in `PROTOCOL-CHANGELOG.md`.

### 6. The docs disagree on whether a Betrayal bearer's Bow of the Galadhrim hits enemies

- **Where:** `packages/sim/src/combat/combat.ts:854-858` (Betrayal attacks through `attack`) and `combat.ts:1243-1256` (the Bow's extra attacks pick the nearest enemies).
- **What is wrong:** the docs disagree, and the code follows one of them.
  - `docs/design.md` (line 580, the One Ring's drawbacks) says that at Betrayal the bearer "Attacks its nearest ally, and can't cast, for the first 3 seconds of each fight".
  - The existing test in `packages/sim/test/ring.test.ts` is titled "never casts or hits an enemy for the first 3 seconds".
  - `docs/sim-spec.md` section 12.4 says every basic attack of a Bow holder "also fires one at the nearest other targetable enemy", and section 12.6 (Betrayal) doesn't mention the Bow.

  So a Betrayal bearer with a Bow hits enemies during the 3 seconds.
- **Case:**
  - **Input:** Gimli bearing the Ring at Corruption 9 with `['galadhrim-bow']`, an ally next to him and enemies in range.
  - **What happens:** each of his attacks on ticks 1, 37 and 73 goes to the ally and also to an enemy (`['1->A0','1->B2','37->A0','37->B2','73->A0','73->B2']`), and damage lands on the enemy on ticks 8, 44 and 80.
  - **Which side looks wrong:** `docs/design.md` and the test's title describe the intended rule; `docs/sim-spec.md` didn't cover the combination.
- **Verified:** a vitest test, with the output above.
- **Fix:** have the game designer decide.
  - If enemies shouldn't be hit, skip the Bow's extra attacks while the bearer is in Betrayal and say so in `docs/sim-spec.md` sections 12.4 and 12.6.
  - Otherwise, say in the docs that they still fire, and rename the test.

### 7. A lobby host who disconnects before the start blocks the lobby

- **Where:** `packages/server/src/lobby.ts:96-104` (`leave` passes the host on) and `lobby.ts:112-116` (`disconnect` doesn't).
- **What is wrong:** `docs/server-spec.md` sections 2 and 7 say only what happens when the lobby host *leaves*. If the host's tab closes or their connection drops before the start, the client stops retrying after about 15 seconds, and only the host may `start`. The others can never start, and the lobby stays open as long as anyone in it stays connected. This is a gap in the spec more than a code bug.
- **Case:** the host disconnects; 1,000 seconds later the lobby is still open, and another member's `start` is refused with "Only the host can start the game.".
- **Verified:** a vitest probe through `Lobbies`, with that result.
- **Fix:** pass the host to the lowest connected seat when the host disconnects before the start, perhaps after a grace period, and write the rule into section 7.

### 8. Hits landing on the same tick resolve in board order, not the caster's (latent)

- **Where:**
  - `packages/sim/src/combat/combat.ts:943-948` (`landAll` walks `selection.hexes` in order) and `combat.ts:1010-1012` (landing groups are queued in insertion order);
  - `packages/sim/src/combat/abilities.ts:184-186` (`hexesWithin`) and `131-135` (the adjacent selectors), which list hexes in board row order.
- **What is wrong:** `docs/sim-spec.md` section 5 (Perspective rule) says geometric choices are made in the acting team's perspective. Take an ability that has all three of:
  - projectile delivery;
  - more than one hit;
  - a selector that returns hexes.

  Two of its hits can land on the same tick, and they resolve in board order, which is reversed for team B. Crit rolls are then drawn in a different order, so a board and its mirror can end differently.
- **Reachable today?** No. Every ability with more than one hit (Volley, My precious, Flurry) targets a single unit.
- **Case:** with Legolas's ability changed in memory to `enemiesWithin(6)`, 3 hits and `canCrit`, 8 of 300 mirrored fights ended differently, for example seed 32: `X as A -> Y@325; X as B -> Y@352`. With one hit, or with crits turned off, none did.
- **Verified:** a mirrored-fight script with the patched data. A 24,000-fight mirror fuzz on the real data found no difference.
- **Fix:** sort `selection.hexes` with `compareHexes(caster.team, …)` before landing them, or queue landing groups by (tick, hit).

### 9. Smaller server issues

- **Names keep invisible formatting characters** (`packages/server/src/lobby.ts:28-31`). `cleanName` strips only control characters (`\p{Cc}`). Right-to-left overrides, zero-width and bidi-isolate characters stay, so a person can appear as "Bot 1" or reverse text around their name.
  - **Verified:** `cleanName('‮evil​⁦Bot 1')` kept U+202E, U+200B and U+2066.
  - **Fix:** also strip format characters (`\p{Cf}`) and reserve the names bots use.
  - **Spec:** this matches the spec's wording ("control characters"), so the spec needs updating too.
- **A person who left a started game looks merely disconnected** (`lobby.ts:150`). The lobby view still shows them as a person who isn't connected, though their bot plays the rest of the game (`docs/server-spec.md` section 5.2) and they can't come back.
  - **Verified:** read only, high confidence.
  - **Fix:** show a seat that has left as a bot.
- **A file read error can crash the server** (`server.ts:133`). `createReadStream(file).pipe(response)` has no `'error'` listener. If a file becomes unreadable between the size check and the read, the stream's error event is unhandled and the process exits.
  - **Verified:** read only, medium confidence.
  - **Fix:** add an error handler that ends the response.
- **No limit per connection or address on lobbies.** One client with 200 connections can take all 200 lobbies (`config.ts`), and lobbies left by a disconnect linger 60 seconds each. This is within `docs/server-spec.md` section 7, which caps only the total, so it is a design note.

### 10. Design notes (no bug in current data)

- **Shared game generator.** The Council's automatic picks (`game.ts:249`) and the Mount Doom reward (`game.ts:427`) draw from the game generator. A person who lets the Council timer run out, or who destroys the Ring, therefore shifts every later fight seed and pairing for everyone. That is what `docs/game-spec.md` sections 4 and 9.11 say, but it cuts against the reason section 4 gives for separate streams. It is deterministic.
- **Data order matters.** The id lists used for draws (`UNIT_IDS`, `ITEM_IDS`, `COMBINED_ITEM_IDS`, `GIFT_IDS`, `TRAIT_IDS`) come from `Object.keys` of the data tables. Reordering entries in a data file changes every draw, so such a reorder is a **Fights** and **Content** change in `PROTOCOL-CHANGELOG.md`. Saying so in that file's list would help.
- **Same-tick queue entries.** `combat.ts:739` resolves only queued entries with `dueTick === tick`. An entry created during the act step for the same tick, for example by an ability with `windupSeconds: 0`, would be dropped without a trace. Every wind-up in the data is at least 0.35 s, so this can't happen today. A data test that wind-ups are positive would keep it that way.

## Tests that are missing

Only gaps where the rule matters and the risk is real:

- No test that nothing follows the `end` event in a fight that ends during the every-second effects (finding 5). A general fuzz test asserting "no event after `end`" over random fights would catch this class of bug.
- No test of Betrayal together with the Bow of the Galadhrim (finding 6). The existing Betrayal test's title claims a rule its body doesn't cover.
- No server test of a malformed request path on the upgrade route (finding 1).
- No test that a `ready` from an earlier step is refused (finding 4), because the protocol has no way to say which step a vote is for.
- No test that fight seeds don't reveal the game seed (finding 2). Once fixed, a test that a game made from a fight seed doesn't reproduce the shops would guard it.

## What was checked and found sound

- **Game layer** (`game.ts`, `player.ts`, `rules.ts`, `places.ts`, `pool.ts`, `ring.ts`, `ring-supply.ts`, `council.ts`, `matchmaking.ts`, `schedule.ts`, `gifts.ts`): read against `docs/game-spec.md` sections 5–9 and found to match.
- **Game-layer fuzz:** 200 random 8-player games with about 58,000 accepted random actions of every type, fight phase included, with gold added at random. After every action and every `advance`/`fight`, a checker confirmed:
  - unit copies conserved over the pool, shops, Council options, owned units and waiting units;
  - Rings of Power conserved until the One is destroyed;
  - no unit with more than 3 items, two Rings of Power or two components;
  - no three copies at one star level outside the fight phase;
  - board size within the level during planning;
  - unique unit ids;
  - the One Ring's bearer owned by its holder;
  - `checkAction` agreeing with `act` every time.

  No failures. The One Ring was given and destroyed dozens of times.
- **Combat:**
  - All of `combat.ts` and its modules read against `docs/design.md` sections 4–9 and `docs/sim-spec.md`.
  - 3,000 random fights through an invariant checker: dead units never act or are hit, Health and mana stay in range, no two units share a hex, interrupts are exactly right, survivors are correct, and more. Only finding 5 tripped it.
- **Determinism:**
  - 24,000 random fights, each played against its mirror image, with identical event logs.
  - Sorts all have complete or stable tie-breaks over fixed input orders.
  - No trig, `pow`, time or `Math.random` in game logic.
  - Every duration in the data rounds to ticks the same in floating point as exactly.
  - No hidden state between games in one process.
  - Fights replay identically after a JSON round trip, as the client receives them, and the sim never changes its input.
- **Server validation:**
  - 36,000 random malformed actions (NaN-like values, fractions, wrong types, `__proto__` and `constructor` keys, bad places) were sent through `Lobbies` in every step, and nothing threw or was wrongly accepted.
  - A connection acts only for its own seat.
  - Actions after elimination or leaving are refused.
  - Messages are capped at 4 KB and binary frames are refused.
  - Per-seat views hide other players' shops, shop locks, XP, Gift offers, the pool and the ring supply.
  - The static file server resists path traversal.
- **Client:** no code in `packages/client/src` writes to game or fight state. It replays fights with `createCombat`/`simulateCombat` from the input it is given.

## Skimmed or not checked

- **Client:** checked only for writes to game and fight state and for how it replays fights. Its UI logic (`flow.ts` beyond the Ready path, `play/`, `ui/`), the 3D code and the sound were not reviewed.
- **Bots** (`bots/bot.ts`): skimmed. They act only through `game.act`, so they can't break rules, but how well they play wasn't judged.
- **Server:** `main.ts`, the ping and keep-alive logic, and Council turns and bot takeover in `match.ts` were only skimmed. `view.ts` was checked against section 6 for hidden information, not field by field. Whether Caddy forwards the path in finding 1 unchanged was not tested.
- **Data and docs:** the data files were checked for keys, decimals and durations, not compared number by number with `docs/design.md`. The docs weren't checked against each other or against `docs/glossary.md` beyond the passages quoted above.
- **Not reviewed at all:** `scripts/` (the balance and versus runners), the art and music tooling under `packages/client/art/`, the Docker set-up and CI.
