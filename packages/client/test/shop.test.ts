import { describe, expect, it } from 'vitest';
import { BENCH_FULL, UNITS } from '@lotr-tactics/sim';
import { SOFT_HYPHEN, ShopDrawer, cardReason, saleOffer, shopBuy, shopMark, syllableBreaks } from '../src/shop.js';

describe('shop cards', () => {
  it("give a refusal's reason without its full stop, and short enough for the compact layout's cards", () => {
    expect(cardReason('Not enough gold.')).toBe('Not enough gold');
    expect(cardReason('Not enough gold.', true)).toBe('No gold');
    expect(cardReason(BENCH_FULL, true)).toBe(BENCH_FULL.replace(/\.$/, ''));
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
    expect(saleOffer({ unitId: 'merry', star: 1 }, { ok: true })).toEqual({ name: 'Merry', price: 1 });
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

describe('the shop drawer', () => {
  it('opens at the start of each planning step, and stays open while the person buys', () => {
    const drawer = new ShopDrawer();
    expect(drawer.open).toBe(false);
    drawer.step('1-1');
    expect(drawer.open).toBe(true);
    // Every frame of the same planning step, buying among them, leaves it as it is.
    drawer.step('1-1');
    expect(drawer.open).toBe(true);
    drawer.close();
    drawer.step('1-1');
    expect(drawer.open).toBe(false);
    // The fights, and then the next round's planning, which opens it again.
    drawer.step(null);
    expect(drawer.open).toBe(false);
    drawer.step('1-2');
    expect(drawer.open).toBe(true);
  });

  it('shuts when the fight starts, and can be opened again during it', () => {
    const drawer = new ShopDrawer();
    drawer.step('2-1');
    expect(drawer.open).toBe(true);
    // Planning ends and the fight starts with the drawer left open: it shuts.
    drawer.step(null);
    expect(drawer.open).toBe(false);
    // The person opens it to buy while the fight plays; it stays open.
    drawer.toggle();
    drawer.step(null);
    expect(drawer.open).toBe(true);
    // The next planning step opens it as ever.
    drawer.close();
    drawer.step('2-2');
    expect(drawer.open).toBe(true);
  });

  it('stays shut while a Gift offer or a Council is up, and opens once the Gift is chosen', () => {
    const drawer = new ShopDrawer();
    // A planning step that starts with a Gift offer.
    drawer.step('2-1', true);
    expect(drawer.open).toBe(false);
    expect(drawer.held).toBe(true);
    // Its button does nothing while the offer is up.
    drawer.toggle();
    drawer.step('2-1', true);
    expect(drawer.open).toBe(false);
    // The Gift chosen, the drawer opens, once, and its button works again.
    drawer.step('2-1', false);
    expect(drawer.open).toBe(true);
    expect(drawer.held).toBe(false);
    drawer.toggle();
    drawer.step('2-1', false);
    expect(drawer.open).toBe(false);
    // A Council, outside planning: shut, even if it was open.
    drawer.toggle();
    drawer.step(null, true);
    expect(drawer.open).toBe(false);
    drawer.toggle();
    expect(drawer.open).toBe(false);
    // Planning after the Council opens it.
    drawer.step('2-5', false);
    expect(drawer.open).toBe(true);
  });

  it('opens and closes on its button, and closes on a tap on the board or a unit to sell', () => {
    const drawer = new ShopDrawer();
    drawer.step(null);
    drawer.toggle();
    expect(drawer.open).toBe(true);
    drawer.toggle();
    expect(drawer.open).toBe(false);
    drawer.toggle();
    drawer.close();
    expect(drawer.open).toBe(false);
  });
});
