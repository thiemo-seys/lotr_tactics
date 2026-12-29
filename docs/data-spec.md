# Data Spec

Implementation spec for what a server keeps about the games played on it, and the statistics made from it. `server-spec.md` defines the matches and lobbies it comes from.

- Everything here is optional. A server without a database plays the same games, collects nothing and says nothing about it on the menu.
- Limits are *placeholders*, in `packages/server/src/config.ts`, `node/storage.ts` and `stats/`.

---

## 1. Scope

**In scope**

- A summary of every game that ends, stored in Postgres.
- Counts of how the page is used and how well it runs.
- The owner's statistics: how people play, how they use the game, and how well it runs, behind a password.
- The menu's line about it and the privacy page.

**Out of scope (later)**

- Backups.
- Deleting old games. A game takes about 40 KB and its match record, so a small server's disk holds hundreds of thousands.

**What a server has depends on two settings:**

| `DATABASE_URL` | `STATS_PASSWORD` | |
|---|---|---|
| unset | either | Collects nothing. `/stats.html` and `/api/stats/` are 404 |
| set | unset | Collects, and shows nobody the statistics |
| set | set | Collects, and shows them to who gives the password |

**Nothing about storing may touch a game.** A match never waits for the database, and never fails because of it: a summary goes into a queue in memory after the game has ended (section 3).

---

## 2. What is kept of a game

### 2.1 The chronicle

`Match` keeps a `Chronicle`: notes on each seat, taken as the game goes and read by nothing in the game. It takes no random numbers and is no part of a match's record, so games play and replay the same with it.

- **Each round**, as its fights start, for every seat still in the game: level, gold, HP, rerolls since the last fight, whether the person was Ready in planning, and the board that fought, units filled in from the bench included, each with its ★ and items, and what it dealt, took and healed in the seat's own fight (section 5.1, Damage), with whether that was against a player, a ghost or monsters. A round's rerolls count the person's only: bots reroll inside the autopilot.
- **Each Council**: who picked which option, by the match's bots too.
- **The round a seat was knocked out in.**
- **The round a person left in**, by the Leave button, or by disconnecting and not coming back before the game was over for them. A person who leaves once they are out has not left early.
- **How often a person disconnected and came back** while still in the game.

`summary()` turns the notes into a `GameSummary`. A seat's last board is the one of its last fight, and its active traits are worked out from that board and its Gifts.

### 2.2 The game

A `PlayedGame` is the summary with:

- an id of its own, the game version and the build;
- its **kind**: `friends` with 2 people or more, `bots` with one, `first` for a first game;
- whether it is a **practice game**: one from a chosen seed or a test start (`server-spec.md` sections 5.4 and 9). These are stored and left out of every statistic;
- how it **ended**: `finished`; `empty`, everyone left; `idle`, everyone disconnected and nobody came back; `error`; or `stopped`, the server shut down;
- how many people started it and how long it took;
- its match record (`server-spec.md` section 13.1);
- whose each seat was: an account, or a guest's seat token (`accounts-spec.md` section 5). Only the token's hash is stored.

A lobby hands its game over once, when the game is over or as the lobby closes, whichever comes first.

A match record plays again only on the version it was played on, so when a server starts, it deletes the records of every other version. The summaries stay.

---

## 3. Storing

`node/storage.ts` writes to Postgres through `node/sql.ts`. Only `server.ts`, `main.ts` and `node/` use Node APIs.

- **A queue in memory** holds what is waiting, up to 200 entries; past that, the oldest is dropped and `storage-full` logged. Entries are written one at a time, each in a transaction of its own. A game already stored is left alone, so a write that is tried again after a lost connection stores nothing twice.
- **When the database can't be reached**, the queue waits and is tried again every 10 seconds. The first failure is logged as `storage-failed`, not each one after it.
- **A write the database refuses for what it says**, by its SQLSTATE class, would be refused again, so it is dropped and logged as `storage-refused`, and the queue goes on.
- **Page counts** are added up in memory and written every 30 seconds.
- **On SIGTERM**, lobbies hand over their unfinished games, and the server waits up to 5 seconds for the queue.
- **Migrations** (`node/migrations.ts`) run as the server starts, in one transaction, under a lock, so two servers starting together don't run them twice. A migration that has been released never changes: a change is a new one at the end of the list. A server refuses a database that is ahead of its own list.

| Table | Holds |
|---|---|
| `games` | A row for each game |
| `game_seats` | A row for each of its seats, bots too: place, last board, traits, Gifts, Council picks, numbers by stage, what its units did in fights by unit, ★ and stage, and every round |
| `game_records` | The match records of the running version |
| `players`, `player_identities`, `sessions` | Accounts (`accounts-spec.md` section 7) |
| `player_ratings`, `rating_book` | Ratings (`ratings-spec.md` section 5) |
| `page_counts` | How often each thing was counted, by day (UTC), version and kind of game |

---

## 4. Page counts

The play page counts what the server can't see, and sends only totals: `POST /api/counts` with the version and a list of a kind of game (or `menu`), a name and a number. It sends them with `navigator.sendBeacon` when the page is hidden or closed.

| Name | Counted |
|---|---|
| `visit` | Once for each browser tab, however often it reloads |
| `visit-played` | Once for each browser tab, when a game is first on screen |
| `panel:…` | Each time the Compendium, the recipes, the Settings, About, another player's board or the performance stats are opened |
| `load:…` | Once for each page load: how long the loading screen kept the first game waiting, in ranges (`LOAD_SECONDS`). Nothing to wait for is the lowest range |
| `fps:…` | For each whole minute of play in sight: the frame rate, in ranges (`FPS_STEPS`). Not with the 30 fps cap on |
| `fight-mismatch` | A fight the page played back to another result than the server's |

- A page asks `GET /api/info` whether the server collects (`"collects": true`). If not, it sends nothing and the menu's line stays hidden.
- Nothing in a practice game is counted, errors included. The page goes by the lobby's `practice`, so it and the server agree on what one is.
- That a tab has been counted is kept in the browser's session storage, and never sent.
- **The server takes only what it knows**: names from the table above, whole numbers from 1 to 200, at most 80 of them in 8 KB. It checks the origin as it does for a WebSocket (`server-spec.md` section 9), and takes 300 posts a minute from everyone together, since it keeps no addresses to tell people apart by. Anyone can still send made-up counts within those limits. They are for the owner's eyes and decide nothing in the game.
- The server counts errors itself, as `error:server` and `error:page`, from its log (`server-spec.md` section 13.2). A page's error counts under the version the page reports, and under its game's kind while the lobby is still there, else under `menu`.

---

## 5. Statistics

`/stats.html` has three pages. Each asks `/api/stats/play`, `/use` or `/health`, whose numbers come from pure functions in `stats/`, so a test can check them by hand.

- **Filters**: a period of whole days in the reader's time zone, a version, and a kind of game. They are in the page's address. Page counts have only a UTC day, so near midnight they can fall a day apart from the games.
- **Practice games never count.**
- The newest 5,000 games that match are read (`MAX_STATS_GAMES`), and the page says so when there are more.
- Every chart has its numbers as a table or on the chart itself, and people and bots differ by line style and label as well as colour.

### 5.1 How they play

Only seats **played to the end** count: a person's, with a place, who didn't leave early. First games are left out unless the filter asks for them, since their bots play by gentler numbers.

- For units, active traits by breakpoint, items, Rings of Power, Gifts, and units and items picked at Councils: **picked** (the share of seats with it), **average place**, **top 4**, **wins**, and the number of seats. A unit, trait or item counts once for a seat, from its last board, however many copies it has.
- **By stage**: level, unspent gold and HP at the stage's first fight, averaged over the seats still in, and rerolls in the whole stage.
- **Final boards**, grouped by the board's two highest active traits, with the 5 units seen most in each group.
- **The bots' numbers beside each**, from 1,000 games between 8 bots, made by `pnpm bot-numbers` with the same functions and kept in `packages/client/src/stats/bot-numbers.json`. Each release makes them again (`CHANGELOG.md`, Versions). Groups of boards with fewer than 20 seats are left out, and bots' rerolls aren't known.
- A row with fewer than 30 seats is marked **few**.
- **Damage**, for each unit, to help explain its places, not as a target of its own: raw damage mostly follows ★ and stage, and has little to do with who wins.
  - **Fights** against other players' boards count, a ghost's among them, for the seat whose fight it is; those against monsters don't. Two of a unit on a board are two fights. They count from every round, not only the last board's; the average place is still the Units table's.
  - A summon's damage and healing are its owner's, absorbed damage counts in full, and healing includes shields, as in the damage meter: both take them from `creditsOf` in `packages/sim/src/combat/credit.ts`.
  - **Relative damage**, dealt and taken: a unit's total over what the bots' units of its cost would average in the same fights, each fight at its own ★ and stage. 1× is that average, for people and bots alike, since people's games are too few for a steady one. Fights where the bots had fewer than 30 like them are left out of it.
  - **Share of its side**: of the damage all units of the board dealt in those fights, without the Eye's Nazgûl, which is nobody's.
  - Games stored before it was kept have none, and count nowhere in it.

### 5.2 How they use the game

- Games; the share **played to the end** by at least one person; the share **abandoned**, where everyone left or stayed away before that; and games ended by the server.
- Games by day (by week over 62 days), weekday and hour, kind, people and length; the median length of games played to the end.
- The round people left in, over all people's seats, in games of every end.
- The share of a person's rounds they were Ready in.
- Visits, the share of them without a game, and panels opened. Visits belong to no kind of game, so a filter by kind hides them.

### 5.3 How well it runs

By version, newest first: games, games that broke, errors on the server and in pages, disconnects and people who came back, fights played back differently, and the shares of visits loaded within 5 seconds and of minutes over 55 fps. The ranges of loading times and frame rates are charted for the newest version in the filter.

### 5.4 The password

- HTTP Basic: any user name, with the password in `STATS_PASSWORD`, compared in constant time. The browser asks for it and remembers it until it closes.
- It has at least 12 characters, or the server doesn't start, since nothing limits how fast guesses come.
- It guards the numbers and the page: the page is matched by the file a request resolves to, so no other spelling of its address gets around it. The page's scripts hold only the bots' numbers and aren't guarded.
- Statistics are sent with `Cache-Control: no-store`.

---

## 6. Privacy

- **No addresses or ids of a browser are stored, and no name a guest typed.** Nothing links two games of a guest. A game of someone signed in is linked to their account, and only to that (`accounts-spec.md`). The statistics never read whose a seat was.
- The menu's bottom line says "Anonymous game data is collected", without "Anonymous" for someone signed in, with a link to `/privacy.html`, on a server that collects.
- The privacy page says what is kept, what isn't, what stays in the browser and what an error report holds. A change to any of those changes the page.

---

## 7. Tests

`chronicle.test.ts`, `stats.test.ts`, `storage.test.ts` and `api.test.ts` in the server, and `page-counter.test.ts`, `stats-page.test.ts` and `stats-damage.test.ts` in the client. The database tests run on PGlite, Postgres built for WebAssembly, so they need no server. PGlite has one connection, so what depends on several, or on a connection timing out, is tried by hand against a real Postgres.
