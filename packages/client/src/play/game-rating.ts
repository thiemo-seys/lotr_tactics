import type { GameRating } from '@lotr-tactics/server';

const RETRY_SECONDS = [0.5, 1, 2, 4, 8];

export class GameRatings {
  private asked: string | null = null;
  private rated: GameRating | null = null;

  of(gameId: string | null, finished: boolean, yours: boolean): GameRating | null {
    if (gameId === null || !finished || !yours) return null;
    if (this.asked !== gameId) {
      this.asked = gameId;
      this.rated = null;
      void this.ask(gameId);
    }
    return this.rated;
  }

  private async ask(gameId: string): Promise<void> {
    for (const seconds of RETRY_SECONDS) {
      await new Promise((done) => setTimeout(done, seconds * 1000));
      if (this.asked !== gameId) return;
      const rated = await answer(gameId);
      if (this.asked !== gameId) return;
      this.rated = rated;
      if (rated !== null) return;
    }
  }
}

async function answer(gameId: string): Promise<GameRating | null> {
  try {
    const response = await fetch(`/api/account/games/${gameId}/rating`);
    return response.ok ? ((await response.json()) as GameRating) : null;
  } catch {
    return null;
  }
}
