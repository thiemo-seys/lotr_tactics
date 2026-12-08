// Keeping a map of views in step with a frame's items (view-sync.ts), as the scene does for its
// floating numbers.

import { describe, expect, it } from 'vitest';
import { sync, type EffectView } from '../src/view-sync.js';

interface View extends EffectView {
  readonly item: string;
}

function run(views: Map<string, View>, items: string[], frame: number) {
  const made: string[] = [];
  const removed: string[] = [];
  sync(views, items, frame, (item) => (made.push(item), { item, seen: -1 }), (view) => removed.push(view.item));
  return { made, removed };
}

describe('keeping views in step', () => {
  it('makes a view for each new item, keeps the others, and removes those whose items are gone', () => {
    const views = new Map<string, View>();
    expect(run(views, ['a', 'b'], 1)).toEqual({ made: ['a', 'b'], removed: [] });
    const a = views.get('a');
    expect(run(views, ['a', 'c'], 2)).toEqual({ made: ['c'], removed: ['b'] });
    expect(views.get('a')).toBe(a);
    expect([...views.keys()].sort()).toEqual(['a', 'c']);
    expect(views.get('a')!.seen).toBe(2);
  });

  it('changes nothing in a frame in which nothing comes or goes', () => {
    const views = new Map<string, View>();
    run(views, ['a'], 1);
    expect(run(views, ['a'], 2)).toEqual({ made: [], removed: [] });
  });
});
