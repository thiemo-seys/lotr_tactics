import { baseIncome, interestOn, nextRound, roundType, type GiftId, type ItemId, type PlayerView } from '@lotr-tactics/sim';
import type { RoundRecord } from '@lotr-tactics/server';

export type IncomeSource = 'win' | 'winStreak' | 'lossStreak' | 'loot' | 'rings' | 'interest' | 'base';

export interface IncomeLine {
  readonly source: IncomeSource;
  readonly amount: number;
  readonly label: string;
  readonly detail: string | null;
}

export interface RoundChange {
  readonly hp: { readonly before: number; readonly after: number };
  readonly gold: { readonly from: number; readonly lines: readonly IncomeLine[]; readonly forged: readonly ItemId[] } | null;
}

export function forgedFor(round: RoundRecord, seat: number): readonly ItemId[] {
  return round.forged.find((f) => f.seat === seat)?.items ?? [];
}

export function roundChange(round: RoundRecord, me: PlayerView, paid: boolean, goesOn: boolean): RoundChange {
  const taken = round.damage.find((d) => d.seat === me.seat)?.amount ?? 0;
  const hp = { before: me.hp + taken, after: Math.max(0, me.hp) };
  if (me.placement !== null || round.eliminated.includes(me.seat)) return { hp, gold: null };
  const earned = round.gold.find((g) => g.seat === me.seat) ?? { win: 0, streak: 0, loot: 0, rings: 0 };
  const fights = earned.win + earned.streak + earned.loot + earned.rings;
  const [stage, next] = nextRound(round.stage, round.round);
  const name = `${stage}-${next}`;
  const pays = goesOn && roundType(stage, next) !== 'council';
  const base = pays ? baseIncome(stage, next) : 0;
  const held = !paid ? me.gold + fights : pays ? heldBefore(me.gold, base, me.gifts) : me.gold;
  const interest = pays ? interestOn(held, me.gifts) : 0;
  const streak = Math.abs(me.streak);
  const lines: IncomeLine[] = [
    { source: 'win', amount: earned.win, label: 'Win', detail: null },
    { source: me.streak > 0 ? 'winStreak' : 'lossStreak', amount: earned.streak, label: 'Streak', detail: `For ${streak} ${me.streak > 0 ? 'wins' : 'losses'} in a row.` },
    { source: 'loot', amount: earned.loot, label: 'Loot', detail: null },
    { source: 'rings', amount: earned.rings, label: 'The Seven', detail: 'From the Rings of the Seven on your board.' },
    { source: 'interest', amount: interest, label: 'Interest', detail: `On the ${held} gold you hold as round ${name} starts.` },
    { source: 'base', amount: base, label: 'Income', detail: `Base income as round ${name} starts.` },
  ];
  return { hp, gold: { from: held - fights, lines: lines.filter((l) => l.amount > 0), forged: forgedFor(round, me.seat) } };
}

function heldBefore(gold: number, base: number, gifts: readonly GiftId[]): number {
  for (let held = gold - base; held >= 0 && held >= gold - base - 10; held--) if (held + interestOn(held, gifts) + base === gold) return held;
  return Math.max(0, gold - base);
}
