import { describe, expect, it } from 'vitest';
import { SeeBoard } from '../src/see-board.js';

describe('See the board', () => {
  it('puts an overlay away and brings it back', () => {
    const see = new SeeBoard();
    expect(see.update('council 2-4')).toBe(false);
    expect(see.toggle()).toBe(true);
    expect(see.update('council 2-4')).toBe(true);
    expect(see.toggle()).toBe(true);
    expect(see.update('council 2-4')).toBe(false);
  });

  it('does nothing while no overlay is up', () => {
    const see = new SeeBoard();
    expect(see.toggle()).toBe(false);
    see.update(null);
    expect(see.toggle()).toBe(false);
    expect(see.update('offer')).toBe(false);
  });

  it('brings the overlay back once what it shows changes', () => {
    const see = new SeeBoard();
    see.update('offer A');
    see.toggle();
    expect(see.update('offer A')).toBe(true);
    expect(see.update('offer B')).toBe(false);
    // Coming back to the first key doesn't put it away again.
    expect(see.update('offer A')).toBe(false);
  });

  it('keeps it away while it isn’t up, as long as it shows the same when it is again', () => {
    const see = new SeeBoard();
    see.update('offer A');
    see.toggle();
    // Looking at another player's board, say: the offer isn't up and the key can't bring it back.
    expect(see.update(null)).toBe(false);
    expect(see.toggle()).toBe(false);
    expect(see.update('offer A')).toBe(true);
  });

  it('forgets it was put away once reset, as when a game ends', () => {
    const see = new SeeBoard();
    see.update('2-4');
    see.toggle();
    see.reset();
    // Nothing is up after a reset, and the next game's Council at the same round opens shown.
    expect(see.toggle()).toBe(false);
    expect(see.update('2-4')).toBe(false);
  });
});
