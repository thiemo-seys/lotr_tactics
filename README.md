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
- [`docs/server-spec.md`](docs/server-spec.md): spec for online play: lobbies, the match runner, the protocol and the server.
- [`docs/status.md`](docs/status.md): what is built, where each part is specified and its main files.
- [`docs/glossary.md`](docs/glossary.md): the terms the design doc and the specs use, each with one meaning.
- [`CHANGELOG.md`](CHANGELOG.md): what changes in the game for the people who play it, by version.
- [`PROTOCOL-CHANGELOG.md`](PROTOCOL-CHANGELOG.md): what changes in what the client and the server must agree on, by protocol version.

## Commands

`CLAUDE.md` (Commands) lists the everyday ones: install, dev, start, check, the docs' tables, balance runs and replays. The rest:

- `docker compose up -d --build`: build and run the game behind Caddy with HTTPS for `DOMAIN` (in `.env`); `docker build -t lotr-tactics .` builds the image alone (Deploying below).
- `pnpm --filter @lotr-tactics/sim versus [games] [first seed] '[json changes]'`: play bots against bots with some of `data/bots.ts`'s numbers changed, swapping seats each game, and compare their average places.
- `pnpm --filter @lotr-tactics/sim golden-trailers [base] [head]`: check that each commit from `base` (default `origin/main`) to `head` (default `HEAD`) that changes a golden hash has a `Golden:` trailer naming it, as CI does for a pull request.
- `pnpm --filter @lotr-tactics/sim test:engines`: check the golden hashes in Firefox, WebKit and Chromium, as CI's `golden-engines` workflow does for a change to the sim or the toolchain, after `pnpm --filter @lotr-tactics/sim exec playwright install --with-deps --only-shell firefox webkit chromium`. It never updates them.
- `pnpm size [--update]`: the size ratchet alone, which `pnpm lint` also runs: source files in lines (`scripts/size-budget.json`) and docs in words (`scripts/doc-budget.json`); `--update` lowers budgets to files that shrank and drops those now within the cap.
- `pnpm models [ids]`: rebuild the models' and arenas' `.glb` files from their scripts with Blender 4.5 LTS, which CI doesn't have.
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
4. Get the code and name your domain:
   ```bash
   git clone https://github.com/thiemo-seys/lotr_tactics.git && cd lotr_tactics   # a private repo needs a deploy key or token
   echo "DOMAIN=tactics.example.com" > .env
   ```
5. Build and start it:
   ```bash
   docker compose up -d --build
   ```
   The game is at `https://<your domain>/play.html`; the fight viewer is at `/`.

To update, run `git pull && docker compose up -d --build`. Games live in memory, so a restart ends every game in progress. Pages left open from before reload themselves to the new build as they reconnect (`docs/server-spec.md` section 8).

### Logs and error reports

The server writes its logs to standard output, one line of JSON each (`docs/server-spec.md` section 13.2): connections, lobbies, matches with their seeds, refused messages and errors. Docker keeps the last 100 MB of them, in files of 20 MB (`compose.yaml`): `docker compose logs -f game` follows them, and `docker compose logs --no-log-prefix game > game.log` saves them to a file.

When something breaks in a game, a line with `"level":"error"` holds a report: an `error` line when the server's match threw, or a `client-report` line when a page sent one, which for a game, against bots too, carries the server's own report as `server`. A report a person copies from the panel the page shows them says which lobby and when, to find its line in the log. To play the game again to where it went wrong, on a checkout of the report's version:

```bash
pnpm replay game.log          # the last report in a log, or a file with one report or log line
```

It plays the game's match record up to the input that threw, reruns that input and says whether it throws the same error, with the stack; for an error in the page, it checks that the game reaches the state the report recorded. `--view view.json` writes what the person saw at that point.

To run the image without Caddy, for example on your own machine: `docker build -t lotr-tactics .`, then `docker run -p 8080:8080 lotr-tactics`, and open `http://localhost:8080/play.html`.

The game server opens WebSockets only for pages served from its own address, against other sites using a player's browser to play on it. Behind Caddy, or opened at the address you run it on, that needs nothing set. If the page is served from somewhere else, list those addresses in `ALLOWED_ORIGINS`, comma-separated, each as a browser shows it without a path, such as `ALLOWED_ORIGINS=https://tactics.example.com,http://192.168.1.20:5173`: in `.env` for `docker compose`, or with `-e ALLOWED_ORIGINS=...` for `docker run`. The server refuses others with 403 and logs a line for each. It also sends a Content-Security-Policy and other security headers with every file, and Caddy adds Strict-Transport-Security (`docs/server-spec.md` section 9).

## Licence

The repository's own source code is under the MIT licence in [`LICENSE`](LICENSE). That licence grants no rights in The Lord of the Rings or in third-party assets ([`NOTICE.md`](NOTICE.md)): the fonts, the soundfont the music is rendered with and the libraries keep their own licences, listed in [`CREDITS.md`](CREDITS.md). [`docs/ip-swap.md`](docs/ip-swap.md) says where the game's Lord of the Rings names and art are and how to replace them.

## Pull requests

Claude reviews a pull request automatically when it is opened, reopened or marked ready for review, unless it is a draft or changes only `pnpm-lock.yaml`, and posts its findings as inline comments. Later pushes don't start another review. To start one, comment `@claude review` on the pull request from an account with write access to the repository: comments from bots, and comments posted by GitHub Actions, start none. The workflow is in [`.github/workflows/claude-code-review.yml`](.github/workflows/claude-code-review.yml).

Dependabot proposes dependency updates once a week, for the pnpm workspace, the GitHub Actions, the Node image and Caddy, as set in [`.github/dependabot.yml`](.github/dependabot.yml). Minor and patch updates come grouped in one pull request, each major update in its own, and a release is proposed only once it is a week old. Like any pull request, one that changes a fight fails the golden hashes; merge it by rebase as usual.
