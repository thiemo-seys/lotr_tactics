import type { AbilityStep, Delivery, Effect, Selector } from '../data/units.js';
import { distance, hexEquals, isOnBoard, type Hex } from '../hex.js';
import type { Team } from '../types.js';
import { bestClusterHex, dashHex, isHexSelector, lineDashHex, nearestFreeHex, pullHex, selectsAllies, type Selection } from './abilities.js';
import type { AimDelivery, CastAim, DashEvent } from './events.js';
import type { Unit } from './fighters.js';
import {
  HIT_GAP_TICKS,
  LOB_TICKS,
  dashTicks,
  flightTicks,
  type CastPlan,
  type Claim,
  type LandingGroup,
  type LockedStep,
  type Shot,
} from './queue.js';
import { dealt, slideHex, slidePath } from './slide.js';

export interface CastContext {
  readonly tick: number;
  readonly claims: Claim[];
  selectFor(
    unit: Unit,
    selector: Selector,
    options?: { origin?: Hex; enemies?: readonly Unit[]; allies?: readonly Unit[]; throwLanding?: Hex | null; path?: readonly Hex[] },
  ): Selection<Unit>;
  isFreeFor(mover: Unit | null): (hex: Hex) => boolean;
  targetableEnemies(unit: Unit): Unit[];
  ensureTarget(unit: Unit): Unit | null;
  living(team?: Team): Unit[];
}

export function lockStep(fight: CastContext, unit: Unit, abilityDelivery: Delivery, step: Extract<AbilityStep, { select: Selector }>, index: number, plan: CastPlan): void {
  const { release } = plan;
  const swaps = step.effects.some((e) => e.kind === 'swap');
  const slide = step.effects.find((e) => e.kind === 'slide');
  const path = slide === undefined ? undefined : claimSlide(fight, unit, plan, slide.hexes);
  const selection = fight.selectFor(unit, step.select, {
    origin: plan.origin,
    throwLanding: plan.throwLanding,
    ...(path === undefined ? {} : { path }),
    ...(swaps
      ? {
          allies: swapClaimedByOther(fight, unit, unit.hex)
            ? []
            : fight.living(unit.team).filter((ally) => !swapClaimedByOther(fight, unit, ally.hex)),
        }
      : {}),
  });
  const byHex = isHexSelector(step.select);
  const charge = step.effects.some((e) => e.kind === 'dashThroughLine');
  const locked: LockedStep = {
    selector: step.select,
    enemy: !selectsAllies(step.select),
    reached: [],
    stopped: new Set(),
    pushFrom: charge ? plan.origin : null,
  };
  const hits = step.effects.reduce((n, e) => (e.kind === 'damage' ? Math.max(n, e.hits ?? 1) : n), 1);
  const gap = (hit: number) => hit * HIT_GAP_TICKS;
  const isDash = (e: Effect) => e.kind === 'dashAdjacentTo' || e.kind === 'dashThroughLine' || e.kind === 'pull' || e.kind === 'slide';
  const firstHit = step.effects.filter((e) => !isDash(e));
  const laterHits = step.effects.filter((e) => e.kind === 'damage' || e.kind === 'healFromDamage');

  const groups = new Map<string, LandingGroup>();
  const add = (tick: number, hit: number, shot: Shot | null, target: Unit | Hex, effects: readonly Effect[], part = 0) => {
    const key = `${tick}/${hit}/${part}`;
    let group = groups.get(key);
    if (group === undefined) {
      group = { tick, hit, shot, effects, units: [], hexes: [] };
      groups.set(key, group);
    }
    if ('id' in target) group.units.push(target);
    else group.hexes.push(target);
  };
  const firstLand = new Map<Unit | Hex, number>();
  const landAll = (firstTick: (target: Unit | Hex) => number, shots: readonly Shot[] = []) => {
    for (const target of byHex ? selection.hexes : selection.units) {
      const tick = firstTick(target);
      firstLand.set(target, tick);
      for (let hit = 0; hit < hits; hit++) add(tick + gap(hit), hit, shots[hit] ?? null, target, hit === 0 ? firstHit : laterHits);
    }
  };
  const hexOf = (target: Unit | Hex): Hex => ('id' in target ? target.hex : target);

  if (swaps) claimSwap(fight, unit, plan, selection.units[0]);
  let delivery: AimDelivery;
  let volley: CastAim['units'] | null = null;
  const dashAt = step.effects.findIndex((e) => e.kind === 'dashAdjacentTo' || e.kind === 'pull');
  const throws = step.effects.find((e) => e.kind === 'throw');
  if (throws !== undefined) {
    delivery = 'throw';
    const landTick = release + LOB_TICKS;
    claimThrow(fight, unit, plan, throws.near.radius, selection.units[0] ?? null, landTick);
    for (const u of selection.units) firstLand.set(u, landTick);
    if (step.effects.some((e) => e.kind !== 'throw')) landAll(() => landTick, loose(unit, plan, hits));
  } else if (slide !== undefined) {
    delivery = 'slide';
    const targets = dealt(hits, selection.units);
    const shots = loose(unit, plan, targets.length);
    volley = targets.map((target, arrow) => {
      const landTick = release + gap(arrow) + flightTicks(distance(plan.origin, target.hex));
      add(landTick, arrow, shots[arrow]!, target, firstHit);
      return { unit: target.id, landTick };
    });
  } else if (dashAt >= 0) {
    const pulls = step.effects[dashAt]!.kind === 'pull';
    delivery = pulls ? 'pull' : 'dash';
    const target = selection.units[0];
    let arriveTick = release;
    if (pulls) {
      arriveTick = claimPull(fight, unit, plan, target ?? null);
    } else if (target !== undefined) {
      unit.target = target.id;
      arriveTick = claimDash(fight, unit, plan, dashHex(unit.team, plan.origin, target.hex, fight.isFreeFor(unit)));
    }
    const before = step.effects.slice(0, dashAt).filter((e) => !isDash(e));
    const after = step.effects.slice(dashAt + 1).filter((e) => !isDash(e));
    for (const u of selection.units) {
      firstLand.set(u, arriveTick);
      if (before.length > 0) add(plan.strikeTick, 0, null, u, before, 1);
      add(arriveTick, 0, null, u, after);
      for (let hit = 1; hit < hits; hit++) add(arriveTick + gap(hit), hit, null, u, laterHits);
    }
    if (!pulls) plan.strikeTick = arriveTick;
    plan.partEnd = Math.max(plan.partEnd, arriveTick + gap(hits - 1));
  } else if (charge) {
    delivery = 'charge';
    const from = plan.origin;
    claimDash(fight, unit, plan, lineDashHex(selection.hexes, fight.isFreeFor(unit)));
    const reach = (target: Unit | Hex) => release + dashTicks(distance(from, hexOf(target)));
    landAll(reach);
    for (const hex of selection.hexes) plan.partEnd = Math.max(plan.partEnd, reach(hex) + gap(hits - 1));
  } else if (!locked.enemy || abilityDelivery === 'strike') {
    delivery = 'strike';
    const tick = plan.strikeTick;
    landAll(() => tick);
    plan.partEnd = Math.max(plan.partEnd, tick + gap(hits - 1));
  } else if (abilityDelivery === 'lob') {
    delivery = 'lob';
    landAll(() => release + LOB_TICKS, loose(unit, plan, hits));
  } else {
    delivery = 'projectile';
    const from = plan.origin;
    const shots = loose(unit, plan, hits);
    if (step.select.kind === 'bounce') {
      let flown = 0;
      let last = from;
      landAll((target) => {
        flown += distance(last, hexOf(target));
        last = hexOf(target);
        return release + flightTicks(flown);
      }, shots);
    } else {
      landAll((target) => release + flightTicks(distance(from, hexOf(target))), shots);
    }
  }

  for (const { tick, ...group } of groups.values()) {
    plan.landings.push({ kind: 'landing', dueTick: tick, landing: { caster: unit, step: locked, ...group } });
  }
  plan.aims.push({
    step: index,
    select: step.select.kind,
    side: locked.enemy ? 'enemy' : 'ally',
    delivery,
    units: volley ?? (byHex ? [] : selection.units.map((u) => ({ unit: u.id, landTick: firstLand.get(u)! }))),
    hexes: byHex ? selection.hexes.filter(isOnBoard).map((hex) => ({ hex, landTick: firstLand.get(hex)! })) : [],
    hits: volley === null ? hits : 1,
    hitGap: hits > 1 ? HIT_GAP_TICKS : 0,
    centre: selection.centre,
  });
}

function claimDash(fight: CastContext, unit: Unit, plan: CastPlan, to: Hex | null, kind: DashEvent['kind'] = 'ability'): number {
  if (to === null || hexEquals(to, unit.hex)) return plan.release;
  const arriveTick = plan.release + dashTicks(distance(unit.hex, to));
  unit.claim = to;
  plan.dashes.push({ type: 'dash', tick: fight.tick, unit: unit.id, from: unit.hex, to, departTick: plan.release, arriveTick, kind });
  plan.goes.push({ kind: 'depart', dueTick: plan.release, unit, to });
  plan.origin = to;
  return arriveTick;
}

function claimSlide(fight: CastContext, unit: Unit, plan: CastPlan, hexes: number): Hex[] {
  const target = fight.ensureTarget(unit);
  const to = slideHex(unit, hexes, target?.hex ?? null, fight.targetableEnemies(unit), fight.isFreeFor(unit));
  const path = slidePath(unit.team, unit.hex, to);
  plan.partEnd = Math.max(plan.partEnd, claimDash(fight, unit, plan, to, 'slide'));
  return path;
}

function claimSwap(fight: CastContext, unit: Unit, plan: CastPlan, ally: Unit | undefined): void {
  if (ally === undefined || ally === unit || ally.large) return;
  const arriveTick = plan.release + dashTicks(distance(unit.hex, ally.hex));
  const claims: Claim[] = [
    { hex: ally.hex, kind: 'swap', caster: unit, freeTo: [unit] },
    { hex: unit.hex, kind: 'swap', caster: unit, freeTo: [ally] },
  ];
  fight.claims.push(...claims);
  plan.goes.push({ kind: 'swap', dueTick: plan.release, caster: unit, ally, to: ally.hex, back: unit.hex, arriveTick, claims });
  plan.partEnd = Math.max(plan.partEnd, arriveTick);
}

function swapClaimedByOther(fight: CastContext, caster: Unit, hex: Hex): boolean {
  return fight.claims.some((c) => c.kind === 'swap' && c.caster !== caster && c.caster.alive && hexEquals(c.hex, hex));
}

function claimThrow(fight: CastContext, unit: Unit, plan: CastPlan, radius: number, thrown: Unit | null, arriveTick: number): void {
  const enemies = fight.targetableEnemies(unit).filter((e) => e !== thrown);
  const centre = bestClusterHex(unit.team, enemies, radius, fight.ensureTarget(unit)?.hex ?? null);
  const free = nearestFreeHex(unit.team, centre, fight.isFreeFor(null));
  const to = free ?? centre;
  const claim: Claim | null = thrown !== null && !thrown.large && free !== null ? { hex: to, kind: 'throw', caster: unit, freeTo: [unit] } : null;
  if (claim !== null) fight.claims.push(claim);
  plan.throwLanding = to;
  plan.goes.push({ kind: 'lift', dueTick: plan.release, how: 'throw', caster: unit, unit: thrown, to, claim, arriveTick });
}

function claimPull(fight: CastContext, unit: Unit, plan: CastPlan, pulled: Unit | null): number {
  if (pulled === null || pulled.large) return plan.release;
  const to = pullHex(unit.team, plan.origin, pulled.hex, fight.isFreeFor(pulled));
  if (to === null || hexEquals(to, pulled.hex)) return plan.release;
  const arriveTick = plan.release + dashTicks(distance(pulled.hex, to));
  const claim: Claim = { hex: to, kind: 'pull', caster: unit, freeTo: [] };
  fight.claims.push(claim);
  plan.goes.push({ kind: 'lift', dueTick: plan.release, how: 'pull', caster: unit, unit: pulled, to, claim, arriveTick });
  return arriveTick;
}

function loose(caster: Unit, plan: CastPlan, hits: number): Shot[] {
  return Array.from({ length: hits }, (_, hit) => {
    const shot: Shot = { loosed: false };
    const dueTick = plan.release + hit * HIT_GAP_TICKS;
    plan.goes.push({ kind: 'loose', dueTick, caster, shot });
    plan.partEnd = Math.max(plan.partEnd, dueTick);
    return shot;
  });
}
