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
    expect(see.update('offer A')).toBe(false);
  });

  it('keeps it away while it isn’t up, as long as it shows the same when it is again', () => {
    const see = new SeeBoard();
    see.update('offer A');
    see.toggle();
    expect(see.update(null)).toBe(false);
    expect(see.toggle()).toBe(false);
    expect(see.update('offer A')).toBe(true);
  });

  it('forgets it was put away once reset, as when a game ends', () => {
    const see = new SeeBoard();
    see.update('2-4');
    see.toggle();
    see.reset();
    expect(see.toggle()).toBe(false);
    expect(see.update('2-4')).toBe(false);
  });
});
