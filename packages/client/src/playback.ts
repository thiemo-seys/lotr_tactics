import { TICKS_PER_SECOND, type Combat, type CombatEvent, type DisplaceEvent, type Outcome, type SpawnEvent, type Stats } from '@lotr-tactics/sim';
import { clamp01, smooth } from './easing.js';
import type { FloatingText, History, Lunge, Projectile, StepRecord, TextKind, UnitHistory } from './history.js';
import { HEX_SPACING, hexToWorld, pointDistance, type Point } from './layout.js';
import { Opening, type OpeningTimes } from './opening.js';

export type * from './history.js';
export { FIGHT_OPENING } from './opening.js';

export interface MutablePoint {
  x: number;
  z: number;
}

export const EFFECT_TICKS = {
  lungeIn: 4,
  lungeHold: 6,
  lungeOut: 7,
  lungeCancel: 3,
  floatingText: 24,
} as const;

export const FLOATING_TEXT = { rise: 0.9, gap: 0.32 } as const;

const AFTERGLOW_TICKS = 30;

const LUNGE_SHARE = 0.3;

export function lungeShare(apart: number): number {
  if (apart <= HEX_SPACING) return LUNGE_SHARE;
  return Math.max(LUNGE_SHARE, 1 - ((1 - LUNGE_SHARE) * HEX_SPACING) / apart);
}

export const SHOT_DELAY_TICKS = 3;

const NOTHING: UnitHistory = { team: null, actions: [], steps: [], stuns: [], held: [], death: null };

const NO_POINTS: readonly Point[] = [];

const NO_LUNGES: readonly Lunge[] = [];

const NO_EVENTS: readonly CombatEvent[] = [];

const lungeFrom: MutablePoint = { x: 0, z: 0 };
const lungeTo: MutablePoint = { x: 0, z: 0 };

export class Playback {
  time: number;
  poseTime: number;
  speed = 1;
  playing = true;
  projectiles: Projectile[] = [];
  texts: FloatingText[] = [];
  ended: { readonly tick: number; readonly outcome: Outcome } | null = null;
  private readonly histories: History[] = [];
  readonly starts = new Map<number, Stats>();
  readonly spawns = new Map<number, SpawnEvent>();

  readonly opening: Opening;

  constructor(
    readonly combat: Combat,
    times?: OpeningTimes,
  ) {
    this.opening = new Opening(combat.events, times);
    this.time = -this.opening.leadTicks;
    this.poseTime = this.time;
    this.record(combat.events);
  }

  advance(seconds: number): readonly CombatEvent[] {
    if (!this.playing) return NO_EVENTS;
    this.poseTime += seconds * TICKS_PER_SECOND * (this.combat.isOver() ? Math.min(this.speed, 1) : this.speed);
    this.time = this.poseTime;
    let events = NO_EVENTS;
    while (!this.combat.isOver() && this.combat.tick + 1 <= this.time) events = events.length === 0 ? this.stepOnce() : events.concat(this.stepOnce());
    if (this.combat.isOver()) this.time = Math.min(this.time, this.combat.tick + AFTERGLOW_TICKS);
    this.prune();
    return events;
  }

  step(): CombatEvent[] {
    if (this.time < 0) {
      this.time = 0;
      this.poseTime = 0;
      return [];
    }
    if (this.combat.isOver()) return [];
    const events = this.stepOnce();
    this.time = this.combat.tick;
    this.poseTime = this.time;
    this.prune();
    return events;
  }

  position(unit: number, time = this.time): Point {
    return this.positionInto({ x: 0, z: 0 }, unit, time);
  }

  positionInto<T extends MutablePoint>(out: T, unit: number, time = this.time): T {
    const history = this.histories[unit];
    const death = history?.death ?? null;
    if (death !== null && time > death) time = death;
    const steps = history?.steps ?? NOTHING.steps;
    const step = steps[lastStartedIndex(steps, time)];
    if (step !== undefined && time < step.endTick) return along(out, step, time);
    const at = step?.to ?? steps[0]?.from ?? history?.home ?? hexToWorld(this.combat.state.units[unit]!.hex);
    out.x = at.x;
    out.z = at.z;
    return out;
  }

  lungeOffset(unit: number, time = this.time): Point {
    return this.lungeInto({ x: 0, z: 0 }, unit, time);
  }

  lungeInto<T extends MutablePoint>(out: T, unit: number, time = this.time): T {
    out.x = 0;
    out.z = 0;
    const history = this.histories[unit];
    const death = history?.death ?? Infinity;
    const sampled = Math.min(time, death);
    const steps = history?.steps ?? NOTHING.steps;
    const lunges = history?.lunges ?? NO_LUNGES;
    const { lungeIn, lungeHold, lungeOut } = EFFECT_TICKS;
    let remaining = 1;
    for (let i = lastStartedIndex(lunges, sampled); i >= 0 && remaining > 0; i--) {
      const lunge = lunges[i]!;
      const hit = lunge.tick + lungeIn;
      if (time >= hit + lungeHold + lungeOut) break;
      const departure = steps[lastStartedIndex(steps, lunge.tick - 1) + 1];
      const interrupted = Math.min(departure?.tick ?? Infinity, death);
      const fade = 1 - smooth((time - interrupted) / EFFECT_TICKS.lungeCancel);
      if (fade === 0) break;
      const at = Math.min(time, hit, interrupted);
      const approach = smooth((at - lunge.tick) / lungeIn);
      const recovery = smooth((time - hit - lungeHold) / lungeOut);
      const from = this.positionInto(lungeFrom, unit, at);
      const to = this.positionInto(lungeTo, lunge.target, at);
      const share = remaining * fade * approach * (1 - recovery) * lungeShare(pointDistance(from, to));
      out.x += (to.x - from.x) * share;
      out.z += (to.z - from.z) * share;
      remaining *= 1 - approach;
    }
    return out;
  }

  projectilePosition(projectile: Projectile, time = this.time): Point {
    return this.projectilePositionInto({ x: 0, z: 0 }, projectile, time);
  }

  projectilePositionInto<T extends MutablePoint>(out: T, projectile: Projectile, time = this.time): T {
    const progress = clamp01((time - projectile.startTick) / (projectile.hitTick - projectile.startTick));
    const to = this.positionInto(out, projectile.target, time);
    out.x = projectile.from.x + (to.x - projectile.from.x) * progress;
    out.z = projectile.from.z + (to.z - projectile.from.z) * progress;
    return out;
  }

  history(unit: number): UnitHistory {
    return this.histories[unit] ?? NOTHING;
  }

  progress(startTick: number, durationTicks: number, time = this.time): number {
    return clamp01((time - startTick) / durationTicks);
  }

  private stepOnce(): CombatEvent[] {
    const events = this.combat.step();
    this.record(events);
    return events;
  }

  private record(events: readonly CombatEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'spawn': {
          const history = this.historyOf(e.unit);
          history.team = e.team;
          history.home = hexToWorld(e.hex);
          this.spawns.set(e.unit, e);
          const unit = this.combat.state.units[e.unit];
          if (unit !== undefined) this.starts.set(e.unit, { ...unit.stats });
          break;
        }
        case 'move':
          this.addStep(e.unit, { tick: e.tick, endTick: e.arriveTick, dash: false, displace: null, from: hexToWorld(e.from), via: NO_POINTS, to: hexToWorld(e.to) });
          break;
        case 'dash':
          this.addStep(e.unit, { tick: e.departTick, endTick: e.arriveTick, dash: true, slide: e.kind === 'slide', displace: null, from: hexToWorld(e.from), via: NO_POINTS, to: hexToWorld(e.to) });
          break;
        case 'displace':
          this.displace(e);
          break;
        case 'attack':
          if (e.ranged) {
            const startTick = Math.min(e.tick + SHOT_DELAY_TICKS, e.hitTick - 1);
            this.projectiles.push({ source: e.unit, target: e.target, from: this.position(e.unit, e.tick), startTick, hitTick: e.hitTick });
          } else {
            this.historyOf(e.unit).lunges.push({ tick: e.hitTick - EFFECT_TICKS.lungeIn, target: e.target });
          }
          this.addAction(e.unit, e.tick, false);
          break;
        case 'damage': {
          const toHealth = e.amount - e.absorbed;
          if (toHealth > 0) this.addText(e.target, String(toHealth), e.damageType, e.crit, e.tick, e.poison);
          if (e.absorbed > 0) this.addText(e.target, String(e.absorbed), 'absorbed', e.crit, e.tick, e.poison);
          break;
        }
        case 'heal':
          this.addText(e.target, `+${e.amount}`, 'heal', false, e.tick);
          break;
        case 'cast':
          this.addAction(e.unit, e.tick, true);
          break;
        case 'status':
          if (e.status === 'stun') {
            const history = this.historyOf(e.target);
            addStretch(history.stuns, e.tick, e.expiresTick ?? Infinity);
            addStretch(history.held, e.tick, e.expiresTick ?? Infinity);
          }
          break;
        case 'interrupt': {
          const history = this.historyOf(e.unit);
          const action = history.actions.findLast((a) => a.tick === e.castTick);
          if (action?.cast === true) action.interrupted = e.tick;
          const last = history.steps.at(-1);
          if (last?.dash === true && last.tick > e.tick) history.steps.pop();
          break;
        }
        case 'death': {
          const history = this.historyOf(e.unit);
          history.death = e.tick;
          const last = history.steps.at(-1);
          if (last?.dash === true && last.tick >= e.tick && pointDistance(hexToWorld(this.combat.state.units[e.unit]!.hex), last.to) > 1e-6) history.steps.pop();
          break;
        }
        case 'end':
          this.ended = { tick: e.tick, outcome: e.outcome };
          this.histories.forEach((history, unit) => {
            const last = history.steps.at(-1);
            if (last?.dash !== true || last.tick < e.tick) return;
            const state = this.combat.state.units[unit];
            if (last.tick > e.tick || (state !== undefined && pointDistance(hexToWorld(state.hex), last.to) > 1e-6)) history.steps.pop();
          });
          break;
      }
    }
  }

  private historyOf(unit: number): History {
    let history = this.histories[unit];
    if (history === undefined) {
      history = { team: null, home: null, actions: [], steps: [], stuns: [], held: [], lunges: [], death: null };
      this.histories[unit] = history;
    }
    return history;
  }

  private addAction(unit: number, tick: number, cast: boolean): void {
    const { actions } = this.historyOf(unit);
    const last = actions.at(-1);
    if (last?.tick === tick) last.cast ||= cast;
    else actions.push({ tick, cast, interrupted: null });
  }

  private addStep(unit: number, step: StepRecord): void {
    const { steps } = this.historyOf(unit);
    let at = steps.length;
    while (at > 0 && steps[at - 1]!.tick > step.tick) at--;
    if (steps[at - 1]?.tick === step.tick) steps[at - 1] = step;
    else steps.splice(at, 0, step);
  }

  private displace(e: DisplaceEvent): void {
    const history = this.historyOf(e.unit);
    const path = e.path.map(hexToWorld);
    const step: StepRecord = {
      tick: e.tick,
      endTick: e.arriveTick,
      dash: false,
      displace: e.kind,
      from: this.position(e.unit, e.tick),
      via: path.slice(1, -1),
      to: path.at(-1) ?? this.position(e.unit, e.tick),
    };
    if (e.kind !== 'swap') addStretch(history.held, e.tick, e.arriveTick);
    const { steps } = history;
    let at = steps.length;
    while (at > 0 && steps[at - 1]!.tick > step.tick) at--;
    const same = steps[at - 1];
    if (same?.tick === step.tick) {
      const hex = this.combat.state.units[e.unit]?.hex;
      if (same.dash && hex !== undefined && pointDistance(hexToWorld(hex), same.to) < 1e-6 && pointDistance(same.to, step.to) > 1e-6) {
        steps[at - 1] = { ...same, from: step.from, via: NO_POINTS };
        return;
      }
      steps[at - 1] = step;
      at--;
    } else {
      steps.splice(at, 0, step);
    }
    for (let i = at + 1; i < steps.length; i++) {
      const later = steps[i]!;
      if (later.dash) steps[i] = { ...later, from: along({ x: 0, z: 0 }, step, later.tick), via: NO_POINTS };
    }
  }

  private addText(unit: number, text: string, kind: TextKind, big: boolean, startTick: number, poison = false): void {
    this.texts.push({ unit, text, kind, big, startTick, poison, offset: textOffset(this.texts, unit, startTick) });
  }

  private prune(): void {
    this.projectiles = unfinished(this.projectiles, projectileEnd, this.time);
    this.texts = unfinished(this.texts, textEnd, this.time);
  }
}

export function textOffset(texts: readonly FloatingText[], unit: number, startTick: number): number {
  const { gap } = FLOATING_TEXT;
  const height = (t: FloatingText): number => {
    const age = startTick - t.startTick;
    return t.unit === unit && age >= 0 && age < EFFECT_TICKS.floatingText ? t.offset + (FLOATING_TEXT.rise * age) / EFFECT_TICKS.floatingText : NaN;
  };
  let best = Infinity;
  for (let c = -1; c < texts.length; c++) {
    const below = c < 0 ? -gap : height(texts[c]!);
    if (Number.isNaN(below)) continue;
    const y = Math.max(0, below + gap);
    if (y >= best) continue;
    let clear = true;
    for (let i = 0; i < texts.length && clear; i++) clear = !(Math.abs(y - height(texts[i]!)) < gap - 1e-9);
    if (clear) best = y;
  }
  return best;
}

const projectileEnd = (projectile: Projectile) => projectile.hitTick;
const textEnd = (text: FloatingText) => text.startTick + EFFECT_TICKS.floatingText;

function unfinished<T>(list: T[], end: (effect: T) => number, time: number): T[] {
  for (let i = 0; i < list.length; i++) if (end(list[i]!) <= time) return list.filter((effect) => end(effect) > time);
  return list;
}

export function facing(from: Point, to: Point): number | null {
  return pointDistance(from, to) < 1e-6 ? null : Math.atan2(to.x - from.x, to.z - from.z);
}

function addStretch(stretches: { readonly tick: number; endTick: number; readonly starts: number[] }[], tick: number, endTick: number): void {
  if (endTick <= tick) return;
  const last = stretches.at(-1);
  if (last !== undefined && tick <= last.endTick) {
    last.endTick = Math.max(last.endTick, endTick);
    if (last.starts.at(-1) !== tick) last.starts.push(tick);
  } else {
    stretches.push({ tick, endTick, starts: [tick] });
  }
}

function along<T extends MutablePoint>(out: T, step: StepRecord, time: number): T {
  const share = clamp01((time - step.tick) / Math.max(1e-9, step.endTick - step.tick));
  const { from, via, to } = step;
  if (via.length === 0) {
    out.x = from.x + (to.x - from.x) * share;
    out.z = from.z + (to.z - from.z) * share;
    return out;
  }
  let total = 0;
  let a = from;
  for (let i = 0; i <= via.length; i++) {
    const b = via[i] ?? to;
    total += pointDistance(a, b);
    a = b;
  }
  let left = share * total;
  a = from;
  for (let i = 0; i <= via.length; i++) {
    const b = via[i] ?? to;
    const length = pointDistance(a, b);
    if (left <= length || i === via.length) {
      const k = length > 1e-9 ? Math.min(1, left / length) : 1;
      out.x = a.x + (b.x - a.x) * k;
      out.z = a.z + (b.z - a.z) * k;
      return out;
    }
    left -= length;
    a = b;
  }
  out.x = to.x;
  out.z = to.z;
  return out;
}

function lastStartedIndex(list: readonly { readonly tick: number }[], time: number): number {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (list[middle]!.tick <= time) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}
