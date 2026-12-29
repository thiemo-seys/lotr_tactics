# LOTR Tactics

A browser-based, 8-player auto battler in the style of Teamfight Tactics, with characters from The Lord of the Rings. Rendered in low-poly 3D with Three.js.

An unofficial, non-commercial fan project, not affiliated with or endorsed by the Tolkien Estate, Middle-earth Enterprises, Warner Bros., New Line Cinema or Amazon. The Lord of the Rings, and the names and marks that go with it, belong to their owners.

## Status

Playable: whole games on the game server, against 7 bots or in lobbies of up to 8 people with bots in the empty seats. Numbers are placeholders until balancing. [`docs/status.md`](docs/status.md) lists what is built and what is still open.

## Docs

- [`docs/design.md`](docs/design.md): game design, the source of truth for rules and content.
- [`docs/sim-spec.md`](docs/sim-spec.md): implementation spec for the combat simulation.
- [`docs/viewer-spec.md`](docs/viewer-spec.md): spec for the fight viewer and how the game looks.
- [`docs/game-spec.md`](docs/game-spec.md): implementation spec for the game around the fights: shop, economy, rounds, bots and the play page.
- [`docs/phone-spec.md`](docs/phone-spec.md): spec for the play page on phones, not built yet.
- [`docs/server-spec.md`](docs/server-spec.md): spec for online play: lobbies, the match runner, the protocol and the server.
- [`docs/data-spec.md`](docs/data-spec.md): spec for what a server stores about its games, and the owner's statistics.
- [`docs/status.md`](docs/status.md): what is built, where each part is specified and its main files.
- [`docs/glossary.md`](docs/glossary.md): the terms the design doc and the specs use, each with one meaning.
- [`CHANGELOG.md`](CHANGELOG.md): what changes in the game for the people who play it, by version.
- [`PROTOCOL-CHANGELOG.md`](PROTOCOL-CHANGELOG.md): what changes in what the client and the server must agree on, by protocol version.

## Commands

`CLAUDE.md` (Commands) lists the everyday ones: install, dev, start, check, the docs' tables, balance runs and replays. The rest:

- `docker compose up -d --build`: build and run the game behind Caddy with HTTPS for `DOMAIN` (in `.env`); `docker build -t lotr-tactics .` builds the image alone (Deploying below).
- `pnpm --filter @lotr-tactics/sim versus [games] [first seed] '[json changes]'`: play bots against bots with some of `data/bots.ts`'s numbers changed, swapping seats each game, and compare their average places.
- `pnpm --filter @lotr-tactics/sim versus [games] [first seed] --first-game`: play one bot by `data/bots.ts` against seven by `FIRST_GAME_BOTS`, the lone seat moving each game, and compare its place and top-4 rate with the first game's target.
- `pnpm --filter @lotr-tactics/sim golden-trailers [base] [head]`: check that each commit from `base` (default `origin/main`) to `head` (default `HEAD`) that changes a golden hash has a `Golden:` trailer naming it, as CI does for a pull request.
- `pnpm --filter @lotr-tactics/sim test:engines`: check the golden hashes in Firefox, WebKit and Chromium, as CI's `golden-engines` workflow does for a change to the sim or the toolchain, after `pnpm --filter @lotr-tactics/sim exec playwright install --with-deps --only-shell firefox webkit chromium`. It never updates them.
- `pnpm size [--update]`: the size ratchet alone, which `pnpm lint` also runs: source files in lines (`scripts/size-budget.json`) and docs in words (`scripts/doc-budget.json`); `--update` lowers budgets to files that shrank and drops those now within the cap.
- `pnpm models [ids]`: rebuild the models' and arenas' `.glb` files from their scripts with Blender 4.5 LTS, which CI doesn't have. Mordor's arena is built on its own (`packages/client/art/mordor/README.md`).
- `pnpm portraits [ids]`: render the shop cards' portraits from the 1★ models into `packages/client/public/portraits/`, with the Playwright installed on the machine.
- `pnpm key-art`: render the menu's key art from the models into `packages/client/public/key-art/menu.webp`, with the Playwright installed on the machine.
- `pnpm items [--gallery]`: write the item chips' art from the picked designs into `packages/client/public/items/`; `--gallery` also writes `packages/client/art/items/gallery.html` with every design.
- `pnpm music`: render the music from its scores into `packages/client/public/music/`, with FluidSynth, the FluidR3 GM soundfont and ffmpeg installed on the machine.
- `pnpm balance` runs nightly in `.github/workflows/balance.yml`, which keeps the reports.

## Deploying

The game is one Node process that serves the built client and the WebSocket games. `compose.yaml` runs it in Docker behind [Caddy](https://caddyserver.com), which gets HTTPS certificates from Let's Encrypt on its own.

On a fresh Linux server (a Hetzner Cloud VPS with Ubuntu 24.04, for example):

1. Point your domain's DNS at the server: an A record for its IPv4 address, and an AAAA record for IPv6.
2. Let in only ports 22 (TCP), 80 (TCP) and 443 (TCP and UDP), for example with a Hetzner Cloud Firewall. Use the cloud firewall rather than `ufw`, because Docker's published ports go around `ufw`.
3. Install Docker:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
4. Get the code, name your domain, and choose the database's password and one of 12 characters or more for the statistics:
   ```bash
   git clone https://github.com/thiemo-seys/lotr_tactics.git && cd lotr_tactics
   git checkout "$(git tag --sort=-v:refname | head -1)"   # the newest release
   cat > .env <<EOF
   DOMAIN=tactics.example.com
   POSTGRES_PASSWORD=$(openssl rand -hex 24)
   STATS_PASSWORD=$(openssl rand -hex 12)
   EOF
   ```
5. Build and start it:
   ```bash
   docker compose up -d --build
   ```
   The game is at `https://<your domain>/play.html`; the fight viewer is at `/`, and the statistics at `/stats.html`, with any user name and the `STATS_PASSWORD` in `.env`.

To update, run `git fetch --tags`, the same `git checkout`, and `docker compose up -d --build`. `main` calls itself the last release until the next one, so host tags only (`CHANGELOG.md`, Versions). Games live in memory, so a restart ends every game in progress. Pages left open from before reload themselves to the new build as they reconnect (`docs/server-spec.md` section 8). A server set up before 0.3.0 needs `POSTGRES_PASSWORD` in its `.env` first; without it, `docker compose` says so and leaves what is running alone.

### The database

`compose.yaml` runs Postgres in a container of its own, on a network only the game is on. What it keeps (`docs/data-spec.md`) is in the `database` volume, which stays through updates; `docker compose down -v` deletes it, and nothing backs it up yet. Games play on while it is down. Postgres takes `POSTGRES_PASSWORD` only when the volume is new, so a later change goes in with `docker compose exec database psql -U game -c '\password'` too, and it goes into a URL, so keep it to letters and digits. Leave `STATS_PASSWORD` out to have no statistics page.

To collect data on your own machine, give the server a database: `DATABASE_URL=postgres://localhost/lotr STATS_PASSWORD=... pnpm dev`, after `createdb lotr`.

The `Dockerfile` installs the pnpm that `package.json`'s `packageManager` names with npm, since Node 25 and later ship without Corepack, and runs Node itself as the container's main process, so `docker stop` reaches the server's SIGTERM handler. Caddy's certificates stay in the `caddy_data` volume across restarts, so Let's Encrypt's rate limits aren't hit. `pnpm-workspace.yaml` keeps esbuild's build script off: pnpm 11 and later fail an install on unreviewed build scripts, and esbuild's only checks its binary, which comes from its platform package anyway.

### Signing in with Discord

Without this, the game runs as it does otherwise and shows nothing about accounts (`docs/accounts-spec.md`).

1. In [Discord's developer portal](https://discord.com/developers/applications), make an application, and under OAuth2 add the return address `https://<your domain>/auth/discord/callback`, letter for letter.
2. Put its client ID and client secret from the same page in the server's `.env`, and run `docker compose up -d`. The secret belongs nowhere else:
   ```bash
   DISCORD_CLIENT_ID=...
   DISCORD_CLIENT_SECRET=...
   ```

On your own machine, add the return address `http://localhost:5173/auth/discord/callback`, and start `pnpm dev` with both settings and a `DATABASE_URL`. If the secret gets out, reset it in the portal and put the new one in `.env`: accounts and sessions stay.

### Logs and error reports

The server writes its logs to standard output, one line of JSON each (`docs/server-spec.md` section 13.2): connections, lobbies, matches with their seeds, refused messages and errors. Docker keeps the last 100 MB of them, in files of 20 MB (`compose.yaml`): `docker compose logs -f game` follows them, and `docker compose logs --no-log-prefix game > game.log` saves them to a file.

When something breaks in a game, a line with `"level":"error"` holds a report: an `error` line when the server's match threw, or a `client-report` line when a page sent one, which for a game, against bots too, carries the server's own report as `server`. A report a person copies from the panel the page shows them says which lobby and when, to find its line in the log. To play the game again to where it went wrong, on a checkout of the report's version, whose tag is `v` and the version:

```bash
pnpm replay game.log          # the last report in a log, or a file with one report or log line
```

It plays the game's match record up to the input that threw, reruns that input and says whether it throws the same error, with the stack; for an error in the page, it checks that the game reaches the state the report recorded. `--view view.json` writes what the person saw at that point.

To run the image without Caddy, for example on your own machine: `docker build -t lotr-tactics .`, then `docker run -p 8080:8080 lotr-tactics`, and open `http://localhost:8080/play.html`.

The game server opens WebSockets only for pages served from its own address, against other sites using a player's browser to play on it. Behind Caddy, or opened at the address you run it on, that needs nothing set. If the page is served from somewhere else, list those addresses in `ALLOWED_ORIGINS`, comma-separated, each as a browser shows it without a path, such as `ALLOWED_ORIGINS=https://tactics.example.com,http://192.168.1.20:5173`: in `.env` for `docker compose`, or with `-e ALLOWED_ORIGINS=...` for `docker run`. The server refuses others with 403 and logs a line for each. It also sends a Content-Security-Policy and other security headers with every file, and Caddy adds Strict-Transport-Security (`docs/server-spec.md` section 9).

## Licence

The repository's own source code is under the MIT licence in [`LICENSE`](LICENSE). That licence grants no rights in The Lord of the Rings or in third-party assets ([`NOTICE.md`](NOTICE.md)): the fonts, the soundfont the music is rendered with and the libraries keep their own licences, listed in [`CREDITS.md`](CREDITS.md). [`docs/ip-swap.md`](docs/ip-swap.md) says where the game's Lord of the Rings names and art are and how to replace them.

## Pull requests

Claude reviews a pull request automatically when it is opened, reopened or marked ready for review, unless it is a draft or changes only `pnpm-lock.yaml`, and posts its findings as inline comments. Later pushes don't start another review. To start one, comment `@claude review` on the pull request from an account with write access to the repository: comments from bots, and comments posted by GitHub Actions, start none. The workflow is in [`.github/workflows/claude-code-review.yml`](.github/workflows/claude-code-review.yml). It needs the [Claude GitHub App](https://github.com/apps/claude) on the repository and a repository secret `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`); to bill a Claude API key instead, add `ANTHROPIC_API_KEY` and pass it as the action's `anthropic_api_key`. How it stays safe:

- The action reads `CLAUDE.md` from `main`, so a pull request can't change its own review. It checks out the pull request's head to read, and runs nothing from it.
- Its concurrency group is on the job, not the workflow, so the run that the review's own summary comment starts, which skips the job, doesn't cancel the review.
- Background tasks are off: a headless run ends with Claude's turn, which would stop the subagents before they report.
- The report goes in the job summary, so a run that posts nothing still says why; only collaborators can open pull requests, so its input is trusted. Full output stays off, since the repository is public. A last step prints the refused tool calls and Claude's last message, which the action's log only counts.
- Git has no allow rule: a prefix rule such as `Bash(git log:*)` would also allow `git log --output=.git/config` and `git grep -O<command>`, which can run commands, while Claude Code's own read-only check allows plain `git log`, `show` and `diff` and refuses those options. The comment rule allows only the summary file, so `--body-file` can't post another, such as the environment. `Write` is for that file; nothing is pushed.

Dependabot proposes dependency updates once a week, for the pnpm workspace, the GitHub Actions, the Node image and Caddy, as set in [`.github/dependabot.yml`](.github/dependabot.yml). Minor and patch updates come grouped in one pull request, each major update in its own, and a release is proposed only once it is a week old, to give it time to be yanked or flagged. One lockfile at the root covers every package. Node's major version follows `.nvmrc` and `package.json`'s engines, so a major bump of the Node image is made by hand with them. Like any pull request, one that changes a fight fails the golden hashes; merge it by rebase as usual.

## Other workflows

- `ci.yml` runs `pnpm check`, builds and smoke-tests the Docker image, and for a pull request checks each commit's `Golden:` trailer, since each lands on `main` as it is (`docs/sim-spec.md` section 15).
- `golden-engines.yml` checks the golden hashes in Firefox, WebKit and Chromium, whose engines run the client's sim, only for a change to the sim, its tests or the toolchain, the only things that can change them. It caches the browsers and the system packages they need, since Ubuntu's mirror sometimes takes minutes to send them, keyed by the runner's image, which changes about weekly; `apt-get autoclean` drops what a newer image no longer installs. Chromium's headless shell is enough, since the tests run headless.
- `balance.yml` plays `pnpm balance` nightly against the targets in `data/balance.ts` (`docs/game-spec.md` section 11), keeps the text report and the JSON results as an artifact and puts what is outside the targets in the job summary. It reports and doesn't fail on them: the numbers are placeholders until balancing, so something is nearly always outside, and a run that is red every night teaches people to ignore it. Balance isn't a property of one commit either, and nothing waits on the run. Once the numbers are final, `--strict` makes an outlier fail it. Every run plays the same seeds, from 1, so two nights' reports differ only by what changed on `main`. It never runs on pull requests: a run takes about 25 minutes.
