import type { Team } from '../types.js';
import { giftReaches, type TeamGift, type Unit } from './fighters.js';
import { heal, shield, status, type Happening } from './happenings.js';

function giftEvent(team: Team, gift: TeamGift, units: readonly Unit[]): Happening[] {
  return units.length > 0 ? [{ kind: 'gift', team, gift: gift.id, units }] : [];
}

// A team's Gifts in the order it holds them, each naming the units it reached in the fight's order.
export function giftsReaching(team: Team, gifts: readonly TeamGift[], units: readonly Unit[], rowOf: ReadonlyMap<Unit, number>): Happening[] {
  return gifts.flatMap((gift) => giftEvent(team, gift, units.filter((u) => u.team === team && giftReaches(gift, rowOf.get(u)!, u.base))));
}

export function startShieldGifts(team: Team, gifts: readonly TeamGift[], living: readonly Unit[]): Happening[] {
  return gifts.flatMap((gift) => (gift.startShield === undefined ? [] : giftEvent(team, gift, living)));
}

export function giftStartShields(unit: Unit, gifts: readonly TeamGift[]): Happening[] {
  return gifts.flatMap(({ id, startShield }) => (startShield === undefined ? [] : [shield(unit, unit, startShield.amount, startShield.seconds, id)]));
}

// Each of the team's stunning Gifts in the order it holds them: its `gift` event, then its stuns
// from the team's first living unit in slot order, enemy by enemy in the fight's order.
export function giftStuns(team: Team, gifts: readonly TeamGift[], source: Unit | undefined, enemies: readonly Unit[]): Happening[] {
  if (source === undefined) return [];
  return gifts.flatMap((gift): Happening[] => {
    const seconds = gift.stunEnemiesSeconds;
    if (seconds === undefined) return [];
    return [...giftEvent(team, gift, enemies), ...enemies.map((enemy) => status(source, enemy, { kind: 'stun', seconds }))];
  });
}

export function giftRegen(unit: Unit, gifts: readonly TeamGift[]): Happening[] {
  if (unit.summon) return [];
  return gifts.flatMap(({ id, regenPct }) => (regenPct === undefined ? [] : [heal(unit, unit, (unit.stats.maxHealth * regenPct) / 100, id)]));
}
