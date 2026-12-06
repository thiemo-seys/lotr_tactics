# Server Spec

Implementation spec for online play: lobbies, a server that runs games authoritatively, and bots in the seats people don't fill. This is step 4 of the build order (`design.md` section 11).

- `design.md` is the source of truth for game rules. `game-spec.md` defines the game the server runs; this spec only adds who plays each seat, when things happen, and what goes over the network.
- Every timer and limit here is a *placeholder*. They live in `packages/server/src/config.ts`, not in logic.

---

## 1. Scope

**In scope**

- Lobbies of 8 seats that people create and join with a code. When the lobby host starts, bots take the empty seats.
- The match runner: it runs one game on the server (`createGame` from `game-spec.md` section 10), with the timers, the bots and the Ready votes.
- What each player is allowed to see, and the messages between client and server.
- Disconnecting and rejoining. A bot plays the seat while its person is away.
- A Node server: WebSockets, plus the built client served from the same port.
- The play page gains a menu, a lobby screen and online games. A game against 7 bots is a lobby on the server with one person in it, started at once.

**Out of scope (later)**

- Accounts, ranking, a public list of lobbies and a matchmaking queue.
- Saving games. Lobbies live in memory, so a restart ends every game.
- Several server processes.
- Watching other players' fights in the client. Their boards can be looked at in a Council and in planning (`game-spec.md` section 12), from the views, which include them.
- Chat and emotes.

---

## 2. Defaults set by this spec

These are not in `design.md` yet. They were chosen to remove ambiguity and can be changed.

| Topic | Default |
|---|---|
| Transport | Plain WebSockets (the `ws` package) with JSON messages, at `/ws` on the page's own origin |
| Lobby size | 8 seats. Bots take the empty seats when the game starts |
| Joining | With a 5-character code, or a link to `play.html#lobby=CODE`. No public lobby list |
| Lobby host | The person who created the lobby. If the lobby host leaves before the start, the person in the lowest seat becomes lobby host |
| Starting | The lobby host starts with 1 to 8 people. Nobody can join after the start |
| Council turn | 15 seconds for each group. Bots pick at once |
| Planning | 30 seconds (`design.md` section 9), or 45 in a round with a Gift offer. It ends early once every connected person still in the game is Ready |
| Fight step | The round's longest fight, plus 1 second, 4 seconds of results and 2 seconds of slack. It ends early once every connected person still in the game has finished watching |
| Disconnecting | The seat's bot plays it until the person rejoins |
| Leaving a game | The seat's bot plays it for the rest of the game |
| Everyone out | Once every person is out, the bots play the rest of the game, a step at a time in the server's updates |
| Closing lobbies | At once when everyone has left, without the game playing on, or when the game is over and nobody is connected. Otherwise 60 seconds after the last person disconnects |
| Hidden information | Other players' shops, shop locks, XP and Gift offers, the pool and the seed |
| Names | 1 to 20 characters. Bots are named Bot 1, Bot 2 and so on, in seat order |
| Games against bots | A lobby on the server with one person in it, started at once, so bots take the other 7 seats. There are no offline games |

---

## 3. Package layout

`packages/server`, the third package in `design.md` section 10. Everything except `server.ts` and `main.ts` uses neither Node nor the DOM, so the client can import it, for the protocol, the views and the timers, and its tests can run lobbies in-process. ESLint enforces this: no Node or `ws` imports and no `process`, `Buffer`, `Date` or timers outside those two files. Time and randomness come in through a `Host` object (section 4).

```
packages/server/
  src/
    index.ts       the browser-safe entry, imported by the client as @lotr-tactics/server
    config.ts      timers and limits
    host.ts        the Host interface: time and randomness
    protocol.ts    message types, and checking messages from clients
    view.ts        what a seat sees of the game and of a round
    match.ts       one game: steps, timers, bots and Ready votes
    lobby.ts       one lobby: seats, lobby host, start, connections
    lobbies.ts     every lobby on a server: codes, joining, closing idle lobbies
    security.ts    which web origins may open a WebSocket, and the security headers
    server.ts      the Node server: HTTP, static files and WebSockets
    main.ts        reads PORT and starts the server
  test/
```

- `pnpm dev` runs the client's Vite server and the game server together. Vite passes `/ws` on to the game server.
- `pnpm start` builds the client, then runs the server, which serves `packages/client/dist` and `/ws` on one port (`PORT`, default 8080).
- The server runs TypeScript directly with `tsx`, like the balance runner.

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

- The Node server uses `performance.now`, `crypto.randomInt` and `crypto.randomUUID`.
- Nothing has its own timers. The owner calls `update()` about every 100 ms, which runs anything whose time has come. Tests use a fake `Host` and move its clock forward.
- A game's seed comes from `random`, unless the lobby was created with a chosen seed (section 9). It is never sent to clients.

---

## 5. Match runner

`Match` runs one `Game` for 8 seats. Each seat is a person or a bot. Each seat also has a `Bot` (`game-spec.md` section 11), which plays it while no connected person is in it.

### 5.1 Steps

The match is always in one step:

| Step | Ends | Then |
|---|---|---|
| `council` | When every member of the current group has picked, or after 15 seconds, when `advance()` picks for anyone who hasn't | The next group's `council` turn, or `planning` |
| `planning` | After 30 seconds, or 45 if anyone has a Gift offer when it starts, or once every connected person still in the game is Ready. It ends with `fight()`, which runs the fights | `fight` |
| `fight` | After the round's longest fight, plus 1, 4 and 2 seconds (section 2), or once every connected person still in the game has finished watching | The game's next phase: `council` or `planning` |
| `over` | When the lobby closes | |

- **Entering a step:**
  - **Council:** bots in the current group pick at once. If that completes the group, the next group starts.
  - **Planning:** bots plan, in an order that rotates by one seat each round.
- **Early ends:** a step ends early only if at least one connected person still in the game counts towards it. With nobody connected, steps run on their timers.
- **Ready** applies to the current step and resets when the next one starts. In planning it means "end planning". In a fight step it means "I've finished watching". It can't be taken back.
- **During a fight step** the game is in its fight phase (`game-spec.md` section 9.4): people can shop and use their bench, and the game's rules refuse anything that touches the board. Planning ends with `fight()`, and the fight step with `advance()`, which pays the fights' gold and loot and starts the next round: its income, and new shops.
- **Everyone out:** once every seat with a person is out, the bots play the rest of the game, and the match goes to `over`. They play it in `update()`, not at once, so one game can't hold up the server:
  - Each `update()` plays steps one after another, each as it would end on its timer, until the game is over or the `Host`'s clock reaches a deadline its lobby gives. Lobbies give every such match on the server, together, `finishingSeconds` (0.02) of each update, starting one lobby later each update so they all go on. A step that starts in time runs to its end, so an update can run past the deadline by one step: a round's fights, about 50 ms at most late in a game.
  - How the steps are spread over updates changes nothing in the game: it ends the same as if played at once.
  - The connected people, who are all out, get a `state` after each update's steps, so they see the standings, but no `round`, not even on rejoining: nobody watches those fights.
  - A lobby that everyone has left closes before its game plays on (section 7), since nobody can come back to see it.

### 5.2 Seats

- A seat with a person is played by that person while they are connected.
- **Disconnecting** passes the seat to its bot from that moment. If the seat is in planning, the bot plans at once. If it's the seat's Council turn, the bot picks at once.
- **Rejoining** gives the seat back from that moment. Anything the bot did stays.
- **Leaving** during a game gives the seat to its bot for good. The person's token stops working.
- Seats keep the numbers they had in the lobby. Each bot has the seed and the seat, so a match with the same seed and the same people's actions plays out the same way.

### 5.3 Fight step length

- A fight lasts `finalTick / TICKS_PER_SECOND` seconds.
- The step length is the round's longest fight, plus 1 second for the finished fight to stay on screen, plus 4 seconds of results, plus 2 seconds of slack for slow connections.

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
}

interface StepView {
  kind: 'council' | 'planning' | 'fight' | 'over';
  ms: number | null;           // milliseconds left when sent, or null for over
}

type PublicPlayer = Omit<PlayerView, 'shop' | 'shopLocked' | 'xp' | 'giftOffer' | 'giftRerolled'>;
```

- The rest of a `PlayerView` is public: everyone sees each player's board, bench, items and how many Smith's Tongs they have (`tongs`, `game-spec.md` section 7.7).
- The forge of Erebor's heat, `PlayerView.forgeHeat` (`game-spec.md` section 5), is a player field everyone sees: `PublicPlayer` passes it on as it is, so the trait tracker can show it on another player's board.
- A round is sent as a `RoundRecord`. This is a `RoundReport` whose fight results leave out their events, which are long and can be replayed from the input. A client replays a fight with `createCombat(fight.input)`, in the person's browser, which gives the server's result in every JavaScript engine (`sim-spec.md` section 4).
- `ms` counts from when the message was sent, so clients don't need clocks that agree with the server.

---

## 7. Lobbies

- **Codes:** 5 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, which leaves out characters that look alike. Codes are not case-sensitive and are unique among open lobbies.
- **Seats:** 8, numbered 0 to 7. A person joining takes the lowest free seat. Leaving before the start frees the seat.
- **Names:** trimmed, with control characters removed, and cut to 20 characters. An empty name becomes "Player n", where n is the seat plus 1.
- **Tokens:** each person in a lobby gets a token when they join. `rejoin` with the code and the token gives them their seat back on a new connection. If the seat is still connected somewhere else, that older connection is told so and dropped.
- **Start:** only the lobby host can start, before the game has started. Empty seats become bots, named Bot 1, Bot 2 and so on, in seat order.
- **One lobby per connection:** a connection that is in a lobby has to leave before it can create or join another.
- **Closing:** a lobby closes at once when everyone in it has left, without its game playing on (section 5.1), and when its game is over and nobody is connected. Otherwise it closes 60 seconds after its last person disconnects, unless someone comes back first.
- **Limits:** at most 200 open lobbies on a server. A connection can create at most 10 lobbies in 60 seconds; another `create` is refused with "You are making new games too quickly. Wait a moment." Other connections aren't held up.

---

## 8. Protocol

JSON text messages over one WebSocket.

The protocol has a version of its own, `PROTOCOL_VERSION` in `protocol.ts`, separate from the game's version, and shown beside it on the menu (section 10, Menu). It goes up by one with the first change after a game release that a client and a server built from either side of it would disagree on, and later changes before the next release keep it: the messages and the types they carry, but also content ids, fights (the client replays each fight from its input) and which actions the game allows. `PROTOCOL-CHANGELOG.md` lists what counts and each version's changes. Nothing checks the version yet.

**Client to server**

```ts
type ClientMessage =
  | { type: 'create'; name: string; seed?: number }   // seed: a whole number from 0 to 2³² − 1, on a server that takes chosen seeds (section 9)
  | { type: 'join'; code: string; name: string }
  | { type: 'rejoin'; code: string; token: string }
  | { type: 'start' }
  | { type: 'leave' }
  | { type: 'act'; action: Action }      // game-spec.md section 10
  | { type: 'ready' };
```

**Server to client**

```ts
type ServerMessage =
  | { type: 'joined'; code: string; seat: number; token: string }   // after create, join or rejoin
  | { type: 'lobby'; lobby: LobbyView }      // whenever seats, the lobby host or connections change
  | { type: 'state'; state: MatchView }      // whenever the game, the step or Ready votes change
  | { type: 'round'; round: RoundRecord }    // when a round with fights ends its planning, just before the fight step's state
  | { type: 'left'; reason: string }         // the connection is no longer in a lobby
  | { type: 'refused'; request: ClientMessage['type'] | 'unknown'; reason: string };   // 'unknown' for a malformed message

interface LobbyView {
  code: string;
  host: number;                // seat of the lobby host
  started: boolean;
  seats: SeatView[];           // 8, in seat order
}

interface SeatView {
  kind: 'empty' | 'person' | 'bot';
  name: string;                // '' for an empty seat
  connected: boolean;          // false for bots and empty seats
}
```

- Anything the client sends that isn't allowed gets `refused` with a reason, and changes nothing. Examples: a message that doesn't match `ClientMessage`, an unknown code, a full or started lobby, `start` from someone who isn't the lobby host, or an action the game refuses.
- `act` is refused in the `over` step and from seats that are out. In a fight step the game's rules allow only shopping, the bench and the player's items, and refuse anything that touches the board (section 5.1, `game-spec.md` section 9.4).
- After `joined`, the server sends `lobby`. Once the game has started, it also sends `state`, and during a fight step, the `round` first, unless the bots are finishing a game whose people are all out (section 5.1). A person who rejoins mid-fight can therefore play the fight from the start.
- `left` is sent after `leave`, when the lobby closes, and when the same seat rejoins from another connection.

---

## 9. Server process

- An HTTP server on `PORT` (default 8080). It serves the files in `packages/client/dist` if they exist, and upgrades `/ws` to a WebSocket.
- **Web origins**, against cross-site WebSocket hijacking: a page on another site opening a WebSocket to the game server from a player's browser. An upgrade on `/ws` goes ahead if:
  - its `Origin` header's host name and port match its `Host` header's, so it comes from the page's own web origin. This holds behind Caddy and the Vite dev server's proxy, which both keep the `Host` header;
  - its web origin is in `ALLOWED_ORIGINS`, a comma-separated list such as `https://tactics.example.com,http://192.168.1.20:5173`, for setups where the page and the server don't share a host. An entry that isn't an http or https web origin stops the server at the start;
  - it has no `Origin` header. Browsers always send one, so such a request comes from a program, which could send any `Origin` it liked; refusing it would protect nothing.

  Any other upgrade, a `null` web origin included, gets 403 and a line in the log. `security.ts` makes the decision, without Node, so it is tested on its own.
- **Security headers** on every response, the same from `pnpm start`, the Docker image and behind Caddy (`security.ts`):
  - `Content-Security-Policy`: scripts, styles, fonts, media and everything else from the page's own web origin only (`'self'`), with no inline scripts or styles, so the client puts no `style` attributes in its HTML strings; images from `data:` URLs too, for a chevron in `style.css`, but not from `blob:` URLs, from which three.js would load images in a model, since the models hold none; connections to the page's own web origin, with the WebSocket's `ws:` and `wss:` URLs named as well, for older Safari, whose `'self'` doesn't cover them; no plugins (`object-src 'none'`), no framing by any page (`frame-ancestors 'none'`), and `<base>` and forms only to the page's own web origin.
  - `X-Content-Type-Options: nosniff`, so each file is served with its own content type: `.webp`, `.mp3`, `.woff` and `.webmanifest` included.
  - `Referrer-Policy: no-referrer`.
  - `Permissions-Policy` turning off the camera, microphone, geolocation, payments, USB, serial, HID, MIDI, motion sensors and screen capture. Full screen and the clipboard, which the play page uses, keep their defaults.
  - `Cross-Origin-Opener-Policy: same-origin`.

  `Strict-Transport-Security` is Caddy's, since only Caddy serves HTTPS. The Vite dev server (`pnpm dev`) and `vite preview` send the same headers (`vite.config.ts`), but the dev server's policy allows inline styles, since it puts each CSS file in a `<style>` element.
- `lobbies.update()` runs every 100 ms. The matches whose people are all out share 20 ms of each update to play on (section 5.1).
- **Limits:**
  - Messages are at most 4 KB.
  - A connection that sends more than 100 messages in 5 seconds is closed.
  - Connections are pinged every 30 seconds and dropped if they don't answer.
- A dropped connection counts as a disconnect (section 5.2).
- **Chosen seeds:** started with `--chosen-seeds`, the server lets `create` choose the game's seed, so a game's start (its shops, Councils and PvE rounds, and the bots) can be played again, for development and the playtester. The person's own actions still make each game its own. `pnpm dev` starts the server with it; for a built server, `pnpm --filter @lotr-tactics/server start --chosen-seeds`. It is off otherwise, since the seed is hidden information (section 2): a `create` with a seed is refused with "This server doesn't take chosen seeds." The seed is still never sent to clients.
- SIGINT and SIGTERM close the server, which ends every game.
- **Deployment:** the `Dockerfile` builds the client and runs the server from its source with `tsx`, as the `node` user, on `PORT`. `compose.yaml` runs it behind Caddy (`Caddyfile`), which serves HTTPS for the domain in `DOMAIN`, redirects HTTP, passes `/ws` through with its `Host` header, compresses text and `.glb` models, caches the hashed files in `/assets/` for a year, and sends `Strict-Transport-Security` for a year, not preloaded and not for subdomains. `compose.yaml` passes `ALLOWED_ORIGINS` from `.env` to the game server. Only Caddy's ports 80 and 443 are open on the machine. The steps are in `README.md`.

---

## 10. Client

The play page (`game-spec.md` section 12) talks to a `Connection`. The connection sends `ClientMessage`s and delivers `ServerMessage`s, from a WebSocket to the game server, which runs every game. The page shows only what the messages tell it. `session.ts` is replaced by the connections.

- **Menu**, shown when `play.html` opens without a hash, over the board dimmed and blurred, under the game's title. The board is empty behind it and behind the lobby screen, since leaving a game clears it, so nothing there moves or is drawn. The menu has:
  - a name field, remembered in local storage;
  - Play against bots, the main button;
  - Create lobby;
  - Join, with a code field;
  - the game's version and the protocol version at the bottom, such as `v0.1.0 · protocol 1`: the `version` in the root `package.json`, set by hand when a version is released (`CHANGELOG.md`), and `PROTOCOL_VERSION` (section 8), both built into the client, then an About link (`game-spec.md` section 12, About).
- **Links:**
  - `play.html#bots` starts a game against bots straight away, as Play against bots does. The link stays in the URL until the server has given the person their seat, so a reload behind the loading screen starts the same game again; then it comes off, so that a reload rejoins the game instead of starting another. `play.html#bots&seed=7` asks for seed 7, on a server that takes chosen seeds (section 9); a seed that can't be one, such as `-1` or `7x`, is left out.
  - `play.html#lobby=CODE` opens the menu with the code filled in.
  - While the person is in a lobby that hasn't started, the URL is that lobby's link, to share or reload. A started game puts nothing there, as when a reload rejoins one, since nobody can join it.
- **Lobby screen:**
  - the code, large, and an icon button that copies the join link;
  - the 8 seats as cards, with names and icons for people, bots and empty seats, the lobby host (named in its card's text too), and whether each person is connected or away;
  - a line under the seats saying that bots will take the empty seats, while there are any, and, for everyone but the lobby host, that they are waiting for the lobby host to start;
  - Start, for the lobby host only;
  - Leave.
- **The game** follows the server's steps and timers:
  - Ready sends `ready` and shows how many others are still planning.
  - After a fight and its results, the client sends `ready` and waits for the next match step. Skipping the fight brings the results forward. The person can shop until the next match step starts.
  - If the next match step starts before the client has finished showing the fight, it moves on to the new match step at once.
  - Names come from the lobby. The players list shows bots, and people who are disconnected.
- **Against bots:** Play against bots sends `create` with the person's name and then `start`, once loading is done (`game-spec.md` section 12, Loading), so the person is alone in the lobby and bots take the other 7 seats. Its lobby screen isn't shown and its code isn't put in the URL, since nobody can join a started game. With nobody else in the game, Ready and skipping end steps at once. It needs the game server, as every game does: without it, the menu says it can't be reached.
- **Reconnecting:**
  - The client keeps the code and token in session storage.
  - If the WebSocket closes during a game, the client reconnects after 1, 2, 4 and 8 seconds and rejoins.
  - Reloading the page rejoins too.
  - If the lobby is gone, the client returns to the menu with a message.
- **Game over:** the final standings with names, and Back to menu. A person who was alone in the lobby with bots also gets New game, which leaves and starts another game against bots. A person who is out sees their place and the live standings until the game ends.

---

## 11. Known limits

- **Fight seeds:** these come from the game generator (`game-spec.md` section 4). Someone with enough patience could search the 2³² seeds and predict shops. This is accepted for now. A fix is to draw fight seeds from a separate secret seed.
- **Clients are trusted to watch fights honestly:** a client can send `ready` at once. This only shortens the wait for everyone, which the timers allow anyway.

---

## 12. Tests and acceptance criteria

**Match**
- Steps and their timers with a fake `Host`: a Council turn, planning, the fight step, and the next round.
- Planning ends early when every connected person is Ready, and not when nobody is connected.
- During a fight step, shopping and actions on the bench are allowed, and actions that touch the board are refused.
- Bots act for empty seats and for disconnected people, and stop when the person rejoins.
- Once every person is out, the game finishes in updates, not in the message that put the last person out, with places 1 to 8 given out.
- With a deadline, an update stops between steps once the clock reaches it, plays nothing once it has come, and the game ends the same as when played on at once.
- While the bots finish a game, a connected person who is out gets states but no rounds, even on rejoining in a fight step.
- Lobbies share one budget of each update between every game the bots are finishing, and take them in turn, so each moves on.
- A match with one person who is always Ready plays to the end.

**Views**
- A view hides other players' shops, shop locks, XP and Gift offers, the pool and the seed, and shows their items and Smith's Tongs.
- Round records leave out events, and replaying a fight's input gives the recorded result.

**Lobbies and protocol**
- Creating, joining, the lowest free seat, a full lobby, unknown codes, joining after the start, and codes that ignore case.
- The lobby host passing on, starting by the lobby host only, and bots taking the empty seats.
- A connection creating lobbies too quickly is refused, without holding up others, until time has passed.
- Rejoining with a token, a wrong token, and dropping the older connection.
- Idle lobbies closing.
- A chosen seed refused by a server that doesn't take them, and on one that does, the same game for the same seed without drawing a seed of the server's own; seeds that aren't whole numbers from 0 to 2³² − 1 are malformed.
- Malformed messages are refused without changing anything.

**Server**
- Two WebSocket clients on a real server join one lobby, start, and see the same Council.
- Every response has the security headers. An upgrade from the page's own web origin, an allowed one or a program without an `Origin` header opens; one from another web origin or `null` gets 403.
- The web origin decision: matching `Host` headers with and without default ports, case, IPv6, other sites and ports, `null`, malformed `Host` headers, `ALLOWED_ORIGINS` and its malformed entries.

**Client**
- A game against bots, started with the messages Play against bots sends, puts the person in seat 0 with bots in the other 7 and reaches its end.
- In a browser, two pages play the first rounds of a game in one lobby with no console errors.
