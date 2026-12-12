import { describe, expect, it } from 'vitest';
import { boardUnits, type TeamGift, type Unit } from '../src/combat/fighters.js';
import { giftRegen, giftStartShields, giftStuns, giftsReaching, startShieldGifts } from '../src/combat/gift-effects.js';
import { heal, shield, status } from '../src/combat/happenings.js';
import { GIFTS, type GiftId } from '../src/data/gifts.js';
import { placed } from './helpers.js';

const FRONT_ROW = 3;
const BACK_ROW = 0;

function team(gifts: readonly GiftId[]): { front: Unit; back: Unit; gifts: readonly TeamGift[]; rowOf: Map<Unit, number> } {
  const { units, setup } = boardUnits([placed('gimli', 3, FRONT_ROW), placed('legolas', 3, BACK_ROW)], gifts, 1, 0);
  const [front, back] = units as [Unit, Unit];
  return { front, back, gifts: setup.gifts, rowOf: new Map([[front, FRONT_ROW], [back, BACK_ROW]]) };
}

describe('Gift events for stats and mana (sim-spec 6.2, step 1, and 12.5)', () => {
  it('names the units each Gift reached, Gift by Gift in the order the team holds them', () => {
    const { front, back, gifts, rowOf } = team(['shield-wall', 'bilbos-purse', 'beorns-honey', 'high-ground']);
    const enemy = team([]).front;
    enemy.team = 'B';
    expect(giftsReaching('A', gifts, [front, enemy, back], rowOf)).toEqual([
      { kind: 'gift', team: 'A', gift: 'shield-wall', units: [front] },
      { kind: 'gift', team: 'A', gift: 'beorns-honey', units: [front, back] },
      { kind: 'gift', team: 'A', gift: 'high-ground', units: [back] },
    ]);
  });

  it('names nobody for a Gift that reached no unit', () => {
    const { front, gifts, rowOf } = team(['high-ground']);
    expect(giftsReaching('A', gifts, [front], rowOf)).toEqual([]);
  });
});

describe('Light of Valinor (sim-spec 6.2, step 4, and 12.5)', () => {
  const light = GIFTS['light-of-valinor'].combat!.startShield!;

  it('has one event for the team’s living units, and a shield for each unit', () => {
    const { front, back, gifts } = team(['beorns-honey', 'light-of-valinor']);
    expect(startShieldGifts('A', gifts, [front, back])).toEqual([{ kind: 'gift', team: 'A', gift: 'light-of-valinor', units: [front, back] }]);
    expect(startShieldGifts('A', gifts, [])).toEqual([]);
    expect(giftStartShields(back, gifts)).toEqual([shield(back, back, light.amount, light.seconds, 'light-of-valinor')]);
  });

  it('gives nothing without it', () => {
    const { front, gifts } = team(['beorns-honey']);
    expect(startShieldGifts('A', gifts, [front])).toEqual([]);
    expect(giftStartShields(front, gifts)).toEqual([]);
  });
});

describe('Horn of Helm Hammerhand (sim-spec 6.2, step 9, and 12.5)', () => {
  const seconds = GIFTS['horn-of-helm'].combat!.stunEnemiesSeconds!;

  it('stuns every enemy from the team’s first unit, after the Horn’s event', () => {
    const { front, back, gifts } = team(['horn-of-helm']);
    const enemies = [team([]).front, team([]).back];
    expect(giftStuns('A', gifts, front, enemies)).toEqual([
      { kind: 'gift', team: 'A', gift: 'horn-of-helm', units: enemies },
      status(front, enemies[0]!, { kind: 'stun', seconds }),
      status(front, enemies[1]!, { kind: 'stun', seconds }),
    ]);
    expect(giftStuns('A', gifts, back, [])).toEqual([]);
  });

  it('does nothing with no unit to sound it, or without the Horn', () => {
    const { front, gifts } = team(['horn-of-helm']);
    expect(giftStuns('A', gifts, undefined, [front])).toEqual([]);
    expect(giftStuns('A', team(['beorns-honey']).gifts, front, [front])).toEqual([]);
  });
});

describe('Hands of the King (sim-spec 6.4, step 3, and 12.5)', () => {
  it('heals each unit that is no summon for its share of max Health', () => {
    const { front, back, gifts } = team(['hands-of-the-king']);
    const pct = GIFTS['hands-of-the-king'].combat!.regenPct!;
    expect(giftRegen(front, gifts)).toEqual([heal(front, front, (front.stats.maxHealth * pct) / 100, 'hands-of-the-king')]);
    Object.assign(back, { summon: true });
    expect(giftRegen(back, gifts)).toEqual([]);
    expect(giftRegen(front, team([]).gifts)).toEqual([]);
  });
});
