# LOTR Tactics

A browser-based, 8-player auto battler in the style of Teamfight Tactics, with characters from The Lord of the Rings. Rendered in low-poly 3D with Three.js.

## Status

Playable: whole games on the game server, against 7 bots or in lobbies of up to 8 people with bots in the empty seats. Numbers are placeholders until balancing.

## Docs

- [`docs/design.md`](docs/design.md): game design, the source of truth for rules and content.
- [`docs/sim-spec.md`](docs/sim-spec.md): implementation spec for the combat simulation.
- [`docs/viewer-spec.md`](docs/viewer-spec.md): spec for the fight viewer and how the game looks.
- [`docs/game-spec.md`](docs/game-spec.md): implementation spec for the game around the fights: shop, economy, rounds, bots and the play page.
- [`docs/server-spec.md`](docs/server-spec.md): spec for online play: lobbies, the match runner, the protocol and the server.
- [`docs/glossary.md`](docs/glossary.md): the terms the design doc and the specs use, each with one meaning.
- [`docs/animation-plan.md`](docs/animation-plan.md): the plan for rigging and animating the units, and where it has got to.
- [`docs/roster-plan.md`](docs/roster-plan.md): the plan for growing the roster to 45 units and 18 traits, and where it has got to.
- [`CHANGELOG.md`](CHANGELOG.md): what changes in the game for the people who play it, by version.
- [`PROTOCOL-CHANGELOG.md`](PROTOCOL-CHANGELOG.md): what changes in what the client and the server must agree on, by protocol version.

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

To update, run `git pull && docker compose up -d --build`. Games live in memory, so a restart ends every game in progress.

### Logs and error reports

The server writes its logs to standard output, one line of JSON each (`docs/server-spec.md` section 13.2): connections, lobbies, matches with their seeds, refused messages and errors. Docker keeps the last 100 MB of them, in files of 20 MB (`compose.yaml`): `docker compose logs -f game` follows them, and `docker compose logs --no-log-prefix game > game.log` saves them to a file.

When something breaks in a game, a line with `"level":"error"` holds a report: an `error` line when the server's match threw, or a `client-report` line when a page sent one, which for a game, against bots too, carries the server's own report as `server`. A report a person copies from the panel the page shows them says which lobby and when, to find its line in the log. To play the game again to where it went wrong, on a checkout of the report's version:

```bash
pnpm replay game.log          # the last report in a log, or a file with one report or log line
```

It plays the game's match record up to the input that threw, reruns that input and says whether it throws the same error, with the stack; for an error in the page, it checks that the game reaches the state the report recorded. `--view view.json` writes what the person saw at that point.

To run the image without Caddy, for example on your own machine: `docker build -t lotr-tactics .`, then `docker run -p 8080:8080 lotr-tactics`, and open `http://localhost:8080/play.html`.

## Pull requests

Claude reviews a pull request automatically when it is opened, reopened or marked ready for review, unless it is a draft or changes only `pnpm-lock.yaml`, and posts its findings as inline comments. Later pushes don't start another review. To start one, comment `@claude review` on the pull request from an account with write access to the repository: comments from bots, and comments posted by GitHub Actions, start none. The workflow is in [`.github/workflows/claude-code-review.yml`](.github/workflows/claude-code-review.yml).
