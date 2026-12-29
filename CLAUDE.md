# LOTR Tactics

Browser-based, 8-player auto battler in the style of Teamfight Tactics, with Lord of the Rings characters. Three.js rendering, low-poly 3D, TypeScript monorepo.

## Docs

- `docs/design.md`: game design, the source of truth for rules and content.
- `docs/sim-spec.md`, `docs/game-spec.md`, `docs/viewer-spec.md` and `docs/server-spec.md`: the specs for the combat simulation, the game around the fights and the play page, the fight viewer and how the game looks, and online play.
- `docs/phone-spec.md`: the play page on phones: its layout, touch, and coming back to a game, the only part built yet.
- `docs/data-spec.md`: what a server stores about the games played on it, and the owner's statistics.
- `docs/accounts-spec.md`: signing in, account names, whose a game is, and match history.
- `docs/ratings-spec.md`: ratings and the leaderboard.
- `docs/status.md`: what is built, where it is specified and its main files, and what is still open. Update it in the same change that builds or changes a feature.
- `docs/content-checklist.md`: when a new unit, trait, item, Gift, monster or summon is done, and the complexity budget it has to fit.
- `docs/glossary.md`: the terms the docs use, each with one meaning.
- `docs/ip-swap.md`: everywhere the game carries The Lord of the Rings, and how to replace it.
- `CHANGELOG.md` and `PROTOCOL-CHANGELOG.md`: what changes for players, and what the client and the server must agree on, each with how to keep it; `CHANGELOG.md` also has the steps to release a version, its news post among them.

## Commands

- `pnpm install`
- `pnpm dev`: the fight viewer at `/` and the play page at `/play.html`, with the game server on port 8080, which takes chosen seeds (`play.html#bots&seed=7`, `docs/server-spec.md` section 9)
- `pnpm start`: build the client, then serve it and the game server on one port (`PORT`, default 8080)
- `pnpm check`: lint, typecheck, tests and build, as CI runs them; or `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` one at a time
- `pnpm docs:tables`: regenerate the docs' tables from `packages/sim/src/data/`, and list hand-written numbers that don't match the data
- `pnpm balance [games] [first seed] [--strict] [--json <file>]`: play 8-bot games and print what is outside the targets in `data/balance.ts`
- `pnpm replay <report or log> [--view <file>]`: play a game again from an error report to where it went wrong (`docs/server-spec.md` section 13.4)
- `pnpm bot-numbers [games]`: make the bots' numbers that the owner's statistics show beside the people's (`docs/data-spec.md` section 5.1)

`README.md` (Commands) lists the rest: building the models, portraits, key art, item art and music, Docker, bot-versus-bot runs, the golden hashes in other browsers and the size ratchet.

## Conventions

- **Determinism.** `sim` is pure and deterministic: no `Math.random`, no time APIs, no DOM or Node APIs, and no trig or `Math.pow` in game logic; randomness comes from the seeded generator (`docs/sim-spec.md` section 4). Everything in `packages/server/src` but `server.ts`, `main.ts` and `node/` also runs in the browser, so it takes time and randomness from a `Host` (`docs/server-spec.md` section 4). ESLint enforces both; tests are exempt.
- Functions that make a geometric choice take the acting team and work in its own perspective (`docs/sim-spec.md` section 5).
- `client` only displays what the sim decides; it never changes a fight. Logic without Three.js or the DOM goes in a module of its own, so it can be tested; ESLint's allow-lists in `eslint.config.js` say which modules may draw or use the page, and `docs/viewer-spec.md` section 2 says why.
- **Text on screen earns its place:** helper text and tooltips give only what isn't already shown or easy to read off the screen, such as a breakdown, a cost, a rule or why something can't be done. No line that restates a number on screen, says how to use the page or states the obvious; an element with nothing to add gets no tooltip (`docs/game-spec.md` section 12, Tooltips). The one exception is the mentor's lessons in a first game, which may say how to play (`docs/game-spec.md` section 12.19).
- **Never colour alone:** each team, state or status on screen has a shape, icon, pattern or text cue too, checked in greyscale and with a red-green colour-blindness simulation (`docs/viewer-spec.md` section 2).
- **Data:** game numbers live in `packages/sim/src/data/`, not in logic, as whole-number percents (25 for 25%, 70 for 0.7 D) and durations in seconds. All are placeholders until balancing. Display names live in `data/names.ts`, the game's name in `packages/client/src/brand.json`, and asset URLs come from `packages/client/src/assets.ts` (`docs/ip-swap.md`). A font, library, sound, image or other file from outside the project adds its line to `CREDITS.md`.
- **Where new code goes:** big files only shrink; `pnpm lint`'s size ratchet fails one that grows and says what to do. New trait, item, Gift and ring effects go in modules of their own in `packages/sim/src/combat/`, called from `combat.ts` at the hook point for their moment (`docs/sim-spec.md` section 3). In the client, a new part of the scene goes in a module of its own rather than `scene.ts`, and new styles in a stylesheet under `src/styles/` (`docs/viewer-spec.md` section 2).
- **Docs stay lean:** a doc says what the code, a check or another doc doesn't: rules, reasons and what is still open. Delete a plan once it is built, and text that restates the code. The size ratchet holds each doc of more than 3,000 words to its word budget in `scripts/doc-budget.json`: cut as many words as you add, or, where a rule or a generated table needs them, raise the budget by hand in the same change and say why in the commit message.
- **No comments:** no file of code or configuration carries any, tests and directives included: no docstrings, `eslint-disable`, `/* global */`, `/// <reference>` or comments in a tsconfig, workflow or Dockerfile. Say what code does with names and helpers, put what a tool needs in its config, and write why in the docs: the spec section, a script's README, or `README.md` for the workflows and deployment. What keeps a choice deterministic or secure, such as a tie-break, an order of events, how many numbers a generator call takes or an origin check, goes in the spec. `pnpm lint` fails any comment: ESLint for JavaScript and TypeScript, and `scripts/check-comments.py` for Python, CSS, HTML, JSON, shell, YAML and the Docker, Caddy and ignore files (install the Ruff that `pnpm lint` pins for Python: `pipx install ruff==0.16.9`).
- **Tests** name the spec section they come from in their `describe` or test name, and show their working in the expression that gives the expected value.
- **Content** (a unit, trait, item, Gift, monster or summon) is done when it meets `docs/content-checklist.md` and its complexity budget. A missing piece, such as a portrait, is listed in `packages/client/test/pending.ts` with why, and the pull request says so.
- **Docs move with the code:** a changed rule or number updates `docs/design.md`, and `docs/sim-spec.md` if it affects the sim, in the same change. Tables between `<!-- data:… -->` markers are generated: change the data and run `pnpm docs:tables`. New doc text uses terms as `docs/glossary.md` defines them, and a new term goes into it.
- **Changelogs:** a change someone would notice in the game, numbers included, adds its line under the unreleased version in `CHANGELOG.md` in the same commit. A change a client and a server built from either side of it would disagree on (content ids, fights, rules or messages) adds its line under the unreleased protocol version in `PROTOCOL-CHANGELOG.md`, raising `PROTOCOL_VERSION` and opening one if there is none yet. Each file says how.
- **Golden hashes:** a commit that changes one (`packages/sim/test/golden.test.ts` and the other snapshots in the sim's and server's tests) names each changed key and why in a `Golden:` trailer, with the other trailers at the end: `Golden: gifts, mirrors: Saruman's cast events name Fire of Orthanc again`. Update them with `vitest -u` only for a change that means to alter them. CI checks each commit (`docs/sim-spec.md` section 15).
- **Pull requests** are merged by rebase only, so each commit lands on `main` as it is: give each a clear message and keep it passing `pnpm check`. Bring a branch up to date by rebasing it on `main`, and rebase on the latest `main` just before opening the pull request: one opened with a conflict runs no workflows and misses the automated review, which runs only when a pull request is opened, reopened or marked ready. Without that review, comment `@claude review` from an account with write access; comments from bots and GitHub Actions start none.

## When reviewing

The automated review (`.github/workflows/claude-code-review.yml`) follows this section, and so should anyone reviewing a pull request. Check, most important first:

1. **Determinism.** In `packages/sim/src` and the browser-safe parts of `packages/server/src`, the same input must give the same result:
   - no `Math.random`, time APIs, trig or `Math.pow` in game logic;
   - no outcome that depends on the iteration order of unordered data, or on a sort without a full tie-break;
   - no random draw added to, removed from or moved within a generator stream unless the change means to, since it shifts every later draw;
   - geometric choices made in the acting team's perspective.
   A sim change that alters fights it shouldn't is a bug; say which fights. A commit that changes golden hashes says which and why in its `Golden:` trailer, which CI checks is there and names each changed key; check that the reason holds up and that the fights or games it alters are the ones the change means to.
2. **Rules match the docs.** Behaviour matches `docs/design.md` and the spec it implements. A changed rule or number is updated in `docs/design.md` (and the spec) in the same change. The tests check the docs' generated tables and some numbers in their prose against the data, so look for the numbers they don't. New or changed doc text uses terms as `docs/glossary.md` defines them, and a new term is added to it.
3. **Bugs.**
   - wrong results and crashes;
   - broken invariants, such as unit copies and item and ring counts being conserved;
   - player actions or fight input that aren't validated;
   - `client` code that changes a fight instead of showing it;
   - helper text or tooltips that repeat what is already on screen;
   - Node APIs in `packages/server/src` outside `server.ts`, `main.ts` and `node/`.
4. **Tests.** A new rule or behaviour has a test that would fail if it broke.
5. **Changelogs.** A change someone would notice in the game has its line in `CHANGELOG.md`; one that changes the protocol, as `PROTOCOL-CHANGELOG.md` defines it, has its line under the unreleased protocol version there, and `PROTOCOL_VERSION` has been raised once since the last game release.

Not worth a comment: style and naming, anything lint, the typecheck or the tests already catch, numbers (they are placeholders until balancing), and problems the pull request doesn't touch.

## Agents

Subagents in `.claude/agents/`, each file giving its area. They start without this conversation's context and work from the docs, so the docs are how they stay in step.

A new feature usually goes: game-designer, then design-keeper to check the docs, then spec-test-writer and the engineers for each package (sim-implementer, bot-strategist, client-engineer, server-engineer), with low-poly-artist for anything new on screen, then determinism-auditor and playtester, then balance-analyst. New content follows the same pipeline and is done when its kind's list in `docs/content-checklist.md` holds: the game-designer keeps it within the complexity budget, each agent does its part, and anything left for later goes in `packages/client/test/pending.ts`.
