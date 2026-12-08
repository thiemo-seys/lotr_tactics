import { describe, expect, it } from 'vitest';
import { BENCH_FULL, UNITS } from '@lotr-tactics/sim';
import { SOFT_HYPHEN, cardReason, saleOffer, shopBuy, shopMark, syllableBreaks } from '../src/shop.js';

describe('shop cards', () => {
  it("give a refusal's reason without its full stop", () => {
    expect(cardReason('Not enough gold.')).toBe('Not enough gold');
    expect(cardReason(BENCH_FULL)).toBe(BENCH_FULL.replace(/\.$/, ''));
  });

  it('mark a unit the person has, and glow when buying it makes a 2★ at once', () => {
    expect(shopMark([], false)).toBe('none');
    expect(shopMark([1], false)).toBe('owned');
    expect(shopMark([1, 1], true)).toBe('completes');
    // While the fights play, a pair with a copy on the board merges only once they end.
    expect(shopMark([1, 1], false)).toBe('owned');
    expect(shopMark([2, 2], false)).toBe('owned');
    expect(shopMark([3], false)).toBe('owned');
    expect(shopMark([2, 1, 1], true)).toBe('completes');
  });

  it("don't show a full bench, which a click says instead, but show other reasons", () => {
    expect(shopBuy({ ok: true }, true)).toBe('buy');
    expect(shopBuy({ ok: false, reason: BENCH_FULL }, true)).toBe('bench-full');
    expect(shopBuy({ ok: false, reason: 'Not enough gold.' }, true)).toBe('refused');
    expect(shopBuy({ ok: false, reason: 'That shop slot is empty.' }, true)).toBe('refused');
  });

  it("show a full bench on the card while another player's bench is on screen", () => {
    expect(shopBuy({ ok: false, reason: BENCH_FULL }, false)).toBe('refused');
    expect(shopBuy({ ok: true }, false)).toBe('buy');
  });
});

describe('the sale offered while a unit is dragged', () => {
  it('names the unit and its price as the sim pays it', () => {
    const cost = UNITS.gimli.cost;
    expect(saleOffer({ unitId: 'sam', star: 1 }, { ok: true })).toEqual({ name: 'Sam', price: 1 });
    expect(saleOffer({ unitId: 'gimli', star: 2 }, { ok: true })).toEqual({ name: 'Gimli', price: 3 * cost });
    expect(saleOffer({ unitId: 'gimli', star: 3 }, { ok: true })?.price).toBe(9 * cost);
  });

  it("offers nothing when the rules don't allow the sale", () => {
    expect(saleOffer({ unitId: 'merry', star: 1 }, { ok: false, reason: 'Units on the board are fighting.' })).toBeNull();
  });
});

describe("a shop card's name", () => {
  const shown = (name: string) => syllableBreaks(name).replaceAll(SOFT_HYPHEN, '-');

  it('may break between syllables, and nowhere else', () => {
    expect(shown('Grishnákh')).toBe('Grish-nákh');
    expect(shown('Beregond')).toBe('Be-re-gond');
    expect(shown('Gorbag')).toBe('Gor-bag');
    expect(shown('Ringwraith')).toBe('Ring-wraith');
    expect(shown('Galadriel')).toBe('Ga-la-driel');
    expect(shown('Théoden')).toBe('Théo-den');
    expect(shown('Treebeard')).toBe('Tree-beard');
    expect(shown('Pippin')).toBe('Pip-pin');
  });

  it('keeps two letters each side of a break, and leaves short names, spaces and hyphens as they are', () => {
    expect(shown('Sam')).toBe('Sam');
    expect(shown('Aragorn')).toBe('Ara-gorn');
    expect(shown('Uglúk')).toBe('Uglúk');
    expect(shown('Witch-king')).toBe('Witch-king');
    expect(shown('Gríma Wormtongue')).toBe('Grí-ma Worm-ton-gue');
  });

  it('reads as the name itself', () => {
    for (const { name } of Object.values(UNITS)) expect(syllableBreaks(name).replaceAll(SOFT_HYPHEN, '')).toBe(name);
  });
});
