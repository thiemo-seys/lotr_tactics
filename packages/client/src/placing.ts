import { BOARD_COLS, MAX_ITEMS, TEAM_ROWS, TEMPLATES, UNITS, boardPlace, checkAction, copiesIn, type Place, type PlayerView, type TemplateId, type UnitId } from '@lotr-tactics/sim';
import type { MatchView } from '@lotr-tactics/server';
import { hudStats } from './hud.js';
import type { Pointer } from './lessons.js';

export interface PointedUnit {
  readonly id: number;
  readonly place: Place;
}

export interface Placing {
  readonly unitId: UnitId;
  readonly points: readonly Pointer[];
}

const FAR_RANGE = 3;
const DEALS_LITTLE: ReadonlySet<TemplateId> = new Set(['tank', 'support']);
const MIDDLE = Math.floor(BOARD_COLS / 2);

export function placingOf(me: PlayerView): Placing | null {
  const bench = me.bench.findIndex((unit) => unit !== null);
  if (bench < 0 || hudStats(me).board.free <= 0) return null;
  const { id, unitId } = me.bench[bench]!;
  return { unitId, points: [{ kind: 'units', units: [{ id, place: { bench } }] }, { kind: 'hex', place: goodHex(me, unitId) }] };
}

export function linesOf(me: PlayerView): readonly PointedUnit[] | null {
  const placed = me.board.flatMap((unit, slot) => (unit === null ? [] : [{ far: shootsFar(unit.unitId), id: unit.id, place: boardPlace(slot) }]));
  const near = placed.filter((u) => !u.far).sort((x, y) => x.place.row - y.place.row)[0];
  const far = placed.filter((u) => u.far).sort((x, y) => y.place.row - x.place.row)[0];
  if (near === undefined || far === undefined || far.place.row < near.place.row) return null;
  return [near, far].map(({ id, place }) => ({ id, place }));
}

export function carryOf(me: PlayerView): (PointedUnit & { readonly unitId: UnitId }) | null {
  const dealers = me.board.flatMap((unit, slot) => {
    if (unit === null || unit.items.length >= MAX_ITEMS || DEALS_LITTLE.has(UNITS[unit.unitId].template)) return [];
    return [{ id: unit.id, unitId: unit.unitId, place: boardPlace(slot), items: unit.items.length, worth: UNITS[unit.unitId].cost * copiesIn(unit.star), slot }];
  });
  const best = dealers.sort((a, b) => b.items - a.items || b.worth - a.worth || a.slot - b.slot)[0];
  return best === undefined ? null : { id: best.id, unitId: best.unitId, place: best.place };
}

export function boardShort(view: MatchView): boolean {
  const { me } = view;
  const benched = me.bench.filter((unit) => unit !== null).length;
  return hudStats(me).board.free > benched && me.shop.some((_, slot) => checkAction(me, view, { type: 'buy', slot }).ok);
}

export function shootsFar(unitId: UnitId): boolean {
  const def = UNITS[unitId];
  return (def.range ?? TEMPLATES[def.template].range) >= FAR_RANGE;
}

function goodHex(me: PlayerView, unitId: UnitId): { col: number; row: number } {
  const rows = Array.from({ length: TEAM_ROWS }, (_, i) => (shootsFar(unitId) ? i : TEAM_ROWS - 1 - i));
  const cols = Array.from({ length: BOARD_COLS }, (_, i) => i).sort((a, b) => Math.abs(a - MIDDLE) - Math.abs(b - MIDDLE) || a - b);
  for (const row of rows) for (const col of cols) if (me.board[row * BOARD_COLS + col] === null) return { col, row };
  return { col: MIDDLE, row: TEAM_ROWS - 1 };
}
