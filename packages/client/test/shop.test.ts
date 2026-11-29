import { describe, expect, it } from 'vitest';
import { BENCH_FULL, UNITS } from '@lotr-tactics/sim';
import { ShopDrawer, saleOffer, shopBuy, shopMark } from '../src/shop.js';

describe('shop cards', () => {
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
