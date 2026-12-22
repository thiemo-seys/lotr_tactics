import { describe, expect, it } from 'vitest';
import { FPS_STEPS, LOAD_SECONDS, bucketOf } from '@lotr-tactics/server/stats';
import { FPS_WINDOW_MS, PageCounter, kindOfGame, type PageMoment } from '../src/page-counter.js';

const NEW = { seen: false, played: false };
const MENU: PageMoment = { loading: false, capped: false, game: null };
const LOADING: PageMoment = { loading: true, capped: false, game: null };
const BOTS: PageMoment = { loading: false, capped: false, game: 'bots' };

function run(counter: PageCounter, moment: PageMoment, from: number, ms: number, fps: number): number {
  const frames = Math.round((ms * fps) / 1000);
  for (let i = 1; i <= frames; i++) counter.frame(from + (i * 1000) / fps, moment);
  return from + ms;
}

const counted = (counter: PageCounter) => Object.fromEntries((counter.take()?.counts ?? []).map(({ kind, name, count }) => [`${kind}/${name}`, count]));

describe('what a page counts (data-spec section 4)', () => {
  it('counts a visit once for a tab, and once that it played', () => {
    const counter = new PageCounter('1.0.0', NEW);
    counter.frame(0, MENU);
    expect(counter.frame(16, BOTS)).toBe(true);
    expect(counter.frame(32, BOTS)).toBe(false);
    expect(counted(counter)).toMatchObject({ 'menu/visit': 1, 'bots/visit-played': 1 });
    const reloaded = new PageCounter('1.0.0', { seen: true, played: true });
    reloaded.frame(0, BOTS);
    expect(counted(reloaded)).toEqual({ 'bots/load:0': 1 });
  });

  it('sends nothing twice, and nothing when there is nothing', () => {
    const counter = new PageCounter('1.0.0', NEW);
    expect(counter.take()).toEqual({ version: '1.0.0', counts: [{ kind: 'menu', name: 'visit', count: 1 }] });
    expect(counter.take()).toBeNull();
  });

  it('adds up what is opened under the kind of game it was opened in', () => {
    const counter = new PageCounter('1.0.0', { seen: true, played: true });
    counter.add('panel:about');
    counter.frame(0, { ...BOTS, game: 'friends' });
    counter.add('panel:recipes');
    counter.add('panel:recipes');
    expect(counted(counter)).toEqual({ 'menu/panel:about': 1, 'friends/load:0': 1, 'friends/panel:recipes': 2 });
  });

  it('counts how long a first game waited for loading, once', () => {
    const counter = new PageCounter('1.0.0', { seen: true, played: true });
    counter.frame(0, MENU);
    const loaded = run(counter, LOADING, 0, 4000, 20);
    run(counter, BOTS, loaded, 1000, 20);
    run(counter, LOADING, loaded + 1000, 4000, 20);
    run(counter, BOTS, loaded + 5000, 1000, 20);
    expect(counted(counter)).toEqual({ [`bots/load:${bucketOf(4, LOAD_SECONDS)}`]: 1 });
  });

  it('counts the frame rate of each whole minute of play', () => {
    const counter = new PageCounter('1.0.0', { seen: true, played: true });
    run(counter, BOTS, 0, 2.5 * FPS_WINDOW_MS, 60);
    expect(counted(counter)).toEqual({ 'bots/load:0': 1, [`bots/fps:${bucketOf(60, FPS_STEPS)}`]: 2 });
    run(counter, BOTS, 3 * FPS_WINDOW_MS, 1.1 * FPS_WINDOW_MS, 30);
    expect(counted(counter)).toEqual({ [`bots/fps:${bucketOf(30, FPS_STEPS)}`]: 1 });
  });

  it('leaves out the frame rate in the menu, with the cap on, and across a gap such as a hidden tab', () => {
    const counter = new PageCounter('1.0.0', { seen: true, played: true });
    let now = run(counter, MENU, 0, 1.2 * FPS_WINDOW_MS, 60);
    now = run(counter, { ...BOTS, capped: true }, now, 1.2 * FPS_WINDOW_MS, 30);
    now = run(counter, BOTS, now, 0.7 * FPS_WINDOW_MS, 60) + 5000;
    run(counter, BOTS, now, 0.7 * FPS_WINDOW_MS, 60);
    expect(counted(counter)).toEqual({ 'bots/load:0': 1 });
  });

  it('counts nothing of a practice game', () => {
    const counter = new PageCounter('1.0.0', { seen: true, played: false });
    run(counter, { ...BOTS, game: 'practice' }, 0, 1.2 * FPS_WINDOW_MS, 60);
    counter.add('panel:compendium');
    expect(counter.take()).toBeNull();
  });

  it('knows the kind of game from the people in it', () => {
    const seats = (people: number) => Array.from({ length: 8 }, (_, seat) => ({ kind: seat < people ? 'person' : 'bot' }));
    expect(kindOfGame(seats(1), false, false)).toBe('bots');
    expect(kindOfGame(seats(2), false, false)).toBe('friends');
    expect(kindOfGame(seats(1), true, false)).toBe('first');
    expect(kindOfGame(seats(2), false, true)).toBe('practice');
  });
});
