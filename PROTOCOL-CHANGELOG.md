# Protocol changelog

Changes to what the client and the server must agree on to play online (`docs/server-spec.md` section 8). The protocol has its own version, `PROTOCOL_VERSION` in `packages/server/src/protocol.ts`, a whole number that is separate from the game's version in `CHANGELOG.md`. A game release can leave the protocol as it was, as one that only changes the interface does.

## What changes the protocol

A change that would make a client and a server built from before and after it disagree. That covers more than the messages, because the client runs the same sim and game rules as the server:

- **Messages**: a message added, removed or changed in `ClientMessage` or `ServerMessage`, or in the types they carry: `LobbyView`, `SeatView`, `MatchView`, `RoundRecord`, and the sim's types inside them, such as `Action`.
- **Meaning**: a value whose meaning changes, such as a field that counts something else or a reason the server now sends.
- **Content**: a unit, trait, item, Gift, ring or monster added or removed, or its id changed, since the views carry ids the client looks up.
- **Fights**: a sim change that makes any fight play out differently, since the client replays each fight from its input in `RoundRecord`, and showing a different fight from the one the server decided is a bug.
- **Rules**: a change to which actions the game allows (`game/rules.ts`), since the client asks it before sending one, or to how the game plays out around the fights, such as what a shop roll or a Gift draws, since the client runs the same game layer.

A client-only change, such as to a panel, a model or a sound, doesn't change the protocol.

## How to keep it

- A change to the protocol adds its line under the unreleased protocol version, in the same commit. If there is no unreleased version, the change raises `PROTOCOL_VERSION` by one and opens its heading above the others, as `## Version 2 (unreleased)`. Changes until the next game release then add their lines under that heading without raising the version again.
- Start each line with a tag from the list above (**Messages**, **Meaning**, **Content**, **Fights**, **Rules**), say what changed, and for a message, which way it goes.
- When a game version is released, the unreleased protocol version's heading, if there is one, names it: `(game 0.2.0)`. A release that leaves the protocol as it was adds nothing here.

---

## Version 3 (unreleased)

- **Fights** Legolas's ability is Shield-surf in place of Flurry, so fights with him play out differently. Events gain the `slide` kind of `dash` and the `slide` delivery of a cast's aims, whose `units` hold one entry per arrow.
- **Messages** New `setOpen`, client to server, with `open`, a boolean: the lobby host opens or closes the lobby before the start. Anyone else is refused with "Only the host can open or close the lobby.", and a first game's lobby with "That game is for one person."
- **Messages** `LobbyView` (in `lobby`, server to client) carries `open`, `practice`, true for a lobby from a chosen seed or a test start, and `gameId`, the id its game is stored under, null before the start.
- **Messages** New `watchLobbies`, client to server, from a connection outside a lobby, and `openLobbies`, server to client, its answer: the open lobbies, each an `OpenLobby` with its `code`, `hostName`, `hostPicture` (the account's profile picture, null for a guest) and `people`, sent at once and again whenever they change, until the connection closes or takes a seat.
- **Messages** `SeatView` (in `LobbyView`, server to client) carries `account`, whether the seat's name is an account's.
- **Meaning** For a connection opened with a session cookie, `create` and `join` (client to server) use the account's name in place of theirs, and a `join` to a lobby the account has a seat in gives that seat back, as `rejoin` does, after the start too.
- **Rules** A Council pays the interest and base income of the round after it as it starts, and that round pays none.
- **Fights** A unit whose target is out of range goes for the enemy that takes the fewest moves to reach, and Burglars target the farthest enemy only for their leap, so most fights play out differently, and games with them.

## Version 2 (game 0.2.0)

- **Fights** Nothing follows a fight's `end` event: when Dragon-helm's damage kills the last enemy, its holder's other items and the team's Hands of the King no longer heal or shield that second, so those fights' event logs end sooner.
- **Content** New unit `shelob`.
- **Fights** Every `damage` event carries `poison`; Shelob's Sting of Shelob poisons and Wounds, with the new `poison` and `wounded` statuses, and Wounded cuts heals, so fights with her play out differently; she joins the pool, so shops and games play out differently too.
- **Content** New units `gloin`, `bandobras`, `arwen` and `alatar`.
- **Fights** Every `damage` event carries `savedBy`; Arwen's Evenstar gives Grace, a new `grace` status whose save leaves a unit at 1 Health, so fights with her play out differently; the four new units join the pool, so shops and games play out differently too.
- **Content** New units `grima`, `shagrat`, `olog-hai` and `mouth-of-sauron`; new traits `isengard` and `sage`; the trait `orc` is now `mordor`; new Gifts `red-book` and `black-gate`.
- **Fights** Uglúk's, Gothmog's and Frodo's abilities changed, units changed traits, the Dark Lord amp goes to Mordor and Nazgûl units, and fights have pulls, mana drains, Despair, feeding the carry and the breeding pits, so fights with them play out differently. Events gain the `drain` and `feed` types, `despair` statuses, `pull` displacements, shrugs and aims, and `status` events with `expiresTick` null for an ability buff that lasts the fight.
- **Messages** `CombatInput` (in `RoundRecord`'s fights, server to client) carries `pits`, each team's breeding pits stacks, which the fight reads.
- **Messages** `PlayerView` and `PublicPlayer` (in `MatchView`, server to client) carry `pitsStacks`, each player's breeding pits stacks.
- **Fights** Sam's, Grishnákh's, the Ringwraith's, Boromir's, Théoden's, Treebeard's and Sauron's abilities changed, Large units can't be displaced and stout hearts shrug every control effect, so fights with them play out differently. Every death event now carries `executedBy`.
- **Messages** `create` (client to server) takes an optional `seed`, 1 to 64 letters, digits and hyphens, for the game's seed. A server started with `--chosen-seeds` plays it; any other refuses the `create` with "This server doesn't take chosen seeds." A `create` with a seed that isn't one is malformed.
- **Meaning** `refused` (server to client) for `create` has a new reason, "You are making new games too quickly. Wait a moment.", for a connection that has created 10 lobbies in the last 60 seconds.
- **Meaning** Once every person in a game is out, the server sends its connected people a `state` after each update's steps while the bots finish it, over a second or two rather than at once, and no `round` for those steps.
- **Meaning** The server sends `left` with a new reason, "Something went wrong with this game, and it has ended.", when an error inside a game ends that lobby, and `refused` with "Something went wrong on the server." when handling a message breaks something outside a lobby, or a `create`, `join` or `rejoin` breaks before its sender has a seat. Server to client.
- **Rules** The game layer's generators are SHA-256 streams keyed by the game seed, so a seed plays out differently: other starting kits, shops, Gift offers, Councils, matchmaking, loot and fight seeds.
- **Messages** New `hello`, client to server: the client's protocol version, as the first message on each connection. The server refuses every other message from a connection until it has said `hello` with the server's version.
- **Messages** New `welcome`, server to client: the server's protocol version and the build id of the client it serves, in answer to every `hello`.
- **Meaning** `refused` has a new reason, "This page is out of date. Reload it to play.", for any message from a connection that hasn't said `hello` with the server's protocol version, such as one from a client from before the handshake.
- **Messages** `create` (client to server) takes an optional `testStart`, `{ stage, round, gold }`, which has bots play every seat until that round begins and then gives each person the gold. Only a server started with `--chosen-seeds` plays it; any other refuses the `create` with "This server doesn't take chosen seeds." Stage and round must be whole numbers from 1 to 99 and gold one from 0 to 9999, or the `create` is malformed.
- **Rules** A player's shop rolls and Gift units leave out the units they own at 3★ on the bench or the board, with weight 0 and no draw added or taken away, so games in which someone owns a 3★ play out differently; Councils and the starting kit leave nothing out.
- **Messages** New `ping`, client to server, with an `id`, a whole number from 0 to 2³² − 1, and `pong`, server to client, its answer with the same id, for the performance stats' round trip. The server answers a `ping` from a welcomed connection in a lobby or out of one and changes nothing else; a `ping` without such an id is malformed.
- **Meaning** The fight step's `ms` (in `MatchView`, server to client) holds 6 seconds of results instead of 4; the client works out when every fight of the round has ended from it, less its results and slack.
- **Messages** `create` (client to server) takes an optional `firstGame`, a boolean, that makes the lobby a first game (`docs/server-spec.md` section 5.5): a game against bots with gentler bots, whose steps wait for the person while they are connected. It goes with `seed` and `testStart` as they go with each other; a `firstGame` that isn't a boolean makes the `create` malformed.
- **Messages** `MatchView` (in `state`, server to client) carries `firstGame`, true in a first game.
- **Meaning** `StepView.ms` (in `MatchView`, server to client) is null in a first game while its step waits for the person: their Council turn, planning and the fight step, while they are connected and not idle. Once they are idle, it counts down as in any game.
- **Meaning** `refused` (server to client) for `join` has a new reason, "That game is for one person.", for a first game's lobby, before its start and after.

## Version 1 (game 0.1.0)

The protocol as it stood when this changelog started, not listed here.
