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
