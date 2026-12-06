import { describe, expect, it } from 'vitest';
import {
  compareSnapshots,
  describeChange,
  extractSnapshots,
  goldenKey,
  goldenTrailer,
  isGoldenFile,
  parseTrailers,
  suggestTrailer,
  trailerProblems,
  type GoldenChange,
} from '../scripts/golden-trailer.js';

const PATH = 'packages/sim/test/golden.test.ts';

/** A golden test file like golden.test.ts, with its two snapshots' values and comment given. */
function goldenFile({ mirrors = 'bb5bdcbb', crests = '9e66594a', games = ['3afa21f9', 'ef40efab'], comment = 'One hash for each kind of fight.', seeds = '[1, 2, 3]' } = {}) {
  return `// ${comment}
import { describe, expect, it } from 'vitest';

const SEEDS = ${seeds};

describe('golden hashes', () => {
  it('of fights', () => {
    const hashes = { mirrors: hashFights(SEEDS), crests: hashFights(SEEDS) };
    expect(hashes).toMatchInlineSnapshot(\`
      {
${crests === '' ? '' : `        "crests": "${crests}",\n`}        "mirrors": "${mirrors}",
      }
    \`);
  });

  it('of bot games', { timeout: 60_000 }, () => {
    expect(games).toMatchInlineSnapshot(\`
      [
${games.map((g) => `        "${g}",`).join('\n')}
      ]
    \`);
  });
});
`;
}

/** The changes between two versions of one golden file. */
function changesIn(before: string | undefined, after: string | undefined, path = PATH): GoldenChange[] {
  return compareSnapshots(before === undefined ? [] : extractSnapshots(path, before), after === undefined ? [] : extractSnapshots(path, after));
}

const message = (...paragraphs: string[]) => ['Name Saruman’s ability Fire of Orthanc again', ...paragraphs].join('\n\n');
const SIGNED = 'Co-Authored-By: Someone <someone@example.com>\nClaude-Session: https://example.com/session';

describe('isGoldenFile', () => {
  it('takes the sim’s and the server’s test and snapshot files, and nothing else', () => {
    expect(isGoldenFile('packages/sim/test/golden.test.ts')).toBe(true);
    expect(isGoldenFile('packages/sim/test/gift-events.test.ts')).toBe(true);
    expect(isGoldenFile('packages/server/test/match.test.ts')).toBe(true);
    expect(isGoldenFile('packages/sim/test/__snapshots__/golden.test.ts.snap')).toBe(true);
    expect(isGoldenFile('packages/sim/test/helpers.ts')).toBe(false);
    expect(isGoldenFile('packages/sim/src/combat/combat.ts')).toBe(false);
    expect(isGoldenFile('packages/client/test/tips.test.ts')).toBe(false);
  });
});

describe('extractSnapshots', () => {
  it('names each inline snapshot by its file and test, and reads its entries', () => {
    const snapshots = extractSnapshots(PATH, goldenFile());
    expect(snapshots.map((s) => s.name)).toEqual(['sim/test/golden.test.ts › of fights', 'sim/test/golden.test.ts › of bot games']);
    expect([...snapshots[0]!.entries]).toEqual([
      ['crests', '9e66594a'],
      ['mirrors', 'bb5bdcbb'],
    ]);
    expect([...snapshots[1]!.entries]).toEqual([
      ['[0]', '3afa21f9'],
      ['[1]', 'ef40efab'],
    ]);
  });

  it('reads a snapshot of one value, numbers a second snapshot in a test, and keeps text that isn’t JSON whole', () => {
    const source = `it('take nothing from the generator', () => {
      expect(hashed).toMatchInlineSnapshot(\`"c6e33acb"\`);
      expect(other).toMatchInlineSnapshot(\`Map { 1 => 2 }\`);
    });`;
    const snapshots = extractSnapshots('packages/sim/test/gift-events.test.ts', source);
    expect(snapshots.map((s) => [s.name, [...s.entries]])).toEqual([
      ['sim/test/gift-events.test.ts › take nothing from the generator', [['', 'c6e33acb']]],
      ['sim/test/gift-events.test.ts › take nothing from the generator #2', [['', 'Map { 1 => 2 }']]],
    ]);
  });

  it('reads a .snap file’s snapshots by their keys', () => {
    const source = '// Vitest Snapshot v1\n\nexports[`golden hashes > of fights 1`] = `\n{\n  "mirrors": "bb5bdcbb",\n}\n`;\n';
    const snapshots = extractSnapshots('packages/sim/test/__snapshots__/golden.test.ts.snap', source);
    expect(snapshots.map((s) => [s.name, [...s.entries]])).toEqual([['sim/test/__snapshots__/golden.test.ts.snap › golden hashes > of fights 1', [['mirrors', 'bb5bdcbb']]]]);
  });
});

describe('compareSnapshots', () => {
  it('finds a changed hash, with its key and its value before and after', () => {
    const changes = changesIn(goldenFile(), goldenFile({ mirrors: '24fd08b8' }));
    expect(changes).toEqual([{ snapshot: 'sim/test/golden.test.ts › of fights', entry: 'mirrors', before: 'bb5bdcbb', after: '24fd08b8' }]);
    expect(changes.map(describeChange)).toEqual(['sim/test/golden.test.ts › of fights › mirrors: bb5bdcbb → 24fd08b8']);
  });

  it('finds a changed item of an array snapshot', () => {
    expect(changesIn(goldenFile(), goldenFile({ games: ['3afa21f9', '2263883d'] }))).toEqual([
      { snapshot: 'sim/test/golden.test.ts › of bot games', entry: '[1]', before: 'ef40efab', after: '2263883d' },
    ]);
  });

  it('finds an added or removed key, and an added or removed item', () => {
    expect(changesIn(goldenFile({ crests: '' }), goldenFile()).map(describeChange)).toEqual(['sim/test/golden.test.ts › of fights › crests: (none) → 9e66594a']);
    expect(changesIn(goldenFile(), goldenFile({ crests: '' })).map(describeChange)).toEqual(['sim/test/golden.test.ts › of fights › crests: 9e66594a → (none)']);
    expect(changesIn(goldenFile(), goldenFile({ games: ['3afa21f9'] })).map(describeChange)).toEqual(['sim/test/golden.test.ts › of bot games › [1]: ef40efab → (none)']);
  });

  it('finds every hash of a golden file added or removed', () => {
    expect(changesIn(undefined, goldenFile()).map((c) => c.entry)).toEqual(['crests', 'mirrors', '[0]', '[1]']);
    expect(changesIn(goldenFile(), undefined).every((c) => c.after === undefined)).toBe(true);
  });

  it('ignores comments, test code and reformatting', () => {
    expect(changesIn(goldenFile(), goldenFile({ comment: 'A change that means to alter them says why.', seeds: '[1, 2, 3, 4]' }))).toEqual([]);
    const reformatted = goldenFile().replace('"mirrors": "bb5bdcbb",\n      }', '"mirrors": "bb5bdcbb" }');
    expect(changesIn(goldenFile(), reformatted)).toEqual([]);
  });

  it('ignores a snapshot moved to another test or file with its entries as they were, but not one moved and changed', () => {
    const renamed = goldenFile().replace("it('of bot games'", "it('of whole bot games'");
    expect(changesIn(goldenFile(), renamed)).toEqual([]);
    const moved = compareSnapshots(extractSnapshots(PATH, goldenFile()), extractSnapshots('packages/sim/test/games.test.ts', goldenFile()));
    expect(moved).toEqual([]);
    const renamedAndChanged = goldenFile({ games: ['3afa21f9', '2263883d'] }).replace("it('of bot games'", "it('of whole bot games'");
    expect(changesIn(goldenFile(), renamedAndChanged).map(describeChange)).toEqual([
      'sim/test/golden.test.ts › of bot games › [0]: 3afa21f9 → (none)',
      'sim/test/golden.test.ts › of bot games › [1]: ef40efab → (none)',
      'sim/test/golden.test.ts › of whole bot games › [0]: (none) → 3afa21f9',
      'sim/test/golden.test.ts › of whole bot games › [1]: (none) → 2263883d',
    ]);
  });
});

describe('goldenKey', () => {
  const change = (entry: string): GoldenChange => ({ snapshot: 's', entry, before: 'a', after: 'b' });

  it('is the innermost key in an object on the entry’s path, if there is one', () => {
    expect(goldenKey(change('mirrors'))).toBe('mirrors');
    expect(goldenKey(change('fights.mirrors'))).toBe('mirrors');
    expect(goldenKey(change('botGames[2]'))).toBe('botGames');
    expect(goldenKey(change('[1]'))).toBeUndefined();
    expect(goldenKey(change(''))).toBeUndefined();
  });
});

describe('parseTrailers', () => {
  it('reads the last paragraph’s trailers, joining a value continued on the next line', () => {
    const text = message('Only the name in the cast events changes.', `Golden: mirrors and gifts, where Saruman casts:\n  his cast events name Fire of Orthanc again\n${SIGNED}`);
    expect(parseTrailers(text)).toEqual([
      { token: 'Golden', value: 'mirrors and gifts, where Saruman casts: his cast events name Fire of Orthanc again' },
      { token: 'Co-Authored-By', value: 'Someone <someone@example.com>' },
      { token: 'Claude-Session', value: 'https://example.com/session' },
    ]);
  });

  it('reads none from a subject alone, a body paragraph, or a last paragraph with a line that isn’t a trailer', () => {
    expect(parseTrailers('Golden: mirrors change')).toEqual([]);
    expect(goldenTrailer(message('Golden: mirrors change because of the rename.', SIGNED))).toBeUndefined();
    expect(parseTrailers(message(`The golden hashes change.\nGolden: mirrors\n${SIGNED}`))).toEqual([]);
  });

  it('ignores trailing blank lines and carriage returns', () => {
    expect(goldenTrailer(message(`Golden: mirrors: the rename\n${SIGNED}`).replace(/\n/g, '\r\n') + '\r\n\r\n')).toBe('mirrors: the rename');
  });
});

describe('goldenTrailer', () => {
  it('matches the token in any letter case and joins several Golden trailers', () => {
    expect(goldenTrailer(message(`golden: mirrors: the rename\nGOLDEN: gifts: the same\n${SIGNED}`))).toBe('mirrors: the rename gifts: the same');
  });

  it('is empty for a trailer with no text', () => {
    expect(goldenTrailer(message(`Golden:\n${SIGNED}`))).toBe('');
  });
});

describe('trailerProblems', () => {
  const fights = changesIn(goldenFile(), goldenFile({ mirrors: '24fd08b8', crests: '4b668bd3' }));
  const games = changesIn(goldenFile(), goldenFile({ games: ['1e48f377', 'ef40efab'] }));

  it('finds nothing for a commit that changes no golden hash, trailer or not', () => {
    expect(trailerProblems(message(SIGNED), [])).toEqual([]);
  });

  it('asks for a Golden trailer, with text, where a commit changes a golden hash', () => {
    expect(trailerProblems(message(SIGNED), fights)).toEqual(['it has no Golden trailer in the last paragraph of its message']);
    expect(trailerProblems(message('Golden: crests, mirrors: the rename', SIGNED), fights)).toEqual(['it has no Golden trailer in the last paragraph of its message']);
    expect(trailerProblems(message(`Golden:  \n${SIGNED}`), games)).toEqual(['its Golden trailer is empty']);
  });

  it('asks the trailer to name each changed key as a word, in any letter case', () => {
    expect(trailerProblems(message(`Golden: Mirrors and crests, where Saruman casts: the rename\n${SIGNED}`), fights)).toEqual([]);
    expect(trailerProblems(message(`Golden: mirrors: the rename\n${SIGNED}`), fights)).toEqual(["its Golden trailer doesn't name crests"]);
    expect(trailerProblems(message(`Golden: mirrorsAndCrests: the rename\n${SIGNED}`), fights)).toEqual(["its Golden trailer doesn't name crests, mirrors"]);
  });

  it('takes any text for hashes without a key', () => {
    expect(trailerProblems(message(`Golden: the bot games: bots guard their prey\n${SIGNED}`), games)).toEqual([]);
  });
});

describe('suggestTrailer', () => {
  it('lists the changed keys, and asks about the hashes without one', () => {
    const fights = changesIn(goldenFile(), goldenFile({ mirrors: '24fd08b8', crests: '4b668bd3' }));
    const games = changesIn(goldenFile(), goldenFile({ games: ['1e48f377', 'ef40efab'] }));
    expect(suggestTrailer(fights)).toBe('Golden: crests, mirrors: <why they change>');
    expect(suggestTrailer(games)).toBe('Golden: <why they change, and which of the hashes without a key change and why>');
    expect(suggestTrailer([...fights, ...games])).toBe('Golden: crests, mirrors: <why they change, and which of the hashes without a key change and why>');
  });
});
