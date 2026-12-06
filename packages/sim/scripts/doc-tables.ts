// Writes the docs' tables that are generated from packages/sim/src/data: each region between
// `<!-- data:id -->` and `<!-- /data:id -->` in docs/design.md, docs/sim-spec.md and docs/game-spec.md.
//
//   pnpm docs:tables
//
// It then lists what it can't fix, such as hand-written ability text whose numbers differ from the
// data, and exits with an error if there is any. packages/sim/test/doc-tables.test.ts checks the same.

import { readFileSync, writeFileSync } from 'node:fs';
import { DOCS, updateDoc } from './doc-tables/index.js';

const root = new URL('../../../', import.meta.url);
let problems = 0;
for (const doc of DOCS) {
  const file = new URL(doc.path, root);
  const result = updateDoc(doc, readFileSync(file, 'utf8'));
  if (result.changed.length > 0) {
    writeFileSync(file, result.text);
    console.log(`${doc.path}: regenerated ${result.changed.join(', ')}`);
  }
  for (const problem of result.problems) console.error(problem);
  problems += result.problems.length;
}
if (problems > 0) process.exit(1);
console.log("The docs' tables match the data.");
