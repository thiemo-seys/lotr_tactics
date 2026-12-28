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
  levelOddsView,
  mirrorOddsView,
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

const ROUND_SHORT = { council: "Council", pvp: "PvP", pve: "PvE" } as const;
const ROUND_BANNERS = {
  council: "Council of Elrond",
  pvp: "Player fight",
  pve: "Monster fight",
} as const;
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
  private readonly boardFree = this.pill("board").querySelector(
    ".free",
  ) as HTMLElement;
  private readonly ring = this.pill("ring-status");
  private readonly mountDoom = element("mount-doom");
  private drained = -1;
  private drawn: { state: unknown; step: string } = { state: null, step: "" };
  private readonly tracked = { stage: -1, round: -1, outcomes: -1 };

  private readonly badges: Readonly<Record<BadgedPiece, HTMLElement>> = {
    reroll: giftBadge(element("reroll"), false),
    level: giftBadge(this.pill("level"), true),
    gold: giftBadge(this.pill("gold"), true),
  };
  private badged = "";

  constructor(private readonly flow: PlayFlow) {
    dropdown(element("settings"), element("settings-panel"), {
      home: () => element(element("menu").hidden ? "settings" : "profile-open"),
    });
    for (const piece of ["reroll", "level", "gold"] as const) {
      setTip(this.badges[piece], () => {
        const shown = flow.shownView().me;
        const badge = giftBadges(shown.gifts).find(
          (b) => b.piece === piece,
        );
        return badge === undefined
          ? null
          : giftBadgeTip(badge, mirrorOddsView(shown));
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
      const odds = levelOddsView(me());
      const lines = [
        ...(next === null ? [] : [next]),
        ...(odds.note === null ? [] : [odds.note]),
      ];
      return { ...textTip(`Level ${s.level}`, ...lines), odds: odds.rows };
    });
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

  render(now: number, nudging = false): void {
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
        el("span", "round-banner", el("b", "", `${stage}-${round}`), ` · ${ROUND_BANNERS[type]}`),
      ]);
    }

    const timer = timerView(flow.secondsLeft(now), flow.timerShare(now));
    const untimed = timer === null && flow.show.kind === "planning" && flow.state!.step.ms === null;
    show(this.timer, timer !== null || untimed);
    toggle(this.timer, "untimed", untimed);
    toggle(this.timer, "nudge", untimed && nudging);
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

function roundNode(stage: number, node: StageNode): HTMLElement {
  const item = el(
    "li",
    `round-node ${node.type} ${node.state}${node.outcome === null ? "" : ` ${node.outcome.toLowerCase()}`}`,
    el("span", "round-icon", icon(ROUND_ICONS[node.type])),
    node.outcome === null || node.state === "current"
      ? null
      : el("span", "round-result", icon(OUTCOME_ICONS[node.outcome])),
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
