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

- `deploy/environment.sh up|down|list`: on the server, start, replace, remove and list the game's environments behind Caddy; the Deploy workflow runs it (Deploying below). `docker build -t lotr-tactics .` builds the image alone.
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

The game is one Node process that serves the built client and the WebSocket games. On the server, [Caddy](https://caddyserver.com) (`deploy/compose.yaml`) serves HTTPS, with certificates from Let's Encrypt, in front of one container per environment, each at its own address:

| Environment | Address | Deployed |
|---|---|---|
| production | `DOMAIN` | by hand, with the Deploy workflow |
| staging | `staging.DOMAIN` | on each push to `main`, once CI's `check` passes |
| previews | `<name>.DOMAIN` | by hand, with the Deploy workflow; removed with the branch |

Each environment is a process of its own with its own games, so a deploy ends the games in progress there and nowhere else. Pages left open from before reload themselves to the new build as they reconnect (`docs/server-spec.md` section 8). Never run two containers for one environment: its games live in its memory.

### Deploying from GitHub

- **Deploy** (`.github/workflows/deploy.yml`), from the Actions tab with Run workflow: a branch, tag or commit, and the environment, `production`, `staging` or a preview's name. Left empty, the preview is named after the branch: lower case, each run of other characters a hyphen, at most 40 characters, so `claude/fix-Shop` gives `claude-fix-shop`. CI's `staging` job calls the same workflow.
- Each commit's image is built once and kept in GitHub's container registry as `ghcr.io/<owner>/<repo>:<commit>`, so production gets the image staging ran, not a new build of it.
- **Remove preview** (`.github/workflows/remove-preview.yml`) removes one by hand, and runs by itself when a branch is deleted, removing the preview named after it. Production and staging are never removed.
- The deploy jobs run in GitHub environments named `production`, `staging` and `preview`, so the repository's Environments page shows what is deployed where. Required reviewers on `production` make each production deploy wait for an approval.
- The server's files (`deploy/`) are copied from the commit the workflow runs from, `main` unless chosen otherwise, not from the commit being deployed, so a branch's preview can't change the server.
- The server pulls the image with the run's own `GITHUB_TOKEN`, given to `docker login` on standard input in a configuration that is deleted after the pull, so it keeps no registry credentials.

### Setting up the server

On a fresh Linux server (a Hetzner Cloud VPS with Ubuntu 24.04, for example):

1. Point your domain's DNS at the server: A and AAAA records for both `DOMAIN` and `*.DOMAIN`.
2. Let in only ports 22 (TCP), 80 (TCP) and 443 (TCP and UDP), for example with a Hetzner Cloud Firewall. Use the cloud firewall rather than `ufw`, because Docker's published ports go around `ufw`.
3. Install Docker, and add a user for the deploys that can use it:
   ```bash
   curl -fsSL https://get.docker.com | sh
   adduser --disabled-password deploy && usermod -aG docker deploy
   ```
4. As `deploy`, name your domain:
   ```bash
   mkdir ~/lotr && echo "DOMAIN=tactics.example.com" > ~/lotr/.env
   ```
5. Make an SSH key for GitHub, with `ssh-keygen -t ed25519 -N "" -f deploy_key`, and add `deploy_key.pub` to `~deploy/.ssh/authorized_keys`. The key can run any container, so it is as good as root on the server: keep it only in GitHub.
6. In the repository's settings, under Secrets and variables, Actions: the secret `DEPLOY_SSH_KEY`, the private key, and the variables `DEPLOY_HOST`, such as `deploy@203.0.113.5`, and `DEPLOY_KNOWN_HOSTS`, the output of `ssh-keyscan <server>`. Without `DEPLOY_HOST`, CI deploys nothing.
7. Run Deploy for `main` as `production`. The next push to `main` starts staging.

On the server, `lotr/environment.sh list` shows the environments, and `up` and `down` start, replace and remove one by hand. To run a build of your own without the registry, from a checkout on the server: `docker build -t lotr-tactics .`, then `deploy/environment.sh up production lotr-tactics`, with the `.env` in `deploy/`.

How `environment.sh` works:

- `up` pulls the image unless the server has it, which is safe because an image's tag is its commit; replaces the environment's container (`lotr-<name>`, on the Docker network `lotr`); waits until the `Dockerfile`'s health check passes, failing the deploy if it doesn't within two minutes; then writes the environment's Caddy site to `caddy/sites/<name>.caddy` and reloads Caddy, which gets the address its certificate. Let's Encrypt gives a domain at most 50 certificates a week, so previews come well within it. Last it deletes the images no container uses that name their source, as the game's do.
- `ALLOWED_ORIGINS` in `.env` goes to every environment. Each environment's pages are their own web origin, so a page can't open another environment's WebSocket.
- Caddy's certificates stay in the `caddy_data` volume across restarts, so Let's Encrypt's rate limits aren't hit.

The `Dockerfile` installs the pnpm that `package.json`'s `packageManager` names with npm, since Node 25 and later ship without Corepack, and runs Node itself as the container's main process, so `docker stop` reaches the server's SIGTERM handler. `pnpm-workspace.yaml` keeps esbuild's build script off: pnpm 11 and later fail an install on unreviewed build scripts, and esbuild's only checks its binary, which comes from its platform package anyway.

### Logs and error reports

The server writes its logs to standard output, one line of JSON each (`docs/server-spec.md` section 13.2): connections, lobbies, matches with their seeds, refused messages and errors. Docker keeps the last 100 MB of each environment's, in files of 20 MB: `docker logs -f lotr-production` follows them, and `docker logs lotr-production > game.log` saves them to a file.

When something breaks in a game, a line with `"level":"error"` holds a report: an `error` line when the server's match threw, or a `client-report` line when a page sent one, which for a game, against bots too, carries the server's own report as `server`. A report a person copies from the panel the page shows them says which lobby and when, to find its line in the log. To play the game again to where it went wrong, on a checkout of the report's version:

```bash
pnpm replay game.log          # the last report in a log, or a file with one report or log line
```

It plays the game's match record up to the input that threw, reruns that input and says whether it throws the same error, with the stack; for an error in the page, it checks that the game reaches the state the report recorded. `--view view.json` writes what the person saw at that point.

To run the image without Caddy, for example on your own machine: `docker build -t lotr-tactics .`, then `docker run -p 8080:8080 lotr-tactics`, and open `http://localhost:8080/play.html`.

The game server opens WebSockets only for pages served from its own address, against other sites using a player's browser to play on it. Behind Caddy, or opened at the address you run it on, that needs nothing set. If the page is served from somewhere else, list those addresses in `ALLOWED_ORIGINS`, comma-separated, each as a browser shows it without a path, such as `ALLOWED_ORIGINS=https://tactics.example.com,http://192.168.1.20:5173`: in the server's `.env`, or with `-e ALLOWED_ORIGINS=...` for `docker run`. The server refuses others with 403 and logs a line for each. It also sends a Content-Security-Policy and other security headers with every file, and Caddy adds Strict-Transport-Security (`docs/server-spec.md` section 9).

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
