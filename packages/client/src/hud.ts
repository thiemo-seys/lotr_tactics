import {
  GIFTS,
  INCOME,
  PLAYER,
  STREAK_GOLD,
  SURVIVOR_DAMAGE,
  UNITS,
  XP,
  baseIncome,
  boardFill,
  interestOn,
  nextRound,
  pveRound,
  ringGold,
  roundType,
  roundsInStage,
  shopOdds,
  shopOddsLevel,
  stageDamage,
  streakGold,
  xpForNextLevel,
  type Phase,
  type PlayerView,
  type RoundType,
  type TraitHolder,
} from "@lotr-tactics/sim";
import type { PlanningRing } from "./flow.js";
import { ringTier, type RingTier } from "./ring.js";

export interface Streak {
  readonly kind: "win" | "loss";
  readonly length: number;
}

export function streakOf(streak: number): Streak | null {
  return streak === 0
    ? null
    : { kind: streak > 0 ? "win" : "loss", length: Math.abs(streak) };
}

export interface HudStats {
  readonly hp: number;
  readonly gold: number;
  readonly level: number;
  readonly xp: { readonly have: number; readonly need: number } | null;
  readonly topLevel: boolean;
  readonly board: {
    readonly fielded: number;
    readonly max: number;
    readonly free: number;
  };
  readonly waiting: readonly string[];
  readonly streak: Streak | null;
}

export function hudStats(
  p: PlayerView,
  fighting: readonly (TraitHolder | null)[] | null = null,
): HudStats {
  const need = xpForNextLevel(p.level);
  const fielded = (fighting ?? p.board).filter((u) => u !== null).length;
  return {
    hp: Math.max(0, p.hp),
    gold: p.gold,
    level: p.level,
    xp:
      p.level < XP.buyFromLevel || need === null ? null : { have: p.xp, need },
    topLevel: p.level >= PLAYER.maxLevel,
    board: {
      fielded,
      max: p.level,
      free: fighting === null ? Math.max(0, p.level - fielded) : 0,
    },
    waiting: p.waiting.map((id) => UNITS[id].name),
    streak: streakOf(p.streak),
  };
}

export function boardFreeLabel(
  board: HudStats["board"],
  show: string,
): string | null {
  return show === "planning" && board.free > 0 ? `+${board.free} free` : null;
}

export interface OddsRow {
  readonly label: string;
  readonly percents: readonly number[];
  readonly now: boolean;
  readonly trend: readonly ("up" | "down" | null)[];
  readonly gift?: string;
}

export interface ShopOddsView {
  readonly rows: readonly OddsRow[];
  readonly note: string | null;
}

const MIRROR_LABEL = "Mirror";

function trendsFrom(
  from: readonly number[],
  to: readonly number[],
): OddsRow["trend"] {
  return to.map((pct, i) =>
    pct > from[i]! ? "up" : pct < from[i]! ? "down" : null,
  );
}

export function shopOddsView(p: PlayerView): ShopOddsView {
  const now = shopOdds(p.level, p.gifts);
  const rows: OddsRow[] = [
    {
      label: `${p.level}`,
      percents: now,
      now: true,
      trend: now.map(() => null),
    },
  ];
  const next =
    p.level < PLAYER.maxLevel ? shopOdds(p.level + 1, p.gifts) : null;
  if (next !== null && next.some((pct, i) => pct !== now[i])) {
    rows.push({
      label: `${p.level + 1}`,
      percents: next,
      now: false,
      trend: trendsFrom(now, next),
    });
  }
  const oddsLevel = shopOddsLevel(p.level, p.gifts);
  const note =
    oddsLevel === p.level
      ? null
      : `${GIFTS["mirror-of-galadriel"].name}: your shop rolls with the odds of level ${oddsLevel}.`;
  return { rows, note };
}

export function levelOddsView(p: PlayerView): ShopOddsView {
  const view = shopOddsView(p);
  if (view.note === null) return view;
  const [now, ...next] = view.rows.map((row) => ({
    ...row,
    gift: MIRROR_LABEL,
  }));
  const without = shopOdds(p.level, []);
  const trend = trendsFrom(without, now!.percents);
  if (trend.every((t) => t === null)) return { ...view, rows: [now!, ...next] };
  const plain: OddsRow = {
    label: `${p.level}`,
    percents: without,
    now: false,
    trend: without.map(() => null),
  };
  return { ...view, rows: [plain, { ...now!, trend }, ...next] };
}

export function mirrorOddsView(p: PlayerView): ShopOddsView {
  return {
    rows: levelOddsView(p).rows.filter((row) => row.label === `${p.level}`),
    note:
      p.level < PLAYER.maxLevel
        ? null
        : `At level ${p.level} your shop already has the best odds.`,
  };
}

export const URGENT_SECONDS = 5;

export interface TimerView {
  readonly seconds: number;
  readonly fraction: number;
  readonly urgent: boolean;
}

export function timerView(
  seconds: number | null,
  fraction: number | null,
): TimerView | null {
  if (seconds === null) return null;
  return {
    seconds,
    fraction: fraction ?? 1,
    urgent: seconds <= URGENT_SECONDS,
  };
}

export interface RingStatus {
  readonly corruption: number;
  readonly tier: RingTier;
  readonly unworn: boolean;
}

export function ringStatus(ring: PlanningRing | null): RingStatus | null {
  return ring === null
    ? null
    : {
        corruption: ring.corruption,
        tier: ringTier(ring.corruption),
        unworn: ring.bearer === null,
      };
}

export type RoundOutcome = "Victory" | "Defeat" | "Draw";

export interface StageNode {
  readonly round: number;
  readonly type: RoundType;
  readonly state: "done" | "current" | "next";
  readonly outcome: RoundOutcome | null;
}

export const ROUND_NAMES = {
  council: "Council of Elrond",
  pvp: "PvP",
  pve: "PvE",
} as const;

export function stageTrack(
  stage: number,
  round: number,
  outcome: (stage: number, round: number) => RoundOutcome | null,
): StageNode[] {
  return Array.from({ length: roundsInStage(stage) }, (_, i) => {
    const r = i + 1;
    const state = r < round ? "done" : r === round ? "current" : "next";
    return {
      round: r,
      type: roundType(stage, r),
      state,
      outcome: state === "next" ? null : outcome(stage, r),
    };
  });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export interface RoundAt {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly phase: Phase;
}

export interface StepsView {
  readonly title: string;
  readonly steps: readonly {
    readonly at: string;
    readonly gain: string;
    readonly reached: boolean;
  }[];
  readonly note: string | null;
}

export interface IncomeRow {
  readonly label: string;
  readonly amounts: readonly number[];
}

export interface IncomeView {
  readonly columns: readonly string[];
  readonly rows: readonly IncomeRow[];
  readonly totals: readonly number[];
  readonly note: string | null;
  readonly interest: StepsView;
}

export interface FightGold {
  readonly win: number;
  readonly streak: number;
  readonly loot: number;
  readonly rings: number;
}

export interface DecidedFight {
  readonly gold: FightGold;
  readonly goesOn: boolean;
}

export function incomeView(
  p: PlayerView,
  at: RoundAt,
  fight: DecidedFight | null = null,
): IncomeView | null {
  if (!stillIn(p, at)) return null;
  const decided = fight?.gold ?? null;
  const goesOn = fight?.goesOn ?? true;
  const fighting =
    at.type !== "council" && (at.phase === "planning" || at.phase === "fight");
  const outcomes: readonly ("win" | "loss" | null)[] =
    fighting && decided === null && at.type === "pvp"
      ? ["win", "loss"]
      : [null];
  const rings = !fighting
    ? 0
    : decided !== null
      ? decided.rings
      : ringGold(
          at.phase === "fight" ? p.board : [...p.board, ...boardFill(p)],
        );
  const loot = !fighting
    ? 0
    : decided !== null
      ? decided.loot
      : at.type === "pve"
        ? pveRound(at.stage, at.round).loot.gold
        : 0;
  const win = outcomes.map((o) =>
    fighting && decided !== null
      ? decided.win
      : o === "win"
        ? INCOME.pvpWin
        : 0,
  );
  const streak = outcomes.map((o) =>
    fighting && decided !== null
      ? decided.streak
      : o === null
        ? 0
        : streakGold(
            o === "win"
              ? p.streak > 0
                ? p.streak + 1
                : 1
              : p.streak < 0
                ? 1 - p.streak
                : 1,
          ),
  );
  const fights = outcomes.map((_, i) => win[i]! + streak[i]! + loot + rings);
  const [stage, round] = nextRound(at.stage, at.round);
  const pays = goesOn && at.type !== "council";
  const interest = fights.map((gold) =>
    pays ? interestOn(p.gold + gold, p.gifts) : 0,
  );
  const base = pays ? baseIncome(stage, round) : 0;
  const rows: IncomeRow[] = [
    { label: "Win", amounts: win },
    { label: "Streak", amounts: streak },
    { label: "Loot", amounts: outcomes.map(() => loot) },
    { label: "The Seven", amounts: outcomes.map(() => rings) },
    { label: "Interest", amounts: interest },
    { label: "Base income", amounts: outcomes.map(() => base) },
  ];
  return {
    columns: outcomes.map((o) =>
      o === "win" ? "Win" : o === "loss" ? "Loss" : "Gold",
    ),
    rows: rows.filter((r) => r.amounts.some((a) => a > 0)),
    totals: fights.map((gold, i) => gold + interest[i]! + base),
    note: pays
      ? null
      : goesOn
        ? `This Council has already paid round ${stage}-${round}'s interest and base income.`
        : "No interest or base income: the game ends with this round.",
    interest: interestSteps(p),
  };
}

export function interestSteps(p: PlayerView): StepsView {
  const per = INCOME.goldPerInterest;
  const now = interestOn(p.gold, p.gifts);
  const steps = Array.from(
    { length: interestOn(Number.MAX_SAFE_INTEGER, p.gifts) },
    (_, i) => ({ at: `${(i + 1) * per}`, gain: `+${i + 1}`, reached: i < now }),
  );
  return { title: "Interest", steps, note: null };
}

export function streakSteps(streak: Streak): StepsView {
  const steps = STREAK_GOLD.map((step, i) => {
    const next = STREAK_GOLD[i + 1];
    const at =
      next === undefined
        ? `${step.from}+`
        : next.from - 1 > step.from
          ? `${step.from}–${next.from - 1}`
          : `${step.from}`;
    return { at, gain: `+${step.gold}`, reached: streak.length >= step.from };
  });
  const gold = streakGold(streak.length + 1);
  const result = streak.kind === "win" ? "win" : "loss";
  return {
    title: "Streak gold",
    steps,
    note:
      gold > 0
        ? `Your next ${result} brings +${gold} gold.`
        : `Your next ${result} brings no streak gold yet.`,
  };
}

export function healthLines(
  p: PlayerView,
  at: RoundAt,
  lastTaken: number | null,
  fight: DecidedFight | null = null,
): string[] {
  const lines: string[] = [];
  if (lastTaken !== null)
    lines.push(
      lastTaken > 0
        ? `Last round cost you ${plural(lastTaken, "HP", "HP")}.`
        : "Last round cost you no HP.",
    );
  if (stillIn(p, at) && (fight?.goesOn ?? true)) {
    const [stage] =
      at.type === "council" || fight !== null
        ? nextRound(at.stage, at.round)
        : [at.stage];
    const damage = stageDamage(stage);
    const low = SURVIVOR_DAMAGE[0];
    const high = SURVIVOR_DAMAGE[SURVIVOR_DAMAGE.length - 1];
    const survivors = `${low} to ${high} for each enemy unit left standing, by its stars`;
    lines.push(
      damage > 0
        ? `Losing a fight in stage ${stage} costs ${damage}, plus ${survivors}.`
        : `Losing a fight in stage ${stage} costs ${survivors}.`,
    );
  }
  return lines;
}

export function nextLevelLine(p: PlayerView): string | null {
  if (p.level >= PLAYER.maxLevel) return null;
  const auto = XP.automatic.find((a) => a.level > p.level);
  if (p.level < XP.buyFromLevel && auto !== undefined)
    return `Level ${auto.level} comes at round ${auto.stage}-${auto.round}.`;
  const need = xpForNextLevel(p.level);
  if (need === null) return null;
  const missing = Math.max(0, need - p.xp);
  const buys = Math.ceil(missing / XP.buyAmount);
  return `${missing} XP to level ${p.level + 1}: Buy XP ${buys === 1 ? "once" : `${buys} times`}, for ${buys * XP.buyCost} gold.`;
}

function stillIn(p: PlayerView, at: RoundAt): boolean {
  return at.phase !== "over" && p.placement === null && p.hp > 0;
}
