// Star-ups (docs/viewer-spec.md section 4, Star-up): which units of a player's view have just gone up a
// star level, the copies they took, and how far each star-up has got at a time. The scene draws
// them (scene.ts for the unit, its shell and its label, fx.ts for the shards, flash, rings, sparks
// and pillar). No Three.js and no DOM, so it can be tested.

import { boardPlace, type OwnedUnit, type Place, type Star, type UnitId } from '@lotr-tactics/sim';
import { clamp01, easeOut, hash, smooth } from './effects.js';
import { STAR_UP } from './look.js';

/** A player's board and bench, as their view gives them, with whose they are. */
export interface PlayerUnits {
  readonly seat: number;
  readonly board: readonly (OwnedUnit | null)[];
  readonly bench: readonly (OwnedUnit | null)[];
}

/** A copy a merge took: where it stood, or null for one from outside the board and bench, and its id there. */
export interface SpentCopy {
  readonly id: number | null;
  readonly star: Star;
  readonly place: Place | null;
}

/** A merge seen between two views of a player: its kept copy, by its id, and the copies it took. */
export interface Merge {
  readonly id: number;
  readonly unitId: UnitId;
  readonly from: Star;
  readonly to: Star;
  /** Where the kept copy is now. */
  readonly place: Place;
  readonly spent: readonly SpentCopy[];
}

/** A merge playing as a star-up. */
export interface StarUp extends Merge {
  /** When it starts, in seconds of the page's clock. */
  readonly start: number;
  /**
   * Whether a fight plays as it does: no shake or hit-stop, which would read as the fight's. A
   * star-up started in planning turns calm as a fight starts, if its shell hasn't cracked yet.
   */
  calm: boolean;
  /** Reduced motion: the old model fades out as the new one fades in, and nothing else. */
  readonly still: boolean;
  /** Whether its bell can play here: not on another player's board. */
  readonly sound: boolean;
  /** Whether its bell has played. */
  rung: boolean;
}

/** How a view is seen: what is drawn of it, and what plays with it. */
export interface Seeing {
  /**
   * Only the bench is drawn, as while a fight is on screen: a merge whose kept copy is on the board
   * waits until the board is drawn (merges made as the fight phase ends).
   */
  readonly benchOnly: boolean;
  /** A fight plays: no shake or hit-stop. */
  readonly calm: boolean;
  readonly still: boolean;
  readonly sound: boolean;
}

interface Entry {
  readonly unitId: UnitId;
  readonly star: Star;
  readonly place: Place;
}

type Snapshot = Map<number, Entry>;

/** How many 1★ copies a unit at a star level is made of. */
function worth(star: Star): number {
  return star === 1 ? 1 : star === 2 ? 3 : 9;
}

/** Board hexes first, by row then column in the player's perspective, then bench slots. */
function placeOrder(place: Place): number {
  return 'bench' in place ? 1000 + place.bench : place.row * 100 + place.col;
}

function snapshot(view: PlayerUnits): Snapshot {
  const units: Snapshot = new Map();
  view.board.forEach((unit, i) => {
    if (unit !== null) units.set(unit.id, { unitId: unit.unitId, star: unit.star, place: boardPlace(i) });
  });
  view.bench.forEach((unit, bench) => {
    if (unit !== null) units.set(unit.id, { unitId: unit.unitId, star: unit.star, place: { bench } });
  });
  return units;
}

/**
 * The merges between two views' units, in the order of their kept copies' places. A unit whose id
 * is in both at a higher star level is a kept copy. Its spent copies are copies of the same unit gone
 * from the second view at a lower star level than its new one, in the order of their places, as many
 * as make up its new star level; the rest came from outside the board and bench, as 1★ copies.
 */
function diff(before: Snapshot, after: Snapshot): Merge[] {
  const kept: { id: number; now: Entry; from: Star }[] = [];
  for (const [id, now] of after) {
    const was = before.get(id);
    if (was !== undefined && was.unitId === now.unitId && now.star > was.star) kept.push({ id, now, from: was.star });
  }
  if (kept.length === 0) return [];
  kept.sort((a, b) => placeOrder(a.now.place) - placeOrder(b.now.place));
  const gone = [...before].filter(([id]) => !after.has(id)).sort(([, a], [, b]) => placeOrder(a.place) - placeOrder(b.place));
  const used = new Set<number>();
  return kept.map(({ id, now, from }) => {
    let need = worth(now.star) - worth(from);
    const spent: SpentCopy[] = [];
    for (const [goneId, copy] of gone) {
      if (need === 0) break;
      if (used.has(goneId) || copy.unitId !== now.unitId || copy.star >= now.star || worth(copy.star) > need) continue;
      used.add(goneId);
      need -= worth(copy.star);
      spent.push({ id: goneId, star: copy.star, place: copy.place });
    }
    for (; need > 0; need--) spent.push({ id: null, star: 1, place: null });
    return { id, unitId: now.unitId, from, to: now.star, place: now.place, spent };
  });
}

/** The merges between two views of a player's units; none between views of different players. */
export function findMerges(before: PlayerUnits, after: PlayerUnits): Merge[] {
  return before.seat === after.seat ? diff(snapshot(before), snapshot(after)) : [];
}

/**
 * The star-ups playing in the views of a player's board and bench drawn one after another: each view
 * is compared with the last, if it is of the same player, and the merges between them play, keyed
 * by their kept copies' ids so a view drawn again carries them on.
 */
export class StarUps {
  private last: { readonly seat: number; readonly units: Snapshot } | null = null;
  private readonly byId = new Map<number, StarUp>();
  /** The person's own last view, whichever board is drawn, for their merges' bells. */
  private own: { readonly view: PlayerUnits; readonly units: Snapshot } | null = null;
  /** The person's merges whose bells haven't rung: their kept copies' ids, and their new star levels. */
  private readonly owed = new Map<number, Star>();
  /** Bells owed to ring at once: a merge whose kept copy merged again before its bell. */
  private readonly due: Star[] = [];
  /** The kept copies of the drawn player's merges waiting for the board to be drawn. */
  private readonly held = new Set<number>();
  /** When the next star-up can start, so star-ups found one view after another still start 0.25 s apart. */
  private nextStart = -Infinity;
  /** The star-ups started and not yet over, in the order they start. */
  readonly list: StarUp[] = [];

  /**
   * A view of a player's board and bench is drawn at `now`, in seconds. Merges since the last view
   * of the same player start: at once, or 0.25 s apart in the order of their places when there are
   * several. A star-up whose kept copy is gone, or at another star level, stops. A view of another
   * player starts nothing and stops every star-up.
   */
  see(view: PlayerUnits, now: number, seeing: Seeing): void {
    const after = snapshot(view);
    const last = this.last;
    if (last === null || last.seat !== view.seat) {
      this.stopAll();
      this.last = { seat: view.seat, units: after };
      return;
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const starUp = this.list[i]!;
      if (after.get(starUp.id)?.star !== starUp.to) this.remove(i);
      // Before its crack, no hit-stop has held it, so turning calm moves nothing already played.
      else if (seeing.calm && !starUp.calm && now - starUp.start < STAR_UP.crack.at) starUp.calm = true;
    }
    this.held.clear();
    const merges = diff(last.units, after);
    // A merge kept on the board is one made as the fight phase ends: the merges on the bench made
    // with it wait for the board too, so they all play in the order of their places.
    const waiting = seeing.benchOnly && merges.some((merge) => !('bench' in merge.place));
    for (const merge of merges) {
      if (waiting) {
        // Not drawn yet: compared again, as it was, with the next view, until the board is drawn.
        after.set(merge.id, last.units.get(merge.id)!);
        for (const copy of merge.spent) if (copy.id !== null) after.set(copy.id, last.units.get(copy.id)!);
        this.held.add(merge.id);
        continue;
      }
      const old = this.byId.get(merge.id);
      if (old !== undefined) this.remove(this.list.indexOf(old));
      const start = Math.max(now, this.nextStart);
      this.nextStart = start + STAR_UP.stagger;
      const starUp: StarUp = { ...merge, start, calm: seeing.calm, still: seeing.still, sound: seeing.sound, rung: false };
      this.byId.set(merge.id, starUp);
      this.list.push(starUp);
    }
    this.last = { seat: view.seat, units: after };
  }

  /**
   * The person's own view, given whichever board is drawn and before it is: their merges since
   * their last view owe a bell. One whose star-up plays on their board rings at its swap or crack;
   * one that can't be shown, or whose star-up ends before then, rings at once.
   */
  hear(view: PlayerUnits): void {
    if (this.own?.view === view) return;
    const after = snapshot(view);
    const own = this.own;
    this.own = { view, units: after };
    if (own === null || own.view.seat !== view.seat) {
      this.owed.clear();
      this.due.length = 0;
      return;
    }
    for (const merge of diff(own.units, after)) {
      const owed = this.owed.get(merge.id);
      if (owed !== undefined) this.due.push(owed);
      this.owed.set(merge.id, merge.to);
    }
  }

  /** Forgets the last view, as for a new game, and stops every star-up. */
  forget(): void {
    this.stopAll();
    this.last = null;
    this.own = null;
    this.owed.clear();
    this.due.length = 0;
  }

  /** The star-up of a kept copy, if one is playing or waiting to. */
  of(id: number): StarUp | undefined {
    return this.byId.get(id);
  }

  /** Ends a kept copy's star-up at once, as when it is dragged. */
  end(id: number): void {
    const starUp = this.byId.get(id);
    if (starUp !== undefined) this.remove(this.list.indexOf(starUp));
  }

  /** Drops the star-ups that are over at `now`. */
  update(now: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) if (now - this.list[i]!.start >= starUpLength(this.list[i]!)) this.remove(i);
  }

  /**
   * The bells due by `now` that haven't played, each once: the new star levels, in `out`. Each of
   * the person's merges rings once: at its star-up's swap or crack, or at once when none plays it
   * there or will, as for one ended early or one made while another player's board is drawn.
   */
  bellsInto(out: Star[], now: number): Star[] {
    out.length = 0;
    out.push(...this.due);
    this.due.length = 0;
    for (const starUp of this.list) {
      if (starUp.rung || !starUp.sound || now - starUp.start < bellAt(starUp)) continue;
      starUp.rung = true;
      if (this.owed.get(starUp.id) !== starUp.to) continue;
      this.owed.delete(starUp.id);
      out.push(starUp.to);
    }
    const ownDrawn = this.last !== null && this.own !== null && this.last.seat === this.own.view.seat;
    for (const [id, star] of this.owed) {
      const starUp = this.byId.get(id);
      if (ownDrawn && ((starUp !== undefined && starUp.sound && !starUp.rung && starUp.to === star) || this.held.has(id))) continue;
      this.owed.delete(id);
      out.push(star);
    }
    return out;
  }

  private remove(i: number): void {
    const [starUp] = this.list.splice(i, 1);
    if (starUp !== undefined) this.byId.delete(starUp.id);
  }

  private stopAll(): void {
    this.list.length = 0;
    this.byId.clear();
    this.held.clear();
  }
}

/** How long the hit-stop holds a star-up: at 3★, unless a fight plays or motion is reduced. */
function hitStop(starUp: StarUp): number {
  return starUp.to === 3 && !starUp.calm && !starUp.still ? STAR_UP.crack.hitStop : 0;
}

/** When the new model takes the old one's place, in seconds of the star-up after the hit-stop. */
function swapAt(starUp: StarUp): number {
  return starUp.to === 3 ? STAR_UP.crack.at : STAR_UP.swap;
}

/** When a star-up's bell plays, in seconds from its start: at a 2★ swap, as a 3★ shell cracks off, or at once under reduced motion. */
export function bellAt(starUp: StarUp): number {
  if (starUp.still) return 0;
  return starUp.to === 3 ? STAR_UP.crack.at + hitStop(starUp) : STAR_UP.swap;
}

/** How long a star-up lasts, in seconds, its hit-stop included. */
export function starUpLength(starUp: StarUp): number {
  if (starUp.still) return STAR_UP.still.seconds;
  const big = starUp.to === 3;
  const tier = big ? 3 : 2;
  const { medal, rings } = STAR_UP;
  const after = Math.max(
    STAR_UP.spring.seconds,
    STAR_UP.glow.seconds,
    STAR_UP.flash.seconds,
    rings.gap * (rings[tier].length - 1) + rings.seconds + (rings[tier].length > 1 ? rings.later : 0),
    medal.seconds[tier] / 2 + medal.raySeconds[tier],
    big ? Math.max(STAR_UP.pillar.seconds, STAR_UP.crack.seconds) : 0,
  );
  return swapAt(starUp) + hitStop(starUp) + after;
}

/** A star-up at a moment: what is live, and how far through. -1 is for a piece not live. */
export interface StarUpFrame {
  /** Seconds of the star-up after its hit-stop, which holds it: what its pieces follow. */
  local: number;
  /** How long its hit-stop has held it so far, which holds its unit's idle too. */
  held: number;
  /** The star level the unit's model is drawn at, and the medallion's badge. */
  star: Star;
  badge: Star;
  /** How far the unit is squashed: its height times 1 − `squash`, its width times 1 + half of it. Negative stretches it. */
  squash: number;
  /** How strongly the unit's model glows, in the star-up's colour. */
  glow: number;
  /** Under reduced motion, the old model's opacity, or -1 when it isn't drawn; and the new one's. */
  oldFade: number;
  newFade: number;
  /** The shell's size, times the model's, or -1; how opaque it is, and how brightly lit from within. */
  shell: number;
  shellOpacity: number;
  shellGlow: number;
  /** The medallion's turn in degrees and its size; its rays' opacity, size and turn in degrees. */
  medalTurn: number;
  medalPop: number;
  rays: number;
  raysScale: number;
  raysTurn: number;
  /** How far the camera shakes. */
  shake: number;
  /** How far through the flash, each ring, the pillar and the crack's shards are, or -1. */
  flash: number;
  readonly rings: [number, number];
  pillar: number;
  crack: number;
  /** Seconds since the hammer blow's sparks flew, while they fly, or -1. */
  sparks: number;
  /** Whether any of the spent copies' shards are still on their way. */
  gathering: boolean;
}

export function newStarUpFrame(): StarUpFrame {
  return {
    local: 0,
    held: 0,
    star: 1,
    badge: 1,
    squash: 0,
    glow: 0,
    oldFade: -1,
    newFade: 1,
    shell: -1,
    shellOpacity: 0,
    shellGlow: 0,
    medalTurn: 0,
    medalPop: 1,
    rays: 0,
    raysScale: 1,
    raysTurn: 0,
    shake: 0,
    flash: -1,
    rings: [-1, -1],
    pillar: -1,
    crack: -1,
    sparks: -1,
    gathering: false,
  };
}

/** How far through a piece that starts at `at` and lasts `seconds` is at `time`: 0 to 1, or -1 outside it. */
function share(time: number, at: number, seconds: number): number {
  const x = (time - at) / seconds;
  return x >= 0 && x < 1 ? x : -1;
}

/** A spring's swing, up and back, dying away: from 0 at the start to 0 at the end. */
function springWave(x: number): number {
  return Math.sin(x * Math.PI * 2) * (1 - x) ** 1.6;
}

/** The highest `springWave` swings, so a spring goes up by just as much as it says. */
const SPRING_PEAK = (() => {
  let peak = 0;
  for (let i = 0; i <= 1000; i++) peak = Math.max(peak, springWave(i / 1000));
  return peak;
})();

/** A star-up at `now`, in seconds of the page's clock, written into `out`. */
export function starUpInto(out: StarUpFrame, starUp: StarUp, now: number): StarUpFrame {
  const t = now - starUp.start;
  const big = starUp.to === 3;
  const tier = big ? 3 : 2;
  out.squash = 0;
  out.glow = 0;
  out.oldFade = -1;
  out.newFade = 1;
  out.shell = -1;
  out.shellOpacity = 0;
  out.shellGlow = 0;
  out.medalTurn = 0;
  out.medalPop = 1;
  out.rays = 0;
  out.raysScale = 1;
  out.raysTurn = 0;
  out.shake = 0;
  out.flash = -1;
  out.rings[0] = out.rings[1] = -1;
  out.pillar = -1;
  out.crack = -1;
  out.sparks = -1;
  out.gathering = false;
  out.held = 0;
  out.local = t;
  if (starUp.still) {
    // The new model fades in over the old one, and the medallion swaps, once it has started.
    const x = clamp01(t / STAR_UP.still.seconds);
    const on = t >= 0;
    out.star = on ? starUp.to : starUp.from;
    out.badge = out.star;
    out.oldFade = on ? 1 - x : -1;
    out.newFade = on ? x : 1;
    return out;
  }

  // The hit-stop holds everything at the moment the shell would crack, then lets it go on.
  const stop = STAR_UP.crack.at;
  const hold = hitStop(starUp);
  const local = big && t >= stop ? (t < stop + hold ? stop : t - hold) : t;
  out.local = local;
  out.held = big ? Math.min(hold, Math.max(0, t - stop)) : 0;
  const swap = swapAt(starUp);
  const swapped = big ? t >= stop + hold : local >= swap;
  const after = local - swap;
  out.star = swapped ? starUp.to : starUp.from;
  const { shards } = STAR_UP;
  out.gathering = local >= 0 && local < shards.delay + shards.seconds[tier];

  if (!swapped) {
    out.badge = starUp.from;
    if (!big) {
      // It braces as the shards land, and glows.
      const { brace } = STAR_UP;
      const e = clamp01((local - brace.at) / brace.seconds) ** 2;
      out.squash = brace.squash * e;
      out.glow = brace.glow * e;
    } else if (local >= STAR_UP.shell.at) {
      const { shell, blow } = STAR_UP;
      const x = clamp01((local - shell.at) / shell.seconds);
      out.shell = shell.from - (shell.from - shell.to) * easeOut(x);
      out.shellOpacity = x;
      const pulse = share(local, blow.at, blow.pulseSeconds);
      out.shellGlow = shell.glow + (pulse < 0 ? 0 : (blow.pulse - shell.glow) * (1 - pulse));
      const squash = share(local, blow.at, blow.seconds);
      if (squash >= 0) out.squash = blow.squash * Math.sin(squash * Math.PI);
      const sparks = local - blow.at;
      if (sparks >= 0 && sparks < blow.sparkSeconds) out.sparks = sparks;
      const shake = share(local, blow.at, blow.shakeSeconds);
      if (shake >= 0 && !starUp.calm) out.shake = blow.shake * (1 - shake) ** 2;
    }
    return out;
  }

  // The new model lets go of its squash, springs up and settles, glowing as it fades.
  const spring = share(after, 0, STAR_UP.spring.seconds);
  if (spring >= 0) {
    const { from, up } = STAR_UP.spring[tier];
    out.squash = from * (1 - clamp01(spring / 0.15)) ** 2 - (up * springWave(spring)) / SPRING_PEAK;
  }
  const glow = share(after, 0, STAR_UP.glow.seconds);
  if (glow >= 0) out.glow = STAR_UP.glow[tier] * (1 - glow) ** 2;
  out.flash = share(after, 0, STAR_UP.flash.seconds);
  const { rings } = STAR_UP;
  for (let i = 0; i < rings[tier].length; i++) out.rings[i] = share(after, i * rings.gap, rings.seconds + (i > 0 ? rings.later : 0));
  if (big) {
    out.pillar = share(after, 0, STAR_UP.pillar.seconds);
    out.crack = share(after, 0, STAR_UP.crack.seconds);
    const shake = share(after, 0, STAR_UP.crack.shakeSeconds);
    if (shake >= 0 && !starUp.calm) out.shake = STAR_UP.crack.shake * (1 - shake) ** 2;
  }

  // The medallion turns edge-on, swaps its badge and turns back, with a burst of rays from the swap.
  const { medal } = STAR_UP;
  const { turn, pop, rays } = medal[tier];
  const seconds = medal.seconds[tier];
  const m = after / seconds;
  if (m < 0.5) {
    out.badge = starUp.from;
    out.medalTurn = smooth(m * 2) * turn;
    out.medalPop = 1 + pop * smooth(m * 2);
  } else {
    out.badge = starUp.to;
    if (m < 1) {
      const back = easeOut(m * 2 - 1);
      out.medalTurn = -90 * (1 - back);
      out.medalPop = 1 + pop * (1 - back);
    }
  }
  const ray = share(after, seconds / 2, medal.raySeconds[tier]);
  if (ray >= 0) {
    out.rays = 0.95 * (1 - ray);
    out.raysScale = 0.3 + rays * easeOut(ray);
    out.raysTurn = 40 * ray;
  }
  return out;
}

/**
 * How far through its flight one of a spent copy's shards is at `local`, a star-up's own seconds
 * (StarUpFrame.local): 0 to 1, or -1 before it sets off and once it has landed. Each sets off up to
 * STAR_UP.shards.delay after the first.
 */
export function shardShare(starUp: StarUp, local: number, copy: number, shard: number): number {
  const { shards } = STAR_UP;
  return share(local, hash(copy * 13.1 + shard, 4.7) * shards.delay, shards.seconds[starUp.to === 3 ? 3 : 2]);
}

/** The star level a unit's view drawn at `now` shows: its old one until its star-up's swap. */
export function drawnStar(starUp: StarUp | undefined, star: Star, now: number, frame: StarUpFrame): Star {
  return starUp === undefined || starUp.to !== star ? star : starUpInto(frame, starUp, now).star;
}
