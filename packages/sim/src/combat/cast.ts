// A cast as it is set up at the cast tick (docs/sim-spec.md section 10.6, At the cast): each step
// selects and locks what it reaches, works out when it lands by its delivery, and claims the hexes
// its dash, charge, swap, throw or pull will move units to. The fight queues what it returns.

import type { AbilityStep, Delivery, Effect, Selector } from '../data/units.js';
import { distance, hexEquals, isOnBoard, type Hex } from '../hex.js';
import type { Team } from '../types.js';
import { bestClusterHex, dashHex, isHexSelector, lineDashHex, nearestFreeHex, pullHex, selectsAllies, type Selection } from './abilities.js';
import type { AimDelivery } from './events.js';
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

/** What setting up a cast asks of the fight (combat.ts). */
export interface CastContext {
  readonly tick: number;
  /** The hexes casts' swaps, throws and pulls have claimed until their release (section 10.4). */
  readonly claims: Claim[];
  selectFor(
    unit: Unit,
    selector: Selector,
    options?: { origin?: Hex; enemies?: readonly Unit[]; allies?: readonly Unit[]; throwLanding?: Hex | null },
  ): Selection<Unit>;
  isFreeFor(mover: Unit | null): (hex: Hex) => boolean;
  targetableEnemies(unit: Unit): Unit[];
  ensureTarget(unit: Unit): Unit | null;
  living(team?: Team): Unit[];
}

/**
 * One step of a cast (section 10.6): selects and locks what it reaches, works out when it lands
 * on each locked unit or hex by its delivery, and adds its landings and aim to the plan.
 */
export function lockStep(fight: CastContext, unit: Unit, abilityDelivery: Delivery, step: Extract<AbilityStep, { select: Selector }>, index: number, plan: CastPlan): void {
  const { release } = plan;
  const swaps = step.effects.some((e) => e.kind === 'swap');
  const selection = fight.selectFor(unit, step.select, {
    origin: plan.origin,
    throwLanding: plan.throwLanding,
    // For a swap, an ally whose hex another cast's swap has claimed or holds isn't a candidate, and
    // a caster whose own hex one has has none, so two swaps never send two units to one hex.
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
    // A charge's knockback pushes away from where its line starts, the caster's hex at the cast.
    pushFrom: charge ? plan.origin : null,
  };
  const hits = step.effects.reduce((n, e) => (e.kind === 'damage' ? Math.max(n, e.hits ?? 1) : n), 1);
  const gap = (hit: number) => hit * HIT_GAP_TICKS;
  const isDash = (e: Effect) => e.kind === 'dashAdjacentTo' || e.kind === 'dashThroughLine' || e.kind === 'pull';
  // The other effects land with the first hit; later hits are the damage and its heal (Multi-hit).
  const firstHit = step.effects.filter((e) => !isDash(e));
  const laterHits = step.effects.filter((e) => e.kind === 'damage' || e.kind === 'healFromDamage');

  /** The step's landings, in the order they were added; those on one tick and hit with the same effects land together. */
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
  /** When the step first reaches each locked unit or hex, for its aim. */
  const firstLand = new Map<Unit | Hex, number>();
  /** Lands every hit on each locked unit or hex, the first on the tick `firstTick` gives, called once each in order. */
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
  const dashAt = step.effects.findIndex((e) => e.kind === 'dashAdjacentTo' || e.kind === 'pull');
  const throws = step.effects.find((e) => e.kind === 'throw');
  if (throws !== undefined) {
    // The unit is lifted at the release and lands with the lob (section 10.6, Throws). Any other
    // effects of the step land on it then.
    delivery = 'throw';
    const landTick = release + LOB_TICKS;
    claimThrow(fight, unit, plan, throws.near.radius, selection.units[0] ?? null, landTick);
    for (const u of selection.units) firstLand.set(u, landTick);
    if (step.effects.some((e) => e.kind !== 'throw')) landAll(() => landTick, loose(unit, plan, hits));
  } else if (dashAt >= 0) {
    // A dash to a unit, which becomes the caster's target at the cast (section 8), or a pull of the
    // unit next to the caster (section 10.6, Pulls). The effects after it land when it arrives, and
    // after a dash, the later steps too.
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
    // A charge strikes each hex of its line as it reaches it, 5 ticks a hex from the release.
    delivery = 'charge';
    const from = plan.origin;
    claimDash(fight, unit, plan, lineDashHex(selection.hexes, fight.isFreeFor(unit)));
    const reach = (target: Unit | Hex) => release + dashTicks(distance(from, hexOf(target)));
    landAll(reach);
    for (const hex of selection.hexes) plan.partEnd = Math.max(plan.partEnd, reach(hex) + gap(hits - 1));
  } else if (!locked.enemy || abilityDelivery === 'strike') {
    // Steps on the caster and its allies always land as a strike.
    delivery = 'strike';
    const tick = plan.strikeTick;
    landAll(() => tick);
    plan.partEnd = Math.max(plan.partEnd, tick + gap(hits - 1));
  } else if (abilityDelivery === 'lob') {
    delivery = 'lob';
    landAll(() => release + LOB_TICKS, loose(unit, plan, hits));
  } else {
    // Projectiles, timed by distances at the cast: to each unit, hop by hop along a bounce's
    // chain, or to each hex of a line.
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
    units: byHex ? [] : selection.units.map((u) => ({ unit: u.id, landTick: firstLand.get(u)! })),
    hexes: byHex ? selection.hexes.filter(isOnBoard).map((hex) => ({ hex, landTick: firstLand.get(hex)! })) : [],
    hits,
    hitGap: hits > 1 ? HIT_GAP_TICKS : 0,
    centre: selection.centre,
  });
}

/**
 * Claims a cast's dash or charge destination, which the caster sets off for at the release
 * (section 10.4); later steps measure from it. Returns when it arrives: the release if it stays put.
 */
function claimDash(fight: CastContext, unit: Unit, plan: CastPlan, to: Hex | null): number {
  if (to === null || hexEquals(to, unit.hex)) return plan.release;
  const arriveTick = plan.release + dashTicks(distance(unit.hex, to));
  unit.claim = to;
  plan.dashes.push({ type: 'dash', tick: fight.tick, unit: unit.id, from: unit.hex, to, departTick: plan.release, arriveTick, kind: 'ability' });
  plan.goes.push({ kind: 'depart', dueTick: plan.release, unit, to });
  plan.origin = to;
  return arriveTick;
}

/**
 * A swap's claims at the cast (section 10.6, Swaps): unless the ally is Large, the caster claims
 * the hex the ally stands on and holds its own for the ally, and both set off at the release,
 * arriving 5 ticks a hex later. The caster's part ends then.
 */
function claimSwap(fight: CastContext, unit: Unit, plan: CastPlan, ally: Unit | undefined): void {
  if (ally === undefined || ally === unit || ally.large) return;
  const arriveTick = plan.release + dashTicks(distance(unit.hex, ally.hex));
  // Each hex is free only to the unit going there, and to the one on it until it leaves (isFreeFor).
  const claims: Claim[] = [
    { hex: ally.hex, kind: 'swap', caster: unit, freeTo: [unit] },
    { hex: unit.hex, kind: 'swap', caster: unit, freeTo: [ally] },
  ];
  fight.claims.push(...claims);
  plan.goes.push({ kind: 'swap', dueTick: plan.release, caster: unit, ally, to: ally.hex, back: unit.hex, arriveTick, claims });
  plan.partEnd = Math.max(plan.partEnd, arriveTick);
}

/**
 * Whether another cast's swap has claimed `hex` or holds it, so a swap can't take the ally on it, and
 * a caster on it can't swap at all (section 10.3).
 */
function swapClaimedByOther(fight: CastContext, caster: Unit, hex: Hex): boolean {
  return fight.claims.some((c) => c.kind === 'swap' && c.caster !== caster && c.caster.alive && hexEquals(c.hex, hex));
}

/**
 * A throw's landing hex at the cast (section 10.4, Throw): the free hex nearest `bestClusterHex`,
 * counted without the unit to be thrown, claimed unless there is no unit, it is Large or no hex is
 * free (then the landing hex is the centre itself). Its lift goes into the queue at the release.
 */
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

/**
 * A pull's destination at the cast (section 10.4, Pull): the free hex next to the caster nearest the
 * unit, claimed for it unless it is the unit's own hex, the unit is Large, or there is none. The
 * unit sets off at the release and arrives `5 × d` ticks later, `d` from its hex now; returns that
 * tick, the release without a destination to move to.
 */
function claimPull(fight: CastContext, unit: Unit, plan: CastPlan, pulled: Unit | null): number {
  if (pulled === null || pulled.large) return plan.release;
  const to = pullHex(unit.team, plan.origin, pulled.hex, fight.isFreeFor(pulled));
  if (to === null || hexEquals(to, pulled.hex)) return plan.release;
  const arriveTick = plan.release + dashTicks(distance(pulled.hex, to));
  // Not free to any other unit, the pulled one included, until it sets off.
  const claim: Claim = { hex: to, kind: 'pull', caster: unit, freeTo: [] };
  fight.claims.push(claim);
  plan.goes.push({ kind: 'lift', dueTick: plan.release, how: 'pull', caster: unit, unit: pulled, to, claim, arriveTick });
  return arriveTick;
}

/** A projectile or lob for each hit, loosed 3 ticks apart from the release while the caster lives (section 10.6). */
function loose(caster: Unit, plan: CastPlan, hits: number): Shot[] {
  return Array.from({ length: hits }, (_, hit) => {
    const shot: Shot = { loosed: false };
    const dueTick = plan.release + hit * HIT_GAP_TICKS;
    plan.goes.push({ kind: 'loose', dueTick, caster, shot });
    plan.partEnd = Math.max(plan.partEnd, dueTick);
    return shot;
  });
}
