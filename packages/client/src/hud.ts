// What the play page's HUD shows (docs/game-spec.md section 12): the person's stats as the game's
// view gives them, the streak, the timer and the One Ring's status, and what their tooltips add:
// the gold the next round brings, the interest and streak steps, what a loss costs and what the next
// level takes. No Three.js or DOM, so it can be tested.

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

/** Consecutive PvP wins or losses. */
export interface Streak {
  readonly kind: "win" | "loss";
  readonly length: number;
}

/** A streak from `PlayerView.streak`: positive for wins, negative for losses. */
export function streakOf(streak: number): Streak | null {
  return streak === 0
    ? null
    : { kind: streak > 0 ? "win" : "loss", length: Math.abs(streak) };
}

export interface HudStats {
  /** HP left, never below 0: a player knocked out can end on less. */
  readonly hp: number;
  readonly gold: number;
  readonly level: number;
  /** XP towards the next level, or null before XP counts and at the top level. */
  readonly xp: { readonly have: number; readonly need: number } | null;
  readonly topLevel: boolean;
  readonly board: {
    readonly fielded: number;
    /** The level's limit. */
    readonly max: number;
    /** How many more units the board can take, in planning; 0 while the person's side fights. */
    readonly free: number;
  };
  /** The names of the units waiting for a bench slot, oldest first. */
  readonly waiting: readonly string[];
  readonly streak: Streak | null;
}

/**
 * The HUD's stats from a player's view. `fighting` is their side in the fight on screen, if one is:
 * the board count counts its units instead, since the game fills the board from the bench before a
 * fight, and there is no room to draw attention to.
 */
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

/**
 * The board count's label for its free room, such as "+1 free", shown with it in red: only in
 * planning, when units can be placed, and null otherwise or with the board full.
 */
export function boardFreeLabel(
  board: HudStats["board"],
  show: string,
): string | null {
  return show === "planning" && board.free > 0 ? `+${board.free} free` : null;
}

/** One level's shop odds in the level and Buy XP tooltips. */
export interface OddsRow {
  /** The level, as its badge shows it. */
  readonly label: string;
  /** The chance in percent that a shop slot shows a 1- to 5-cost unit. */
  readonly percents: readonly number[];
  /** The odds the person's shop rolls with now. */
  readonly now: boolean;
  /** For the next level, whether each cost's odds go up or down from now; null when they stay. */
  readonly trend: readonly ("up" | "down" | null)[];
}

export interface ShopOddsView {
  /** The odds now, then at the next level if they differ. */
  readonly rows: readonly OddsRow[];
  /** Why the odds are a higher level's, if a Gift makes them so. */
  readonly note: string | null;
}

/** The odds the person's shop rolls with, as the shop rolls them (with any Mirror of Galadriel), and those a level up would bring. */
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
    const trend = next.map((pct, i) =>
      pct > now[i]! ? "up" : pct < now[i]! ? "down" : null,
    );
    rows.push({ label: `${p.level + 1}`, percents: next, now: false, trend });
  }
  const oddsLevel = shopOddsLevel(p.level, p.gifts);
  const note =
    oddsLevel === p.level
      ? null
      : `${GIFTS["mirror-of-galadriel"].name}: your shop rolls with the odds of level ${oddsLevel}.`;
  return { rows, note };
}

/** The last seconds of a timer, which the HUD makes urgent. */
export const URGENT_SECONDS = 5;

export interface TimerView {
  readonly seconds: number;
  /** How much of the step's time is left, from 1 to 0. */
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

/** The One Ring in the HUD of the player holding it. */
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

/** How the person's fight in a round went, once its results have been shown. */
export type RoundOutcome = "Victory" | "Defeat" | "Draw";

/** One round of a stage in the stage tracker. */
export interface StageNode {
  readonly round: number;
  readonly type: RoundType;
  /** Played, the one on screen, or still to come. */
  readonly state: "done" | "current" | "next";
  /** The person's result in a round played or on screen, if they fought in it and it has been shown. */
  readonly outcome: RoundOutcome | null;
}

/** What each round type is called in the results and the stage tracker's labels. */
export const ROUND_NAMES = {
  council: "Council of Elrond",
  pvp: "PvP",
  pve: "PvE",
} as const;

/** Every round of the stage on screen, in order, each with its type and how far the game has come. */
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

/** A whole number of HP or damage as the HUD writes it. */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Where the game is: the round, its type and its phase, as the view gives them. */
export interface RoundAt {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly phase: Phase;
}

/** Steps on a scale that pays more the further along it a player is: interest by gold held, streak gold by length. */
export interface StepsView {
  readonly title: string;
  readonly steps: readonly {
    readonly at: string;
    readonly gain: string;
    readonly reached: boolean;
  }[];
  /** What the steps mean for the player now, if the steps don't show it. */
  readonly note: string | null;
}

/** One kind of gold in the next round's income, with its amount in each column. */
export interface IncomeRow {
  readonly label: string;
  readonly amounts: readonly number[];
}

/** The gold the person has coming by the start of the next round, as the gold tooltip shows it. */
export interface IncomeView {
  /** One column if what comes in doesn't hang on a fight's result, otherwise if they win and if they lose. */
  readonly columns: readonly string[];
  /** The kinds of gold that bring any, in the order they are paid. */
  readonly rows: readonly IncomeRow[];
  readonly totals: readonly number[];
  /** Why no interest or base income comes, if none does: a Council is next. */
  readonly note: string | null;
  readonly interest: StepsView;
}

/** The gold a fight brought a player, as the round's report gives it, before the fight step ends and pays it. */
export interface FightGold {
  readonly win: number;
  readonly streak: number;
  readonly loot: number;
  readonly rings: number;
}

/** A fight decided on screen whose gold isn't paid yet: its gold, and whether the game goes on after its round. */
export interface DecidedFight {
  readonly gold: FightGold;
  /** More than one player is left after the round, so there is a next round. */
  readonly goesOn: boolean;
}

/**
 * The gold a player has coming by the start of the next round (game-spec.md sections 8.1 and 9.4):
 * the fight's gold, while this round's fight is still to be paid, then the next round's interest,
 * on the gold held with the fight's gold in, and its base income, unless the next round is a
 * Council. Before the fight is decided, the fight's gold is worked out from the round: win and
 * streak gold in PvP, loot in PvE, the Seven's gold in both, with a column for a win and one for a
 * loss in PvP, since a draw counts as a loss. Once it is decided and not yet paid, `decided` gives
 * it from the round's report, in one column: the view's streak then already counts the fight. If
 * that round ends the game, no interest or base income comes.
 * Null for a player who is out, or knocked out by the fight on show, with nothing more coming.
 */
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
  // The Seven pay for the board as the fight leaves it. In planning the game is still to fill it from
  // the bench; in the fight step it has, and a level bought then fills nothing more.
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
  const pays = goesOn && roundType(stage, round) !== "council";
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
        ? `No interest or base income: round ${stage}-${round} is a Council.`
        : "No interest or base income: the game ends with this round.",
    interest: interestSteps(p),
  };
}

/** The interest steps, +1 gold for each 10 held up to the cap a Treasure of Erebor raises, with the steps the gold held now reaches. */
export function interestSteps(p: PlayerView): StepsView {
  const per = INCOME.goldPerInterest;
  const now = interestOn(p.gold, p.gifts);
  const steps = Array.from(
    { length: interestOn(Number.MAX_SAFE_INTEGER, p.gifts) },
    (_, i) => ({ at: `${(i + 1) * per}`, gain: `+${i + 1}`, reached: i < now }),
  );
  return { title: "Interest", steps, note: null };
}

/** The streak gold steps (design.md section 8), with those the streak reaches, and what its next result in a row brings. */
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

/**
 * What the HP tooltip adds: the HP the last round whose results the person saw cost them, and, if
 * a fight is to come, what losing it costs (design.md section 9: stage damage plus the enemy's
 * survivors by their stars). That fight is this round's until it is decided; once it is (`fight`),
 * or during a Council, it is in the next round, which can be in the next stage, and none comes if
 * the decided round ends the game.
 */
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

/** What the next level takes: the XP still needed and the Buy XP that would get it, or the round that brings it. */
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

/** Whether a player still has rounds to play: in the game, and not knocked out by the fight step on show, which places them only once it ends. */
function stillIn(p: PlayerView, at: RoundAt): boolean {
  return at.phase !== "over" && p.placement === null && p.hp > 0;
}
