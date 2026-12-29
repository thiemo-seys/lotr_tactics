# Server Spec

Implementation spec for online play: lobbies, a server that runs games authoritatively, and bots in the seats people don't fill. This is step 4 of the build order (`design.md` section 11).

- `design.md` is the source of truth for game rules. `game-spec.md` defines the game the server runs; this spec only adds who plays each seat, when things happen, and what goes over the network.
- Every timer and limit here is a *placeholder*. They live in `packages/server/src/config.ts`, not in logic.

---

## 1. Scope

**In scope**

- Lobbies of 8 seats that people create, and join with a code or, once opened, from the menu. When the lobby host starts, bots take the empty seats.
- The match runner: it runs one game on the server (`createGame` from `game-spec.md` section 10), with the timers, the bots and the Ready votes.
- What each player is allowed to see, and the messages between client and server.
- Disconnecting and rejoining: a game that waits, or a bot that takes the seat over.
- A Node server: WebSockets, plus the built client served from the same port.
- The play page gains a menu, a lobby screen and online games.
- Logs, error reports from the server and the pages, and replaying a game from a report (section 13).

**Out of scope (later)**

- Accounts, which `accounts-spec.md` defines, ranking, which `ratings-spec.md` defines, and a matchmaking queue.
- Resuming games. Lobbies live in memory, so a restart ends every game. What is stored of a game is in `data-spec.md`.
- Several server processes.
- Watching a game the person has no seat in.
- Chat and emotes.

---

## 2. Defaults set by this spec

These are not in `design.md` yet. They were chosen to remove ambiguity and can be changed.

| Topic | Default |
|---|---|
| Transport | Plain WebSockets (the `ws` package) with JSON messages, at `/ws` on the page's own origin |
| Lobby size | 8 seats. Bots take the empty seats when the game starts |
| Joining | With a 5-character code, or a link to `play.html#lobby=CODE`. An open lobby can be joined from the menu too; lobbies start unlisted |
| Lobby host | The person who created the lobby. If the lobby host leaves before the start, the person in the lowest seat becomes lobby host |
| Starting | The lobby host starts with 1 to 8 people. Nobody can join after the start |
| Council turn | 15 seconds for each group. Bots pick one at a time, each 1.5 seconds after the turn starts or the pick before it, while someone is still in the game to watch |
| Planning | 30 seconds (`design.md` section 9), or 45 in a round with a Gift offer. It ends early once every person still in the game is Ready, whoever's seat has been handed over aside (section 5.2) |
| Fight step | The round's longest fight with its lead-in, plus 1 second, 6 seconds of results and 2 seconds of slack. It ends early once every connected person still in the game has finished watching |
| Disconnecting | A game with one person still in it and nobody connected waits. In any other, once time runs out, the seat's bot picks for a Council turn, or takes the seat over from planning until the person rejoins (section 5.2) |
| Leaving a game | The seat's bot plays it for the rest of the game |
| Everyone out | Once every person is out, the bots play the rest of the game, a step at a time in the server's updates |
| Closing lobbies | At once when everyone has left, without the game playing on, or when the game is over and nobody is connected. Otherwise 60 seconds after the last person disconnects, or 10 minutes for a waiting game |
| Hidden information | Other players' shops, shop locks, XP and Gift offers, the pool and the seed |
| Names | 1 to 20 characters. Bots are named Bot 1, Bot 2 and so on, in seat order |
| Games against bots | A lobby on the server with one person in it, started at once, so bots take the other 7 seats. There are no offline games |
| First game | A game against bots that nobody can join (section 5.5) |
| Idle in a first game | 20 minutes in one match step with nothing from the person, after which the seat's bot plays it until their next `act`, or `ready` in planning |

---

## 3. Package layout

`packages/server`, the third package in `design.md` section 10. Everything except `server.ts`, `main.ts` and `node/` uses neither Node nor the DOM, so the client can import it, for the protocol, the views and the timers, and its tests can run lobbies in-process. ESLint enforces this. Time and randomness come in through a `Host` object (section 4).

```
packages/server/
  src/
    index.ts       the browser-safe entry, imported by the client as @lotr-tactics/server
    config.ts      timers and limits
    host.ts        the Host interface: time and randomness
    log.ts         log entries and the Logger the owner passes in
    protocol.ts    message types, and checking messages from clients
    view.ts        what a seat sees of the game and of a round
    match.ts       one game: steps, timers, bots and Ready votes, and the record of its inputs
    report.ts      game reports, fingerprints and replaying a match's record
    lobby.ts       one lobby: seats, lobby host, start, connections
    lobbies.ts     every lobby on a server: codes, joining, closing idle lobbies
    open-lobbies.ts  open lobbies and who watches
    chronicle.ts   notes on each seat, for the stored summary (data-spec.md)
    fought.ts      what a seat's units did in fights
    played-game.ts a game as stored
    account.ts     an account, and its allowed names (accounts-spec.md)
    stats/         the statistics' numbers, and what a page may count
    node/          Postgres, the API, signing in and the statistics' password
    security.ts    web origins that may open a WebSocket, and security headers
    server.ts      the Node server: HTTP, static files and WebSockets
    main.ts        reads PORT, starts the server and writes its logs
  scripts/
    replay.ts      pnpm replay: plays a game again from a report
    bot-numbers.ts pnpm bot-numbers: the bots' numbers in the statistics
  test/
```

- `pnpm dev`'s Vite server passes `/ws`, `/report`, `/api` and `/auth` on to the game server, and `pnpm start`'s server serves `packages/client/dist` too.

---

## 4. `Host`

The browser-safe code gets time and randomness from a `Host`:

```ts
interface Host {
  now(): number;       // milliseconds, from any fixed start
  random(): number;    // [0, 1), for lobby codes and game seeds
  token(): string;     // an unguessable string, for rejoining
}
```

- Nothing has its own timers. The owner calls `update()` about every 100 ms, which runs anything whose time has come. Tests use a fake `Host` and move its clock forward.
- A game's seed is 16 bytes from `random`, unless the lobby was created with a chosen seed (section 9). It is never sent to clients.

---

## 5. Match runner

`Match` runs one `Game` for 8 seats. Each seat is a person or a bot. Each seat also has a `Bot` (`game-spec.md` section 11), which plays it while no connected person is in it (sections 5.2 and 5.5).

### 5.1 Steps

The match is always in one step:

| Step | Ends | Then |
|---|---|---|
| `council` | When every member of the current group has picked, or after 15 seconds, when `advance()` picks for anyone who hasn't | The next group's `council` turn, or `planning` |
| `planning` | After 30 seconds, or 45 if anyone has a Gift offer when it starts, or once every person still in the game is Ready (section 5.2). It ends with `fight()`, which runs the fights | `fight` |
| `fight` | After the round's longest fight with its lead-in, plus 1, 6 and 2 seconds (section 2), or once every connected person still in the game has finished watching | The game's next phase: `council` or `planning` |
| `over` | When the lobby closes | |

- **Entering a step:**
  - **Council:** bots in the current group pick one at a time, so people see each pick as it comes: in the group's own order, lowest HP first as the Council's seals show it (`game-spec.md` sections 9.6 and 12), each `TIMERS.councilBotPick` (1.5 seconds *(placeholder)*) after the turn starts or after the bot pick before it was due, which keeps the pace when updates come late. A person's pick in between doesn't change the bots' times. A bot that finds nothing it would take isn't asked again in that turn, and the turn's time running out picks for it (`advance()`). If the bots complete the group, the next group starts. Once every person is out, nobody watches, so the bots pick at once, those still to pick in the turn the last person leaves included (`council-pace.ts`).
  - **Planning:** bots plan, in an order that rotates by one seat each round.
- **Early ends:** a step ends early only if at least one connected person still in the game counts towards it.
- **Ready** applies to the current step and resets when the next one starts. In planning it means "end planning". In a fight step it means "I've finished watching". It can't be taken back.
- **During a fight step** the game is in its fight phase (`game-spec.md` section 9.4): people can shop and use their bench, and the game's rules refuse anything that touches the board. Planning ends with `fight()`, and the fight step with `advance()`, which pays the fights' gold and loot and starts the next round: its income, and new shops.
- **Everyone out:** once every seat with a person is out, the bots play the rest of the game, and the match goes to `over`. They play it in `update()`, not at once, so one game can't hold up the server:
  - Each `update()` plays steps one after another, each as it would end on its timer, until the game is over or the `Host`'s clock reaches a deadline its lobby gives. Lobbies give every such match on the server, together, `finishingSeconds` (0.02) of each update, starting one lobby later each update so they all go on. A step that starts in time runs to its end, so an update can run past the deadline by one step: a round's fights, about 50 ms at most late in a game.
  - How the steps are spread over updates changes nothing in the game: it ends the same as if played at once.
  - The connected people, who are all out, get a `state` after each update's steps, so they see the standings, but no `round`, not even on rejoining: nobody watches those fights.
  - A lobby that everyone has left closes before its game plays on (section 7), since nobody can come back to see it.

### 5.2 Seats

- A seat with a person is played by that person while they are connected.
- **A waiting game:** when one person is still in the game and nobody is connected, not even someone who is out, the match stands still: updates do nothing, so no time runs out and no bot acts. That includes every game against bots. When someone rejoins, the step and the bots' Council picks go on with the time they had left, a Council turn or planning with at least `TIMERS.rejoined` (10 seconds *(placeholder)*).
- **Disconnecting** from any other game leaves it going, and the seat as it is until time runs out, so a short absence costs nothing:
  - A Council turn waits for their pick until its time runs out. Then their bots pick, in the group's order, before `advance()` picks at random for anyone else.
  - Planning doesn't end early without them. When it runs out of time, the seat is **handed over** to its bot, which plans before `fight()` and the random picks of Gifts left, several in the bots' order (section 5.1), and from then on as in an empty seat. So someone who is gone for good holds up one planning, no more.
  - A fight step waits only for the people who are connected.
- **Rejoining** gives the seat back from that moment. Anything the bot did stays.
- **Leaving** during a game gives the seat to its bot for good. The person's token stops working.
- Seats keep the numbers they had in the lobby. Each bot has the seed and the seat, so a match with the same seed and the same people's actions plays out the same way. The match keeps a record of those actions and the rest of what moves it on (section 13.1).

### 5.3 Fight step length

- A fight lasts `finalTick / TICKS_PER_SECOND` seconds.
- A fight's lead-in lasts 1 second, plus 1 second for each Gift on the side with the most `gift` events (`fightLeadSeconds`; `viewer-spec.md` section 5, The lead-in).
- The step length is the longest of the round's fights with its lead-in, plus 1 second for the finished fight to stay on screen, plus 6 seconds of results, plus 2 seconds of slack for slow connections.

### 5.4 Test starts

A match can be given a test start (`game-spec.md` section 12, Test starts): a round and an amount of gold. Before its first step, the seats' bots play the game, people's seats too, until that round's Council or planning begins; then each person gets the gold from the game's `grantGold`, which no action can reach, and the first step starts there. If the game ends first, the match is over. A lobby gets a test start only from a `create` on a server that takes chosen seeds (section 9).

### 5.5 The first game

A `create` with `firstGame` (section 8) makes a first game (`game-spec.md` section 12.19): a game against bots, started as one is, whose lobby refuses every `join` with "That game is for one person."

- **Steps wait:** while the person is connected and not idle (below), their `council` turn waits for their pick, `planning` for their Ready, and `fight` for them to have finished watching; no `timeout` comes, and `StepView.ms` is null. The rest is as in any match: other groups' Council turns keep their timer, bots in the person's group pick each `councilBotPick`, and a Gift offer left unpicked when planning ends is picked at random.
- **Disconnecting** makes it a waiting game, as any with one person (section 5.2), and its steps still have no time on the return.
- **Idle:** after `TIMERS.firstGameIdle` (20 minutes *(placeholder)*) in one step since it began or the person's last `act`, `ready` or reconnect, a `timeout` makes them idle: the seat's bot plans or picks at once, and the step ends. The seat stays the bot's, disconnects included, until the person's next `act`, or `ready` in planning: the page sends a fight step's `ready` itself.
- **Replays:** a `timeout` finds whose part the bot plays in what the inputs built, in any game. Replays need no clock.
- **Bots:** the 7 bots' seats play by the first game's numbers (`game-spec.md` section 11), the person's seat's bot by the usual ones.
- **Views and records:** `MatchView.firstGame` says it is one, for a page that rejoins, and the match record keeps it (section 13.1).

---

## 6. Views

Each seat gets its own view of the game. The server never sends the seed or the pool.

```ts
interface MatchView {
  you: number;                 // the seat this view is for
  step: StepView;
  stage: number;
  round: number;
  type: RoundType;
  phase: Phase;
  me: PlayerView;              // the receiver's own player, in full
  players: PublicPlayer[];     // everyone, in seat order, including the receiver
  council: CouncilState | null;
  ring: RingView;              // the One Ring, which everyone sees (game-spec.md section 9.11)
  ready: number[];             // seats that are Ready in this step
  firstGame: boolean;          // a first game (section 5.5)
}

interface StepView {
  kind: 'council' | 'planning' | 'fight' | 'over';
  ms: number | null;           // milliseconds left when sent, or null for over and a first game's waiting step (section 5.5)
}

type PublicPlayer = Omit<PlayerView, 'shop' | 'shopLocked' | 'xp' | 'giftOffer' | 'giftRerolled'>;
```

- The rest of a `PlayerView` is public: everyone sees each player's board, bench, items and how many Smith's Tongs they have (`tongs`, `game-spec.md` section 7.7).
- The forge of Erebor's heat, `PlayerView.forgeHeat` (`game-spec.md` section 5), is a player field everyone sees: `PublicPlayer` passes it on as it is, so the trait tracker can show it on another player's board. The breeding pits' stacks, `PlayerView.pitsStacks`, are one too, passed on the same way.
- A round is sent as a `RoundRecord`. This is a `RoundReport` whose fight results leave out their events, which are long and can be replayed from the input. A client replays a fight with `createCombat(fight.input)`, in the person's browser, which gives the server's result in every JavaScript engine (`sim-spec.md` section 4), and checks its replay against the result (section 10, The fights' check).
- `ms` counts from when the message was sent, so clients don't need clocks that agree with the server.

---

## 7. Lobbies

- **Codes:** 5 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, which leaves out characters that look alike. Codes are not case-sensitive and are unique among the server's lobbies.
- **Seats:** 8, numbered 0 to 7. A person joining takes the lowest free seat. Leaving before the start frees the seat.
- **Names:** trimmed, with control characters removed, and cut to 20 characters. An empty name becomes "Player n", where n is the seat plus 1. Someone signed in has their account's name instead (`accounts-spec.md` section 4).
- **Tokens:** each person in a lobby gets a token when they join. `rejoin` with the code and the token gives them their seat back on a new connection. If the seat is still connected somewhere else, that older connection is told so and dropped.
- **Start:** only the lobby host can start, before the game has started. Empty seats become bots, named Bot 1, Bot 2 and so on, in seat order.
- **Open lobbies:** the lobby host can mark the lobby as open, and change it back, until the start. An open lobby is on the menu's list, with the lobby host's name and how many of its seats are taken, for anyone to join.
  - It is on the list only while it has a free seat, hasn't started and its lobby host is connected, since nobody else could start it. It comes back when a seat frees up or the lobby host does.
  - If the lobby host leaves, it stays open under the new one's name.
  - Unlisting it takes it off the list; its code and link work either way.
  - A first game can't be opened, and a game against bots starts at once from an unlisted lobby, so neither is ever listed.
  - The list holds the 50 newest, newest first (`LOBBY.listed`).
- **One lobby per connection:** a connection that is in a lobby has to leave before it can create or join another.
- **Closing:** a lobby closes at once when everyone in it has left, without its game playing on (section 5.1), and when its game is over and nobody is connected. Otherwise it closes 60 seconds after its last person disconnects (`LOBBY.idleSeconds`), or 10 minutes for a waiting game (`waitSeconds`), unless someone comes back first.
- **Limits:** at most 200 lobbies on a server. On a full one, a `create` closes the lobby that has been without anyone connected the longest, if that is at least 60 seconds, so waiting games keep nobody out. A connection can create at most 10 lobbies in 60 seconds; another `create` is refused with "You are making new games too quickly. Wait a moment." Other connections aren't held up.

---

## 8. Protocol

JSON text messages over one WebSocket.

The protocol has a version of its own, `PROTOCOL_VERSION` in `protocol.ts`, separate from the game's version, and shown beside it on the menu (section 10, Menu). It goes up by one with the first change after a game release that a client and a server built from either side of it would disagree on, and later changes before the next release keep it: the messages and the types they carry, but also content ids, fights (the client replays each fight from its input) and which actions the game allows. `PROTOCOL-CHANGELOG.md` lists what counts and each version's changes.

**Handshake.** Each connection starts with one exchange that checks the client and the server agree:

1. The client sends `hello` with its `PROTOCOL_VERSION`, as its first message on every connection, a reconnection included, and sends nothing else until the answer.
2. The server answers every `hello` with `welcome`: its own `PROTOCOL_VERSION`, and the build id of the client it serves. It answers whatever the client's version, so the client can tell which of the two is out of date.
3. A connection is heard only after a `hello` with the server's protocol version. Until then, or after a `hello` with another version, the server refuses every other message with "This page is out of date. Reload it to play.", so a client from before the handshake, which never says `hello`, sees that reason on its menu.
4. The client then decides what to do with the `welcome` (section 10, Versions): play, reload the page to get the server's build, or go back to the menu.

`hello` and `welcome` never change their shape, so a client and a server of any two versions can read them.

**Build id.** Each `vite build` of the client gives the build a new id, from the game version, the time and a random part, such as `0.2.0-mxbpl4fm-447900`. It is built into the bundle, and written beside it in `packages/client/dist/build.json` as `{ "build": "…" }`, which the server reads as it starts (section 9). A build is a whole client: two builds can differ in their fights or rules within one protocol version, which changes only once between game releases. The Vite dev server's client, and a server with no client build to serve or no `build.json`, have the dev build, `dev` (`DEV_BUILD`), and builds are compared only when neither is the dev build.

**Client to server**

```ts
type ClientMessage =
  | { type: 'hello'; protocol: number }  // the first message on each connection
  | { type: 'create'; name: string; seed?: string; testStart?: { stage: number; round: number; gold: number }; firstGame?: boolean }
      // seed: 1 to 64 letters, digits and hyphens; testStart (section 5.4): stage and round whole numbers from 1 to 99, gold from 0 to 9999; both on a server that takes chosen seeds (section 9); firstGame: section 5.5
  | { type: 'join'; code: string; name: string }
  | { type: 'rejoin'; code: string; token: string }
  | { type: 'watchLobbies' }              // outside a lobby: asks for the open lobbies, now and as they change
  | { type: 'setOpen'; open: boolean }    // from the lobby host, before the start
  | { type: 'start' }
  | { type: 'leave' }
  | { type: 'act'; action: Action }      // game-spec.md section 10
  | { type: 'ready' }
  | { type: 'ping'; id: number };       // id: a whole number from 0 to 2³² − 1; for the performance stats' round trip
```

**Server to client**

```ts
type ServerMessage =
  | { type: 'welcome'; protocol: number; build: string }            // the answer to every hello
  | { type: 'joined'; code: string; seat: number; token: string }   // after create, join or rejoin
  | { type: 'lobby'; lobby: LobbyView }      // whenever seats, the lobby host or connections change
  | { type: 'openLobbies'; lobbies: OpenLobby[] }   // the whole list, to connections watching it
  | { type: 'state'; state: MatchView }      // whenever the game, the step or Ready votes change
  | { type: 'round'; round: RoundRecord }    // when a round with fights ends its planning, just before the fight step's state
  | { type: 'left'; reason: string }         // the connection is no longer in a lobby
  | { type: 'refused'; request: ClientMessage['type'] | 'unknown'; reason: string }   // 'unknown' for a malformed message
  | { type: 'pong'; id: number };            // the answer to a ping, with its id

interface LobbyView {
  code: string;
  host: number;                // seat of the lobby host
  started: boolean;
  open: boolean;               // whether the lobby host has opened it (section 7)
  practice: boolean;           // from a chosen seed or a test start
  seats: SeatView[];           // 8, in seat order
}

interface OpenLobby {          // everything people outside a lobby are told of it
  code: string;                // to join it with
  hostName: string;
  hostPicture: string | null;  // the account's profile picture, or null for a guest
  people: number;              // seats taken, of 8
}

interface SeatView {
  kind: 'empty' | 'person' | 'bot';
  name: string;                // '' for an empty seat
  account: boolean;            // whether it is an account's name
  connected: boolean;          // false for bots and empty seats
}
```

- Anything the client sends that isn't allowed gets `refused` with a reason, and changes nothing. Examples: a message that doesn't match `ClientMessage`, any message before a `hello` with the server's protocol version, an unknown code, a full or started lobby, `start` or `setOpen` from someone who isn't the lobby host, or an action the game refuses.
- `act` is refused in the `over` step and from seats that are out. In a fight step the game's rules allow only shopping, the bench and the player's items, and refuse anything that touches the board (section 5.1, `game-spec.md` section 9.4).
- After `joined`, the server sends `lobby`. Once the game has started, it also sends `state`, and during a fight step, the `round` first, unless the bots are finishing a game whose people are all out (section 5.1). A page that rejoins mid-fight can therefore pick it up (section 10).
- `ping` gets `pong` with the same id at once, in a lobby or out of one, and changes nothing else; like every other message, it is refused before a `hello` with the server's protocol version, and it counts towards the connection's message limit (section 9). The play page sends one every 2 seconds only while the performance stats are on (`viewer-spec.md` section 6, Performance stats), to time the round trip.
- `watchLobbies` gets `openLobbies` at once, then again whenever the list has changed, looked at once a second at most (`LOBBY.listSeconds`), and only while someone is watching. It ends when the connection closes or takes a seat. The server pushes rather than the menu polling, so a menu left open costs nothing while nothing changes.
- `left` is sent after `leave`, when the lobby closes, and when the same seat rejoins from another connection. A lobby whose game breaks closes at once (section 13.2), with the reason "Something went wrong with this game, and it has ended."; a client shows it as it shows any `left` reason, so this needs nothing new of either side.

---

## 9. Server process

- An HTTP server on `PORT` (default 8080). It serves the files in `packages/client/dist` if they exist, and upgrades `/ws` to a WebSocket.
- **Web origins**, against cross-site WebSocket hijacking: a page on another site opening a WebSocket to the game server from a player's browser. An upgrade on `/ws` goes ahead if:
  - its `Origin` header's host name and port match its `Host` header's, so it comes from the page's own web origin. This holds behind Caddy and the Vite dev server's proxy, which both keep the `Host` header;
  - its web origin is in `ALLOWED_ORIGINS`, a comma-separated list such as `https://tactics.example.com,http://192.168.1.20:5173`, for setups where the page and the server don't share a host. An entry that isn't an http or https web origin stops the server at the start;
  - it has no `Origin` header. Browsers always send one, so such a request comes from a program, which could send any `Origin` it liked; refusing it would protect nothing.

  Any other upgrade, a `null` web origin included, gets 403 and a `websocket-refused` line in the log (section 13.2). `security.ts` makes the decision, without Node, so it is tested on its own.
- **Security headers** on every response, the same from `pnpm start`, the Docker image and behind Caddy (`security.ts`):
  - `Content-Security-Policy`: scripts, styles, fonts, media and everything else from the page's own web origin only (`'self'`), with no inline scripts or styles, so the client puts no `style` attributes in its HTML strings; images from `data:` URLs too, for a chevron in `style.css`, but not from `blob:` URLs, from which three.js would load images in a model, since the models hold none; connections to the page's own web origin, with the WebSocket's `ws:` and `wss:` URLs named as well, for older Safari, whose `'self'` doesn't cover them; no plugins (`object-src 'none'`), no framing by any page (`frame-ancestors 'none'`), and `<base>` and forms only to the page's own web origin.
  - `X-Content-Type-Options: nosniff`, so each file is served with its own content type: `.webp`, `.mp3` and `.woff` included.
  - `Referrer-Policy: no-referrer`.
  - `Permissions-Policy` turning off the camera, microphone, geolocation, payments, USB, serial, HID, MIDI, motion sensors and screen capture. The clipboard, which the play page uses, and full screen keep their defaults.
  - `Cross-Origin-Opener-Policy: same-origin`.

  `Strict-Transport-Security` is Caddy's, since only Caddy serves HTTPS. The Vite dev server (`pnpm dev`) and `vite preview` send the same headers (`vite.config.ts`), but the dev server's policy allows inline styles, since it puts each CSS file in a `<style>` element.
- **Caching:** browsers keep the client's files between visits, so a person who comes back downloads only what has changed (`game-spec.md` section 12, Loading). The same from `pnpm start`, the Docker image and behind Caddy:
  - A URL that changes whenever its file does is sent with `Cache-Control: public, max-age=31536000, immutable`, so the browser keeps it for a year without asking again: Vite's files in `/assets/`, whose names carry a hash of their content, and the files in `public/`'s folders that the client asks for with `?v=` and the start of a hash of their content, which each build works out (the client's `assets.ts` and `vite.config.ts`; none in the dev server).
  - Every other file, the pages, `build.json` and the icons among them, is sent with `Cache-Control: no-cache`, an `ETag` from its size and time, and a `Last-Modified`. A request whose `If-None-Match`, or without one, whose `If-Modified-Since`, matches the file as it is gets 304 with no body. So a new build's pages, and with them its files' new URLs, reach browsers at once.
  - Text and the `.glb` models and arenas go gzipped to a browser that takes gzip, with `Vary: Accept-Encoding` and an `ETag` of their own. Each file is compressed once, off the main thread, and kept while it is unchanged. Images, fonts and music are compressed already and go as they are.
- It reads the client's build id from `packages/client/dist/build.json` as it starts, and sends it in each `welcome` (section 8). Without the file it sends the dev build. `pnpm start` builds the client first, so its build and the server's agree; under `pnpm dev`, the page has the dev build, so only the protocol versions are compared.
- `lobbies.update()` runs every 100 ms. The matches whose people are all out share 20 ms of each update to play on (section 5.1).
- **Limits:**
  - Messages are at most 4 KB.
  - A connection that sends more than 100 messages in 5 seconds is closed.
  - Connections are pinged every 30 seconds and dropped if they don't answer.
- A dropped connection counts as a disconnect (section 5.2).
- **Chosen seeds:** started with `--chosen-seeds`, the server lets `create` choose the game's seed, so a game's start (its shops, Councils and PvE rounds, and the bots) can be played again, for development and the playtester. The person's own actions still make each game its own. `pnpm dev` starts the server with it; for a built server, `pnpm --filter @lotr-tactics/server start --chosen-seeds`. The same flag lets `create` ask for a test start (section 5.4), which starts the game at a later round with extra gold. It is off otherwise, since the seed is hidden information (section 2) and a test start gives gold: a `create` with a seed or a test start is refused with "This server doesn't take chosen seeds." The seed is still never sent to clients.
- `POST /report` takes the pages' error reports (section 13.3), `/api/` is in `data-spec.md` sections 4 and 5, `/api/account` and `/auth/` in `accounts-spec.md` section 7, and `/api/leaderboard` in `ratings-spec.md` section 6. Every other path takes only `GET` and `HEAD`, and another method gets 405.
- A request's path is read without throwing: a target that isn't a URL path, such as `//[`, which Node lets through, is a path the server doesn't know, so it gets 404 (or 405), and a WebSocket upgrade to it is dropped.
- SIGINT and SIGTERM close the server, which ends every game.
- **Deployment:** the `Dockerfile` builds the client and runs the server from its source with `tsx`, as the `node` user, on `PORT`. `compose.yaml` runs it behind Caddy (`Caddyfile`), which serves HTTPS for the domain in `DOMAIN`, redirects HTTP, passes `/ws` through with its `Host` header, passes on the game server's caching headers and compressed files, compresses text and `.glb` models for a browser that takes another encoding but not gzip, and sends `Strict-Transport-Security` for a year, not preloaded and not for subdomains. `compose.yaml` passes `ALLOWED_ORIGINS` from `.env` to the game server. Only Caddy's ports 80 and 443 are open on the machine. The steps are in `README.md`. Docker keeps the game's logs in files of 20 MB, the last 5.

---

## 10. Client

The play page (`game-spec.md` section 12) talks to a `Connection`. The connection sends `ClientMessage`s and delivers `ServerMessage`s, from a WebSocket to the game server, which runs every game. The page shows only what the messages tell it. `session.ts` is replaced by the connections.

- **Menu**, shown when `play.html` opens without a hash: the landing screen, over the whole page, the top bar included. Behind it the board is empty, as it is behind the lobby screen, since leaving a game clears it, so nothing there moves or is drawn. The menu shows two ways to play, the leaderboard and the person's picture, and keeps the rest behind a button:
  - The **title**, its last word set under the others ("LOTR" in large gold, "Tactics" under it), and the tagline, from `brand.json`.
  - The **key art**: heroes of the Fellowship at 3★ standing before the Balrog, Gandalf, Aragorn, Legolas, Gimli, Frodo and Éowyn, rendered from the game's own models with their livery by `pnpm key-art` (`packages/client/art/key-art/`) into `public/key-art/menu.webp`, against a dusk sky glowing with the Balrog's fire, and embers rising from it, left out for a person who asks the browser for reduced motion.
  - **Play**, the main button, saying it is against bots, first asking "First game?" (`game-spec.md` section 12.19).
  - **With friends**, saying how many lobbies are open. It opens a panel with Create lobby, Join with a code field, and the open lobbies (below); for a guest, their name too. A lobby's link opens it with the code filled in. What went wrong with a code is said in the panel while it is open.
  - **Learn to play**, which starts a first game, and **News** (below).
  - The **leaderboard**, always open on the right at full height on a server with accounts (`ratings-spec.md` section 4). On a server without them it is left out, and the art takes its space.
  - The person's **profile picture** in the top right corner (`accounts-spec.md` section 3), alone: it opens the **profile menu**, with their name, Match history (`accounts-spec.md` section 8), Settings, Change picture, Change name and Sign out. A guest has an empty circle there, which opens their name, remembered in local storage, and Settings, with Sign in beside it on a server with accounts. The Settings are the top bar's own panel, sound included.
  - The game's version and the protocol version along the bottom, such as `v0.1.0 · protocol 1`: the `version` in the root `package.json`, set by hand when a version is released (`CHANGELOG.md`), and `PROTOCOL_VERSION` (section 8), both built into the client, then an About link (`game-spec.md` section 12, About) and, on a server that collects, the privacy line (`data-spec.md` section 6).
  - **One panel at a time** (`play/menu-panels.ts`). A click outside it, its cross or Escape closes it, and the last two put the focus back on its button.
  - **A window up to 960 pixels wide** has one column that scrolls: the title and the picture, the art, the buttons, then the leaderboard. With friends and News come up from the bottom, over the rest dimmed.
- **News** (`play/news-panel.ts`) opens over the art, and never by itself. Its button has a dot while the newest post hasn't been opened in this browser: local storage keeps the newest post opened (`newsKey`), by its version, so a post for a version in development isn't new again on its release.
  - Posts are written by hand for the people who play (`NEWS` in `packages/client/src/news.ts`), newest first, the newest 4 shown. Each has a title, the day it was written and, for a version's post, the version, tagged "in development" while it comes after the version being played (it is unreleased); then a paragraph, at most 3 of the units its version adds, each its portrait framed in its cost's colour, its name, its origin and classes, and its cost, and optional points as a list.
  - The newest is open and the others are closed to their titles, dates and versions, opening on a click, with a chevron that points right while a post is closed and down while it is open. Under them a link opens the full `CHANGELOG.md` in a new tab.
  - Each released version in `CHANGELOG.md` has a post, and the unreleased version can have one (`CHANGELOG.md`, Versions).
- **The menu's screens**, About, the leaderboard's full table and Match history (`play/menu-screens.ts`), take its place, one at a time. Back or Escape returns to the menu, with the focus on what opened the screen, or on the profile picture for Match history.
- **Open lobbies** (`lobby-watch.ts`, `play/open-lobbies.ts`): a row for each, with the lobby host's profile picture, or an empty circle for a guest, their name and the seats taken, that joins it on a click, or a line saying there are none.
  - The list keeps the same height whatever is in it, and scrolls, so nothing in the panel moves as lobbies come and go.
  - It comes over a WebSocket of its own, open only while the menu shows, so it can't touch a saved seat, reload the page or show an error. With no connection, or with a server of another protocol version, the list and the number on With friends are left out and their space stays empty.
  - After a lost connection it tries again after 5, 15 and 30 seconds, then every 60.
- **Links:**
  - `play.html#bots` starts a game against bots straight away, as Play against bots does. The link stays in the URL until the server has given the person their seat, so a reload behind the loading screen starts the same game again; then it comes off, so that a reload rejoins the game instead of starting another. `play.html#bots&seed=7` asks for seed 7, on a server that takes chosen seeds (section 9); a seed that can't be one, such as `7_x` or `1.5`, is left out. `play.html#bots&round=3-2&gold=50` asks for a test start there too (section 5.4, `game-spec.md` section 12, Test starts). `&test` puts a dev build's page in test mode, with the fight's speed and Skip in the top bar (`game-spec.md` section 12, Test mode); it asks nothing of the server.
  - `play.html#first` starts a first game the same way, with `create`'s `firstGame` (section 5.5), and takes the same `&seed`, `&round`, `&gold` and `&test`.
  - `play.html#lobby=CODE` opens the menu with the code filled in.
  - While the person is in a lobby that hasn't started, the URL is that lobby's link, to share or reload. A started game puts nothing there, as when a reload rejoins one, since nobody can join it.
- **Lobby screen:**
  - the code, large, and an icon button that copies the join link;
  - Open to everyone, for the lobby host only, a switch with a tick while the lobby is open;
  - the 8 seats as cards, with names and icons for people, bots and empty seats, the lobby host (named in its card's text too), and whether each person is connected or away;
  - a line under the seats saying that bots will take the empty seats, while there are any, and, for everyone but the lobby host, that they are waiting for the lobby host to start;
  - Start, for the lobby host only;
  - Leave.
- **The game** follows the server's steps and timers:
  - Ready sends `ready` and shows how many others are still planning.
  - The person's finished fight stays on screen until the round's longest fight has ended and the hold after it, which the client works out from the fight step's time left (section 5.3: the step less its results and slack), so everyone's results open together. After the results, the client sends `ready` and waits for the next match step. The person can shop until the next match step starts.
  - A fight plays by the clock from when its `round` message came, not by frames drawn (`fight-clock.ts`), since a hidden tab draws none: a person who comes back sees the moment it has reached, or its results. A frame that catches up on more than half a second plays none of the missed hits' and abilities' sounds, which would all sound at once.
  - If the next match step starts before the client has finished showing the fight, it moves on to the new match step at once.
  - Names come from the lobby. The players list shows bots, and people who are disconnected.
- **Against bots:** Play against bots sends `create` with the person's name and then `start`, once loading is done (`game-spec.md` section 12, Loading), so the person is alone in the lobby and bots take the other 7 seats. Its lobby screen isn't shown and its code isn't put in the URL, since nobody can join a started game. With nobody else in the game, Ready ends planning at once, and a fight step ends once the person has watched the fight and its results. It needs the game server, as every game does: without it, the menu says it can't be reached.
- **Versions** (`handshake.ts`, `connection.ts`): the connection answers the handshake itself (section 8) and passes on only the messages after it, but for `pong`, which it keeps for the performance stats with the messages and bytes it sends and receives (`net-stats.ts`). It holds back what the page sends, a `rejoin` included, until the `welcome`, then:
  - plays if the protocol versions are the same and so are the builds, or either build is the dev build;
  - otherwise, in a built page, reloads the page to get the server's build, at most once for each server build: it keeps the server build it reloaded for in session storage, and without session storage it doesn't reload and goes on as a page that already has. The seat stays saved, so the reloaded page rejoins its game, and a page with no seat to rejoin says on the menu that the game was updated;
  - after a reload for that build, without session storage, or in the dev server's page, which a reload wouldn't change, plays if the protocol versions are the same, since the fights' check below still guards what is shown, and otherwise goes back to the menu with a message saying which side is out of date.
- **The fights' check** (`replay.ts`): before a fight plays, the person's or one they watch (`game-spec.md` section 12.6), the page replays it whole from its `RoundRecord`'s input and compares every field of the result it was sent, whatever the result holds, with its replay's, ignoring the order of keys. If any differs, the page doesn't play the fight, which would be a different fight from the one the game decided. For the person's own, it shows the round's results, which come from the server, at once, with a line saying the fight wasn't shown because the page played it out differently and that reloading updates the page, and the damage meter shows nothing of it. It logs the round, the fight with its input, where the replay differs, and the page's protocol version and build to the console, enough to replay the fight again. The replay is the one the damage meter's recap uses after the fight.
- **Reconnecting** (`connection.ts`, `play/presence.ts`):
  - **The seat**, its code and token, is kept in session storage, and on a touch device (`phone-spec.md` section 2) in local storage too, so a page opened anew finds its game. A seat from an earlier visit gives way to a link to another lobby, and says nothing if its game is gone.
  - **Tries:** if the WebSocket closes during a game, the client rejoins after 1, 2, 4 and 8 seconds, then every 8 for as long as a game waits (section 7). A page that never reached the server gives up after four tries, and a hidden one stops there until it shows.
  - **Waking:** as the page shows again, or the device is back online, it rejoins at once if its connection is closed, or if a `ping` gets no answer within 2 seconds, and its tries start over.
  - **Meanwhile** the page says "Reconnecting…" after a second. What the person does in the game is dropped, as its step may be over by then. A game the page knows is waiting stands still on screen too.
  - **Back in a fight step**, the fight goes on where the step is, worked out from its `ms` (`step-clock.ts`), or where the page left it if that is within a second. A first game's has no `ms`: the page goes on where it was, or from the start after a reload. The `ready` that ends the fight is sent again if the server never got it.
  - A reload rejoins too, one for the server's build included.
  - With the lobby gone, the page goes to the menu, saying so, but a finished game's end stays up.
- **Game over:** the final standings with names, and Back to menu. A person who was alone in the lobby with bots also gets New game, which leaves and starts another game against bots. When it opens: `game-spec.md` section 12.11.

---

## 11. Known limits

- **Seeds:** the draws players see, fight seeds among them, give nothing away (`game-spec.md` section 4), and a server's 128-bit seeds are too many to search. A chosen seed (section 9) is as guessable as it is short.
- **Clients are trusted to watch fights honestly:** a client can send `ready` at once. This only shortens the wait for everyone, which the timers allow anyway.

---

## 12. Tests and acceptance criteria

**Match**
- Steps and their timers with a fake `Host`: a Council turn, planning, the fight step, and the next round.
- Bots in a Council turn picking one at a time, in the group's order, each `councilBotPick` after the last, the person seeing each pick, the next group starting once they complete theirs, and their picks kept in the record so a replay picks the same. A bot that takes nothing isn't asked again. Once the last person leaves partway through a turn, the bots still to pick pick at once, with no `botPick` inputs.
- Planning ends early when every person who counts is Ready, and not when nobody is connected.
- During a fight step, shopping and actions on the bench are allowed, and actions that touch the board are refused.
- A waiting game stands still, a Council's bots included, whether its other people left before or after, and goes on with the time it had left, or the least there is. It waits for nobody who is out.
- With other people in the game, a disconnected person's seat stays as it was, Ready included, until planning or their Council turn runs out of time. After planning its bot has it, holding nobody up, until they rejoin.
- Once every person is out, the game finishes in updates, not in the message that put the last person out, with places 1 to 8 given out.
- With a deadline, an update stops between steps once the clock reaches it, plays nothing once it has come, and the game ends the same as when played on at once.
- While the bots finish a game, a connected person who is out gets states but no rounds, even on rejoining in a fight step.
- Lobbies share one budget of each update between every game the bots are finishing, and take them in turn, so each moves on.
- A match with one person who is always Ready plays to the end.
- A first game: its steps wait, with `ms` null, while the person is connected; it waits while they are disconnected; its steps run on their timers, the seat's bot playing, while the person is idle, and wait again from their next `act`, or `ready` in planning; its bots play by the first game's numbers; `join` is refused; and its record plays it again.

**Views**
- A view hides other players' shops, shop locks, XP and Gift offers, the pool and the seed, and shows their items and Smith's Tongs.
- Round records leave out events, and replaying a fight's input gives the recorded result.

**Lobbies and protocol**
- Creating, joining, the lowest free seat, a full lobby, unknown codes, joining after the start, and codes that ignore case.
- The lobby host passing on, starting by the lobby host only, and bots taking the empty seats.
- Opening and unlisting a lobby: by the lobby host only, before the start, never a first game; it stays open under the next lobby host.
- The open lobbies' list: at once on `watchLobbies`, then only on a change and at most once a second, until the watcher disconnects or takes a seat; without lobbies that are unlisted, full, started or whose lobby host is away; back when a seat frees up; the newest first, up to the limit. Of two people taking the last seat, one gets it and the other is told the lobby is full.
- A connection creating lobbies too quickly is refused, without holding up others, until time has passed.
- Rejoining with a token, a wrong token, and dropping the older connection.
- Idle lobbies closing, a waiting game's later, and on a full server the one idle longest making room.
- A chosen seed refused by a server that doesn't take them, and on one that does, the same game for the same seed without drawing a seed of the server's own; seeds other than 1 to 64 letters, digits and hyphens are malformed; a server's own is 32 hex digits.
- A test start refused by a server that doesn't take chosen seeds, and on one that does, the game starting at that round's Council or planning with the gold given only to people; test starts out of range are malformed.
- Malformed messages are refused without changing anything.
- Every `hello` gets `welcome` with the server's protocol version and build; messages before a `hello` with the server's protocol version, or after one with another, are refused as out of date and open no lobby.
- `ping` gets `pong` with its id, only to its sender, in a lobby or out of one, and nothing else changes; a `ping` without an id from 0 to 2³² − 1 is malformed.

**Server**
- Two WebSocket clients on a real server join one lobby, start, and see the same Council. Another on the menu sees a lobby come onto the list and leave it.
- Every response has the security headers. An upgrade from the page's own web origin, an allowed one or a program without an `Origin` header opens; one from another web origin or `null` gets 403.
- The web origin decision: matching `Host` headers with and without default ports, case, IPv6, other sites and ports, `null`, malformed `Host` headers, `ALLOWED_ORIGINS` and its malformed entries.
- Connections are logged opening and closing as lines of JSON, without addresses.
- A request whose target isn't a URL path is answered, and the server goes on serving.
- `POST /report` logs a page's report, adds the server's own for an online lobby and sends nothing back, and turns away what isn't a JSON object, reports that are too large, and reports past the limit.
- The report limit logs how many reports a window turned away when the window ends, even if no report comes after, and once.

**Records and reports**
- A match keeps every input it acted on, with its time, and none it refused; its match record plays it again to the same fingerprint and the same record, through a whole game too, and its first inputs to where it was then.
- A game the bots finish keeps a `step` input for each step, the same however the updates spread them; it plays again to the same end, and part of it to where it was then, and `match-finished` is logged once. A lobby everyone left closes without it.
- Lobbies log lobbies opening and closing, matches starting with their seed and finishing, and refused messages.
- An error in a match is logged with a report whose failing input is the one it was handling, and closes the lobby; the match record plays again to just before it, and the failing input throws again.
- An error as a person leaves a game is logged with its report and closes the lobby, and everyone, the leaver too, gets `left` with the reason.
- A page's report carries the lobby, the seat, where the game was, the page's own error with no failing input, and no match record.
- The `welcome` names the build in the served client's `build.json`, or the dev build without one.

**Client**
- A game against bots, started with the messages Play against bots sends, puts the person in seat 0 with bots in the other 7 and reaches its end, with every fight's replay matching its result.
- The handshake's check: playing, reloading once for each server build, playing on or going to the menu after that or without session storage, and a dev page never reloading. A `SocketConnection` sends only `hello` until the `welcome`, says it again on each reconnection before rejoining and holds back what the page sends until then, forgets its seat when it goes to the menu, and a page reloaded for a new build rejoins its seat. It pings only once welcomed, keeps `pong` to itself, times the round trip from the send, counts messages and bytes only while the performance stats are on, and keeps its state, counting a reconnect when the connection opens again.
- A connection's tries, its sleep and its waking (section 10, Reconnecting), and a fight picked up at the moment its step has reached.
- The fights' check finds each field of a result that differs from the replay, whatever the order of keys, and a fight that differs isn't played: its results show, saying so, and the mismatch is reported with its input.
- The menu's watch on the open lobbies says `hello` first, forgets the list when it stops or loses the connection, tries again less and less often, and gives up on another protocol version.
- In a browser, two pages play the first rounds of a game in one lobby with no console errors.

---

## 13. Logs and error reports

A bug in a game, with other people or against bots, can be reproduced from a report: the match runner keeps a match record of everything that moved the game on, a report carries it with the error, and a script plays it again. In this section, *record* alone means a match record. Every game runs on the server, so the server's own report is the one with the record; a page's report says where the person was and what they saw, and the server adds its report to it in the log.

Two smaller tools from section 9 and `viewer-spec.md` section 6 do part of this: a fight link plays one fight again in the fight viewer, and a chosen seed (`play.html#bots&seed=7` on a server started with `--chosen-seeds`) plays a game's start again, its shops, Councils, PvE rounds and bots, but not the person's actions. A match record plays the whole game, the person's actions included.

### 13.1 Match records

- **Record:** the seed, the seats (`people` and who was `connected` at the start), the test start if there is one (section 5.4), whether it is a first game (section 5.5) and the match's inputs, in the order they came (`MatchRecord` in `match.ts`). That is everything a match acts on: bots are seeded from the seed and the seat (section 5.2), and the game layer is deterministic (`game-spec.md` section 4), so the same record plays the same game, bots and all.
- **Inputs** (`MatchInput`): `start`; a person's `act` and `ready`; a seat's `connect` (true or false); a person's `leave`; `timeout`, a step's time running out; `botPick`, a bot's time to pick in a Council turn coming (section 5.1); and `step`, a step the bots played once every person was out (section 5.1). Each has `at`, its time in milliseconds since the match was made. The time only says when: what the timers did is in the `timeout` and `botPick` inputs, and each step the bots played is a `step` input however the updates spread them, so a replay needs no clock and plays the same steps.
- **Kept:** an input is kept as the match starts handling it. One the match or the game refuses (`ok: false`) changed nothing and is dropped, so refused messages can't fill the record. One whose handling throws stays kept, and the match notes its index as the failing input.
- **Limit:** a match keeps at most `MATCH.maxInputs` inputs, 50,000 *(placeholder)*, far more than a game needs. Past that the record says `complete: false`, and plays again only that far.
- Keeping the record draws nothing and changes nothing in the game: the golden hashes of whole games (`packages/sim/test/golden.test.ts`) stay as they are.

### 13.2 Logs

- The browser-safe code logs through a `Logger` its owner passes in (`log.ts`), never through Node or the console: `Lobbies` takes it in its options, and gives each match one that adds the lobby's code. Nothing is logged by default.
- **The Node server** writes each entry to standard output as one line of JSON, with `time` (ISO), `level` (`info`, `warn` or `error`) and `event` first. Logs never hold a connection's address; connections are numbered from 1 as they open.

| Event | Level | Fields |
|---|---|---|
| `server-started` | info | `url`, `version`, `protocol`, `client` (whether there is a client build to serve), `chosenSeeds` (whether it takes chosen seeds, section 9), `storage`, `signIn` |
| `server-stopping` | info | `signal`, `lobbies` |
| `connection-opened` | info | `connection` |
| `connection-closed` | info | `connection`, `code`, `ms` it was open |
| `connection-error` | warn | `connection`, and the error's `message` |
| `too-many-messages` | warn | `connection`: it sent more messages than the rate limit allows, and is closed |
| `signed-in` | info | `known`: whether the Discord ID had an account |
| `sign-in-failed`, `account-not-checked` | warn | `error`: from Discord or the database |
| `account-deleted` | info | |
| `lobby-created` | info | `lobby`, `connection` |
| `match-started` | info | `lobby`, `seed`, `people`, `bots`: the lobby host started the game |
| `match-finished` | info | Once, when the game is over, however it ended: `lobby`, `stage`, `round`, `places` by seat, the seats with `people`, `ms` it lasted. A lobby everyone left closes without it, as its game never ends |
| `lobby-closed` | info | `lobby`, `reason`: `over`, `empty`, `idle` or `error` |
| `refused` | info | `connection`, `lobby`, `seat`, `request`, `reason` |
| `report-failed` | error | `lobby`, `error`: making the report on a game that threw threw too, so the `error` line after it has no report |
| `error` | error | `where` (`update`, `disconnect` or `message:<type>`), `lobby`, `game` (its `kind` and `practice`, or null), `error` (`name`, `message`, `stack`), `report`: the game report, with its record |
| `client-report` | error | `report`, the page's report as it came; `game`, as for `error`; `server`, the server's own report on the lobby's game for an online report whose lobby is still there, or null |
| `websocket-refused` | warn | `origin`, the `Origin` header of a WebSocket upgrade refused for its web origin (section 9) |
| `report-refused` | warn | `reason`: `too large` or `not a JSON object` |
| `reports-turned-away` | warn | `count` the limit turned away in a window, and the window's `seconds`: logged once, when the window ends (section 13.3) |
| `crash` | error | `error`: something thrown outside any lobby's handling, logged before the process stops |
| `log-failed` | error | `of`, the event of an entry that couldn't be written as JSON, and the `error` |

- **An error in a match:** `Lobbies` catches anything thrown while it handles a message, a disconnect or a lobby's timers. It logs `error` with a report on the lobby's game, then closes the lobby, whose game can't be trusted to go on: everyone connected gets `left` with the reason "Something went wrong with this game, and it has ended.", and the lobby is logged closed with reason `error`. A person whose `leave` threw is told too, though they were already out of the lobby. A `create`, `join` or `rejoin` that throws closes the lobby it made or names the same way; the person who sent it gets `left` if they already had a seat in it, and otherwise has it refused with "Something went wrong on the server.", as does a message that throws outside any lobby. Other lobbies play on.
- Logs hold seeds, so they stay with whoever runs the server.

### 13.3 Error reports

A game report (`GameReport` in `report.ts`), as JSON:

```ts
interface GameReport {
  format: 1;                   // the report format's own version
  version: string;             // the game's version
  protocol: number;            // PROTOCOL_VERSION
  source: 'server' | 'game' | 'play' | 'viewer';
  lobby: string | null;        // the lobby's code
  seat: number | null;         // the reporting person's seat; null from the server
  at: { stage: number; round: number; phase: Phase; step: StepKind } | null;   // where the game was
  error: { name: string; message: string; stack: string | null; input: number | null } | null;
  match: MatchRecord | null;   // from the server only
  fingerprint: string | null;  // a hash of the game's state when the report was made
}
```

- `error.input` is the index in `match.inputs` of the input the match was handling when it threw, or null if the error came from somewhere else, such as the page's own code.
- **Fingerprint:** 16 hex digits, two FNV-1a hashes of the game's state as JSON: the stage, the round and its type, the phase and the turn, every player in full, the Council, the One Ring, the Rings of Power left and the pool. Playing the record again should reach the same.
- **Sources:** `server` from the match runner on the server, with the record; `game` from the play page in a lobby or its game, with other people or against bots, which has no record, since the seed is hidden (section 6), but the lobby, the seat, where the game was, the last state it was sent and, while the person's fight is on screen, its fight link's hash (`viewer-spec.md` section 6, Fight links); `play` from the play page outside a lobby; `viewer` from the fight viewer, with its fight's settings, or a note that it came from a fight link, which the page's URL holds, and its tick.
- **From the pages** (`game-spec.md` section 12, Errors, and `viewer-spec.md` section 6): a page's report adds `page` (its URL, the browser, its size and the time) and `known`, what else the page knew. It logs it to the console and sends it with `POST /report`.
- **`POST /report`:**
  - The body is the report as JSON, at most 256 KB *(placeholder)*. A larger one gets 413, anything but a JSON object 400, and another method 405.
  - At most 30 reports in 60 seconds *(placeholders)* are taken, from everyone together, since behind Caddy every request comes from the same address; the rest get 429. The first turned away in a window sets a timer for the window's end, which logs `reports-turned-away` with how many the window turned away, so a flood that stops is logged too. A report that comes after the window's end, before the timer has run, logs it instead, and the timer then logs nothing. Each window that turned any away is logged once.
  - A report taken is logged as `client-report` and gets 204, with nothing in the body. For a `game` report whose lobby is still there, the log adds the server's own report on its game, with its record, as it is when the page's report arrives: once for each lobby in a window, so reports on one lobby can't fill the log with its record, and `server` is null for the window's later ones. A report from a lobby whose game hasn't started has no record to add, and doesn't use up the lobby's one. That report has the seed, so it goes only to the log, never back to the page.
  - The protocol over the WebSocket is unchanged: reports go over plain HTTP.
- `pnpm dev` passes `/report` on to the game server, as it does `/ws`.

### 13.4 Replaying

`pnpm replay <file> [--view <file>]` (`packages/server/scripts/replay.ts`) plays a game again from a report:

- The file can be a report, a log line that holds one (an `error` line's `report`, or a `client-report` line's `server` report), or a whole log, whose last line with a report is used. A report a person copied from the page has no record: find its `client-report` line in the log by its lobby and time.
- It says what the report is, warns if its version or protocol version isn't the checkout's, and plays the record's inputs up to the failing one, or all of them.
- With a failing input, it then reruns it, and says whether it threw the same error again, with the stack. Without one, it compares the fingerprint.
- `--view` writes what the reporting seat saw at that point, a `MatchView`, to a file, for looking into an error in the page.
- It exits with 0 when the error or the fingerprint came out the same, 1 when not, and 2 for a file it can't use.
- For a game with one person in seat 0, as a game against bots is, it also gives the `play.html#bots&seed=…` link, `#first` for a first game, that plays the same start in the browser on a server that takes chosen seeds (section 9).
- `replayRecord` in `report.ts` does the playing: a `Match` with nobody to send to, its host's clock set to each input's time, each input acted on as the match first did (`Match.replay`). It stops at an input that throws.
