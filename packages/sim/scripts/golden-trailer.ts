// Golden trailers (docs/sim-spec.md section 15, Determinism): a commit that changes a golden hash
// says which ones and why in a `Golden:` trailer at the end of its message, so an update made with
// `vitest -u` is never blind. This module finds the changes and checks the message, without git or
// Node, so its tests run with the sim's; check-golden-trailers.ts runs it over a range of commits.
//
// A golden hash is an entry in a snapshot in the sim's or the server's tests: an inline snapshot
// (`toMatchInlineSnapshot`) in a test file, or an entry of a `.snap` file. Only the snapshots'
// contents count, so comments, test code and reformatting change nothing, and neither does moving a
// snapshot to another test or file with its contents as they were.

/** The trailer's token, matched as git matches tokens, in any letter case. */
export const TRAILER = 'Golden';

/** Whether a file can hold golden hashes: a test file or a snapshot file of the sim or the server. */
export function isGoldenFile(path: string): boolean {
  return /^packages\/(?:sim|server)\/test\/.+\.(?:test\.ts|snap)$/.test(path);
}

/** One snapshot: its name, the file and the test it is in, and its entries by path, such as `mirrors` or `[0]`. */
export interface Snapshot {
  readonly name: string;
  readonly entries: ReadonlyMap<string, string>;
}

/** A golden hash that changed: its snapshot, its entry, and its value before and after (undefined where it didn't exist). */
export interface GoldenChange {
  readonly snapshot: string;
  readonly entry: string;
  readonly before: string | undefined;
  readonly after: string | undefined;
}

const TEMPLATE = '`((?:\\\\[\\s\\S]|[^`\\\\])*)`';
const INLINE = new RegExp(`\\b(?:toMatchInlineSnapshot|toThrowErrorMatchingInlineSnapshot)\\(\\s*(?:[^\`)]*?,\\s*)?${TEMPLATE}\\s*\\)`, 'g');
const SNAP_FILE = new RegExp(`^exports\\[${TEMPLATE}\\] = ${TEMPLATE};`, 'gm');
const TEST_TITLE = /\b(?:it|test)(?:\.\w+)*\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;

/** A template literal's text as written in source, unescaped. */
function unescapeTemplate(text: string): string {
  return text.replace(/\\([\\`$])/g, '$1');
}

/** A snapshot's entries: its JSON leaves by path, or the whole text as one entry if it isn't JSON. */
export function parseSnapshotBody(body: string): Map<string, string> {
  const entries = new Map<string, string>();
  const json = body
    .trim()
    .replace(/\b(?:Object|Array) (?=[{[])/g, '')
    .replace(/,(\s*[}\]])/g, '$1');
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    entries.set('', body.trim().replace(/\s+/g, ' '));
    return entries;
  }
  const flatten = (v: unknown, path: string): void => {
    if (Array.isArray(v)) v.forEach((item, i) => flatten(item, `${path}[${i}]`));
    else if (v !== null && typeof v === 'object') for (const [key, item] of Object.entries(v)) flatten(item, path === '' ? key : `${path}.${key}`);
    else entries.set(path, typeof v === 'string' ? v : JSON.stringify(v));
  };
  flatten(value, '');
  return entries;
}

/** The snapshots in a file's source, each named by the file (without `packages/`) and its test, or its key in a `.snap` file. */
export function extractSnapshots(path: string, source: string): Snapshot[] {
  const file = path.replace(/^packages\//, '');
  const snapshots: Snapshot[] = [];
  const seen = new Map<string, number>();
  const add = (title: string, body: string) => {
    const base = `${file} › ${title}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    snapshots.push({ name: count === 1 ? base : `${base} #${count}`, entries: parseSnapshotBody(body) });
  };
  if (path.endsWith('.snap')) {
    for (const m of source.matchAll(SNAP_FILE)) add(unescapeTemplate(m[1]!), unescapeTemplate(m[2]!));
    return snapshots;
  }
  const titles = [...source.matchAll(TEST_TITLE)].map((m) => ({ at: m.index, title: m[2]! }));
  for (const m of source.matchAll(INLINE)) {
    const title = titles.findLast((t) => t.at < m.index)?.title ?? '(outside a test)';
    add(title, unescapeTemplate(m[1]!));
  }
  return snapshots;
}

function sameEntries(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean {
  return a.size === b.size && [...a].every(([path, value]) => b.get(path) === value);
}

/**
 * The golden hashes that differ between two versions of the snapshots: changed values, and entries
 * or whole snapshots added or removed. A snapshot that only moved, to another test or file with the
 * same entries, hasn't changed.
 */
export function compareSnapshots(before: readonly Snapshot[], after: readonly Snapshot[]): GoldenChange[] {
  const afterByName = new Map(after.map((s) => [s.name, s]));
  const beforeNames = new Set(before.map((s) => s.name));
  const removed = before.filter((s) => !afterByName.has(s.name));
  const added = after.filter((s) => !beforeNames.has(s.name));
  // Moved snapshots: a removed one paired with an added one with the same entries.
  const moved = new Set<Snapshot>();
  for (const r of removed) {
    const a = added.find((s) => !moved.has(s) && sameEntries(r.entries, s.entries));
    if (a !== undefined) moved.add(r).add(a);
  }
  const changes: GoldenChange[] = [];
  const compare = (name: string, b: ReadonlyMap<string, string>, a: ReadonlyMap<string, string>) => {
    for (const entry of new Set([...b.keys(), ...a.keys()])) {
      if (b.get(entry) !== a.get(entry)) changes.push({ snapshot: name, entry, before: b.get(entry), after: a.get(entry) });
    }
  };
  const none = new Map<string, string>();
  for (const s of before) if (!moved.has(s)) compare(s.name, s.entries, afterByName.get(s.name)?.entries ?? none);
  for (const s of added) if (!moved.has(s)) compare(s.name, none, s.entries);
  return changes;
}

/**
 * The name a trailer must give for a change: the innermost key in an object on the entry's path,
 * such as `mirrors` for `mirrors` or `botGames` for `botGames[0]`, or undefined for an entry with no
 * key, such as an item of an array snapshot or a snapshot of one value.
 */
export function goldenKey(change: GoldenChange): string | undefined {
  return /(?:^|\.)([^.[\]]+)(?:\[\d+\])*$/.exec(change.entry)?.[1];
}

/** One line of a change for people: where it is, and its value before and after. */
export function describeChange(change: GoldenChange): string {
  const where = change.entry === '' ? change.snapshot : `${change.snapshot} › ${change.entry}`;
  return `${where}: ${change.before ?? '(none)'} → ${change.after ?? '(none)'}`;
}

/** A message's trailers, as git reads them: the lines of its last paragraph, after the subject's, if each is `Token: value` or continues the one before with leading whitespace. */
export function parseTrailers(message: string): { token: string; value: string }[] {
  const paragraphs = message
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[ \t]*\n/);
  if (paragraphs.length < 2) return [];
  const trailers: { token: string; value: string }[] = [];
  for (const line of paragraphs[paragraphs.length - 1]!.split('\n')) {
    const trailer = /^([A-Za-z0-9-]+)[ \t]*:[ \t]*(.*)$/.exec(line);
    const last = trailers[trailers.length - 1];
    if (trailer !== null) trailers.push({ token: trailer[1]!, value: trailer[2]!.trim() });
    else if (/^[ \t]/.test(line) && last !== undefined) last.value = `${last.value} ${line.trim()}`.trim();
    else return [];
  }
  return trailers;
}

/** The text of a message's Golden trailers, joined, or undefined if it has none. */
export function goldenTrailer(message: string): string | undefined {
  const values = parseTrailers(message)
    .filter((t) => t.token.toLowerCase() === TRAILER.toLowerCase())
    .map((t) => t.value);
  return values.length === 0 ? undefined : values.join(' ').trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The keys of the changes that the trailer doesn't name, as whole words in any letter case, in the order of the changes. */
export function unnamedKeys(trailer: string, changes: readonly GoldenChange[]): string[] {
  const keys = [...new Set(changes.map(goldenKey).filter((k) => k !== undefined))];
  return keys.filter((key) => !new RegExp(`(?<!\\w)${escapeRegExp(key)}(?!\\w)`, 'i').test(trailer));
}

/** What is wrong with a commit's message for the golden hashes it changes: nothing if it changes none, or has a Golden trailer that names each changed key. */
export function trailerProblems(message: string, changes: readonly GoldenChange[]): string[] {
  if (changes.length === 0) return [];
  const trailer = goldenTrailer(message);
  if (trailer === undefined) return [`it has no ${TRAILER} trailer in the last paragraph of its message`];
  if (trailer === '') return [`its ${TRAILER} trailer is empty`];
  const unnamed = unnamedKeys(trailer, changes);
  return unnamed.length === 0 ? [] : [`its ${TRAILER} trailer doesn't name ${unnamed.join(', ')}`];
}

/** A trailer to start from for a set of changes: the changed keys, then where the reason goes. */
export function suggestTrailer(changes: readonly GoldenChange[]): string {
  const keys = [...new Set(changes.map(goldenKey).filter((k) => k !== undefined))];
  const keyless = changes.some((c) => goldenKey(c) === undefined);
  const why = keyless ? '<why they change, and which of the hashes without a key change and why>' : '<why they change>';
  return `${TRAILER}: ${keys.length === 0 ? why : `${keys.join(', ')}: ${why}`}`;
}
