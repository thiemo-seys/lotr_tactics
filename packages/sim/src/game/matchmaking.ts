import { shuffle, type Rng } from '../rng.js';

export interface Pairing {
  readonly home: number;
  readonly away: number;
  readonly ghost: boolean;
}

/**
 * Pairs the living players. With an odd count, one of them fights a ghost of another. Goes
 * through the possible pairings in a seeded order and keeps the first with the fewest repeats of
 * recent opponents, stopping at the first with none. Eight players have only 105 pairings.
 */
export function pairPlayers(seats: readonly number[], recentOpponents: (seat: number) => readonly number[], rng: Rng): Pairing[] {
  if (seats.length < 2) return [];
  const order = shuffle(rng, seats);
  const met = (a: number, b: number) => recentOpponents(a).includes(b) || recentOpponents(b).includes(a);
  let best: Pairing[] = [];
  let bestRepeats = Infinity;

  const search = (left: readonly number[], pairings: Pairing[], repeats: number): boolean => {
    if (repeats >= bestRepeats) return false;
    if (left.length === 0) {
      best = [...pairings.filter((p) => !p.ghost), ...pairings.filter((p) => p.ghost)];
      bestRepeats = repeats;
      return repeats === 0;
    }
    const [first, ...rest] = left;
    for (let i = 0; i < rest.length; i++) {
      pairings.push({ home: first!, away: rest[i]!, ghost: false });
      const found = search(
        rest.filter((_, j) => j !== i),
        pairings,
        repeats + (met(first!, rest[i]!) ? 1 : 0),
      );
      pairings.pop();
      if (found) return true;
    }
    return false;
  };

  if (order.length % 2 === 0) {
    search(order, [], 0);
    return best;
  }
  for (const home of [...order].reverse()) {
    const rest = order.filter((seat) => seat !== home);
    for (const away of rest) {
      const ghost: Pairing = { home, away, ghost: true };
      if (search(rest, [ghost], recentOpponents(home).includes(away) ? 1 : 0)) return best;
    }
  }
  return best;
}
