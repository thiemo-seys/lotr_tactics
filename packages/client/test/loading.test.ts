import { describe, expect, it } from 'vitest';
import { LOAD_STALL_SECONDS, LoadingGate, addProgress, loadingCaption, shareOf } from '../src/loading.js';

// The play page's loading screen (docs/game-spec.md section 12, Loading): a game waits behind it
// until the models, the arena and the art have settled, or loading stalls.

describe('loading progress', () => {
  it('adds parts together, counting no part past its total', () => {
    expect(addProgress({ done: 3, total: 36 }, { done: 1, total: 2 }, { done: 9, total: 4 })).toEqual({ done: 8, total: 42 });
  });

  it('is done when there is nothing to load', () => {
    expect(shareOf({ done: 0, total: 0 })).toBe(1);
    expect(shareOf({ done: 1, total: 4 })).toBe(0.25);
  });

  it('gives the share loaded as a whole percent', () => {
    expect(loadingCaption({ done: 2, total: 3 })).toMatch(/ 66%$/);
  });
});

describe('the loading gate', () => {
  it('holds a game back until everything has settled', () => {
    const gate = new LoadingGate();
    expect(gate.passes({ done: 0, total: 3 }, 0.016)).toBe(false);
    expect(gate.passes({ done: 2, total: 3 }, 0.016)).toBe(false);
    expect(gate.passes({ done: 3, total: 3 }, 0.016)).toBe(true);
  });

  it('stays open once it has opened', () => {
    const gate = new LoadingGate();
    expect(gate.passes({ done: 1, total: 1 }, 0)).toBe(true);
    // A unit's 2★ model loading later doesn't bring the screen back.
    expect(gate.passes({ done: 1, total: 2 }, 0)).toBe(true);
  });

  it('gives up once nothing new has settled for a while', () => {
    const gate = new LoadingGate();
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      gate.passes({ done: 5, total: 10 }, 0.5);
      const frames = LOAD_STALL_SECONDS / 0.5;
      for (let i = 1; i < frames; i++) expect(gate.passes({ done: 5, total: 10 }, 0.5)).toBe(false);
      expect(gate.passes({ done: 5, total: 10 }, 0.5)).toBe(true);
    } finally {
      console.warn = warn;
    }
  });

  it('waits longer while loading keeps going', () => {
    const gate = new LoadingGate();
    for (let i = 0; i < 2 * LOAD_STALL_SECONDS; i++) expect(gate.passes({ done: i, total: 100 }, 0.9)).toBe(false);
  });
});
