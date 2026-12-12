# LOTR Tactics

Browser-based, 8-player auto battler in the style of Teamfight Tactics, with Lord of the Rings characters. Three.js rendering, low-poly 3D, TypeScript monorepo.

## Docs

- `docs/design.md`: game design, the source of truth for rules and content.
- `docs/sim-spec.md`: implementation spec for the combat simulation, including defaults not yet in the design doc.
- `docs/viewer-spec.md`: spec for the fight viewer in `packages/client`.
- `docs/game-spec.md`: implementation spec for the game around the fights: shop, economy, rounds and bots.
- `docs/server-spec.md`: spec for online play: lobbies, the match runner, the protocol and the Node server in `packages/server`.
- `docs/animation-plan.md`: the plan for rigging and animating the units, in two workflows, with where it has got to.
- `docs/roster-plan.md`: the plan for growing the roster to 45 units and 18 traits and fixing what a design review found, in slices, with where it has got to; `docs/design.md` describes only what is built.
- `docs/status.md`: what is built, where it is specified and its main files, and what is still open.
- `docs/content-checklist.md`: when a new unit, trait, item, Gift, monster or summon is done, with the files and commands for each, and the complexity budget content has to fit; `packages/client/test/content.test.ts` checks what is cheap to check, and `packages/client/test/pending.ts` lists, with why, content still waiting for a piece.
- `docs/ip-swap.md`: everywhere the game carries The Lord of the Rings, in names, art and text, and how to replace each kind; `LICENSE` (MIT, for the code only), `NOTICE.md` (what it doesn't cover) and `CREDITS.md` (third-party assets and their licences) are at the root.
- `docs/glossary.md`: the terms the design doc and the specs use, each with one meaning, and how to say the words that need a qualifier (its section 11).
- `CHANGELOG.md`: what changes in the game for the people who play it, by version, and how to keep it.
- `PROTOCOL-CHANGELOG.md`: what changes in what the client and the server must agree on, by protocol version, which is separate from the game's, and what counts as a change.

## Status

`docs/status.md` says what is built and where, and what is still open. Update it in the same change that builds or changes a feature.

## Commands

- `pnpm install`
- `pnpm dev`: serve the client and the game server: the fight viewer at `/`, the play page at `/play.html`; Vite passes `/ws` on to the game server on port 8080, which takes chosen seeds (`play.html#bots&seed=7`, `docs/server-spec.md` section 9)
- `pnpm start`: build the client, then serve it and the game server on one port (`PORT`, default 8080)
- `pnpm check`: lint, typecheck, tests and build, the checks CI runs before it builds the Docker image and smoke-tests it
- `docker compose up -d --build`: build and run the game behind Caddy with HTTPS for `DOMAIN` (in `.env`); `docker build -t lotr-tactics .` builds the image alone (`README.md`, Deploying)
- `pnpm balance [games] [first seed] [--strict] [--json <file>]`: play 8-bot games, print balance statistics and what is outside the targets in `data/balance.ts`; `--strict` exits non-zero if anything is, `--json` writes the results to a file. `.github/workflows/balance.yml` runs it nightly and keeps the reports
- `pnpm docs:tables`: regenerate the tables in `docs/design.md`, `docs/sim-spec.md` and `docs/game-spec.md` that come from `packages/sim/src/data/`, and list what is written by hand in those docs that doesn't match the data
- `pnpm replay <report or log> [--view <file>]`: play a game again from an error report, or the last one in a server log, to where it went wrong, and rerun the input that threw (`docs/server-spec.md` section 13.4)
- `pnpm --filter @lotr-tactics/sim versus [games] [first seed] '[json changes]'`: play bots against bots with some of `data/bots.ts`'s numbers changed, swapping seats each game, and compare their average places
- `pnpm --filter @lotr-tactics/sim golden-trailers [base] [head]`: check that each commit from `base` (default `origin/main`) to `head` (default `HEAD`) that changes a golden hash has a Golden trailer naming it, as CI does for a pull request
- `pnpm models [ids]`: rebuild the models' and arenas' `.glb` files from their scripts with Blender 4.5 LTS, which CI doesn't have
- `pnpm portraits [ids]`: render the shop cards' unit portraits from the 1★ models into `packages/client/public/portraits/`, with the Playwright installed on the machine
- `pnpm key-art`: render the menu's key art from the models into `packages/client/public/key-art/menu.webp`, with the Playwright installed on the machine
- `pnpm items [--gallery]`: write the item chips' art from the picked designs into `packages/client/public/items/`; `--gallery` also writes `packages/client/art/items/gallery.html` with every design
- `pnpm music`: render the music from its scores into `packages/client/public/music/` (`calm.mp3`, `fight-start.mp3`, `battle-clash.mp3`, `battle-gallop.mp3`), with FluidSynth, the FluidR3 GM soundfont and ffmpeg installed on the machine
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: one at a time
- `pnpm --filter @lotr-tactics/sim test:engines`: check the golden hashes (`packages/sim/test/golden.test.ts`) in Firefox, WebKit and Chromium, as CI's `golden-engines` workflow (`.github/workflows/golden-engines.yml`) does for a change to the sim or the toolchain, after installing the browsers with `pnpm --filter @lotr-tactics/sim exec playwright install --with-deps --only-shell firefox webkit chromium`; it never updates them
- `pnpm size [--update]`: the size ratchet alone, which `pnpm lint` also runs; `--update` lowers budgets in `scripts/size-budget.json` to files that shrank and drops the ones now within the cap

## Conventions

- `sim` is pure and deterministic: no `Math.random`, no time APIs, no DOM or Node APIs, and no trig or `Math.pow` in game logic. Use the seeded generator. See `docs/sim-spec.md` section 4. ESLint and the TypeScript settings enforce this in `packages/sim/src`; tests are exempt.
- Everything in `packages/server/src` apart from `server.ts` and `main.ts` also runs in the browser, so it takes time and randomness from a `Host` and uses no Node APIs (`docs/server-spec.md` section 4). ESLint enforces this.
- Text on screen earns its place: tooltips, captions and other helper text give only what isn't already shown or easy to read off the screen, such as a breakdown, a cost, a rule or why something can't be done. No line that restates a number its tile or a panel shows, says how to use the page, or states the obvious; an element with nothing to add gets no tooltip (`docs/game-spec.md` section 12, Tooltips).
- Never colour alone: no team, state or status on screen is shown by colour alone; each has a shape, icon, pattern or text cue too, checked in greyscale and with a red-green colour-blindness simulation (`docs/viewer-spec.md` section 2, Never colour alone).
- `client` only displays what the sim decides; it never changes a fight. Keep logic without Three.js or the DOM in its own modules, such as `playback.ts`, so it can be tested. ESLint enforces it in `packages/client/src`: only the modules on the allow-lists in `eslint.config.js` may import Three.js or use the DOM and the browser's globals (a type from them in a signature is fine), and a module goes on a list only because drawing or the page is its job, with the reason beside it (`docs/viewer-spec.md` section 2).
- Functions that make a geometric choice take the acting team and work in its own perspective (`docs/sim-spec.md` section 5).
- Game numbers live in data files (`packages/sim/src/data/`), not hard-coded in logic. All numbers are placeholders until balancing.
- Content's display names live in `packages/sim/src/data/names.ts`, the game's name and notice in `packages/client/src/brand.json`, and the URLs of the models, portraits, item art, arenas and music in `packages/client/public/` come from `packages/client/src/assets.ts` (`docs/ip-swap.md`). A new font, library, sound, image or other file from outside the project adds its line to `CREDITS.md`.
- Big files only shrink. The size ratchet (`scripts/size-ratchet.mjs`, run by `pnpm lint`) fails a source file in `packages/*/src` or `packages/*/scripts` of more than 500 lines unless `scripts/size-budget.json` lists it, a listed file that grows past its budget, and one that shrinks without its budget lowered in the same change (`pnpm size --update`, which never raises one). New trait, item, Gift and ring effects go in modules of their own in `packages/sim/src/combat/`, called from `combat.ts` at the hook point for their moment (`docs/sim-spec.md` section 3, Where new code goes). In the client, a new part of the scene goes in a module of its own rather than `scene.ts`, and new styles in a stylesheet of their own under `src/styles/` rather than `style.css` (`docs/viewer-spec.md` section 2, Where new code goes).
- Python files carry no comments or docstrings, `noqa` and other tool directives included: say what the code does with names and helpers. `pnpm lint` lints them with Ruff (`ruff.toml`; install the version it pins, `pipx install ruff==0.16.9`, as CI does) and fails any comment or docstring with `scripts/check-python-comments.py`.
- TypeScript, JavaScript and CSS files carry no comments but three kinds: directives a tool reads, such as `/* global */` and `/// <reference>`; the reasons beside the modules on `eslint.config.js`'s allow-lists; and, in `packages/sim/src` and the browser-safe parts of `packages/server/src`, a note on what keeps a choice deterministic or secure that the code can't show, such as a tie-break, an order of events, how many numbers a generator call takes or an origin check. Tests carry none. Say what code does with names and helpers, and write why in the docs: the spec section, or a README for a script. A test names the section it comes from in its `describe` or test name, and shows its working in the expression that gives the expected value.
- In data, percentages and multipliers are whole-number percents (25 for 25%, 70 for 0.7 D) and durations are in seconds (`docs/sim-spec.md` section 4).
- New or changed content (a unit, trait, item, Gift, monster or summon) is done when it meets `docs/content-checklist.md` and keeps to its complexity budget. A piece still missing, such as a portrait or a model, is listed in `packages/client/test/pending.ts` with why, and the pull request says so.
- When a rule or number changes, update `docs/design.md` (and `docs/sim-spec.md` if it affects the sim) in the same change.
- The docs' tables between `<!-- data:… -->` markers are generated from `packages/sim/src/data/`: change the data and run `pnpm docs:tables`, rather than editing them. The sim's tests (`packages/sim/test/doc-tables.test.ts`) fail when such a table, or a number written by hand that they check, differs from the data (`docs/design.md`'s header).
- In the docs, use terms as `docs/glossary.md` defines them. A new term, or a new meaning for one, goes into the glossary in the same change.
- A change someone would notice in the game, numbers included, adds its line under the unreleased version in `CHANGELOG.md` in the same commit. A change a client and a server built from either side of it would disagree on, which covers content ids, fights and the game's rules as well as the messages, adds its line under the unreleased protocol version in `PROTOCOL-CHANGELOG.md` in the same commit, and if there is none yet, raises `PROTOCOL_VERSION` and opens it. Each file says how.
- A commit that changes a golden hash (`packages/sim/test/golden.test.ts` and any other snapshot in the sim's or the server's tests) says which and why in a `Golden:` trailer, with the other trailers at the end of its message, naming each changed key: `Golden: gifts, itemsAgainstTraits, mirrors: Saruman's cast events name Fire of Orthanc again`. Update them with `vitest -u` only for a change that means to alter them. CI checks each commit of a pull request (`docs/sim-spec.md` section 15, Determinism).
- Pull requests are merged by rebase only. Each commit lands on `main` as it is, so give each one a clear message and keep it passing `pnpm check`. To bring a branch up to date, rebase it on `main`; don't merge `main` into it. If you merge a pull request, use the rebase method.
- Rebase a branch on the latest `main` just before opening its pull request. GitHub runs no workflows for a pull request opened with a merge conflict, and the automated review (`.github/workflows/claude-code-review.yml`) runs only when a pull request is opened, reopened or marked ready for review, not on later pushes, so one opened with a conflict misses it. If a pull request has no review from it, comment `@claude review` on the pull request to start one, from an account with write access to the repository: the workflow ignores comments from bots, and comments posted by GitHub Actions start no workflow.

## When reviewing

The automated review (`.github/workflows/claude-code-review.yml`) follows this section, and so should anyone reviewing a pull request. Check, most important first:

1. **Determinism.** In `packages/sim/src` and the browser-safe parts of `packages/server/src`, the same input must give the same result:
   - no `Math.random`, time APIs, trig or `Math.pow` in game logic;
   - no outcome that depends on the iteration order of unordered data, or on a sort without a full tie-break;
   - no random draw added to, removed from or moved within a generator stream unless the change means to, since it shifts every later draw;
   - geometric choices made in the acting team's perspective.
   A sim change that alters fights it shouldn't is a bug; say which fights. A commit that changes golden hashes says which and why in its `Golden:` trailer, which CI checks is there and names each changed key; check that the reason holds up and that the fights or games it alters are the ones the change means to.
2. **Rules match the docs.** Behaviour matches `docs/design.md` and the spec it implements. A changed rule or number is updated in `docs/design.md` (and the spec) in the same change. The tests check the docs' generated tables and some numbers in their prose against the data (`pnpm docs:tables`), so look for the numbers they don't. Numbers live in `packages/sim/src/data/`, with whole-number percents and durations in seconds. New or changed doc text uses terms as `docs/glossary.md` defines them, and a new term is added to it.
3. **Bugs.**
   - wrong results and crashes;
   - broken invariants, such as unit copies and item and ring counts being conserved;
   - player actions or fight input that aren't validated;
   - `client` code that changes a fight instead of showing it;
   - helper text or tooltips that repeat what is already on screen;
   - Node APIs in `packages/server/src` outside `server.ts` and `main.ts`.
4. **Tests.** A new rule or behaviour has a test that would fail if it broke.
5. **Changelogs.** A change someone would notice in the game has its line in `CHANGELOG.md`; one that changes the protocol, as `PROTOCOL-CHANGELOG.md` defines it, has its line under the unreleased protocol version there, and `PROTOCOL_VERSION` has been raised once since the last game release.

Not worth a comment: style and naming, anything lint, the typecheck or the tests already catch, numbers (they are placeholders until balancing), and problems the pull request doesn't touch.

## Agents

Subagents in `.claude/agents/`, each with its own area. They start without this conversation's context and work from the docs, so the docs are how they stay in step.

- `game-designer`: new rules and content, written into `docs/design.md` and the specs.
- `design-keeper`: keeps the docs consistent with each other and with the code; edits docs only.
- `spec-test-writer`: tests from a spec, without reading the implementation.
- `sim-implementer`: the combat and the game layer in `packages/sim`.
- `bot-strategist`: how bots play (`bots/`, `data/bots.ts`).
- `balance-analyst`: balance runs, and the numbers in `data/` with the docs to match.
- `client-engineer`: `packages/client`.
- `low-poly-artist`: the 3D look in `packages/client`: models for units, monsters and summons built in Blender 4.5 LTS from Python scripts in `packages/client/art/`, plus the board, lighting and effects, checked with renders and screenshots.
- `server-engineer`: `packages/server`.
- `determinism-auditor`: reviews sim and browser-safe server changes for anything that breaks determinism; read-only.
- `playtester`: plays the game in a browser and reports bugs; changes no code.

A new feature usually goes: game-designer, then design-keeper to check the docs, then spec-test-writer and the engineers for each package, with low-poly-artist for anything new on screen, then determinism-auditor and playtester, then balance-analyst. New content follows the same pipeline, and is done when its kind's list in `docs/content-checklist.md` holds: the game-designer keeps it within the complexity budget, each agent does its part of the list, and anything left for later is listed in `packages/client/test/pending.ts`.
