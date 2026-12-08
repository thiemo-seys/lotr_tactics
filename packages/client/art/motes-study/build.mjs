/* global console, process */
// Builds the motes study (README.md) into a folder that stands alone, to share: the page, its
// script, the Mordor arena and the models of the units it shows, and nothing else.
//
//   node art/motes-study/build.mjs <out dir>      (from packages/client)

import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const client = resolve(here, "../..");
const out = resolve(process.argv[2] ?? join(here, "dist"));
/** The units study.ts places, by id: each one's 1★ and 2★ models. */
const UNITS = [
  "gandalf",
  "legolas",
  "aragorn",
  "gimli",
  "ugluk",
  "gorbag",
  "shagrat",
  "lurtz",
];
const models = UNITS.flatMap((id) => [id, `${id}-2`]).filter((name) =>
  existsSync(join(client, "public/models", `${name}.glb`)),
);

rmSync(out, { recursive: true, force: true });
await build({
  configFile: false,
  root: here,
  base: "./",
  publicDir: false,
  logLevel: "warn",
  plugins: [
    {
      // Only the models shipped beside the page, so nothing asks for one that isn't there.
      name: "study-models",
      resolveId: (id) =>
        id === "virtual:models" ? "\0virtual:models" : undefined,
      load: (id) =>
        id === "\0virtual:models"
          ? `export default ${JSON.stringify(models.sort())};`
          : undefined,
    },
  ],
  build: {
    outDir: out,
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
  },
});
mkdirSync(join(out, "arenas"), { recursive: true });
mkdirSync(join(out, "models"), { recursive: true });
copyFileSync(
  join(client, "public/arenas/mordor.glb"),
  join(out, "arenas/mordor.glb"),
);
for (const name of models)
  copyFileSync(
    join(client, "public/models", `${name}.glb`),
    join(out, "models", `${name}.glb`),
  );
console.log(`Built the motes study into ${out}, with ${models.length} models.`);
