# Ratings Spec

Implementation spec for the leaderboard: how players are rated, which games count, and what is stored. `accounts-spec.md` defines accounts and whose a game is, and `data-spec.md` how games are stored.

- **Everything is worked out from the stored games**, so the method can change and everyone be rated again (section 5).
- The numbers are *placeholders*, in `RATING` in `packages/server/src/config.ts`.

---

## 1. Scope

**In scope**

- A rating for each account, from the games it played with other people.
- The leaderboard, open to anyone, and the rating a game brought on its end screen.

**Out of scope (later)**

- Ranks or tiers, seasons, rewards, a chart of a rating, and a leaderboard per version. Each game stores its version, so ratings could be split by it.
- Matching players by rating.

A server without accounts (`accounts-spec.md` section 1) has no leaderboard. **Nothing about ratings may stop a game.** With the database down, games go on and the Leaderboard says that it can't be reached.

---

## 2. The method

Ratings use **OpenSkill**, a method made for games of many players: the Plackett-Luce model from Weng and Lin, *A Bayesian Approximation Method for Online Ranking* (2011), with the defaults of `openskill.js` 5. Each player has a **skill** (`mu`, 25 for a new player) and how unsure it is (`sigma`, 25/3). A game moves `mu` by how much a place differs from what everyone's skills made likely, and by more while `sigma` is high.

- The formula is written out in `node/skill.ts` rather than taken from the `openskill` package, which would bring 160 other packages into the server's image for some 25 lines. It gives the same numbers as the package, whose own examples are in the tests.
- **The rating shown** is 1500 for a new player and 40 more for each point of `mu`, never below 0. It leaves `sigma` out, so a win never lowers it and a last place never raises it.
- **A rating is provisional** until its player has 5 rated games, since the first few move it a lot.

---

## 3. Which games count, and for what

A game counts when at least two people in it have an account, a deleted one included, and:

| It doesn't count when | Why (`NotRated`) |
|---|---|
| It is a practice game (`data-spec.md` section 2.2) | `practice` |
| One person played it, against bots | `bots` |
| Only one person in it was signed in | `alone` |
| The server ended it, by an error or by stopping | `stopped` |
| Everyone left before any person was knocked out | `called-off` |

All 8 seats of a game that counts are rated against each other:

- **Bots** share one skill of their own. Each bot in a game enters with it, and afterwards it is the mean of what theirs became. Rating them orders people better than leaving them out, most of all when the same people keep playing together.
- **A guest** enters as a new player each time, and nothing is kept.
- **Places:** a player's place is the one the game gave them.
  - One who left early (`accounts-spec.md` section 8) is last, level with anyone else who did, and it counts as 8th in their average place.
  - One who only lost the connection has the place their bot reached.
  - Bots still in when a game stopped finished above everyone who was out. They are ranked one after another, by seat: OpenSkill counts a tie above a player as one loss, and as bots share a skill, their order doesn't matter.

---

## 4. The leaderboard

**Leaderboard**, always open on the right of the menu for anyone on a server with accounts, lists the 100 best ranked players with their rank, profile picture, name and rating. "Wins, games and average place" opens the full table, which has those too, of the games that counted.

- **Up to date:** the menu asks for it again whenever it comes back after a game, and when the person signs in or out or changes their name or picture.
- **Empty:** "No game has counted yet", and what makes one count.
- **With the database down** it says so, with Try again.
- **Order:** by `mu`. Players with the same one share a rank.
- **Provisional** players have no rank and are listed under a heading of their own, below the others and also up to 100.
- **Your own row** is tagged You, and is listed wherever it ranks.

---

## 5. Calculating

- **After each game**, in the transaction that stores it, the game is rated with the skills stored then.
- **From the start**, every game in the order stored (`games.number`, given under a lock that everything that changes ratings takes):
  - when a guest claims a stored game, since it changes that game and all after it;
  - as the server starts, when the stored `formula` isn't `RATING_FORMULA`. A change to the method, to what counts or to `startMu` raises it.
- **Both give the same numbers, to the last digit.** They run the same code (`RatingBook`) over the seats in order, and the database keeps the numbers whole.
- **A deleted account** goes from the leaderboard with its rating. Its past seats keep the skill they entered with, so what others got from playing it stays when everyone is rated again.

| Table | Holds |
|---|---|
| `player_ratings` | Each account's skill, rated games, sum of places and wins |
| `rating_book` | One row: the formula the ratings were made with, and the bots' skill |
| `games.number` | The order games were stored in |
| `game_seats` | `entered_mu` and `entered_sigma`, an account's skill as a rated game began, and `rated_mu`, after it |

---

## 6. API and the end screen

| Request | Does |
|---|---|
| `GET /api/leaderboard` | `Leaderboard`, for anyone, with `you` on the row of the account that asks |
| `GET /api/account/games/<id>/rating` | `GameRating`: the player's new rating and its change, or `notRated`, why the game didn't count. 404 until the game is stored, and for a game that isn't theirs |

503 means that the database is down.

Once the game is over, **the end screen** of someone signed in shows their new rating, its change and whether it is provisional, or why the game wasn't rated. The page knows the game by `LobbyView.gameId`, and asks up to 5 times within 16 seconds, since the game is stored just after it ends. For a seat without the player's account, it asks only once they have added the game to it from there.

---

## 7. Tests

`ratings.test.ts` has the method, what counts and the leaderboard, with ratings worked out separately in Python for a set of games, and compares calculating from the start with adding games one by one. `accounts.test.ts` has the API over HTTP, and the client's `rating-words.test.ts` and `game-rating.test.ts` what the screens say and when the end screen asks.
