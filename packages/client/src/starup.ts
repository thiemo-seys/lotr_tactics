import { boardPlace, copiesIn, type OwnedUnit, type Place, type Star, type UnitId } from '@lotr-tactics/sim';
import { clamp01, easeOut, hash, smooth } from './effects.js';
import { STAR_UP } from './look.js';

export interface PlayerUnits {
  readonly seat: number;
  readonly board: readonly (OwnedUnit | null)[];
  readonly bench: readonly (OwnedUnit | null)[];
}

export interface SpentCopy {
  readonly id: number | null;
  readonly star: Star;
  readonly place: Place | null;
}

export interface Merge {
  readonly id: number;
  readonly unitId: UnitId;
  readonly from: Star;
  readonly to: Star;
  readonly place: Place;
  readonly spent: readonly SpentCopy[];
}

export interface StarUp extends Merge {
  readonly start: number;
  calm: boolean;
  readonly still: boolean;
  rung: boolean;
}

export interface Seeing {
  readonly benchOnly: boolean;
  readonly calm: boolean;
  readonly still: boolean;
}

interface Entry {
  readonly unitId: UnitId;
  readonly star: Star;
  readonly place: Place;
}

type Snapshot = Map<number, Entry>;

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
    let need = copiesIn(now.star) - copiesIn(from);
    const spent: SpentCopy[] = [];
    for (const [goneId, copy] of gone) {
      if (need === 0) break;
      if (used.has(goneId) || copy.unitId !== now.unitId || copy.star >= now.star || copiesIn(copy.star) > need) continue;
      used.add(goneId);
      need -= copiesIn(copy.star);
      spent.push({ id: goneId, star: copy.star, place: copy.place });
    }
    for (; need > 0; need--) spent.push({ id: null, star: 1, place: null });
    return { id, unitId: now.unitId, from, to: now.star, place: now.place, spent };
  });
}

export function findMerges(before: PlayerUnits, after: PlayerUnits): Merge[] {
  return before.seat === after.seat ? diff(snapshot(before), snapshot(after)) : [];
}

export class StarUps {
  private last: { readonly seat: number; readonly units: Snapshot } | null = null;
  private readonly byId = new Map<number, StarUp>();
  private own: { readonly view: PlayerUnits; readonly units: Snapshot } | null = null;
  private readonly owed = new Map<number, Star>();
  private readonly due: Star[] = [];
  private readonly held = new Set<number>();
  private nextStart = -Infinity;
  readonly list: StarUp[] = [];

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
      else if (seeing.calm && !starUp.calm && now - starUp.start < STAR_UP.crack.at) starUp.calm = true;
    }
    this.held.clear();
    const merges = diff(last.units, after);
    const waiting = seeing.benchOnly && merges.some((merge) => !('bench' in merge.place));
    for (const merge of merges) {
      if (waiting) {
        after.set(merge.id, last.units.get(merge.id)!);
        for (const copy of merge.spent) if (copy.id !== null) after.set(copy.id, last.units.get(copy.id)!);
        this.held.add(merge.id);
        continue;
      }
      const old = this.byId.get(merge.id);
      if (old !== undefined) this.remove(this.list.indexOf(old));
      const start = Math.max(now, this.nextStart);
      this.nextStart = start + STAR_UP.stagger;
      const starUp: StarUp = { ...merge, start, calm: seeing.calm, still: seeing.still, rung: false };
      this.byId.set(merge.id, starUp);
      this.list.push(starUp);
    }
    this.last = { seat: view.seat, units: after };
  }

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

  forget(): void {
    this.stopAll();
    this.last = null;
    this.own = null;
    this.owed.clear();
    this.due.length = 0;
  }

  of(id: number): StarUp | undefined {
    return this.byId.get(id);
  }

  end(id: number): void {
    const starUp = this.byId.get(id);
    if (starUp !== undefined) this.remove(this.list.indexOf(starUp));
  }

  update(now: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) if (now - this.list[i]!.start >= starUpLength(this.list[i]!)) this.remove(i);
  }

  bellsInto(out: Star[], now: number): Star[] {
    out.length = 0;
    out.push(...this.due);
    this.due.length = 0;
    for (const starUp of this.list) {
      if (starUp.rung || now - starUp.start < bellAt(starUp)) continue;
      starUp.rung = true;
      if (this.owed.get(starUp.id) !== starUp.to) continue;
      this.owed.delete(starUp.id);
      out.push(starUp.to);
    }
    const ownDrawn = this.last !== null && this.own !== null && this.last.seat === this.own.view.seat;
    for (const [id, star] of this.owed) {
      const starUp = this.byId.get(id);
      if (ownDrawn && ((starUp !== undefined && !starUp.rung && starUp.to === star) || this.held.has(id))) continue;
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

function hitStop(starUp: StarUp): number {
  return starUp.to === 3 && !starUp.calm && !starUp.still ? STAR_UP.crack.hitStop : 0;
}

function swapAt(starUp: StarUp): number {
  return starUp.to === 3 ? STAR_UP.crack.at : STAR_UP.swap;
}

export function bellAt(starUp: StarUp): number {
  if (starUp.still) return 0;
  return starUp.to === 3 ? STAR_UP.crack.at + hitStop(starUp) : STAR_UP.swap;
}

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
    big ? Math.max(STAR_UP.pillar.seconds, STAR_UP.crack.seconds, STAR_UP.moment) : 0,
  );
  return swapAt(starUp) + hitStop(starUp) + after;
}

export interface StarUpFrame {
  local: number;
  held: number;
  star: Star;
  badge: Star;
  squash: number;
  glow: number;
  oldFade: number;
  newFade: number;
  shell: number;
  shellOpacity: number;
  shellGlow: number;
  medalTurn: number;
  medalPop: number;
  rays: number;
  raysScale: number;
  raysTurn: number;
  shake: number;
  flash: number;
  readonly rings: [number, number];
  pillar: number;
  crack: number;
  sparks: number;
  gathering: boolean;
  moment: number;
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
    moment: -1,
  };
}

function share(time: number, at: number, seconds: number): number {
  const x = (time - at) / seconds;
  return x >= 0 && x < 1 ? x : -1;
}

function springWave(x: number): number {
  return Math.sin(x * Math.PI * 2) * (1 - x) ** 1.6;
}

const SPRING_PEAK = (() => {
  let peak = 0;
  for (let i = 0; i <= 1000; i++) peak = Math.max(peak, springWave(i / 1000));
  return peak;
})();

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
  out.moment = -1;
  out.held = 0;
  out.local = t;
  if (starUp.still) {
    const x = clamp01(t / STAR_UP.still.seconds);
    const on = t >= 0;
    out.star = on ? starUp.to : starUp.from;
    out.badge = out.star;
    out.oldFade = on ? 1 - x : -1;
    out.newFade = on ? x : 1;
    return out;
  }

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
    out.moment = after;
    out.pillar = share(after, 0, STAR_UP.pillar.seconds);
    out.crack = share(after, 0, STAR_UP.crack.seconds);
    const shake = share(after, 0, STAR_UP.crack.shakeSeconds);
    if (shake >= 0 && !starUp.calm) out.shake = STAR_UP.crack.shake * (1 - shake) ** 2;
  }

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

export function shardShare(starUp: StarUp, local: number, copy: number, shard: number): number {
  const { shards } = STAR_UP;
  return share(local, hash(copy * 13.1 + shard, 4.7) * shards.delay, shards.seconds[starUp.to === 3 ? 3 : 2]);
}

export function drawnStar(starUp: StarUp | undefined, star: Star, now: number, frame: StarUpFrame): Star {
  return starUp === undefined || starUp.to !== star ? star : starUpInto(frame, starUp, now).star;
}
