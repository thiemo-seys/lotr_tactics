import { describe, expect, it } from 'vitest';
import { LoadQueue, OPENING, URGENT } from '../src/load-queue.js';

// The order the pages load their files in (docs/game-spec.md section 12, Loading): a few at a time,
// most urgent first, each once.

/** A queue whose loads are recorded as they start and finished by hand. */
function recorded(slots: number) {
  const queue = new LoadQueue(slots);
  const started: string[] = [];
  const finish = new Map<string, (ok: boolean) => void>();
  const add = (key: string, priority: number) =>
    queue.add(key, priority, () => {
      started.push(key);
      return new Promise<void>((resolve, reject) => finish.set(key, (ok) => (ok ? resolve() : reject(new Error(key)))));
    });
  /** Ends a load, and lets the queue start the next. */
  const end = async (key: string, ok = true) => {
    finish.get(key)!(ok);
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return { queue, started, add, end };
}

describe('the load queue', () => {
  it('loads at most so many at a time, the next starting as one ends', async () => {
    const { started, add, end } = recorded(2);
    for (const key of ['a', 'b', 'c', 'd']) add(key, 1);
    expect(started).toEqual(['a', 'b']);
    await end('a');
    expect(started).toEqual(['a', 'b', 'c']);
    await end('b', false);
    expect(started).toEqual(['a', 'b', 'c', 'd']);
  });

  it('starts the lowest priority first, and those of one priority in the order they came', async () => {
    const { started, add, end } = recorded(1);
    add('first', 3);
    add('cost-3', 3);
    add('cost-2', 2);
    add('opening', OPENING);
    add('cost-2b', 2);
    for (const key of ['first', 'opening', 'cost-2', 'cost-2b']) await end(key);
    expect(started).toEqual(['first', 'opening', 'cost-2', 'cost-2b', 'cost-3']);
  });

  it('moves a waiting load up when it becomes more urgent, and never down', async () => {
    const { queue, started, add, end } = recorded(1);
    add('running', OPENING);
    add('a', 2);
    add('c', 3);
    add('b', 4);
    add('b', URGENT);
    // Were `a` moved down to 5, it would start after `c`.
    add('a', 5);
    expect(queue.queued).toBe(3);
    await end('running');
    await end('b');
    await end('a');
    expect(started).toEqual(['running', 'b', 'a', 'c']);
  });

  it("starts nothing behind the opening's loads while one of them, or a more urgent one, is running", async () => {
    const { started, add, end } = recorded(3);
    add('opening', OPENING);
    add('later', 2);
    expect(started).toEqual(['opening']);
    await end('opening');
    expect(started).toEqual(['opening', 'later']);
    add('drawn', URGENT);
    add('later-2', 3);
    // What already runs behind goes on; nothing more starts behind until the urgent load ends.
    expect(started).toEqual(['opening', 'later', 'drawn']);
    await end('drawn');
    expect(started).toEqual(['opening', 'later', 'drawn', 'later-2']);
  });

  it('loads each key once, even when it is added again after starting', async () => {
    const { started, add, end } = recorded(2);
    add('a', 1);
    await end('a');
    add('a', URGENT);
    add('b', 1);
    expect(started).toEqual(['a', 'b']);
  });

  it('goes on after a load that throws as it starts', async () => {
    const queue = new LoadQueue(1);
    const started: string[] = [];
    queue.add('broken', 1, () => {
      throw new Error('broken');
    });
    queue.add('next', 1, () => {
      started.push('next');
      return Promise.resolve();
    });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(started).toEqual(['next']);
  });
});
