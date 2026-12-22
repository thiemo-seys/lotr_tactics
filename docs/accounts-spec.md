# Accounts Spec

Implementation spec for accounts: signing in, names, and which games belong to whom. `server-spec.md` defines the lobbies people play in, and `data-spec.md` how games are stored.

- **Accounts are optional.** Anyone can play every kind of game with a typed name, as a guest.
- Limits are *placeholders*, in `packages/server/src/config.ts` and `node/accounts.ts`.

---

## 1. Scope

**In scope**

- Signing in with Discord, and the account's name and picture, changing them, signing out and deleting.
- An account's name and mark in lobbies, and its picture in the list of open ones.
- Which stored games belong to an account, and adding one played as a guest.
- An account's past games, to look back at (section 8).

How accounts are rated and ranked is in `ratings-spec.md`.

**Out of scope (later)**

- A second way to sign in. An account is the game's own, with Discord linked to it (`player_identities`), so another can be linked beside it. Apple's App Store would ask for one.
- Friends lists, cosmetics, chat, synced settings and moderation.
- Pictures during a game, uploading one, using Discord's and unlocking them. An uploaded one would need moderation.

**What it needs:** `DATABASE_URL`, `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`. Without all three the page shows nothing about accounts and their addresses are 404, so `pnpm dev` needs no setup. A server given only one of the Discord settings doesn't start.

**Nothing about accounts may stop a game.** With the database or Discord down, games go on, a person keeps the seat and the name they have, and someone who joins a lobby plays as a guest.

---

## 2. Signing in

1. The page goes to `/auth/discord`. The server sets a random state in a cookie and sends the browser to Discord, asking for `identify` alone, so Discord never shows it an email address.
2. Discord sends the browser back to `/auth/discord/callback` with a code and the state. A state that isn't the cookie's is refused, so nobody can sign another person in to an account of theirs.
3. The server trades the code for the person's Discord ID and name, over its own connection, and keeps neither Discord's token nor anything else in the answer.
4. A Discord ID with an account gets a session, and the browser goes back to the play page. Any other is an **unnamed sign-in**: the server holds the ID in memory for 15 minutes while the page asks for a name, with the Discord name filled in. Nothing is stored until the name is chosen, and cancelling forgets it.

- **The return address** is made from the request's `Host` and `X-Forwarded-Proto`. Discord takes only addresses listed with the application, so a forged header gets nobody anywhere.
- **A session** is 32 random bytes in a cookie that scripts can't read (`HttpOnly`), that other sites can't send (`SameSite=Lax`) and that is kept to HTTPS where the page is. The database holds only its SHA-256 hash. It lasts 90 days from the last time the play page opened. One function reads it off a request, so an app could send it another way than a cookie.
- **Requests that change something** check the origin as a WebSocket does (`server-spec.md` section 9), and share a limit of 300 a minute between everyone, since the server keeps no addresses to tell people apart by.
- "No" at Discord returns to the menu with nothing said. Anything that fails returns with a message.

---

## 3. Names and pictures

- 1 to 20 characters, with control and invisible characters removed and runs of spaces made one. At least one is a letter or a number.
- **Unique**, whatever the capitals and however wide the letters: names are compared by their `nameKey`, Unicode's NFKC form in lower case. Letters of other alphabets that look alike count as different.
- The names the game gives itself are refused: Bot and Player with a number, Guest, Deleted player and Empty.
- A rename shows from the next lobby on, and in every past game, since games hold the account and not its name. The old name is free at once.

**Profile picture:** an account has one of the 24 characters in `PICTURES` (`packages/server/src/account.ts`), all free from the start. A new account gets one at random.

- The server refuses a picture that isn't on the list.
- It shows in the top right corner of the menu, on the leaderboard and beside a lobby host in the list of open lobbies, there from the next lobby on, as with a rename.
- It is the head from the unit's portrait, cut out by the page (`HEADS` in the client's `pictures.ts`), so there are no files of its own.
- A picture taken off the list shows as an empty circle until its owner chooses another. An older page shows a new one that way too.

---

## 4. Playing

- The server reads the session as a WebSocket opens, and waits at most 2 seconds for the database. `create` and `join` then use the account's name, whatever name the message gives.
- `SeatView.account`, and an `OpenLobby.hostPicture` that isn't null, say a name is an account's. The page puts a tick in a circle beside it, since a guest can type the same name.
- **An account has one seat in a lobby.** Joining one it already sits in gives that seat back, as `rejoin` does, from another device or after the start too.

---

## 5. Whose game it is

- A stored game's seat holds its account. A guest's seat holds a hash of its **seat token** (`server-spec.md` section 7) instead, for a day after the game ended.
- **Adding a game:** the end screen offers a guest "Sign in to keep this game", and someone signed in whose seat has no account, as when the database was down, "Add this game to your account". The page sends the seat token to `POST /api/account/claim`. It keeps the token in session storage while the browser is at Discord, and after a request that failed, to try again when the page is reloaded.
- Only the page that played the seat has the token, and the first to use it gets the game, so nobody else can take it. An account can't add a second seat of one game.
- A game that still goes on takes the account at once, name and mark included, and is stored under it.
- A practice game (`data-spec.md` section 2.2) isn't offered.

---

## 6. Signing out and deleting

- Signing out ends this browser's session and leaves the others.
- Deleting removes the account's name, its link to Discord and every session. Its past games stay, marked as a deleted player's (`player_deleted`), and a game it is playing is stored that way too.
- Signing in with the same Discord account later makes a new one, without the old games.

---

## 7. API and tables

| Request | Does |
|---|---|
| `GET /api/info` | `signIn`: whether this server has accounts |
| `GET /api/account` | `name` and `picture`, or null for a guest; `choosing`: an unnamed sign-in's Discord name, or null. Makes the session last again |
| `POST /api/account` | `{ name }`: an unnamed sign-in's account, or a rename. 409 with `refused`, why the name can't be had |
| `POST /api/account/picture` | `{ picture }`: changes the picture. 400 for one that isn't in `PICTURES` |
| `DELETE /api/account` | Deletes it |
| `POST /api/account/sign-out` | Ends the session, or an unnamed sign-in |
| `POST /api/account/claim` | `{ token }`: adds a game. 409 when it can't be |
| `GET /api/account/games?after=` | `PastGames`: 20 past games, from the one after `after` on, and in `more` what to pass as `after` for the next ones |
| `GET /api/account/games/<id>` | `PastGame`: one of them. 404 when the account had no seat in it, the same as for a game that doesn't exist |

401 means signed out, 503 that the database is down.

| Table | Holds |
|---|---|
| `players` | An account: its id, name, `nameKey` and picture |
| `player_identities` | The Discord ID it signs in with |
| `sessions` | The hash of each session and when it ends |
| `game_seats` | `player_id`; `player_deleted`; `claim_hash`, of a guest's seat token |

Sessions and claim hashes that have run out are deleted every hour, and as the server starts.

---

## 8. Match history

**Match history** in the profile menu, there for someone signed in, lists the account's **past games**, newest first. Each opens in the look of the end screen (`game-spec.md` section 12.11).

- **Only the account's own.** The list and each game are read for the account of the session.
- **Not practice games**, as `data-spec.md` section 2.2 leaves them out of the statistics.
- **A line** has the place, up to 5 of the units on the last board, strongest first, its first 3 traits, when the game started, how long it lasted and, with nobody else in it, Bots only.
- **A game** has the standings, each player's strongest unit and main traits, and the account's last board, its level, items, traits and Gifts. All of it is as each player last fought. The end screen has what the page last saw, which can be a round older for bots that played on after every person was out.
- **Left early:** a person who pressed Leave while still in, or whose connection was lost and who was still away when the game ended without a place for them, is shown as "Left in 4-2", without the place the bot got for them, below everyone else and the last to leave first. One who lost the connection while the game went on to give their seat a place has that place.
- **Still in:** a player without a place who didn't leave, in a game that ended before it was over.
- **Names** are the accounts' names now. A guest is "Guest" and someone whose account is deleted is "Deleted player", since their names aren't kept.
- **What has left the game still reads:** a stored unit, item, trait or Gift that the game no longer has shows with a name made from its id, with a plain icon for its picture and no cost or tooltip; a unit's tooltip leaves out its items that have gone. One that has changed shows with its name, cost and tooltip of now, and a trait with the count and level it had then.

---

## 9. Tests

`past-games.test.ts` has what an account can read of its past games, and the client's `past-game.test.ts` plays games through and compares each with its end screen. `accounts.test.ts` runs a server against PGlite and a fake Discord (`test/discord.ts`) over HTTP, and goes through signing in as a browser does. The client's `keep-game.test.ts` has the end screen's offer, and `pictures.test.ts` the pictures.
