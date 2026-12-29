import { BOT, type BotTuning } from '../data/bots.js';
import { createGame, type Game, type GameState, type RoundReport } from '../game/game.js';
import { Bot } from './bot.js';
import type { GameSeed } from '../rng.js';

const EVERY_SEAT = () => true;

export class Autopilot {
  readonly bots: readonly Bot[];
  private plannings = 0;

  constructor(
    private readonly game: Game,
    seed: GameSeed,
    tuning: (seat: number) => BotTuning = () => BOT,
  ) {
    this.bots = Array.from({ length: game.state.players.length }, (_, seat) => new Bot(seat, seed, tuning(seat)));
  }

  pick(plays: (seat: number) => boolean = EVERY_SEAT): boolean {
    const turn = this.game.state.turn;
    this.bots.forEach((bot, seat) => {
      if (plays(seat)) bot.pick(this.game);
    });
    return this.game.state.turn !== turn;
  }

  get order(): number[] {
    return this.bots.map((_, i) => (this.plannings + i) % this.bots.length);
  }

  plan(plays: (seat: number) => boolean = EVERY_SEAT): void {
    this.plannings++;
    for (const seat of this.order) if (plays(seat)) this.bots[seat]!.plan(this.game);
  }

  playUntil(done: () => boolean = () => false, afterPlanning?: (state: GameState) => void): RoundReport[] {
    const reports: RoundReport[] = [];
    while (!this.game.isOver() && !done()) {
      if (this.game.state.phase === 'council') {
        if (!this.pick()) this.game.advance();
      } else if (this.game.state.phase === 'fight') {
        this.game.advance();
      } else {
        this.plan();
        afterPlanning?.(this.game.state);
        reports.push(this.game.advance()!);
      }
    }
    return reports;
  }
}

export function playBotGame(
  seed: GameSeed,
  players = 8,
  afterPlanning?: (state: GameState) => void,
  tuning?: (seat: number) => BotTuning,
): { game: Game; bots: readonly Bot[]; reports: RoundReport[] } {
  const game = createGame({ seed, players });
  const autopilot = new Autopilot(game, seed, tuning);
  const reports = autopilot.playUntil(undefined, afterPlanning);
  return { game, bots: autopilot.bots, reports };
}
