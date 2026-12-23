# Credits

Everything that ships with the game, or is built into what ships, and isn't the project's own work, with where it comes from and its licence; then the files the project made itself, and the tools it made them with. The project's own code is under the MIT licence in [`LICENSE`](LICENSE); what that licence doesn't cover, The Lord of the Rings among it, is in [`NOTICE.md`](NOTICE.md).

A new font, library, sound, image or other file from outside the project adds its line here in the same change.

## Fonts

Bundled into the client by Vite from their npm packages (`packages/client/src/style.css`), and shipped as `.woff2` files in the built client.

| Font | Package | Copyright | Licence |
|---|---|---|---|
| Cinzel, weights 600, 700 and 900, Latin | [`@fontsource/cinzel`](https://fontsource.org/fonts/cinzel) 5.3.0 | Copyright 2020 The Cinzel Project Authors ([github.com/NDISCOVER/Cinzel](https://github.com/NDISCOVER/Cinzel)) | [SIL Open Font License 1.1](https://openfontlicense.org), in the package's `LICENSE` |
| Inter, variable weight | [`@fontsource-variable/inter`](https://fontsource.org/fonts/inter) 5.3.0 | Copyright 2016 The Inter Project Authors ([github.com/rsms/inter](https://github.com/rsms/inter)) | SIL Open Font License 1.1, in the package's `LICENSE` |
| Cormorant Garamond, weights 500 and 600, upright and italic, Latin | [`@fontsource/cormorant-garamond`](https://fontsource.org/fonts/cormorant-garamond) 5.3.1 | Copyright 2015 The Cormorant Project Authors ([github.com/CatharsisFonts/Cormorant](https://github.com/CatharsisFonts/Cormorant)) | SIL Open Font License 1.1, in the package's `LICENSE` |

## Libraries

### In the client

Bundled into the built client.

| Library | Version | Copyright | Licence |
|---|---|---|---|
| [three.js](https://threejs.org), with its addons `GLTFLoader`, `OrbitControls`, `CSS2DRenderer`, `Pass`, `BufferGeometryUtils` and `SkeletonUtils` | 0.186.1 | Copyright 2010–2026 three.js authors | MIT |

Vite and Rolldown (both MIT) add a little runtime code of their own to the bundle, such as the module preload helper. The build writes the bundled libraries' licence texts to `dist/licenses.md`, which ships with it, since minifying drops their licence comments.

### In the server

Installed in the server's image (`Dockerfile`) as its production dependencies.

| Library | Version | Copyright | Licence |
|---|---|---|---|
| [ws](https://github.com/websockets/ws) | 8.22.0 | Einar Otto Stangvik and contributors | MIT |
| [node-postgres](https://node-postgres.com) (`pg`), with its packages `pg-pool`, `pg-protocol`, `pg-types` and the like | 8.23.1 | Brian Carlson and contributors | MIT, and ISC for some of what it uses |
| [tsx](https://tsx.hirok.io), which runs the server's TypeScript | 4.23.15 | Hiroki Osame | MIT |
| [esbuild](https://esbuild.github.io), which tsx uses, with its binary for the platform (`@esbuild/linux-x64` and the like) | 0.28.2 | Evan Wallace | MIT |

The image is built on the official `node:26-slim` image: Node.js (MIT, with the licences of what it bundles in its `LICENSE`) on Debian, whose packages keep their own licences. `compose.yaml` runs Caddy from the official `caddy:2` image (Apache 2.0) in front of it, and Postgres from the official `postgres:17` image (PostgreSQL Licence) beside it; neither is part of this repository.

## Music

The six pieces in `packages/client/public/music/` (`calm.mp3`, `fight-start.mp3`, `victory.mp3`, `defeat.mp3`, `battle-clash.mp3`, `battle-gallop.mp3`) were composed for the game as scores in `packages/client/art/music/`, which are the project's own. `pnpm music` renders them with [FluidSynth](https://www.fluidsynth.org) (LGPL 2.1 or later) and encodes them with [FFmpeg](https://ffmpeg.org) (LGPL 2.1 or later); those are tools, and their licences don't reach what they render. The instruments' sounds are samples from this soundfont, so the rendered tracks contain parts of it:

| Soundfont | Source | Copyright | Licence |
|---|---|---|---|
| FluidR3 GM (`FluidR3_GM.sf2`) | Debian and Ubuntu's `fluid-soundfont-gm` package, read from `/usr/share/sounds/sf2/` (`art/music/score.py`) | Copyright 2000–2002, 2008 Frank Wen; 2008 Toby Smithe | MIT, as Debian's [copyright file](https://metadata.ftp-master.debian.org/changelogs/main/f/fluid-soundfont/unstable_copyright) for the package records it; its notice is below |

> Copyright (c) 2000-2002, 2008 Frank Wen; 2008 Toby Smithe
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Sounds

There are no sound files. The interface's sounds and every unit's ability sound are synthesized in the browser with Web Audio, from tones written as code: sine, triangle, square and sawtooth waves and band-passed noise, each with a pitch glide, an attack, a decay and an optional low-pass (`packages/client/src/sound.ts`, `ability-sounds.ts`). The ability sounds' takes were written as code in the ability-sound study (`packages/client/art/sound-study/takes.ts`) and chosen by ear there (its `README.md`); no recordings, samples or generation service went into them. They are the project's own.

## Methods

Ratings use OpenSkill's method, written out in `packages/server/src/node/skill.ts` without its code: the Plackett-Luce model of Ruby C. Weng and Chih-Jen Lin, [*A Bayesian Approximation Method for Online Ranking*](https://www.csie.ntu.edu.tw/~cjlin/papers/online_ranking/online_journal.pdf) (2011), with the default numbers of [`openskill.js`](https://github.com/philihp/openskill.js) (MIT), whose documented examples are in the tests.

## The project's own files

Made for the game by its own scripts or by hand, and covered by `LICENSE` as far as the project's rights go. Many of them depict The Lord of the Rings, which `LICENSE` doesn't cover (`NOTICE.md`).

| Files | How they were made |
|---|---|
| `packages/client/public/models/` (units, monsters and summons, `.glb`) | Built from primitives by the Blender Python scripts in `packages/client/art/units/` and the kit beside them, with [Blender](https://www.blender.org) 4.5 LTS (`pnpm models`). No textures, scans or imported meshes. Blender's licence (GPL) doesn't reach what it exports. |
| `packages/client/public/arenas/` (`.glb`) | The same way, from `packages/client/art/arenas/`, all but `mordor.glb`: that and the pictures in `packages/client/public/arena-skins/` are made from the game's painting `packages/client/public/key-art/mordor.webp` by `packages/client/art/mordor/`. The parts beyond the painting's edges and behind its rocks were painted on the project's own machine by two openly licensed models, [FLUX.2 klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) and [LaMa](https://github.com/advimman/lama), its depth was guessed by a third, [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf), and its rocks were traced with a fourth, [Segment Anything 2.1](https://huggingface.co/facebook/sam2.1-hiera-large) (all Apache 2.0). None of the models is shipped. |
| `packages/client/public/portraits/` (`.webp`) | Rendered from the 1★ models in headless Chromium through Playwright (Apache 2.0) by `packages/client/art/portraits/` (`pnpm portraits`). |
| `packages/client/public/items/` (`.svg`) | Written as SVG by `packages/client/art/items/` from the designs picked there (`pnpm items`). |
| `packages/client/public/icons/` | `icon.svg` was drawn for the game as SVG; `icon-192.png` is a rasterized version of it, made with a tool that isn't recorded. |
| The interface's icons | Inline SVG drawn for the game in `packages/client/src/icons.ts`. |
| `packages/client/public/music/` | Scores of the project's own, rendered with the soundfont above (Music). |
| Renders, screenshots and study pages under `packages/client/art/` and `docs/screenshots/` | The project's own renders and screenshots of its models, arenas and pages; they aren't shipped. `docs/screenshots/mobile-vs-tft/wire-tft.svg` is a schematic wireframe of another game's layout, drawn for the comparison in `docs/reports/`, with none of that game's art. |

## Tools

Used to build, test or make files, and not shipped: [TypeScript](https://www.typescriptlang.org) (Apache 2.0), [Vite](https://vite.dev) and Rolldown (MIT), [Vitest](https://vitest.dev) (MIT), [PGlite](https://pglite.dev) (Apache 2.0 and the PostgreSQL Licence), [ESLint](https://eslint.org) and typescript-eslint (MIT), [pnpm](https://pnpm.io) (MIT), Blender, [xatlas](https://github.com/jpcy/xatlas) and its [Python bindings](https://github.com/mworchel/xatlas-python) (both MIT, for the Aragorn study's textured models in `packages/client/art/aragorn-study/`), FluidSynth, FFmpeg, and Playwright with Chromium, each under its own licence.
