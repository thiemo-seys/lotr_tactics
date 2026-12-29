import {
  teamTraitCounts,
  traitLevelsOf,
  type CouncilOptionView,
  type FightReport,
  type GameState,
  type GiftId,
  type ItemId,
  type PlayerView,
  type RoundReport,
  type Star,
  type TraitId,
  type UnitId,
} from '@lotr-tactics/sim';
import { ownFights, type FoughtUnit } from './fought.js';

export interface RoundPoint {
  readonly stage: number;
  readonly round: number;
}

export interface BoardUnit {
  readonly unitId: UnitId;
  readonly star: Star;
  readonly items: readonly ItemId[];
}

export interface ActiveTrait {
  readonly trait: TraitId;
  readonly count: number;
  readonly level: number;
}

export interface SeatRound extends RoundPoint {
  readonly level: number;
  readonly gold: number;
  readonly hp: number;
  readonly rerolls: number;
  readonly ready: boolean;
  readonly fight: FightReport['kind'] | null;
  readonly board: readonly FoughtUnit[];
}

export interface CouncilPick extends RoundPoint {
  readonly unitId: UnitId;
  readonly item: ItemId | null;
  readonly ring: boolean;
}

export interface SeatSummary {
  readonly seat: number;
  readonly person: boolean;
  readonly place: number | null;
  readonly out: RoundPoint | null;
  readonly left: RoundPoint | null;
  readonly disconnects: number;
  readonly rejoins: number;
  readonly level: number;
  readonly board: readonly BoardUnit[];
  readonly traits: readonly ActiveTrait[];
  readonly gifts: readonly GiftId[];
  readonly picks: readonly CouncilPick[];
  readonly rounds: readonly SeatRound[];
}

export interface GameSummary extends RoundPoint {
  readonly over: boolean;
  readonly seats: readonly SeatSummary[];
}

interface SeatNotes {
  readonly rounds: SeatRound[];
  gifts: readonly GiftId[];
  out: RoundPoint | null;
  left: RoundPoint | null;
  away: RoundPoint | null;
  rerolls: number;
  disconnects: number;
  rejoins: number;
}

interface CouncilNotes extends RoundPoint {
  readonly options: readonly CouncilOptionView[];
}

export function activeTraits(board: readonly BoardUnit[], gifts: readonly GiftId[]): ActiveTrait[] {
  const counts = teamTraitCounts(board, gifts);
  return (Object.entries(traitLevelsOf(counts)) as [TraitId, number][])
    .map(([trait, level]) => ({ trait, count: counts[trait]!, level }))
    .sort((a, b) => b.level - a.level || b.count - a.count || (a.trait < b.trait ? -1 : 1));
}

export class Chronicle {
  private readonly notes: SeatNotes[];
  private readonly councils: CouncilNotes[] = [];

  constructor(
    private readonly state: GameState,
    private readonly people: readonly boolean[],
  ) {
    this.notes = people.map(() => ({ rounds: [], gifts: [], out: null, left: null, away: null, rerolls: 0, disconnects: 0, rejoins: 0 }));
  }

  council(): void {
    const { council } = this.state;
    if (council === null || this.councils.at(-1)?.options === council.options) return;
    this.councils.push({ ...this.point(), options: council.options });
  }

  rerolled(seat: number): void {
    this.notes[seat]!.rerolls++;
  }

  fighting(ready: ReadonlySet<number>): void {
    for (const player of this.state.players) {
      if (player.placement !== null) continue;
      const notes = this.notes[player.seat]!;
      notes.rounds.push({
        ...this.point(),
        level: player.level,
        gold: player.gold,
        hp: player.hp,
        rerolls: notes.rerolls,
        ready: ready.has(player.seat),
        fight: null,
        board: [],
      });
      notes.rerolls = 0;
    }
  }

  fought({ stage, round, fights, eliminated }: RoundReport): void {
    for (const { seat, fight, board } of ownFights(fights)) {
      const notes = this.notes[seat]!;
      notes.gifts = [...this.state.players[seat]!.gifts];
      notes.rounds[notes.rounds.length - 1] = { ...notes.rounds.at(-1)!, fight, board };
    }
    for (const seat of eliminated) this.notes[seat]!.out = { stage, round };
  }

  left(seat: number): void {
    if (this.stillIn(seat)) this.notes[seat]!.left = this.point();
  }

  connected(seat: number, connected: boolean): void {
    if (!this.stillIn(seat)) return;
    const notes = this.notes[seat]!;
    if (connected) {
      notes.rejoins++;
      notes.away = null;
    } else {
      notes.disconnects++;
      notes.away = this.point();
    }
  }

  summary(): GameSummary {
    return {
      ...this.point(),
      over: this.state.phase === 'over',
      seats: this.state.players.map((player) => this.seat(player)),
    };
  }

  private seat(player: PlayerView): SeatSummary {
    const { seat, placement } = player;
    const notes = this.notes[seat]!;
    const last = notes.rounds.at(-1);
    const board = (last?.board ?? []).map(({ unitId, star, items }) => ({ unitId, star, items }));
    return {
      seat,
      person: this.people[seat]!,
      place: placement,
      out: notes.out,
      left: notes.left ?? notes.away,
      disconnects: notes.disconnects,
      rejoins: notes.rejoins,
      level: last?.level ?? player.level,
      board,
      traits: activeTraits(board, notes.gifts),
      gifts: notes.gifts,
      picks: this.councils.flatMap(({ stage, round, options }) =>
        options.filter((option) => option.pickedBy === seat).map(({ unitId, item, ring }) => ({ stage, round, unitId, item, ring })),
      ),
      rounds: notes.rounds,
    };
  }

  private stillIn(seat: number): boolean {
    return this.state.players[seat]!.placement === null;
  }

  private point(): RoundPoint {
    return { stage: this.state.stage, round: this.state.round };
  }
}
