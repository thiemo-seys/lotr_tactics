import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import { facing, type MutablePoint, type Playback, type StepRecord, type UnitHistory } from './playback.js';

export const CLIPS = ['idle', 'move', 'attack', 'cast', 'stun', 'death', 'victory', 'moment'] as const;
export type ClipName = (typeof CLIPS)[number];
export type ClipSet<T> = Readonly<Record<Exclude<ClipName, 'cast' | 'moment'>, T> & Partial<Record<'cast' | 'moment', T>>>;
export type ClipLengths = ClipSet<number>;
export const FADE_TICKS = 3;

const SEVEN_CLIPS: readonly ClipName[] = CLIPS.filter((clip) => clip !== 'moment');
const SIX_CLIPS: readonly ClipName[] = SEVEN_CLIPS.filter((clip) => clip !== 'cast');

export function clipsNeeded(casts: boolean): readonly ClipName[] {
  return casts ? SEVEN_CLIPS : SIX_CLIPS;
}

export interface Pose {
  readonly clip: ClipName;
  readonly time: number;
  readonly from: { readonly clip: ClipName; readonly time: number } | null;
  readonly weight: number;
}

export interface PoseOptions {
  readonly time?: number;
  readonly still?: boolean;
}

export interface PoseBuffer {
  clip: ClipName;
  time: number;
  fromClip: ClipName | null;
  fromTime: number;
  weight: number;
}

const IDLE_STAGGER = 0.37;

export const VICTORY_HOLD_TICKS = 36;

export const VICTORY_GAP_TICKS = 240;

export const VICTORY_STAGGER_TICKS = 9;

export function victoryGap(unit: number): number {
  return VICTORY_GAP_TICKS + ((unit * 7) % 10) * VICTORY_STAGGER_TICKS;
}

export const MOMENT_FADE = 0.3;

const STEP_ATTACK_FADE_TICKS = 2;

const DASH_PACE = 2;

const SINK_SHARE = 0.5;

const TURN_TICKS = 3;

export function fightPose(playback: Playback, unit: number, lengths: ClipLengths, options: PoseOptions = {}): Pose {
  return toPose(fightPoseInto(newPose(), playback, unit, lengths, options.time ?? playback.poseTime, options.still ?? false));
}

export function planningPose(lengths: ClipLengths, seconds: number, key: number, still = false, moment = -1): Pose {
  return toPose(planningPoseInto(newPose(), lengths, seconds, key, still, moment));
}

export function newPose(): PoseBuffer {
  return { clip: 'idle', time: 0, fromClip: null, fromTime: 0, weight: 1 };
}

export function fightPoseInto(
  out: PoseBuffer,
  playback: Playback,
  unit: number,
  lengths: ClipLengths,
  time = playback.poseTime,
  still = false,
): PoseBuffer {
  const history = playback.history(unit);
  const { ended } = playback;
  const won = ended !== null && ended.outcome === history.team ? ended.tick : null;
  const idleOffset = IDLE_STAGGER * unit;
  const gap = still ? Infinity : victoryGap(unit);
  const now = classify(current, history, won, gap, lengths, time, false);
  out.clip = now.clip;
  out.time = timeInto(now, time, lengths, idleOffset, still);
  out.fromClip = null;
  out.fromTime = 0;
  out.weight = 1;
  const into = time - now.shown;
  if (into < STEP_ATTACK_FADE_TICKS && now.clip === 'attack' && now.shown === now.start) {
    const before = classify(previous, history, won, gap, lengths, now.start, true);
    if (before.clip === 'move' && !before.dash && before.end === now.start) {
      out.fromClip = 'move';
      out.weight = into / STEP_ATTACK_FADE_TICKS;
    }
  } else if (into < FADE_TICKS && !cutsIn(now)) {
    const before = classify(previous, history, won, gap, lengths, now.shown, true);
    if (before.clip !== now.clip) {
      out.fromClip = before.clip;
      out.fromTime = timeInto(before, time, lengths, idleOffset, still);
      out.weight = into / FADE_TICKS;
    }
  }
  return out;
}

export type PoseHeights = Readonly<Record<'victory' | 'moment', number>>;

export function labelLift(pose: PoseBuffer, rises: PoseHeights): number {
  return riseOf(pose.clip, rises) * pose.weight + riseOf(pose.fromClip, rises) * (1 - pose.weight);
}

function riseOf(clip: ClipName | null, rises: PoseHeights): number {
  return clip === 'victory' || clip === 'moment' ? rises[clip] : 0;
}

export function sinkDelay(lengths: ClipLengths | null): number {
  return lengths === null ? 0 : lengths.death * SINK_SHARE;
}

export function planningPoseInto(out: PoseBuffer, lengths: ClipLengths, seconds: number, key: number, still = false, moment = -1): PoseBuffer {
  out.clip = 'idle';
  out.time = still ? 0 : wrap(seconds + IDLE_STAGGER * key, lengths.idle);
  out.fromClip = null;
  out.fromTime = 0;
  out.weight = 1;
  const length = lengths.moment;
  if (still || moment < 0 || length === undefined || moment >= length + MOMENT_FADE) return out;
  if (moment < length) {
    out.clip = 'moment';
    out.time = moment;
  } else {
    out.fromClip = 'moment';
    out.fromTime = length;
    out.weight = (moment - length) / MOMENT_FADE;
  }
  return out;
}

function toPose(pose: PoseBuffer): Pose {
  return {
    clip: pose.clip,
    time: pose.time,
    from: pose.fromClip === null ? null : { clip: pose.fromClip, time: pose.fromTime },
    weight: pose.weight,
  };
}

interface Segment {
  clip: ClipName;
  dash: boolean;
  start: number;
  end: number;
  shown: number;
}

const current: Segment = { clip: 'idle', dash: false, start: 0, end: 0, shown: 0 };
const previous: Segment = { clip: 'idle', dash: false, start: 0, end: 0, shown: 0 };

function cutsIn(segment: Segment): boolean {
  if (segment.shown !== segment.start) return false;
  return segment.clip === 'attack' || segment.clip === 'cast' || (segment.clip === 'move' && segment.dash);
}

function classify(out: Segment, history: UnitHistory, won: number | null, gap: number, lengths: ClipLengths, t: number, just: boolean): Segment {
  const { death } = history;
  if (death !== null && started(death, t, just)) return set(out, 'death', false, death, death, death);
  if (won !== null && started(won, t, just)) return winning(out, won, gap, lengths, t, just);

  const action = latest(history.actions, t, just);
  const actionClip = action?.cast === true ? 'cast' : 'attack';
  const actionLength = lengths[actionClip];
  const actionEnd =
    action === undefined || actionLength === undefined
      ? -Infinity
      : Math.min(action.tick + actionLength * TICKS_PER_SECOND, action.interrupted ?? Infinity);
  const acting = action !== undefined && lasts(actionEnd, t, just);

  const stun = latest(history.held, t, just);
  const stunEnd = stun === undefined ? -Infinity : stun.endTick;
  const first = action !== undefined && stun !== undefined && stun.starts.includes(action.tick);
  if (stun !== undefined && lasts(stunEnd, t, just)) {
    if (first && acting) return set(out, actionClip, false, action.tick, actionEnd, action.tick);
    return set(out, 'stun', false, stun.tick, stun.endTick, first ? Math.max(stun.tick, actionEnd) : stun.tick);
  }

  const latestStep = latest(history.steps, t, just);
  const step = latestStep?.slide === true ? undefined : latestStep;
  const stepEnd = step === undefined ? -Infinity : step.endTick;
  const moving = step !== undefined && lasts(stepEnd, t, just);
  if (acting && (!moving || action.tick >= step.tick)) {
    const hidden = Math.max(step !== undefined && step.tick > action.tick ? stepEnd : -Infinity, !first && stunEnd > action.tick ? stunEnd : -Infinity);
    return set(out, actionClip, false, action.tick, actionEnd, Math.max(action.tick, hidden));
  }
  if (moving) {
    const shown = Math.max(step.tick, action !== undefined && action.tick >= step.tick ? actionEnd : -Infinity, stunEnd > step.tick ? stunEnd : -Infinity);
    return set(out, 'move', step.dash || step.displace === 'swap', step.tick, step.endTick, shown);
  }

  return set(out, 'idle', false, 0, 0, Math.max(0, actionEnd, stepEnd, stunEnd));
}

function winning(out: Segment, won: number, gap: number, lengths: ClipLengths, t: number, just: boolean): Segment {
  if (gap === Infinity) return set(out, 'victory', false, won, won, won);
  const shown = lengths.victory * TICKS_PER_SECOND + VICTORY_HOLD_TICKS;
  const period = shown + gap;
  const round = just ? Math.ceil((t - won) / period) - 1 : Math.floor((t - won) / period);
  const start = won + round * period;
  const end = start + shown;
  if (lasts(end, t, just)) return set(out, 'victory', false, start, end, start);
  return set(out, 'idle', false, 0, 0, end);
}

function timeInto(segment: Segment, t: number, lengths: ClipLengths, idleOffset: number, still: boolean): number {
  switch (segment.clip) {
    case 'idle':
      return still ? 0 : wrap(t / TICKS_PER_SECOND + idleOffset, lengths.idle);
    case 'stun':
      return still ? 0 : wrap((t - segment.start) / TICKS_PER_SECOND, lengths.stun);
    case 'move': {
      if (segment.dash) return wrap((DASH_PACE * (t - segment.start)) / TICKS_PER_SECOND, lengths.move);
      const span = segment.end - segment.start;
      return span > 0 ? wrap(((t - segment.start) / span) * lengths.move, lengths.move) : 0;
    }
    default:
      return Math.min((t - segment.start) / TICKS_PER_SECOND, lengths[segment.clip] ?? 0);
  }
}

function set(out: Segment, clip: ClipName, dash: boolean, start: number, end: number, shown: number): Segment {
  out.clip = clip;
  out.dash = dash;
  out.start = start;
  out.end = end;
  out.shown = shown;
  return out;
}

function started(tick: number, t: number, just: boolean): boolean {
  return just ? tick < t : tick <= t;
}

function lasts(endTick: number, t: number, just: boolean): boolean {
  return just ? endTick >= t : endTick > t;
}

function latest<T extends { readonly tick: number }>(list: readonly T[], t: number, just: boolean): T | undefined {
  return list[latestIndex(list, t, just)];
}

function latestIndex(list: readonly { readonly tick: number }[], t: number, just: boolean): number {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (started(list[middle]!.tick, t, just)) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function wrap(seconds: number, length: number): number {
  return length > 0 ? ((seconds % length) + length) % length : 0;
}

export function fightFacing(playback: Playback, unit: number, target: number | null, aim = 0, line = 0): number | null {
  const { death, steps } = playback.history(unit);
  const { time } = playback;
  if (death !== null && death <= time) return null;
  return faceAt(playback, unit, target, aim, line, steps, latestIndex(steps, time, false), time);
}

function faceAt(playback: Playback, unit: number, target: number | null, aim: number, line: number, steps: readonly StepRecord[], k: number, t: number): number | null {
  const step = steps[k];
  if (step === undefined || step.slide === true) return towards(playback, unit, target, aim, line, t);
  if (step.displace === 'knockback' || step.displace === 'throw' || step.displace === 'pull') {
    const kept = faceAt(playback, unit, target, aim, line, steps, k - 1, step.tick);
    if (t < step.endTick) return kept;
    const share = (t - step.endTick) / TURN_TICKS;
    const to = towards(playback, unit, target, aim, line, t);
    if (kept === null || to === null || share >= 1) return to ?? kept;
    return turnBetween(kept, to, share);
  }
  const way = facing(step.from, step.to) ?? 0;
  if (t < step.endTick) {
    const share = (t - step.tick) / TURN_TICKS;
    if (share >= 1) return way;
    const from = faceAt(playback, unit, target, aim, line, steps, k - 1, step.tick);
    return from === null ? way : turnBetween(from, way, share);
  }
  const share = (t - step.endTick) / TURN_TICKS;
  const to = towards(playback, unit, target, aim, line, t);
  if (share >= 1) return to;
  return to === null ? way : turnBetween(way, to, share);
}

const self: MutablePoint = { x: 0, z: 0 };
const other: MutablePoint = { x: 0, z: 0 };

function towards(playback: Playback, unit: number, target: number | null, aim: number, line: number, t: number): number | null {
  if (target === null) return null;
  const way = facing(playback.positionInto(self, unit, t), playback.positionInto(other, target, t));
  if (way === null) return null;
  if (aim === 0 && line === 0) return way;
  const distance = Math.hypot(other.x - self.x, other.z - self.z);
  return wrapAngle(way - aim - Math.asin(Math.max(-1, Math.min(1, line / distance))));
}

const FULL_TURN = 2 * Math.PI;

function turnBetween(from: number, to: number, share: number): number {
  return wrapAngle(from + wrapAngle(to - from) * share);
}

function wrapAngle(angle: number): number {
  return angle - FULL_TURN * Math.ceil((angle - Math.PI) / FULL_TURN);
}
