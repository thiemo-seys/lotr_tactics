// The play page's HUD (docs/game-spec.md section 12): at the top, HP, the streak and the One Ring's
// status, with the stage tracker in the middle, the stage's rounds as icons by type; at the bottom,
// by the shop, the level with its XP and the board count, gold and a timer that drains and turns
// urgent. While the person's fight plays, the stats are as they were in its round's planning
// (PlayFlow.shownView), and the tracker shows its round's result only once its results do.

import { GIFTS, RING, roundType } from "@lotr-tactics/sim";
import BRAND from "../brand.json";
import type { PlayFlow } from "../flow.js";
import {
  ROUND_NAMES,
  boardFreeLabel,
  healthLines,
  hudStats,
  incomeView,
  nextLevelLine,
  plural,
  ringStatus,
  shopOddsView,
  stageTrack,
  timerView,
  type HudStats,
  type StageNode,
} from "../hud.js";
import { ROUND_ICONS } from "../icons.js";
import { giftBadges, type BadgedPiece } from "../gifts.js";
import {
  actionTip,
  giftBadgeTip,
  goldTip,
  ringTip,
  streakTip,
  textTip,
} from "../tips.js";
import { el, icon, rebuild, setText, show, toggle } from "../ui/dom.js";
import { dropdown } from "../ui/dropdown.js";
import { setTip } from "../ui/tooltip.js";

/** The round type at the end of the tracker, and what the banner under the round on screen calls it. */
const ROUND_SHORT = { council: "Council", pvp: "PvP", pve: "PvE" } as const;
const ROUND_BANNERS = {
  council: "Council of Elrond",
  pvp: "Player fight",
  pve: "Monster fight",
} as const;
/** What a Council round adds to its name; a fight's name says it all. */
const ROUND_HINTS = {
  council: "Pick a unit and the item it brings, the lowest HP first.",
  pvp: null,
  pve: null,
} as const;

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class HudBar {
  private readonly round = element("round");
  private readonly timer = element("timer");
  private readonly seconds = this.timer.querySelector(
    ".seconds",
  ) as HTMLElement;
  private readonly drain = this.timer.querySelector(".drain i") as HTMLElement;
  private readonly stats = element("stats");
  private readonly playerBar = element("player-bar");
  private readonly pill = (name: string) => element(`stat-${name}`);
  private readonly value = (name: string) =>
    this.pill(name).querySelector(".value") as HTMLElement;
  private readonly xpText = this.pill("level").querySelector(
    ".xp-text",
  ) as HTMLElement;
  private readonly xpBar = this.pill("level").querySelector(
    ".xp-bar i",
  ) as HTMLElement;
  /** The board count's "+1 free", shown while the board has room in planning. */
  private readonly boardFree = this.pill("board").querySelector(
    ".free",
  ) as HTMLElement;
  private readonly ring = this.pill("ring-status");
  private readonly mountDoom = element("mount-doom");
  /** The drain bar's width in steps of half a percent, to write it only when it moves. */
  private drained = -1;
  /** The state the stats were last drawn from: they change only with a new state or step. */
  private drawn: { state: unknown; step: string } = { state: null, step: "" };
  /**
   * The round the stage tracker was last drawn for, and how many results had been shown then: it
   * changes only with one of them, so other frames, a fight's among them, don't work it out again.
   */
  private readonly tracked = { stage: -1, round: -1, outcomes: -1 };

  /**
   * The brooch badges on the pieces lasting Gifts change: Reroll, the level and the gold, each in the
   * colour of the highest tier among its Gifts, naming them when hovered (game-spec section 12, Gift badges).
   */
  private readonly badges: Readonly<Record<BadgedPiece, HTMLElement>> = {
    reroll: giftBadge(element("reroll"), false),
    level: giftBadge(this.pill("level"), true),
    gold: giftBadge(this.pill("gold"), true),
  };
  /** The badges' Gifts as last drawn. */
  private badged = "";

  constructor(private readonly flow: PlayFlow) {
    dropdown(element("hud-menu"), element("hud-menu-list"));
    for (const piece of ["reroll", "level", "gold"] as const) {
      setTip(this.badges[piece], () => {
        const badge = giftBadges(flow.shownView().me.gifts).find(
          (b) => b.piece === piece,
        );
        return badge === undefined ? null : giftBadgeTip(badge);
      });
    }
    const me = () => flow.shownView().me;
    setTip(this.pill("hp"), () => {
      const view = flow.shownView();
      return textTip(
        "Health",
        ...healthLines(view.me, view, flow.lastTaken(), flow.decidedFight()),
      );
    });
    setTip(this.pill("gold"), () => {
      const view = flow.shownView();
      const income = incomeView(view.me, view, flow.decidedFight());
      return income === null ? null : goldTip(income);
    });
    setTip(this.pill("level"), () => {
      const s = this.shownStats();
      const next = nextLevelLine(me());
      const odds = shopOddsView(me());
      const lines = [
        ...(next === null ? [] : [next]),
        ...(odds.note === null ? [] : [odds.note]),
      ];
      return { ...textTip(`Level ${s.level}`, ...lines), odds: odds.rows };
    });
    // The board count sits in the level's tile but has no tooltip (game-spec section 12, Tooltips):
    // a tip that is always empty keeps the level's from opening over it.
    setTip(this.pill("board"), () => null);
    setTip(this.pill("waiting"), () => {
      const { waiting } = this.shownStats();
      return waiting.length === 0
        ? null
        : textTip(
            "Waiting for the bench",
            `No room on your bench for ${waiting.join(", ")}.`,
          );
    });
    setTip(this.pill("streak"), () => {
      const streak = this.shownStats().streak;
      return streak === null ? null : streakTip(streak);
    });
    setTip(this.ring, () => {
      const ring = flow.planningRing(flow.shownView());
      return ring === null ? null : ringTip(ring.corruption);
    });
    setTip(
      this.mountDoom,
      actionTip(
        "Mount Doom",
        `Throw the One Ring into Mount Doom: a Hobbit bearer can, once Hobbits have carried it through ${RING.destroy.hobbitFights} fights. You gain ${RING.destroy.gold} gold and ${plural(RING.destroy.combinedItems, "random combined item")}. Every ring of the Three and the Nine goes with it, yours included.`,
        null,
      ),
    );
  }

  render(now: number): void {
    const { flow } = this;
    show(this.stats, flow.inGame);
    show(this.playerBar, flow.inGame);
    const { tracked } = this;
    if (!flow.inGame) {
      rebuild(this.round, "title", () => [
        el("span", "brand", icon("one-ring"), BRAND.name),
      ]);
      tracked.stage = -1;
      show(this.timer, false);
      return;
    }
    const { stage, round } = flow.shownRound();
    // A round's result shows once its results have been shown (PlayFlow.outcome), as the HUD's stats
    // do (PlayFlow.shownView), so the person's fight doesn't give it away while it plays.
    if (
      stage !== tracked.stage ||
      round !== tracked.round ||
      flow.outcomesShown !== tracked.outcomes
    ) {
      tracked.stage = stage;
      tracked.round = round;
      tracked.outcomes = flow.outcomesShown;
      const type = roundType(stage, round);
      const track = stageTrack(stage, round, (s, r) => flow.outcome(s, r));
      rebuild(this.round, JSON.stringify([stage, track]), () => [
        el(
          "span",
          "stage-label",
          el("span", "stage-eyebrow", "Stage"),
          el("span", "stage-number", String(stage)),
        ),
        el(
          "ol",
          "stage-rounds",
          ...track.map((node) => roundNode(stage, node)),
        ),
        el(
          "span",
          `round-type ${type}`,
          icon(ROUND_ICONS[type]),
          ROUND_SHORT[type],
        ),
      ]);
    }

    const timer = timerView(flow.secondsLeft(now), flow.timerShare(now));
    show(this.timer, timer !== null);
    if (timer !== null) {
      setText(this.seconds, `${timer.seconds}`);
      toggle(this.timer, "urgent", timer.urgent);
      const drained = Math.round(timer.fraction * 200);
      if (drained !== this.drained) {
        this.drained = drained;
        this.drain.style.width = `${drained / 2}%`;
      }
    }

    const view = flow.shownView();
    if (this.drawn.state === view && this.drawn.step === flow.show.kind) return;
    this.drawn = { state: view, step: flow.show.kind };
    const s = this.shownStats();
    setText(this.value("hp"), `${s.hp}`);
    toggle(this.pill("hp"), "low", s.hp <= 30);
    setText(this.value("gold"), `${s.gold}`);
    setText(this.value("level"), `${s.level}`);
    setText(
      this.xpText,
      s.xp !== null
        ? `${s.xp.have}/${s.xp.need} XP`
        : s.topLevel
          ? "Top level"
          : "Level",
    );
    show(this.xpBar.parentElement!, s.xp !== null);
    if (s.xp !== null) {
      const width = `${Math.min(100, (100 * s.xp.have) / s.xp.need)}%`;
      if (this.xpBar.style.width !== width) this.xpBar.style.width = width;
    }
    setText(this.value("board"), `${s.board.fielded}/${s.board.max}`);
    const free = boardFreeLabel(s.board, flow.show.kind);
    toggle(this.pill("board"), "has-free", free !== null);
    show(this.boardFree, free !== null);
    if (free !== null) setText(this.boardFree, free);
    show(this.pill("waiting"), s.waiting.length > 0);
    setText(this.value("waiting"), `${s.waiting.length}`);
    const streak = this.pill("streak");
    show(streak, s.streak !== null);
    if (s.streak !== null) {
      toggle(streak, "win", s.streak.kind === "win");
      toggle(streak, "loss", s.streak.kind === "loss");
      setText(this.value("streak"), `${s.streak.length}`);
    }

    const ring = ringStatus(flow.planningRing(view));
    show(this.ring, ring !== null);
    if (ring !== null) {
      setText(this.value("ring-status"), `${ring.corruption}`);
      setText(
        this.ring.querySelector(".ring-tier")!,
        ` · ${ring.tier}${ring.unworn ? " · unworn" : ""}`,
      );
      this.ring.dataset.tier = ring.tier.toLowerCase();
    }
    show(
      this.mountDoom,
      flow.show.kind === "planning" && flow.check({ type: "destroyRing" }).ok,
    );

    const badges = giftBadges(view.me.gifts);
    const badged = JSON.stringify(badges);
    if (badged !== this.badged) {
      this.badged = badged;
      for (const piece of ["reroll", "level", "gold"] as const) {
        const badge = badges.find((b) => b.piece === piece);
        const element = this.badges[piece];
        show(element, badge !== undefined);
        if (badge === undefined) continue;
        element.className = `gift-badge tier-${badge.tier}`;
        element.setAttribute(
          "aria-label",
          `Changed by ${badge.gifts.map((id) => GIFTS[id].name).join(" and ")}`,
        );
      }
    }
  }

  /** The person's stats as shown: during their fight, from its planning, with the units that fight on the board. */
  private shownStats(): HudStats {
    const { flow } = this;
    return hudStats(
      flow.shownView().me,
      flow.show.kind === "fight" ? flow.trackedTeam().board : null,
    );
  }
}

const OUTCOME_ICONS = {
  Victory: "ready",
  Defeat: "cross",
  Draw: "level",
} as const;

/**
 * A round in the stage tracker: its type's icon in the type's colour, marked as played, on screen or
 * to come, with the person's result. The round on screen carries a banner under it with its number
 * and type.
 */
function roundNode(stage: number, node: StageNode): HTMLElement {
  const item = el(
    "li",
    `round-node ${node.type} ${node.state}${node.outcome === null ? "" : ` ${node.outcome.toLowerCase()}`}`,
    el("span", "round-icon", icon(ROUND_ICONS[node.type])),
    node.outcome === null || node.state === "current"
      ? null
      : el("span", "round-result", icon(OUTCOME_ICONS[node.outcome])),
    node.state === "current"
      ? el(
          "span",
          "round-banner",
          el("b", "", `${stage}-${node.round}`),
          ` · ${ROUND_BANNERS[node.type]}`,
        )
      : null,
  );
  item.tabIndex = 0;
  const when =
    node.state === "done"
      ? "Played."
      : node.state === "current"
        ? "This round."
        : "To come.";
  item.setAttribute(
    "aria-label",
    `Round ${stage}-${node.round}: ${ROUND_NAMES[node.type]}. ${when}${node.outcome === null ? "" : ` ${node.outcome}.`}`,
  );
  // Whether it is played, on now or to come shows in how it is drawn, so the tip leaves it out.
  // The banner's words, which only the current round's node shows.
  setTip(
    item,
    textTip(
      `Round ${stage}-${node.round} · ${ROUND_BANNERS[node.type]}`,
      ...(ROUND_HINTS[node.type] === null ? [] : [ROUND_HINTS[node.type]!]),
      ...(node.outcome === null ? [] : [`${node.outcome}.`]),
    ),
  );
  return item;
}

/**
 * A brooch badge on the corner of a HUD piece, hidden until a lasting Gift changes the piece. On a
 * button, a click on the badge is the badge's, not the button's, and it takes no focus of its own,
 * since a button holds nothing focusable.
 */
function giftBadge(piece: HTMLElement, focusable: boolean): HTMLElement {
  const badge = el("span", "gift-badge", icon("brooch"));
  badge.hidden = true;
  badge.setAttribute("role", "img");
  if (focusable) badge.tabIndex = 0;
  else {
    badge.dataset.sound = "own";
    badge.addEventListener("click", (event) => {
      event.stopPropagation();
      event.preventDefault();
    });
  }
  piece.append(badge);
  return badge;
}
