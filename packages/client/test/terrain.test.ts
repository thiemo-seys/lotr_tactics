import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Battlefield } from '../src/terrain.js';

const LOADING = { painted: false, missing: false };
const DRAWN = { painted: true, missing: false };
const MISSING = { painted: false, missing: true };

const asked: { url: string; arrive: () => THREE.Texture }[] = [];

beforeEach(() => {
  asked.length = 0;
  const brush: unknown = new Proxy(() => undefined, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : brush), set: () => true, apply: () => brush });
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) });
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation((url, done) => {
    const texture = new THREE.Texture<HTMLImageElement>();
    asked.push({ url, arrive: () => (done?.(texture), texture) });
    return texture;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const groundShows = (field: Battlefield) => field.children[0]!.visible;

describe('the ground and painting round the board (viewer-spec section 3)', () => {
  it('give way to a painted arena only once it is drawn, without loading the flat painting', () => {
    const field = new Battlefield(() => undefined);
    field.choose('mordor', true);
    expect(field.backdrop(true, 1.6, LOADING)).toBeNull();
    expect(groundShows(field)).toBe(true);
    expect(field.backdrop(true, 1.6, DRAWN)).toBeNull();
    expect(groundShows(field)).toBe(false);
    expect(asked).toEqual([]);
  });

  it('stand in for a painted arena that failed to load, and leave once a new try succeeds', () => {
    const redraw = vi.fn();
    const field = new Battlefield(redraw);
    field.choose('mordor', true);
    field.backdrop(true, 1.6, MISSING);
    field.backdrop(true, 1.6, MISSING);
    expect(groundShows(field)).toBe(true);
    expect(asked.map(({ url }) => url)).toEqual([expect.stringMatching(/key-art\/mordor\.webp$/)]);
    const painting = asked[0]!.arrive();
    expect(redraw).toHaveBeenCalledTimes(1);
    expect(field.backdrop(true, 1.6, MISSING)).toBe(painting);
    expect(field.backdrop(false, 1.6, MISSING)).toBeNull();
    expect(groundShows(field)).toBe(true);
    expect(field.backdrop(true, 1.6, DRAWN)).toBeNull();
    expect(groundShows(field)).toBe(false);
  });

  it('never load the flat painting in the viewer, whose camera is always free', () => {
    const field = new Battlefield(() => undefined);
    field.choose('mordor', false);
    field.backdrop(false, 1.6, MISSING);
    expect(groundShows(field)).toBe(true);
    expect(asked).toEqual([]);
  });

  it('keep the last arena while a painted one loads, and the painted one while the next loads', () => {
    const field = new Battlefield(() => undefined);
    field.choose('ruins', true);
    const ruins = asked[0]!.arrive();
    field.choose('mordor', true);
    expect(field.backdrop(true, 1.6, LOADING)).toBe(ruins);
    expect(field.backdrop(true, 1.6, DRAWN)).toBeNull();
    field.choose('ruins', true);
    const again = asked[1]!.arrive();
    expect(field.backdrop(true, 1.6, DRAWN)).toBeNull();
    expect(groundShows(field)).toBe(false);
    expect(field.backdrop(true, 1.6, LOADING)).toBe(again);
  });
});
