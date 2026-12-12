import { isRingOfPower } from '../src/combat/items.js';
import type { ItemId } from '../src/data/items.js';
import { RING } from '../src/data/ring.js';
import type { UnitId } from '../src/data/units.js';
import type { Game } from '../src/game/game.js';
import { boardSlot, type Place } from '../src/game/places.js';
import type { Player } from '../src/game/player.js';
import { copiesIn, type Pool } from '../src/game/pool.js';
import type { Ring } from '../src/game/ring.js';
import type { RingSupply } from '../src/game/ring-supply.js';
import type { Star } from '../src/types.js';

export const playerOf = (game: Game, seat: number) => game.state.players[seat] as Player;
export const poolOf = (game: Game) => game.state.pool as Pool;
export const ringOf = (game: Game) => game.state.ring as Ring;
export const supplyOf = (game: Game) => game.state.ringSupply as RingSupply;

export function skipTo(game: Game, stage: number, round: number): void {
  while (!(game.state.stage === stage && game.state.round === round && game.state.phase !== 'over')) game.advance();
}

export function nextPlanning(game: Game): void {
  game.advance();
  while (game.state.phase === 'council') game.advance();
}

let nextId = 10_000;

export function field(game: Game, seat: number, unitId: UnitId, place: Place, options: { star?: Star; items?: ItemId[] } = {}): number {
  const { star = 1, items = [] } = options;
  poolOf(game).take(unitId, copiesIn(star));
  for (const item of items) if (isRingOfPower(item)) supplyOf(game).take(item);
  const id = nextId++;
  const unit = { id, unitId, star, items };
  const p = playerOf(game, seat);
  if ('bench' in place) p.bench[place.bench] = unit;
  else p.board[boardSlot(place)] = unit;
  return id;
}

export function giveItems(game: Game, seat: number, ...items: ItemId[]): void {
  for (const item of items) if (isRingOfPower(item)) supplyOf(game).take(item);
  playerOf(game, seat).items.push(...items);
}

export function holdRing(game: Game, seat: number, bearer: number | null, corruption = 0): Ring {
  const ring = ringOf(game);
  ring.offer(RING.firstStage);
  ring.take(seat, bearer);
  for (let i = 0; i < corruption; i++) ring.corrupt(false);
  return ring;
}
