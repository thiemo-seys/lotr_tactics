import {
  INCOME,
  PLAYER,
  SHOP,
  SURVIVOR_DAMAGE,
  XP,
  baseIncome,
  interestOn,
  pveRound,
  roundType,
  roundsInStage,
  stageDamage,
  streakGold,
  xpForNextLevel,
  type OwnedUnit,
  type PlayerView,
} from "@lotr-tactics/sim";
import { describe, expect, it } from "vitest";
import {
  URGENT_SECONDS,
  healthLines,
  boardFreeLabel,
  hudStats,
  incomeView,
  interestSteps,
  levelOddsView,
  mirrorOddsView,
  nextLevelLine,
  ringStatus,
  shopOddsView,
  stageTrack,
  streakOf,
  streakSteps,
  timerView,
  type RoundAt,
} from "../src/hud.js";

const unit: OwnedUnit = { id: 1, unitId: "sam", star: 1, items: [] };

function player(over: Partial<PlayerView>): PlayerView {
  return {
    seat: 0,
    hp: 100,
    gold: 10,
    level: 1,
    xp: 0,
    streak: 0,
    bench: new Array<OwnedUnit | null>(PLAYER.benchSize).fill(null),
    board: new Array<OwnedUnit | null>(28).fill(null),
    waiting: [],
    shop: [],
    shopLocked: false,
    items: [],
    tongs: 0,
    gifts: [],
    giftRecords: [],
    giftOffer: null,
    giftRerolled: false,
    freeRerolls: 0,
    recentOpponents: [],
    forgeHeat: 0,
    pitsStacks: 0,
    placement: null,
    ...over,
  };
}

describe("the HUD", () => {
  it("shows XP only once it counts, and not at the top level", () => {
    expect(hudStats(player({ level: XP.buyFromLevel - 1 })).xp).toBeNull();
    expect(hudStats(player({ level: 4, xp: 3 })).xp).toEqual({
      have: 3,
      need: XP.toLevel[5],
    });
    expect(hudStats(player({ level: PLAYER.maxLevel }))).toMatchObject({
      xp: null,
      topLevel: true,
    });
  });

  it("counts the board's free slots, with or without a unit on the bench to fill them", () => {
    const board = new Array<OwnedUnit | null>(28).fill(null);
    board[3] = unit;
    const bench = [
      unit,
      ...new Array<OwnedUnit | null>(PLAYER.benchSize - 1).fill(null),
    ];
    expect(hudStats(player({ level: 3, board, bench })).board).toEqual({
      fielded: 1,
      max: 3,
      free: 2,
    });
    expect(hudStats(player({ level: 2, board })).board.free).toBe(1);
    expect(hudStats(player({ level: 1, board, bench })).board.free).toBe(0);
  });

  it("labels the free room only in planning, where units can be placed", () => {
    const room = { fielded: 3, max: 5, free: 2 };
    expect(boardFreeLabel(room, "planning")).toBe("+2 free");
    for (const show of ["results", "council", "waiting", "fight"])
      expect(boardFreeLabel(room, show)).toBeNull();
    expect(
      boardFreeLabel({ fielded: 5, max: 5, free: 0 }, "planning"),
    ).toBeNull();
  });

  it("counts the units of the person's side in a fight on the board, which the game filled from the bench", () => {
    const board = new Array<OwnedUnit | null>(28).fill(null);
    board[3] = unit;
    const bench = [
      unit,
      unit,
      ...new Array<OwnedUnit | null>(PLAYER.benchSize - 2).fill(null),
    ];
    const fighting = [unit, { unitId: "gimli", items: [] }] as const;
    expect(
      hudStats(player({ level: 3, board, bench }), fighting).board,
    ).toEqual({ fielded: 2, max: 3, free: 0 });
  });

  it("names the units waiting for a bench slot, oldest first", () => {
    expect(hudStats(player({})).waiting).toEqual([]);
    expect(hudStats(player({ waiting: ["aragorn", "sam"] })).waiting).toEqual([
      "Aragorn",
      "Sam",
    ]);
  });

  it("never shows HP below 0", () => {
    expect([
      hudStats(player({ hp: -4 })).hp,
      hudStats(player({ hp: 37 })).hp,
    ]).toEqual([0, 37]);
  });

  it("reads streaks both ways", () => {
    expect([streakOf(0), streakOf(3), streakOf(-2)]).toEqual([
      null,
      { kind: "win", length: 3 },
      { kind: "loss", length: 2 },
    ]);
  });

  it("makes the timer urgent in its last seconds", () => {
    expect(timerView(null, null)).toBeNull();
    expect(timerView(URGENT_SECONDS + 1, 0.5)).toEqual({
      seconds: URGENT_SECONDS + 1,
      fraction: 0.5,
      urgent: false,
    });
    expect(timerView(URGENT_SECONDS, null)).toEqual({
      seconds: URGENT_SECONDS,
      fraction: 1,
      urgent: true,
    });
  });

  it("shows the One Ring's tier and whether it is worn", () => {
    expect(ringStatus(null)).toBeNull();
    expect(ringStatus({ bearer: null, corruption: 7 })).toEqual({
      corruption: 7,
      tier: "Grip",
      unworn: true,
    });
    expect(ringStatus({ bearer: 4, corruption: 1 })).toEqual({
      corruption: 1,
      tier: "Boon",
      unworn: false,
    });
  });
});

describe("the shop odds", () => {
  it("shows the level's odds and the next level's", () => {
    expect(shopOddsView(player({ level: 5 }))).toEqual({
      rows: [
        {
          label: "5",
          percents: SHOP.odds[4],
          now: true,
          trend: [null, null, null, null, null],
        },
        {
          label: "6",
          percents: SHOP.odds[5],
          now: false,
          trend: ["down", "up", "up", "up", null],
        },
      ],
      note: null,
    });
  });

  it("leaves out the next level when its odds are the same", () => {
    expect(shopOddsView(player({ level: 1 })).rows).toHaveLength(1);
  });

  it("shows only the odds now at the top level", () => {
    expect(shopOddsView(player({ level: PLAYER.maxLevel })).rows).toEqual([
      {
        label: `${PLAYER.maxLevel}`,
        percents: SHOP.odds[PLAYER.maxLevel - 1],
        now: true,
        trend: [null, null, null, null, null],
      },
    ]);
  });

  it("shows the odds a Mirror of Galadriel gives, and says why", () => {
    const view = shopOddsView(
      player({ level: 5, gifts: ["mirror-of-galadriel"] }),
    );
    expect(view.rows.map((r) => r.percents)).toEqual([
      SHOP.odds[5],
      SHOP.odds[6],
    ]);
    expect(view.note).toBe(
      "Mirror of Galadriel: your shop rolls with the odds of level 6.",
    );
    expect(
      shopOddsView(
        player({ level: PLAYER.maxLevel - 1, gifts: ["mirror-of-galadriel"] }),
      ).rows,
    ).toHaveLength(1);
  });
});

describe("the shop odds with a Mirror of Galadriel (game-spec 12, Tooltips)", () => {
  const mirror = (level: number) =>
    player({ level, gifts: ["mirror-of-galadriel"] });

  it("compares the level's own odds with the Mirror's, then the next level's", () => {
    expect(levelOddsView(mirror(7)).rows).toEqual([
      {
        label: "7",
        percents: SHOP.odds[7 - 1],
        now: false,
        trend: [null, null, null, null, null],
      },
      {
        label: "7",
        percents: SHOP.odds[7 - 1 + 1],
        now: true,
        trend: ["down", "down", "down", "up", "up"],
        gift: "Mirror",
      },
      {
        label: "8",
        percents: SHOP.odds[8 - 1 + 1],
        now: false,
        trend: ["down", "down", "down", "up", "up"],
        gift: "Mirror",
      },
    ]);
  });

  it("leaves the level's odds as they are without one, or at the top level", () => {
    for (const p of [player({ level: 7 }), mirror(PLAYER.maxLevel)])
      expect(levelOddsView(p)).toEqual(shopOddsView(p));
  });

  it("leaves out the level's own odds when the Mirror's are the same", () => {
    expect(levelOddsView(mirror(1)).rows.map((r) => [r.label, r.gift])).toEqual([
      ["1", "Mirror"],
      ["2", "Mirror"],
    ]);
  });

  it("keeps the badge to this level, and says why the Mirror adds nothing at the top", () => {
    expect(mirrorOddsView(mirror(7))).toEqual({
      rows: levelOddsView(mirror(7)).rows.slice(0, 2),
      note: null,
    });
    const top = mirrorOddsView(mirror(PLAYER.maxLevel));
    expect(top.rows.map((r) => r.percents)).toEqual([
      SHOP.odds[PLAYER.maxLevel - 1],
    ]);
    expect(top.note).toBe("At level 9 your shop already has the best odds.");
  });
});

describe("the stage tracker", () => {
  it("lists every round of the stage with its type, marking those played, the one on screen and those to come", () => {
    const track = stageTrack(2, 3, (stage, round) =>
      stage === 2 && round === 1 ? "Victory" : round === 2 ? "Defeat" : null,
    );
    expect(track).toHaveLength(roundsInStage(2));
    expect(track.map((n) => n.type)).toEqual(
      track.map((n) => roundType(2, n.round)),
    );
    expect(track.map((n) => n.state)).toEqual([
      "done",
      "done",
      "current",
      ...Array(track.length - 3).fill("next"),
    ]);
    expect(track.slice(0, 3).map((n) => n.outcome)).toEqual([
      "Victory",
      "Defeat",
      null,
    ]);
  });

  it("never shows a result for a round to come", () => {
    expect(
      stageTrack(1, 1, () => "Victory")
        .slice(1)
        .every((n) => n.outcome === null),
    ).toBe(true);
  });
});

const planning = (stage: number, round: number): RoundAt => ({
  stage,
  round,
  type: roundType(stage, round),
  phase: "planning",
});
const row = (view: NonNullable<ReturnType<typeof incomeView>>, label: string) =>
  view.rows.find((r) => r.label === label)?.amounts ?? null;

describe("the gold tooltip's next round", () => {
  it("splits a PvP round into a win and a loss, with the interest on the gold each would leave", () => {
    expect(roundType(2, 1)).toBe("pvp");
    const view = incomeView(player({ gold: 34, streak: 2 }), planning(2, 1))!;
    expect(view.columns).toEqual(["Win", "Loss"]);
    const winGold = INCOME.pvpWin + streakGold(3);
    expect(row(view, "Win")).toEqual([INCOME.pvpWin, 0]);
    expect(row(view, "Streak")).toEqual([streakGold(3), 0]);
    expect(row(view, "Interest")).toEqual([
      interestOn(34 + winGold, []),
      interestOn(34, []),
    ]);
    expect(row(view, "Base income")).toEqual([
      baseIncome(2, 2),
      baseIncome(2, 2),
    ]);
    expect(view.totals).toEqual([
      winGold + interestOn(34 + winGold, []) + baseIncome(2, 2),
      interestOn(34, []) + baseIncome(2, 2),
    ]);
    expect(view.note).toBeNull();
  });

  it("counts the win gold towards the next step of interest", () => {
    const view = incomeView(player({ gold: 39 }), planning(2, 1))!;
    expect(row(view, "Interest")).toEqual([
      interestOn(39 + INCOME.pvpWin, []),
      interestOn(39, []),
    ]);
    expect(row(view, "Interest")![0]).toBeGreaterThan(
      row(view, "Interest")![1]!,
    );
  });

  it("pays loss streak gold only on a loss that carries the streak on", () => {
    const view = incomeView(player({ gold: 0, streak: -3 }), planning(2, 1))!;
    expect(row(view, "Streak")).toEqual([0, streakGold(4)]);
  });

  it("leaves out kinds of gold that bring none", () => {
    const view = incomeView(player({ gold: 5 }), planning(2, 1))!;
    expect(view.rows.map((r) => r.label)).toEqual(["Win", "Base income"]);
  });

  it("gives one column for a PvE round, with its loot", () => {
    expect(roundType(1, 3)).toBe("pve");
    const loot = pveRound(1, 3).loot.gold;
    const view = incomeView(player({ gold: 20 }), planning(1, 3))!;
    expect(view.columns).toHaveLength(1);
    expect(row(view, "Win")).toBeNull();
    expect(row(view, "Loot")).toEqual(loot > 0 ? [loot] : null);
    expect(view.totals).toEqual([
      loot + interestOn(20 + loot, []) + baseIncome(2, 1),
    ]);
  });

  it("adds the Seven's gold for each on the board, double on a Dwarf", () => {
    const board = new Array<OwnedUnit | null>(28).fill(null);
    board[0] = { id: 1, unitId: "sam", star: 1, items: ["ring-of-the-seven"] };
    expect(
      row(incomeView(player({ board }), planning(2, 1))!, "The Seven"),
    ).toEqual([1, 1]);
    board[1] = {
      id: 2,
      unitId: "gimli",
      star: 1,
      items: ["ring-of-the-seven"],
    };
    expect(
      row(incomeView(player({ board }), planning(2, 1))!, "The Seven"),
    ).toEqual([3, 3]);
  });

  it("takes a decided fight's gold from the round's report, in one column, not from the streak that already counts it", () => {
    const at: RoundAt = { stage: 2, round: 1, type: "pvp", phase: "fight" };
    const decided = {
      gold: { win: INCOME.pvpWin, streak: streakGold(3), loot: 0, rings: 0 },
      goesOn: true,
    };
    const view = incomeView(player({ gold: 34, streak: 3 }), at, decided)!;
    expect(view.columns).toHaveLength(1);
    expect(row(view, "Streak")).toEqual([streakGold(3)]);
    expect(row(view, "Win")).toEqual([INCOME.pvpWin]);
    const fight = INCOME.pvpWin + streakGold(3);
    expect(view.totals).toEqual([
      fight + interestOn(34 + fight, []) + baseIncome(2, 2),
    ]);
    expect(
      incomeView(player({ gold: 34, streak: -1 }), at, {
        gold: { win: 0, streak: 0, loot: 0, rings: 0 },
        goesOn: true,
      })!.rows.map((r) => r.label),
    ).toEqual(["Interest", "Base income"]);
  });

  it("counts the Seven on a bench unit that the game moves onto the board before the fight", () => {
    const board = new Array<OwnedUnit | null>(28).fill(null);
    board[0] = { id: 1, unitId: "sam", star: 1, items: [] };
    const bench = new Array<OwnedUnit | null>(PLAYER.benchSize).fill(null);
    bench[2] = { id: 2, unitId: "pippin", star: 1, items: [] };
    bench[4] = {
      id: 3,
      unitId: "merry",
      star: 1,
      items: ["ring-of-the-seven"],
    };
    expect(
      row(
        incomeView(player({ level: 3, board, bench }), planning(2, 1))!,
        "The Seven",
      ),
    ).toEqual([1, 1]);
    expect(
      row(
        incomeView(player({ level: 2, board, bench }), planning(2, 1))!,
        "The Seven",
      ),
    ).toBeNull();
    expect(
      row(
        incomeView(player({ level: 3, board, bench }), {
          ...planning(2, 1),
          phase: "fight",
        })!,
        "The Seven",
      ),
    ).toBeNull();
  });

  it("has nothing for a player who is out, or whom the fight on show knocked out", () => {
    expect(incomeView(player({ placement: 5 }), planning(2, 1))).toBeNull();
    expect(
      incomeView(player({ hp: 0 }), {
        stage: 2,
        round: 1,
        type: "pvp",
        phase: "fight",
      }),
    ).toBeNull();
    expect(
      incomeView(player({}), {
        stage: 2,
        round: 1,
        type: "pvp",
        phase: "over",
      }),
    ).toBeNull();
  });

  it("takes a decided PvE fight's loot and the Seven's gold from the round's report, with the interest on them", () => {
    const loot = pveRound(1, 3).loot.gold + 3;
    const rings = 2;
    const at: RoundAt = { ...planning(1, 3), phase: "fight" };
    const view = incomeView(player({ gold: 25 }), at, {
      gold: { win: 0, streak: 0, loot, rings },
      goesOn: true,
    })!;
    expect(view.columns).toHaveLength(1);
    expect(row(view, "Loot")).toEqual([loot]);
    expect(row(view, "The Seven")).toEqual([rings]);
    expect(row(view, "Interest")).toEqual([interestOn(25 + loot + rings, [])]);
    expect(view.totals).toEqual([
      loot + rings + interestOn(25 + loot + rings, []) + baseIncome(2, 1),
    ]);
  });

  it("pays no interest or base income after the round that ends the game, and says so", () => {
    const at: RoundAt = { stage: 4, round: 2, type: "pvp", phase: "fight" };
    const view = incomeView(player({ gold: 40, streak: 4 }), at, {
      gold: { win: INCOME.pvpWin, streak: streakGold(4), loot: 0, rings: 0 },
      goesOn: false,
    })!;
    expect(view.rows.map((r) => r.label)).toEqual(["Win", "Streak"]);
    expect(view.totals).toEqual([INCOME.pvpWin + streakGold(4)]);
    expect(view.note).toBe(
      "No interest or base income: the game ends with this round.",
    );
  });

  it("pays interest and base income when a Council comes next", () => {
    expect(roundType(2, 4)).toBe("council");
    const view = incomeView(player({ gold: 30 }), planning(2, 3))!;
    expect(row(view, "Interest")).toEqual([3, 3]);
    expect(row(view, "Base income")).toEqual([
      baseIncome(2, 5),
      baseIncome(2, 5),
    ]);
    expect(view.note).toBeNull();
  });

  it("in a Council, has nothing left to pay for the round after it, and says so", () => {
    const view = incomeView(player({ gold: 30, streak: 3 }), {
      stage: 2,
      round: 4,
      type: "council",
      phase: "council",
    })!;
    expect(view.columns).toHaveLength(1);
    expect(view.rows).toEqual([]);
    expect(view.totals).toEqual([0]);
    expect(view.note).toBe(
      "This Council has already paid round 2-5's interest and base income.",
    );
  });
});

describe("the interest steps", () => {
  it("marks the steps the gold reaches", () => {
    const view = interestSteps(player({ gold: 34 }));
    expect(view.steps).toHaveLength(INCOME.maxInterest);
    expect(view.steps.filter((s) => s.reached)).toHaveLength(3);
    expect(view.steps[0]).toEqual({
      at: `${INCOME.goldPerInterest}`,
      gain: "+1",
      reached: true,
    });
    expect(view.note).toBeNull();
    expect(
      interestSteps(player({ gold: 5 })).steps.some((s) => s.reached),
    ).toBe(false);
  });

  it("goes as far as a Treasure of Erebor raises the cap", () => {
    expect(
      interestSteps(player({ gifts: ["treasure-of-erebor"] })).steps,
    ).toHaveLength(interestOn(Number.MAX_SAFE_INTEGER, ["treasure-of-erebor"]));
  });
});

describe("the streak steps", () => {
  it("marks the steps the streak reaches, and what its next result brings", () => {
    const view = streakSteps({ kind: "win", length: 3 });
    expect(view.steps.map((s) => [s.at, s.gain, s.reached])).toEqual([
      ["2–3", "+1", true],
      ["4", "+2", false],
      ["5+", "+3", false],
    ]);
    expect(view.note).toBe(`Your next win brings +${streakGold(4)} gold.`);
  });

  it("says when the next result brings nothing yet", () => {
    expect(streakGold(1)).toBe(0);
    expect(streakSteps({ kind: "loss", length: 0 }).note).toBe(
      "Your next loss brings no streak gold yet.",
    );
    expect(
      streakSteps({ kind: "loss", length: 1 }).steps.every((s) => !s.reached),
    ).toBe(true);
  });
});

describe("the HP tooltip", () => {
  it("leaves out what a loss costs for a player who is out, or when no fight comes", () => {
    expect(
      healthLines(
        player({ hp: 0 }),
        { stage: 2, round: 1, type: "pvp", phase: "fight" },
        30,
      ),
    ).toEqual(["Last round cost you 30 HP."]);
    const ended = {
      gold: { win: 1, streak: 0, loot: 0, rings: 0 },
      goesOn: false,
    };
    expect(
      healthLines(
        player({ hp: 40 }),
        { stage: 4, round: 2, type: "pvp", phase: "fight" },
        0,
        ended,
      ),
    ).toEqual(["Last round cost you no HP."]);
  });

  it("gives what the last round cost", () => {
    expect(healthLines(player({ hp: 60 }), planning(2, 1), 12)).toContain(
      "Last round cost you 12 HP.",
    );
    expect(healthLines(player({ hp: 60 }), planning(2, 1), 0)).toContain(
      "Last round cost you no HP.",
    );
  });

  it("gives what a loss costs: the stage's damage and the survivors'", () => {
    const [low, high] = [
      SURVIVOR_DAMAGE[0],
      SURVIVOR_DAMAGE[SURVIVOR_DAMAGE.length - 1],
    ];
    expect(healthLines(player({ hp: 60 }), planning(3, 1), null).at(-1)).toBe(
      `Losing a fight in stage 3 costs ${stageDamage(3)}, plus ${low} to ${high} for each enemy unit left standing, by its stars.`,
    );
    expect(stageDamage(1)).toBe(0);
    expect(healthLines(player({ hp: 60 }), planning(1, 2), null).at(-1)).toBe(
      `Losing a fight in stage 1 costs ${low} to ${high} for each enemy unit left standing, by its stars.`,
    );
  });

  it("once a stage's last fight is decided, gives what a loss costs in the next stage", () => {
    const decided = {
      gold: { win: 0, streak: 0, loot: 0, rings: 0 },
      goesOn: true,
    };
    const last = roundsInStage(2);
    const survivors = `plus ${SURVIVOR_DAMAGE[0]} to ${SURVIVOR_DAMAGE[SURVIVOR_DAMAGE.length - 1]} for each enemy unit left standing, by its stars.`;
    const at: RoundAt = {
      stage: 2,
      round: last,
      type: roundType(2, last),
      phase: "fight",
    };
    expect(healthLines(player({ hp: 60 }), at, null).at(-1)).toBe(
      `Losing a fight in stage 2 costs ${stageDamage(2)}, ${survivors}`,
    );
    expect(healthLines(player({ hp: 60 }), at, null, decided).at(-1)).toBe(
      `Losing a fight in stage 3 costs ${stageDamage(3)}, ${survivors}`,
    );
  });
});

describe("the level tooltip's next level", () => {
  it("names the round that brings a level XP cannot buy yet", () => {
    const auto = XP.automatic.find((a) => a.level === XP.buyFromLevel)!;
    expect(nextLevelLine(player({ level: XP.buyFromLevel - 1 }))).toBe(
      `Level ${auto.level} comes at round ${auto.stage}-${auto.round}.`,
    );
  });

  it("gives the XP still needed and the Buy XP that would get it", () => {
    const need = xpForNextLevel(4)!;
    const missing = need - 3;
    const buys = Math.ceil(missing / XP.buyAmount);
    expect(nextLevelLine(player({ level: 4, xp: 3 }))).toBe(
      `${missing} XP to level 5: Buy XP ${buys === 1 ? "once" : `${buys} times`}, for ${buys * XP.buyCost} gold.`,
    );
  });

  it("has nothing at the top level", () => {
    expect(nextLevelLine(player({ level: PLAYER.maxLevel }))).toBeNull();
  });
});
