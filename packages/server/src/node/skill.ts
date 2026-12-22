import { RATING } from '../config.js';

export interface Skill {
  readonly mu: number;
  readonly sigma: number;
}

const { startMu } = RATING;
export const NEW_PLAYER: Skill = { mu: startMu, sigma: startMu / 3 };
const LUCK = (startMu / 6) ** 2;
const DRIFT = (startMu / 300) ** 2;
const LEAST_SHRINK = 1e-4;

export function rate(skills: readonly Skill[], ranks: readonly number[]): Skill[] {
  const entered = skills.map(({ mu, sigma }) => ({ mu, variance: sigma ** 2 + DRIFT }));
  const spread = Math.sqrt(entered.reduce((sum, { variance }) => sum + variance + LUCK, 0));
  const strengths = entered.map(({ mu }) => Math.exp(mu / spread));
  const fields = ranks.map((rank) => strengths.reduce((sum, strength, i) => (ranks[i]! >= rank ? sum + strength : sum), 0));
  const tied = ranks.map((rank) => ranks.filter((other) => other === rank).length);
  return entered.map(({ mu, variance }, i) => {
    let gain = 0;
    let certainty = 0;
    ranks.forEach((rank, j) => {
      if (rank > ranks[i]!) return;
      const chance = strengths[i]! / fields[j]!;
      gain += ((i === j ? 1 : 0) - chance) / tied[j]!;
      certainty += (chance * (1 - chance)) / tied[j]!;
    });
    const sigma = Math.sqrt(variance);
    const shrink = certainty * (sigma / spread) ** 3;
    return { mu: mu + (gain * variance) / spread, sigma: sigma * Math.sqrt(Math.max(1 - shrink, LEAST_SHRINK)) };
  });
}
