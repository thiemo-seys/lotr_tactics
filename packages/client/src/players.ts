import { PLAYER, TRAITS, type GiftId, type OriginId, type RingView, type TraitHolder } from '@lotr-tactics/sim';
import type { PublicPlayer, SeatView } from '@lotr-tactics/server';
import { standings } from './standings.js';
import { streakOf, type Streak } from './hud.js';
import { LIVERY } from './livery.js';
import { traitRows } from './traits.js';
import type { Foe } from './versus.js';

export interface Crest {
  readonly origin: OriginId;
  readonly colour: string;
}

export type HpBand = 'high' | 'mid' | 'low';

export interface PlayerRow {
  readonly seat: number;
  readonly name: string;
  readonly you: boolean;
  readonly hp: number;
  readonly hpShare: number;
  readonly hpBand: HpBand;
  readonly level: number;
  readonly streak: Streak | null;
  readonly ringHolder: boolean;
  readonly bot: boolean;
  readonly away: boolean;
  readonly placement: number | null;
  readonly gifts: readonly GiftId[];
  readonly crest: Crest | null;
  readonly foe: 'player' | 'ghost' | null;
}

const BANDS = { high: 0.6, mid: 0.3 } as const;

export function hpBand(share: number): HpBand {
  return share > BANDS.high ? 'high' : share > BANDS.mid ? 'mid' : 'low';
}

export function playerRows(
  players: readonly PublicPlayer[],
  seats: readonly SeatView[] | undefined,
  you: number,
  ring: RingView,
  name: (seat: number) => string,
  foe: Foe | null = null,
): PlayerRow[] {
  return standings(players).map((p) => {
    const seat = seats?.[p.seat];
    const hpShare = Math.min(1, Math.max(0, p.hp / PLAYER.startingHp));
    return {
      seat: p.seat,
      name: name(p.seat),
      you: p.seat === you,
      hp: p.hp,
      hpShare,
      hpBand: hpBand(hpShare),
      level: p.level,
      streak: streakOf(p.streak),
      ringHolder: ring.state === 'held' && ring.holder === p.seat,
      bot: seat?.kind === 'bot',
      away: seat?.kind === 'person' && !seat.connected,
      placement: p.placement,
      gifts: p.gifts,
      crest: crestOf(p.board, p.gifts),
      foe: foe?.seat !== p.seat ? null : foe.ghost ? 'ghost' : 'player',
    };
  });
}

export function crestOf(board: readonly (TraitHolder | null)[], gifts: readonly GiftId[]): Crest | null {
  const row = traitRows(board, gifts).find((r) => TRAITS[r.trait].kind === 'origin' && !r.waiting);
  if (row === undefined) return null;
  const origin = row.trait as OriginId;
  return { origin, colour: LIVERY.factions[origin] };
}

export function medal(placement: number | null): 'gold' | 'silver' | 'bronze' | null {
  return placement === 1 ? 'gold' : placement === 2 ? 'silver' : placement === 3 ? 'bronze' : null;
}
