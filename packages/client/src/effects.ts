import {
  GIFTS,
  TICKS_PER_SECOND,
  distance,
  type BuffStat,
  type CastAim,
  type CastEvent,
  type CombatEvent,
  type DamageType,
  type DeathEvent,
  type DisplaceEvent,
  type GiftEvent,
  type GiftTier,
  type InterruptEvent,
  type Team,
} from '@lotr-tactics/sim';
import { AURA_LOOKS } from './aura-looks.js';
import { abilityLook, abilityOf, damageTypeOf, isLarge, shotLook } from './ability-looks.js';
import { DROP_TICKS, dropShare, fizzleColour } from './drops.js';
import { clamp01, easeIn, easeOut, kick, smooth } from './easing.js';
import { HEX_REACH, HEX_SPACING, hexToWorld, ringReach as reach } from './layout.js';
import { EFFECTS, GIFT_FX, type AbilityLook } from './look.js';
import type { MutablePoint, Playback } from './playback.js';
import { Graces } from './graces.js';
import { Heals } from './heals.js';
import { Horns } from './horns.js';
import { Strikes } from './strikes.js';
import { Bolts } from './bolts.js';
import { Unseens } from './unseen.js';
import { Irons } from './irons.js';
import { Eruptions } from './eruptions.js';
import { Lifesteal } from './lifesteal.js';
import { Shields } from './shields.js';
import { Poisons } from './poisons.js';
import { SWEEP_PATH, TEAM_HALVES, reachedRows, sweepHead, sweepShareAt } from './team-halves.js';
import { Tethers } from './tethers.js';
import { prune } from './timed.js';
import type { CastFx, Landing, Own } from './cast-fx.js';
import type {
  AimLine,
  Burst,
  ColumnState,
  Droppable,
  Fizzle,
  Gather,
  GiftColumn,
  GiftRing,
  GiftRingState,
  GiftSparks,
  GiftSweep,
  Glow,
  GroundRing,
  HexMark,
  Hit,
  HitState,
  HitStop,
  HornRing,
  KnockDust,
  MarkState,
  Missile,
  MissileState,
  PreyMark,
  Ribbon,
  Scorch,
  ScreenFlash,
  ScreenState,
  Seal,
  Shake,
  ShrugFlare,
  Slash,
  StackTrait,
  StatusRing,
  StunState,
  SweepState,
  Thrown,
  ThrownState,
  Timed,
  Vec3Out,
} from './effect-types.js';

export type * from './effect-types.js';
export { abilityLook, abilityOf, damageTypeOf, shotLook } from './ability-looks.js';
export { clamp01, easeIn, easeOut, hash, kick, smooth } from './easing.js';
export { TEAM_HALVES, reachedRows, sweepHead, sweepHexLight, sweepLight, sweepShareAt, sweepSpans, type TeamHalf } from './team-halves.js';

const T = TICKS_PER_SECOND;

const ticks = (seconds: number): number => seconds * T;
const TIER_RANK: Readonly<Record<GiftTier, number>> = { silver: 0, gold: 1, mithril: 2 };
export const HIT_STOP_TICKS = ticks(EFFECTS.big.hitStop);
export { DROP_TICKS, dropShare, fizzleColour };

const NO_RING = { size: 0, strength: 0 } as const;

const at: MutablePoint = { x: 0, z: 0 };
const other: MutablePoint = { x: 0, z: 0 };

export class Effects {
  still = false;
  readonly gathers: Gather[] = [];
  readonly marks: HexMark[] = [];
  readonly aimLines: AimLine[] = [];
  readonly missiles: Missile[] = [];
  readonly ribbons: Ribbon[] = [];
  readonly bursts: Burst[] = [];
  readonly glows: Glow[] = [];
  readonly rings: GroundRing[] = [];
  readonly scorches: Scorch[] = [];
  readonly hits: Hit[] = [];
  readonly statusRings: StatusRing[] = [];
  readonly shakes: Shake[] = [];
  readonly hitStops: HitStop[] = [];
  readonly flashes: ScreenFlash[] = [];
  readonly fizzles: Fizzle[] = [];
  readonly giftSweeps: GiftSweep[] = [];
  readonly giftRings: GiftRing[] = [];
  readonly giftSparks: GiftSparks[] = [];
  readonly giftColumns: GiftColumn[] = [];
  readonly hornRings: HornRing[] = [];
  readonly preys: PreyMark[] = [];
  readonly shrugFlares: ShrugFlare[] = [];
  readonly knockDust: KnockDust[] = [];
  readonly thrown: Thrown[] = [];
  readonly emptyHands: (Timed & { readonly unit: number })[] = [];
  readonly slashes: Slash[] = [];
  readonly seals: Seal[] = [];
  private read = 0;
  private readonly pending: CastFx[] = [];
  private readonly casting: (CastFx | undefined)[] = [];
  private bursted = 0;
  private readonly giftSlots: Record<Team, number> = { A: 0, B: 0 };
  private readonly attackImpacts: { readonly source: number; readonly target: number; readonly hitTick: number }[] = [];
  private readonly shrugTicks: number[][] = [];
  private readonly stackTicks: Record<StackTrait, number[][]> = { istari: [], rohan: [] };

  readonly tethers: Tethers;
  readonly graces: Graces;
  readonly poisons: Poisons;
  readonly shields = new Shields();
  readonly heals = new Heals();
  readonly lifesteal: Lifesteal;
  readonly horns: Horns;
  readonly strikes = new Strikes();
  readonly bolts = new Bolts();
  readonly unseen: Unseens;
  readonly irons: Irons;
  readonly eruptions = new Eruptions();
  private readonly parts: readonly { prune(time: number, still: boolean): void; event?(e: CombatEvent): void }[];

  constructor(readonly playback: Playback) {
    this.lifesteal = new Lifesteal(playback);
    this.horns = new Horns(playback);
    this.unseen = new Unseens(playback);
    this.irons = new Irons(playback);
    this.parts = [this.shields, this.heals, this.horns, this.strikes, this.bolts, this.unseen, this.irons, this.eruptions];
    this.tethers = new Tethers(playback);
    this.graces = new Graces(playback, this.hitStops, HIT_STOP_TICKS);
    this.poisons = new Poisons(playback);
    this.update();
  }

  update(): void {
    this.lifesteal.update(this.still);
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    this.settle(this.playback.combat.tick);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
    this.tethers.update(this.still);
    this.graces.update(this.still);
    this.poisons.update(this.still);
    for (let i = 0; i < this.parts.length; i++) this.parts[i]!.prune(time, this.still);
  }

  private readonly lists: readonly Timed[][] = [
    this.gathers, this.marks, this.aimLines, this.missiles, this.ribbons, this.bursts, this.glows, this.rings, this.scorches, this.hits,
    this.statusRings, this.shakes, this.hitStops, this.flashes, this.fizzles, this.giftSweeps, this.giftRings, this.giftSparks,
    this.giftColumns, this.hornRings, this.preys, this.shrugFlares, this.knockDust, this.thrown, this.emptyHands, this.slashes, this.seals,
  ];

  markInto(out: MarkState, mark: HexMark, time = this.playback.time): MarkState {
    if (time < mark.land || mark.dropped !== null) {
      const x = clamp01((time - mark.start) / Math.max(1, mark.land - mark.start));
      const pulse = 0.5 + 0.5 * Math.sin(x * x * 26);
      const left = dropShare(mark, time);
      out.fill = (0.08 + 0.14 * x + 0.06 * pulse) * left;
      out.edge = (0.35 + 0.45 * x) * left;
    } else {
      const fade = 1 - easeOut((time - mark.land) / ticks(EFFECTS.telegraph.linger));
      out.fill = 0.55 * fade;
      out.edge = 0.9 * fade;
    }
    return out;
  }

  aimFirmness(line: AimLine, time = this.playback.time): number {
    return clamp01((time - line.start) / Math.max(1, line.release - line.start));
  }

  aimStrength(line: AimLine, time = this.playback.time): number {
    return dropShare(line, time);
  }

  gatherStrength(gather: Gather, time = this.playback.time): number {
    if (time < gather.release || gather.dropped !== null) return easeOut((Math.min(time, gather.release) - gather.start) / Math.max(1, gather.release - gather.start)) * dropShare(gather, time);
    return 1 - clamp01((time - gather.release) / Math.max(1e-6, gather.end - gather.release));
  }

  missileInto(out: MissileState, missile: Missile, time = this.playback.time): MissileState {
    const from = this.playback.positionInto(at, missile.from, missile.start);
    out.fromX = from.x;
    out.fromZ = from.z;
    if (missile.to === null) {
      out.toX = missile.toX;
      out.toZ = missile.toZ;
    } else {
      const to = this.playback.positionInto(other, missile.to, Math.min(time, missile.end));
      out.toX = to.x;
      out.toZ = to.z;
    }
    out.share = clamp01((time - missile.start) / Math.max(1e-6, missile.end - missile.start));
    return out;
  }

  ribbonStrength(ribbon: Ribbon, time = this.playback.time): number {
    return 1 - smooth((time - ribbon.arrive) / Math.max(1e-6, ribbon.end - ribbon.arrive));
  }

  preyRingInto(out: { grow: number; pulse: number }, prey: PreyMark, time = this.playback.time): boolean {
    if (time < prey.start || time >= prey.end) return false;
    const age = time - prey.start;
    out.grow = easeOut(age / ticks(EFFECTS.prey.grow));
    out.pulse = this.still ? -1 : ((age / T) * EFFECTS.prey.pulse) % 1;
    return true;
  }

  preyHunter(unit: number, time = this.playback.time): Team | null {
    for (let i = 0; i < this.preys.length; i++) {
      const prey = this.preys[i]!;
      if (prey.unit === unit && prey.start <= time && time < prey.end) return prey.team;
    }
    return null;
  }

  thrownInto(out: ThrownState, unit: number, time = this.playback.time): boolean {
    const { steps, death } = this.playback.history(unit);
    if (death !== null && time > death) time = death;
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i]!;
      if (step.tick > time) continue;
      if (step.displace !== 'throw' || time >= step.endTick) return false;
      const share = clamp01((time - step.tick) / Math.max(1e-9, step.endTick - step.tick));
      out.lift = EFFECTS.lob.arc * 4 * share * (1 - share);
      out.tumble = EFFECTS.throw.tumble * 2 * Math.PI * smooth(share);
      out.way = Math.atan2(step.to.x - step.from.x, step.to.z - step.from.z);
      return true;
    }
    return false;
  }

  boulderHidden(unit: number, time = this.playback.time): boolean {
    for (let i = 0; i < this.emptyHands.length; i++) {
      const h = this.emptyHands[i]!;
      if (h.unit === unit && h.start <= time && time < h.end) return true;
    }
    const hide = ticks(EFFECTS.throw.hideBoulder);
    for (let i = 0; i < this.thrown.length; i++) {
      const t = this.thrown[i]!;
      if (t.source === unit && t.start <= time && time < t.start + hide) return true;
    }
    return false;
  }

  executeDrain(unit: number, time = this.playback.time): number {
    for (let i = 0; i < this.slashes.length; i++) {
      const slash = this.slashes[i]!;
      if (slash.unit !== unit) continue;
      const age = time - slash.start;
      const { hold, seconds } = EFFECTS.drain;
      if (age < 0 || age >= ticks(hold + seconds)) return -1;
      return age < ticks(hold) ? 1 : 1 - clamp01((age - ticks(hold)) / ticks(seconds));
    }
    return -1;
  }

  taunterOf(unit: number): number | null {
    const units = this.playback.combat.state.units;
    const state = units[unit];
    if (state === undefined || !state.alive || state.taunter === null) return null;
    return units[state.taunter]?.alive === true ? state.taunter : null;
  }

  tauntPulse(time = this.playback.time): number {
    if (this.still) return 1;
    const { pulse, rate } = EFFECTS.taunt;
    return 1 - pulse * (0.5 + 0.5 * Math.cos((time / T) * rate * 2 * Math.PI));
  }

  shrugsLeft(unit: number, time = this.playback.time): number {
    let left = this.playback.combat.state.units[unit]?.shrugs ?? 0;
    const spent = this.shrugTicks[unit];
    if (spent !== undefined) for (let i = 0; i < spent.length; i++) if (spent[i]! > time) left++;
    return left;
  }

  stacks(unit: number, trait: StackTrait, time = this.playback.time): number {
    const ticks = this.stackTicks[trait][unit];
    if (ticks === undefined) return 0;
    let count = 0;
    for (let i = 0; i < ticks.length; i++) if (ticks[i]! <= time) count++;
    return count;
  }

  hitInto(out: HitState, unit: number, time = this.playback.time): HitState {
    out.x = 0;
    out.z = 0;
    out.squash = 0;
    const { hit } = EFFECTS;
    const pushTicks = ticks(hit.pushSeconds);
    const squashTicks = ticks(hit.squashSeconds);
    let pushX = 0;
    let pushZ = 0;
    for (let i = 0; i < this.hits.length; i++) {
      const h = this.hits[i]!;
      if (h.target !== unit) continue;
      const age = time - h.start;
      if (age < 0) continue;
      if (!this.still && h.blow) out.squash = Math.max(out.squash, kick(age, squashTicks, 0.25));
      const push = kick(age, pushTicks, 0.18);
      if (push <= 0 || h.source === unit || !h.push) continue;
      const self = this.playback.positionInto(at, unit, h.start);
      const source = this.playback.positionInto(other, h.source, h.start);
      const dx = self.x - source.x;
      const dz = self.z - source.z;
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) continue;
      pushX += (dx / length) * push;
      pushZ += (dz / length) * push;
    }
    const length = Math.hypot(pushX, pushZ);
    const scale = length > 1 ? hit.push / length : hit.push;
    out.x = pushX * scale;
    out.z = pushZ * scale;
    return out;
  }

  drain(unit: number, time = this.playback.time): number {
    const hold = ticks(EFFECTS.drain.hold);
    const drain = ticks(EFFECTS.drain.seconds);
    let total = 0;
    for (let i = 0; i < this.hits.length; i++) {
      const h = this.hits[i]!;
      if (h.target !== unit || h.lost <= 0) continue;
      const age = time - h.start;
      if (age < 0) continue;
      total += h.lost * (age < hold ? 1 : 1 - clamp01((age - hold) / drain));
    }
    return total;
  }

  poseTime(unit: number, time = this.playback.poseTime): number {
    if (this.still) return time;
    for (let i = this.hitStops.length - 1; i >= 0; i--) {
      const stop = this.hitStops[i]!;
      const into = time - stop.start;
      if (into < 0 || into >= 2 * HIT_STOP_TICKS || !stop.units.includes(unit)) continue;
      return into < HIT_STOP_TICKS ? stop.start : stop.start + 2 * (into - HIT_STOP_TICKS);
    }
    return time;
  }

  shakeInto(out: Vec3Out, time = this.playback.time): Vec3Out {
    out.x = 0;
    out.y = 0;
    out.z = 0;
    if (this.still) return out;
    let amplitude = 0;
    for (let i = 0; i < this.shakes.length; i++) {
      const shake = this.shakes[i]!;
      const age = (time - shake.start) / T;
      if (age < 0 || time >= shake.end) continue;
      amplitude += shake.amplitude * Math.exp(-age * 11);
    }
    if (amplitude === 0) return out;
    amplitude = Math.min(amplitude, EFFECTS.big.shake);
    const seconds = time / T;
    out.x = amplitude * Math.sin(seconds * 97);
    out.y = amplitude * 0.7 * Math.sin(seconds * 131 + 1.3);
    out.z = amplitude * 0.4 * Math.sin(seconds * 71 + 2.1);
    return out;
  }

  screenInto(out: ScreenState, time = this.playback.time): ScreenState {
    out.strength = 0;
    if (this.still) return out;
    for (let i = 0; i < this.flashes.length; i++) {
      const flash = this.flashes[i]!;
      if (time < flash.start || time >= flash.end) continue;
      const strength = flash.strength * (1 - (time - flash.start) / (flash.end - flash.start)) ** 2;
      if (strength > out.strength) {
        out.strength = strength;
        out.colour = flash.colour;
      }
    }
    return out;
  }

  numberScale(startTick: number, time = this.playback.time): number {
    const x = (time - startTick) / ticks(EFFECTS.numbers.seconds);
    return x < 0 || x >= 1 ? 1 : 1 + (EFFECTS.numbers.pop - 1) * (1 - easeOut(x));
  }

  stunInto(out: StunState, unit: number, time = this.playback.time): boolean {
    const { stuns, death } = this.playback.history(unit);
    if (death !== null && death <= time) return false;
    for (let i = stuns.length - 1; i >= 0; i--) {
      const stun = stuns[i]!;
      if (stun.tick > time) continue;
      if (time >= stun.endTick) return false;
      out.age = (time - stun.tick) / T;
      out.left = (stun.endTick - time) / T;
      return true;
    }
    return false;
  }

  grow(effect: Timed, seconds: number, time = this.playback.time): number {
    const span = ticks(seconds);
    return easeOut((time - effect.start) / span) * (1 - smooth((time - (effect.end - span)) / span));
  }

  shardsShare(unit: number, delaySeconds: number, time = this.playback.time): number {
    const { death } = this.playback.history(unit);
    if (death === null) return -1;
    return (time - death - ticks(delaySeconds)) / ticks(EFFECTS.shards.seconds);
  }

  sweepInto(out: SweepState, sweep: GiftSweep, near: Team, time = this.playback.time): SweepState {
    const share = (time - sweep.start) / Math.max(1e-6, sweep.end - sweep.start);
    out.dir = near === 'A' ? 1 : -1;
    out.head = sweepHead(clamp01(share), near);
    out.speed = SWEEP_PATH / Math.max(1e-6, sweep.end - sweep.start);
    out.strength = this.still || share < 0 || share >= 1 ? 0 : 1;
    return out;
  }

  giftRingInto(out: GiftRingState, ring: GiftRing, near: Team, time = this.playback.time): GiftRingState {
    const { ring: look, sweep } = GIFT_FX;
    const delay = this.still ? 0 : sweepShareAt(ring.x, near) * ticks(sweep.seconds);
    const x = (time - ring.start - delay) / ticks(look.seconds);
    if (x < 0 || x >= 1) return Object.assign(out, NO_RING);
    const swell = easeOut(x / look.swell);
    out.size = look.from + (look.to - look.from) * swell;
    out.strength = Math.min(1, x / (0.4 * look.swell)) * (1 - easeIn((x - look.swell) / (1 - look.swell)));
    return out;
  }

  giftSparksAge(sparks: GiftSparks, time = this.playback.time): number {
    if (this.still || time < sparks.start || time >= sparks.end) return -1;
    return (time - sparks.start) / T;
  }

  columnInto(out: ColumnState, column: GiftColumn, time = this.playback.time): ColumnState {
    const { drop, height, thin } = GIFT_FX.column;
    const age = time - column.start;
    out.bottom = height;
    out.width = 1;
    out.strength = 0;
    out.landing = -1;
    if (this.still || age < 0 || time >= column.end) return out;
    const dropTicks = ticks(drop);
    out.bottom = height * (1 - easeIn(age / dropTicks));
    const after = clamp01((age - dropTicks) / Math.max(1e-6, column.end - column.start - dropTicks));
    out.width = 1 - (1 - thin) * smooth(after);
    out.strength = Math.min(1, 0.4 + age / dropTicks) * (1 - after) ** 1.5;
    out.landing = age < dropTicks ? -1 : 1 - after;
    return out;
  }

  hornRingInto(out: GiftRingState, ring: HornRing, time = this.playback.time): GiftRingState {
    const x = (time - ring.start) / Math.max(1e-6, ring.end - ring.start);
    if (this.still || x < 0 || x >= 1) return Object.assign(out, NO_RING);
    out.size = 0.3 + (ring.to - 0.3) * (1 - (1 - x) ** 1.6);
    out.strength = GIFT_FX.horn.strength * Math.min(1, x * 12) * (1 - easeIn(x));
    return out;
  }

  private record(e: CombatEvent): void {
    for (let i = 0; i < this.parts.length; i++) this.parts[i]!.event?.(e);
    switch (e.type) {
      case 'gift':
        this.gift(e);
        break;
      case 'attack':
        if (e.ranged || this.playback.combat.state.units[e.unit]?.unitId === 'sauron') this.attackImpacts.push({ source: e.unit, target: e.target, hitTick: e.hitTick });
        break;
      case 'cast':
        this.cast(e);
        break;
      case 'dash': {
        if (e.kind === 'flank') {
          if (e.arriveTick > e.departTick) this.ribbons.push({ start: e.departTick, end: e.arriveTick + ticks(EFFECTS.ribbon.fade), arrive: e.arriveTick, unit: e.unit, colour: EFFECTS.flank.colour, swap: false });
          break;
        }
        const cast = this.casting[e.unit];
        if (cast?.charge === true && cast.tick === e.tick) {
          const ribbon: Ribbon = { start: e.departTick, end: e.arriveTick + ticks(EFFECTS.ribbon.fade), arrive: e.arriveTick, unit: e.unit, colour: cast.look.colour, swap: false };
          this.ribbons.push(ribbon);
          cast.owned.push({ effect: ribbon, needs: e.departTick, comes: e.departTick });
        }
        break;
      }
      case 'damage': {
        const { hit, drain } = EFFECTS;
        const lasts = ticks(Math.max(hit.pushSeconds, hit.squashSeconds, drain.hold + drain.seconds));
        this.hits.push({ start: e.tick, end: e.tick + lasts, target: e.target, source: e.source, lost: e.amount - e.absorbed, push: !e.poison, blow: !e.poison });
        this.shields.damage(e);
        this.bolts.damage(e, this.missiles);
        if (e.poison) break;
        if (e.kind === 'ability') this.reach(e.source, e.target, e.tick, e.damageType);
        else if (e.kind === 'attack') this.attackLands(e.source, e.target, e.tick);
        else if (e.kind === 'trait') this.impact(e.target, e.tick, e.damageType);
        break;
      }
      case 'heal':
        this.heals.heal(e, this.reach(e.source, e.target, e.tick, null));
        break;
      case 'shield':
        this.shields.shield(e, this.reach(e.source, e.target, e.tick, null));
        break;
      case 'status':
        if (e.expiresTick !== null) this.reach(e.source, e.target, e.tick, null);
        if (e.trait === 'istari' || e.trait === 'rohan') (this.stackTicks[e.trait][e.target] ??= []).push(e.tick);
        if (this.dead(e.target, e.tick)) break;
        if (e.status === 'buff' && e.stat !== null) {
          if (e.expiresTick !== null) this.statusRing(e.target, 'buff', EFFECTS.buff.colours[e.stat as BuffStat], e.tick, e.expiresTick);
        } else if (e.status === 'slow' && e.expiresTick !== null) {
          this.statusRing(e.target, 'slow', EFFECTS.rings.slow, e.tick, e.expiresTick);
        } else if (e.status === 'reduce' && e.expiresTick !== null) {
          this.statusRing(e.target, 'reduce', EFFECTS.rings.reduce, e.tick, e.expiresTick);
        } else if (e.status === 'silence') {
          const end = e.expiresTick ?? Infinity;
          const seal = this.seals.find((s) => s.unit === e.target && s.end > e.tick);
          if (seal === undefined) this.seals.push({ start: e.tick, end, unit: e.target });
          else seal.end = Math.max(seal.end, end);
        }
        break;
      case 'displace':
        this.displace(e);
        break;
      case 'interrupt':
        this.interrupt(e);
        break;
      case 'shrug': {
        (this.shrugTicks[e.unit] ??= []).push(e.tick);
        const feet = e.status === 'knockback' || e.status === 'throw' || e.status === 'pull';
        this.shrugFlares.push({ start: e.tick, end: e.tick + ticks(EFFECTS.shrug.seconds), unit: e.unit, source: e.source, feet, seed: this.bursted++ });
        break;
      }
      case 'prey':
        for (const prey of this.preys) if (prey.team === e.team) prey.end = Math.min(prey.end, Math.max(prey.start, e.tick));
        this.preys.push({ start: e.tick, end: Infinity, unit: e.unit, team: e.team });
        break;
      case 'death': {
        const cast = this.casting[e.unit];
        if (cast !== undefined) this.cancel(cast, e.tick);
        this.endStatuses(e.unit, e.tick);
        this.shields.death(e.unit, e.tick);
        this.stopRibbons(e.unit, e.tick);
        for (const dust of this.knockDust) if (dust.unit === e.unit && dust.arrive > e.tick) dust.arrive = Math.max(dust.start, e.tick);
        for (const thrown of this.thrown) if (thrown.unit === e.unit) cut(thrown, e.tick);
        if (e.executedBy !== null) this.execute(e);
        for (const prey of this.preys) if (prey.unit === e.unit) prey.end = Math.min(prey.end, Math.max(prey.start, e.tick));
        break;
      }
      case 'end':
        this.finish(e.tick);
        break;
      default:
        break;
    }
  }

  private gift(e: GiftEvent): void {
    const { combat, tier } = GIFTS[e.gift];
    if (combat === undefined) return;
    const colour = GIFT_FX.tiers[tier];
    const tick = this.playback.opening.giftTick(this.giftSlots[e.team]++);
    const higher = <E extends { tier: GiftTier; colour: number }>(effect: E): E => {
      if (TIER_RANK[tier] > TIER_RANK[effect.tier]) Object.assign(effect, { tier, colour });
      return effect;
    };
    if (combat.stats !== undefined) {
      const { sweep, ring } = GIFT_FX;
      const shared = this.giftSweeps.find((s) => s.team === e.team && s.start === tick);
      if (shared === undefined) this.giftSweeps.push({ start: tick, end: tick + ticks(sweep.seconds), team: e.team, rows: new Set(reachedRows(combat.who)), tier, colour });
      else for (const row of reachedRows(combat.who)) higher(shared).rows.add(row);
      for (const unit of e.units) {
        const own = this.giftRings.find((r) => r.unit === unit && r.start === tick);
        if (own !== undefined) {
          higher(own);
          continue;
        }
        const { x } = this.playback.positionInto(at, unit, tick);
        this.giftRings.push({ start: tick, end: tick + ticks(sweep.seconds + ring.seconds), unit, team: e.team, x, tier, colour });
      }
    }
    if (combat.startMana !== undefined) for (const unit of e.units) this.giftSparks.push({ start: tick, end: tick + ticks(GIFT_FX.mana.seconds), unit, colour, seed: this.bursted++ });
    if (combat.startShield !== undefined) for (const unit of e.units) this.giftColumns.push({ start: tick, end: tick + ticks(GIFT_FX.column.seconds), unit });
    if (combat.stunEnemiesSeconds !== undefined) {
      const { horn } = GIFT_FX;
      const { backCentre } = TEAM_HALVES[e.team];
      const enemy = TEAM_HALVES[e.team === 'A' ? 'B' : 'A'];
      let far = 0;
      for (const h of enemy.hexes) far = Math.max(far, Math.hypot(h.x - backCentre.x, h.z - backCentre.z));
      for (let i = 0; i < horn.count; i++) {
        const start = tick + ticks(i * horn.gap);
        this.hornRings.push({ start, end: start + ticks(horn.seconds), team: e.team, x: backCentre.x, z: backCentre.z, to: far + HEX_REACH });
      }
    }
  }

  private dead(unit: number, tick: number): boolean {
    const { death } = this.playback.history(unit);
    return death !== null && death <= tick;
  }

  private endStatuses(unit: number, tick: number): void {
    const shrink = ticks(AURA_LOOKS.out);
    for (const ring of this.statusRings) if (ring.unit === unit) ring.end = Math.max(ring.start, Math.min(ring.end, tick + shrink));
    const fade = ticks(EFFECTS.silence.grow);
    for (const seal of this.seals) if (seal.unit === unit) seal.end = Math.max(seal.start, Math.min(seal.end, tick + fade));
  }

  private displace(e: DisplaceEvent): void {
    switch (e.kind) {
      case 'knockback':
      case 'pull': {
        for (const h of this.hits) if (h.target === e.unit && h.start === e.tick) h.push = false;
        this.knockDust.push({ start: e.tick, end: e.arriveTick + ticks(EFFECTS.knockback.fade), unit: e.unit, arrive: e.arriveTick });
        break;
      }
      case 'swap': {
        const colour = this.lookOf(e.source).colour;
        this.ribbons.push({ start: e.tick, end: e.arriveTick + ticks(EFFECTS.ribbon.fade), arrive: e.arriveTick, unit: e.unit, colour, swap: true });
        break;
      }
      case 'throw': {
        const cast = this.casting[e.source];
        if (cast?.boulder != null) cut(cast.boulder, e.tick);
        this.thrown.push({ start: e.tick, end: e.arriveTick, unit: e.unit, source: e.source, colour: (cast?.look ?? this.lookOf(e.source)).colour });
        break;
      }
    }
  }

  private execute(e: DeathEvent): void {
    const executor = e.executedBy!;
    const { execute } = EFFECTS;
    this.slashes.push({ start: e.tick, end: e.tick + ticks(execute.seconds), unit: e.unit, executor, colour: this.lookOf(executor).colour, seed: this.bursted });
    this.bursts.push({ start: e.tick, end: e.tick + ticks(execute.sparkSeconds), unit: e.unit, x: 0, y: 0, z: 0, colour: execute.sparks, count: execute.count, speed: execute.speed, seed: this.bursted++, heart: false });
    this.hitStops.push({ start: e.tick, end: e.tick + 2 * HIT_STOP_TICKS, units: [executor, e.unit] });
  }

  private lookOf(unit: number): AbilityLook {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    if (unitId === undefined) return EFFECTS.abilityDefault.physical;
    const ability = abilityOf(unitId);
    return abilityLook(unitId, damageTypeOf(ability));
  }

  private statusRing(unit: number, kind: StatusRing['kind'], colour: number, tick: number, end: number): void {
    const ring = this.statusRings.find((r) => r.unit === unit && r.kind === kind && r.end > tick);
    if (ring === undefined) this.statusRings.push({ start: tick, end, unit, kind, colour });
    else ring.end = Math.max(ring.end, end);
  }

  private cast(e: CastEvent): void {
    const { playback } = this;
    const unit = playback.combat.state.units[e.unit]!;
    const look = abilityLook(unit.unitId, damageTypeOf(abilityOf(unit.unitId)));
    const team = playback.history(e.unit).team ?? unit.team;
    const caster = playback.position(e.unit, e.tick);
    const cast: CastFx = {
      unit: e.unit,
      team,
      look,
      tick: e.tick,
      release: e.releaseTick,
      charge: e.aims.some((aim) => aim.delivery === 'charge'),
      boulder: null,
      landings: [],
      owned: [],
    };
    const own: Own = (list, effect, needs, comes) => {
      list.push(effect);
      cast.owned.push({ effect, needs, comes });
    };
    own(this.gathers, { start: e.tick, end: e.releaseTick + ticks(EFFECTS.gather.fade), unit: e.unit, colour: look.colour, release: e.releaseTick, dropped: null }, Infinity, e.releaseTick);
    this.heals.cast(e, abilityOf(unit.unitId), own);
    this.bolts.cast(e, look, own);
    const horn = this.horns.cast(e, abilityOf(unit.unitId), caster, own);

    for (const aim of e.aims) {
      const flies = aim.delivery === 'projectile' || aim.delivery === 'lob';
      const area = aim.select === 'area' && aim.centre !== null && aim.hexes.some((h) => distance(h.hex, aim.centre!) >= EFFECTS.big.flashRadius);
      for (const h of aim.hexes) this.landing(cast, h.landTick, area || aim.delivery === 'lob', flies ? e.releaseTick : h.landTick);
      for (const u of aim.units) {
        for (let k = 0; k < aim.hits; k++) {
          const land = u.landTick + k * aim.hitGap;
          const loosed = aim.select === 'bounce' ? e.releaseTick : e.releaseTick + k * aim.hitGap;
          this.landing(cast, land, false, aim.delivery === 'projectile' ? loosed : land);
        }
      }

      if (aim.side === 'ally') {
        if (aim.hexes.length > 0 && !horn) {
          const centre = aim.centre === null ? caster : hexToWorld(aim.centre);
          const land = aim.hexes[0]!.landTick;
          const { wave } = EFFECTS;
          own(this.rings, { start: land, end: land + ticks(wave.seconds), x: centre.x, z: centre.z, from: 0.3, to: reach(centre, aim.hexes), colour: look.colour, strength: wave.strength }, land, land);
        }
        continue;
      }

      for (const h of aim.hexes) {
        const { x, z } = hexToWorld(h.hex);
        own(this.marks, { start: e.tick, end: h.landTick + ticks(EFFECTS.telegraph.linger), x, z, land: h.landTick, colour: look.colour, team, dropped: null }, flies ? e.releaseTick : h.landTick, h.landTick);
      }

      if (aim.delivery === 'projectile' && aim.units.length > 0) this.projectiles(cast, aim, e, own);
      else if (aim.delivery === 'pull') for (const u of aim.units) own(this.aimLines, { start: e.tick, end: e.releaseTick, source: e.unit, target: u.unit, colour: look.colour, team, release: e.releaseTick, dropped: null }, Infinity, e.releaseTick);
      else if (aim.delivery === 'projectile' && aim.hexes.length > 0) {
        const last = aim.hexes.at(-1)!;
        const to = hexToWorld(last.hex);
        own(this.missiles, { start: e.releaseTick, end: last.landTick, kind: look.projectile ?? 'arrow', colour: look.colour, from: e.unit, to: null, toX: to.x, toZ: to.z, lob: false }, e.releaseTick, last.landTick);
      } else if (aim.delivery === 'lob' && aim.hexes.length > 0) {
        const centre = hexToWorld(aim.centre ?? aim.hexes[0]!.hex);
        const land = aim.hexes[0]!.landTick;
        const lob: Missile = { start: e.releaseTick, end: land, kind: look.projectile ?? 'fireball', colour: look.colour, from: e.unit, to: null, toX: centre.x, toZ: centre.z, lob: true };
        own(this.missiles, lob, e.releaseTick, land);
        const throwAim = e.aims.find((a) => a.delivery === 'throw');
        if (throwAim !== undefined) cast.boulder = lob;
        const lift = throwAim?.units[0];
        if (lift !== undefined) {
          const target = playback.combat.state.units[lift.unit];
          if (target !== undefined && !isLarge(target.unitId) && !(target.team !== unit.team && target.shrugs > 0)) {
            own(this.emptyHands, { start: e.tick, end: e.releaseTick, unit: e.unit }, Infinity, e.releaseTick);
          }
        }
        const { scorch } = EFFECTS;
        own(this.scorches, { start: land, end: land + ticks(scorch.seconds), x: centre.x, z: centre.z }, e.releaseTick, land);
      }

      if (aim.hexes.length === 0 || (horn && aim.select === 'enemiesWithin')) continue;
      if (this.strikes.aim(e, aim, look.colour, caster, own)) continue;
      const { shockwave } = EFFECTS;
      const needs = flies ? e.releaseTick : 0;
      if (aim.select === 'line' || aim.select === 'cone') {
        const cone = aim.select === 'cone';
        for (const h of aim.hexes) {
          const { x, z } = hexToWorld(h.hex);
          const start = h.landTick + (cone ? ticks(shockwave.sweep) * Math.max(0, Math.hypot(x - caster.x, z - caster.z) - HEX_SPACING) : 0);
          own(this.rings, { start, end: start + ticks(shockwave.seconds) * 0.7, x, z, from: 0.2, to: 1.1, colour: look.colour, strength: 1 }, needs || h.landTick, h.landTick);
        }
      } else {
        const centre = aim.centre === null ? caster : hexToWorld(aim.centre);
        const land = aim.hexes[0]!.landTick;
        const to = reach(centre, aim.hexes);
        own(this.rings, { start: land, end: land + ticks(shockwave.seconds), x: centre.x, z: centre.z, from: 0.3, to, colour: look.colour, strength: 1 }, needs || land, land);
        own(this.rings, { start: land + 1.5, end: land + 1.5 + ticks(shockwave.seconds) * 1.2, x: centre.x, z: centre.z, from: 0.3, to: to * 0.85, colour: look.colour, strength: 0.3 }, needs || land, land);
        const heart = aim.delivery === 'lob';
        own(this.bursts, { start: land, end: land + ticks(0.6), unit: null, x: centre.x, y: 0.35, z: centre.z, colour: look.colour, count: Math.min(46, 10 + 6 * aim.hexes.length), speed: 4 + 2 * to, seed: this.bursted++, heart }, needs || land, land);
      }
    }
    this.pending.push(cast);
    this.casting[e.unit] = cast;
  }

  private projectiles(cast: CastFx, aim: CastAim, e: CastEvent, own: Own): void {
    const { look, team } = cast;
    const kind = look.projectile ?? 'arrow';
    const bounce = aim.select === 'bounce';
    for (let i = 0; i < aim.units.length; i++) {
      const u = aim.units[i]!;
      if (!bounce || i === 0) own(this.aimLines, { start: e.tick, end: e.releaseTick, source: e.unit, target: u.unit, colour: look.colour, team, release: e.releaseTick, dropped: null }, Infinity, e.releaseTick);
      if (bounce) {
        const start = i === 0 ? e.releaseTick : aim.units[i - 1]!.landTick;
        const from = i === 0 ? e.unit : aim.units[i - 1]!.unit;
        own(this.missiles, { start, end: u.landTick, kind, colour: look.colour, from, to: u.unit, toX: 0, toZ: 0, lob: false }, e.releaseTick, u.landTick);
        continue;
      }
      for (let k = 0; k < aim.hits; k++) {
        const start = e.releaseTick + k * aim.hitGap;
        own(this.missiles, { start, end: u.landTick + k * aim.hitGap, kind, colour: look.colour, from: e.unit, to: u.unit, toX: 0, toZ: 0, lob: false }, start, u.landTick + k * aim.hitGap);
      }
    }
  }

  private landing(cast: CastFx, tick: number, flash: boolean, needs: number): void {
    const landing = cast.landings.find((l) => l.tick === tick);
    if (landing === undefined) cast.landings.push({ tick, needs, flash, reached: [], types: [], done: false });
    else {
      landing.flash ||= flash;
      landing.needs = Math.min(landing.needs, needs);
    }
  }

  private reach(source: number, target: number, tick: number, type: DamageType | null): boolean {
    const cast = this.casting[source];
    const landing = cast?.landings.find((l) => l.tick === tick && !l.done);
    if (landing === undefined) return false;
    const i = landing.reached.indexOf(target);
    if (i < 0) {
      landing.reached.push(target);
      landing.types.push(type);
    } else if (type !== null) {
      landing.types[i] = type;
    }
    return true;
  }

  private attackLands(source: number, target: number, tick: number): void {
    const i = this.attackImpacts.findIndex((s) => s.source === source && s.target === target && s.hitTick === tick);
    if (i < 0) return;
    this.attackImpacts.splice(i, 1);
    const unitId = this.playback.combat.state.units[source]?.unitId;
    if (unitId === undefined) return;
    const colour = unitId === 'sauron' ? abilityLook(unitId).colour : shotLook(unitId).colour;
    const impact = unitId === 'sauron' ? EFFECTS.maceImpact : EFFECTS.shot.impact;
    const end = tick + ticks(impact.seconds);
    this.bursts.push({ start: tick, end, unit: target, x: 0, y: 0, z: 0, colour, count: impact.count, speed: impact.speed, seed: this.bursted++, heart: false });
    this.glows.push({ start: tick, end, unit: target, x: 0, y: 0, z: 0, colour, size: impact.glow });
  }

  private impact(unit: number, tick: number, type: DamageType): void {
    const { sparks, impactGlow } = EFFECTS;
    this.bursts.push({ start: tick, end: tick + ticks(sparks.seconds), unit, x: 0, y: 0, z: 0, colour: sparks[type], count: sparks.count, speed: sparks.speed, seed: this.bursted++, heart: false });
    this.glows.push({ start: tick, end: tick + ticks(impactGlow.seconds), unit, x: 0, y: 0, z: 0, colour: 0xfff0d0, size: impactGlow.size });
  }

  private settle(tick: number): void {
    for (let i = 0; i < this.attackImpacts.length; i++) if (this.attackImpacts[i]!.hitTick <= tick) this.attackImpacts.splice(i--, 1);
    for (let c = 0; c < this.pending.length; c++) {
      const cast = this.pending[c]!;
      let left = 0;
      for (let l = 0; l < cast.landings.length; l++) {
        const landing = cast.landings[l]!;
        if (landing.done) continue;
        if (landing.tick > tick) {
          left++;
          continue;
        }
        landing.done = true;
        this.land(cast, landing);
      }
      if (left === 0) {
        this.pending.splice(c--, 1);
        if (this.casting[cast.unit] === cast) this.casting[cast.unit] = undefined;
      }
    }
  }

  private land(cast: CastFx, landing: Landing): void {
    const { big, sparks, impactGlow } = EFFECTS;
    let enemies = 0;
    for (const unit of landing.reached) if (this.playback.history(unit).team !== cast.team) enemies++;
    const isBig = enemies >= big.units || (enemies > 0 && cast.release - cast.tick >= Math.round(ticks(big.windup)));
    const { tick } = landing;
    for (let i = 0; i < landing.reached.length; i++) {
      const unit = landing.reached[i]!;
      const type = landing.types[i]!;
      if (this.playback.history(unit).team !== cast.team) {
        const colour = type === null ? cast.look.colour : sparks[type];
        this.bursts.push({ start: tick, end: tick + ticks(sparks.seconds), unit, x: 0, y: 0, z: 0, colour, count: isBig ? sparks.bigCount : sparks.count, speed: sparks.speed, seed: this.bursted++, heart: false });
        this.glows.push({ start: tick, end: tick + ticks(impactGlow.seconds), unit, x: 0, y: 0, z: 0, colour: 0xfff0d0, size: isBig ? impactGlow.bigSize : impactGlow.size });
      } else if (!this.heals.bloomed(unit, tick) && !this.lifesteal.bit(unit, tick) && !this.horns.rallied(unit, tick)) {
        this.glows.push({ start: tick, end: tick + ticks(0.4), unit, x: 0, y: 0, z: 0, colour: cast.look.colour, size: 1.6 });
      }
    }
    if (!isBig) return;
    this.shakes.push({ start: tick, end: tick + ticks(big.shakeSeconds), amplitude: big.shake });
    this.hitStops.push({ start: tick, end: tick + 2 * HIT_STOP_TICKS, units: [cast.unit, ...landing.reached] });
    if (landing.flash) this.flashes.push({ start: tick, end: tick + ticks(big.flashSeconds), colour: cast.look.colour, strength: big.flash });
  }

  private cancel(cast: CastFx, tick: number): void {
    for (const { effect, needs } of cast.owned) if (needs > tick) cut(effect, tick);
    for (const landing of cast.landings) if (landing.needs > tick) landing.done = true;
    this.stopRibbons(cast.unit, tick);
  }

  private interrupt(e: InterruptEvent): void {
    const i = this.pending.findIndex((c) => c.unit === e.unit && c.tick === e.castTick);
    if (i < 0) return;
    const cast = this.pending[i]!;
    const tick = e.tick;
    for (const { effect } of cast.owned) {
      if ('dropped' in effect) {
        const droppable = effect as Droppable;
        droppable.dropped = tick;
        droppable.end = Math.min(droppable.end, tick + DROP_TICKS);
      } else {
        cut(effect, tick);
      }
    }
    for (const landing of cast.landings) landing.done = true;
    this.stopRibbons(cast.unit, tick);
    this.pending.splice(i, 1);
    if (this.casting[cast.unit] === cast) this.casting[cast.unit] = undefined;
    const { fizzle } = EFFECTS.interrupt;
    this.fizzles.push({ start: tick, end: tick + ticks(fizzle.seconds), unit: cast.unit, colour: fizzleColour(cast.look.colour), count: fizzle.count, seed: this.bursted++ });
  }

  private finish(tick: number): void {
    for (const cast of this.pending) {
      for (const { effect, comes } of cast.owned) if (comes > tick) cut(effect, tick);
      for (const landing of cast.landings) if (landing.tick > tick) landing.done = true;
    }
    this.stopRibbons(null, tick);
  }

  private stopRibbons(unit: number | null, tick: number): void {
    for (const ribbon of this.ribbons) if ((unit === null || ribbon.unit === unit) && ribbon.arrive > tick) ribbon.arrive = Math.max(tick, ribbon.start);
  }
}

function cut(effect: Timed, tick: number): void {
  effect.end = Math.min(effect.end, Math.max(tick, effect.start));
}
