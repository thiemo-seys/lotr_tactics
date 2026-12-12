// The combat simulation: createCombat / step / result (docs/sim-spec.md sections 6, 13 and 14).

import { ABILITIES, MANA, TICKS_PER_SECOND } from '../data/rules.js';
import type { GiftId } from '../data/gifts.js';
import { RING } from '../data/ring.js';
import type { AbilityDef, AbilityStep, BuffStat, DamageType, Effect, Selector, SummonId } from '../data/units.js';
import { compareHexes, distance, hexEquals, type Hex } from '../hex.js';
import { createRng, type Rng } from '../rng.js';
import type { Team } from '../types.js';
import { dashHex, isHexSelector, knockbackRoom, select, standingOn, summonHex, type Selection } from './abilities.js';
import { lockStep, type CastContext } from './cast.js';
import { finalDamage, manaFromDamage, overtimePct, rollAttack } from './damage.js';
import type { CombatEvent, DamageEvent, DisplaceEvent, Outcome, ShrugEvent, StatusEvent } from './events.js';
import {
  createSummon,
  createUnit,
  giftAmpPct,
  hasOrigin,
  isNazgul,
  isSummonId,
  isUnitId,
  preyAmong,
  teamSetup,
  type TeamGift,
  type Unit,
} from './fighters.js';
import { archerStack } from './archer.js';
import { drainMana } from './drain.js';
import { entRegen } from './ent.js';
import { giftRegen, giftStartShields, giftStuns, giftsReaching, startShieldGifts } from './gift-effects.js';
import { giveGrace, save } from './grace.js';
import { guardianShields } from './guardian.js';
import type { Happening, StackTrait, UnitsFor } from './happenings.js';
import { growingPower, growsPower } from './istari.js';
import {
  attackMana,
  attackStacks,
  castHeals,
  critsAbilities,
  extraAttacks,
  healsFromDamage,
  healsOnCast,
  itemsAtStart,
  itemsEachSecond,
  killBuffs,
  lowHealthEffects,
  openingStuns,
  opensWithStun,
  reflections,
} from './item-effects.js';
import { orcGrunts } from './mordor.js';
import { poison } from './poison.js';
import { flankEnemy, flankDue } from './rider.js';
import { tideOfBattle } from './rohan.js';
import { fedUnitAmong, feedMana, isSage } from './sage.js';
import type { Combat, CombatInput, CombatResult, CombatState, StatusEffect, Survivor } from './interface.js';
import { auraField, damageAmpPct, damageReductionPct, isCritImmune, isGripped, type AmpContext, type Auras } from './modifiers.js';
import { MOVE_TICKS, freeTo, planMove } from './movement.js';
import { actionOrder, firstTeam, startingSlots } from './order.js';
import {
  DASH_RECOVERY_TICKS,
  MELEE_HIT_TICKS,
  RECOVERY_TICKS,
  dashTicks,
  flightTicks,
  type CastPlan,
  type Claim,
  type Landing,
  type QueueEntry,
  type WindUp,
} from './queue.js';
import { abilityValue, combineModifiers, eyeStats, finalStats, gruntStats, type BaseStats } from './stats.js';
import { chooseTarget, type TargetingRules } from './targeting.js';
import {
  LAST_TICK,
  OVERTIME_START_TICK,
  overtimeAttackSpeedPct,
  overtimeCrowdControlCutPct,
  overtimeHealShieldCutPct,
  toTicks,
} from './time.js';
import { activeTrait, type TraitLevels } from './traits.js';
import { validate } from './validate.js';

export type { Combat, CombatInput, CombatResult, CombatState, PlacedUnit, StatusEffect, Survivor, UnitState } from './interface.js';

const TEAMS: readonly Team[] = ['A', 'B'];

type KillBuff = NonNullable<Extract<Effect, { kind: 'damage' }>['killBuff']>;

interface Blow {
  readonly type: DamageType;
  readonly kind: DamageEvent['kind'];
  readonly crit?: boolean;
  readonly killBuff?: KillBuff | undefined;
  readonly poison?: boolean;
}

export class Fight implements Combat, CastContext {
  tick = 0;
  readonly events: CombatEvent[] = [];
  private readonly units: Unit[] = [];
  private readonly traits: Record<Team, TraitLevels> = { A: {}, B: {} };
  private readonly gifts: Record<Team, readonly TeamGift[]> = { A: [], B: [] };
  private readonly ampContexts = {} as Record<Team, AmpContext>;
  private readonly prey: Record<Team, Unit | null> = { A: null, B: null };
  private readonly oneRingCorruption: number;
  private readonly rng: Rng;
  private queue: QueueEntry[] = [];
  private readonly windUps = new Map<Unit, WindUp>();
  claims: Claim[] = [];
  private outcome: Outcome | null = null;
  private readonly stage: number;
  private readonly unitsFor: UnitsFor = (unit, selector) => this.selectFor(unit, selector).units;

  constructor(input: CombatInput) {
    validate(input);
    this.rng = createRng(input.seed);
    this.stage = input.stage;
    this.oneRingCorruption = input.oneRingCorruption ?? 0;
    this.start(input);
  }

  get state(): CombatState {
    return { units: this.units };
  }

  step(): CombatEvent[] {
    if (this.outcome !== null) throw new Error('The combat is over.');
    this.tick++;
    const firstEvent = this.events.length;
    // Section 6.4. Once a team is wiped out, nothing else is processed.
    const first = firstTeam(this.rng);
    this.expireStatuses();
    this.rampOvertime();
    this.updateAuras();
    this.resolveQueue();
    if (this.outcome === null && this.tick % TICKS_PER_SECOND === 0) this.regenerate(first);
    for (const unit of actionOrder(this.living(), first)) {
      if (this.outcome !== null) break;
      this.act(unit);
    }
    if (this.outcome === null && this.tick === LAST_TICK) this.end('draw');
    return this.events.slice(firstEvent);
  }

  isOver(): boolean {
    return this.outcome !== null;
  }

  result(): CombatResult {
    if (this.outcome === null) throw new Error('The combat is not over yet.');
    const survivors = (team: Team): Survivor[] =>
      this.units
        .filter((u) => u.alive && u.team === team)
        .sort((a, b) => a.slot - b.slot)
        .flatMap(({ unitId, star }) => (isSummonId(unitId) ? [] : [{ unitId, star }]));
    return {
      outcome: this.outcome,
      survivors: { A: survivors('A'), B: survivors('B') },
      finalTick: this.tick,
      events: [...this.events],
    };
  }

  private start(input: CombatInput): void {
    const rows = new Map<Unit, number>();
    for (const team of TEAMS) {
      const placements = input.teams[team];
      const setup = teamSetup(placements, input.gifts?.[team] ?? [], input.pits?.[team] ?? 0);
      this.traits[team] = setup.traits;
      this.gifts[team] = setup.gifts;
      const slots = startingSlots(placements);
      const bySlot = placements.map((p, i) => ({ p, slot: slots[i]! })).sort((a, b) => a.slot - b.slot);
      for (const { p, slot } of bySlot) {
        const unit = createUnit(p, { id: this.units.length, team, slot, stage: input.stage, setup, placements });
        rows.set(unit, p.row);
        this.addUnit(unit);
      }
      this.ampContexts[team] = {
        traits: setup.traits,
        giftAmpPct: giftAmpPct(setup.gifts, this.units.filter((u) => u.team === team)),
        oneRingCorruption: this.oneRingCorruption,
        units: this.units,
        pits: setup.pits,
      };
    }
    // The steps of section 6.2 from here, each team A's first. Gifts that gave stats or mana only
    // name the units they reached (section 12.5, Gift events).
    for (const team of TEAMS) this.applyAll(giftsReaching(team, this.gifts[team], this.units, rows));

    this.applyAll(guardianShields(this.units, this.traits));

    // Gifts and items at combat start, unit by unit in slot order, after the `gift` events of each
    // team's Light of Valinor.
    for (const team of TEAMS) this.applyAll(startShieldGifts(team, this.gifts[team], this.living(team)));
    for (const unit of this.units) {
      this.applyAll(giftStartShields(unit, this.gifts[unit.team]));
      this.applyAll(itemsAtStart(unit, this.unitsFor));
      if (unit.ring !== null) this.applyStatus(unit.id, unit.id, { kind: 'untargetable', seconds: RING.untargetableSeconds });
    }

    for (const team of TEAMS) this.applyAll(orcGrunts(team, this.living(team), this.traits[team], this.stage));

    for (const team of TEAMS) {
      const bearer = this.living(enemyOf(team)).find((u) => u.ring !== null);
      if (bearer === undefined || !input.teams[team].some((p) => isUnitId(p.unitId))) continue;
      const eye = this.summon(team, null, bearer.hex, 'eye-nazgul', eyeStats(bearer.ring!));
      if (eye !== null) eye.hunts = bearer;
    }

    for (const team of TEAMS) if (this.traits[team].nazgul !== undefined) this.markPrey(team);

    // Burglar leaps, in action order. The number for the first team is taken whether or not anyone
    // leaps, as when the Riders charged at tick 0 too, so fights without Riders draw as before.
    const first = firstTeam(this.rng);
    const burglars = this.units.filter((u) => u.classes.includes('burglar') && activeTrait(this.traits[u.team], 'burglar') !== undefined);
    for (const unit of actionOrder(burglars, first)) this.leap(unit);

    // Elven Rope stuns, in action order.
    for (const unit of actionOrder(this.units.filter((u) => u.alive && opensWithStun(u)), first)) this.applyAll(openingStuns(unit, this.unitsFor));

    for (const team of TEAMS) this.applyAll(giftStuns(team, this.gifts[team], this.living(team)[0], this.living(enemyOf(team))));

    this.updateAuras();
    this.checkWipe();
  }

  private leap(unit: Unit): void {
    const target = this.ensureTarget(unit);
    if (target === null) return;
    const arriveTick = this.dashNow(unit, dashHex(unit.team, unit.hex, target.hex, this.isFreeFor(unit)), 'leap');
    unit.busyUntil = arriveTick + DASH_RECOVERY_TICKS;
  }

  private flankCharge(unit: Unit): boolean {
    const rider = activeTrait(this.traits[unit.team], 'rider')!;
    const isFree = this.isFreeFor(unit);
    const ctx = { enemies: this.targetableEnemies(unit), isFree, prey: this.preyHuntedBy(unit), target: () => this.ensureTarget(unit) };
    const enemy = flankEnemy(unit, rider.reach, ctx);
    if (enemy === null) return false;
    unit.flankCharged = true;
    unit.target = enemy.id;
    const arriveTick = this.dashNow(unit, dashHex(unit.team, unit.hex, enemy.hex, isFree), 'flank');
    unit.busyUntil = arriveTick + DASH_RECOVERY_TICKS;
    if (distance(unit.hex, enemy.hex) !== 1) return true;
    if (arriveTick === this.tick) this.dealDamage(unit, enemy, rider.chargeDamage, { type: 'physical', kind: 'trait' });
    else this.queue.push({ kind: 'flank', dueTick: arriveTick, source: unit, target: enemy, damage: rider.chargeDamage });
    return true;
  }

  private dashNow(unit: Unit, to: Hex | null, kind: 'leap' | 'flank'): number {
    if (to === null || hexEquals(to, unit.hex)) return this.tick;
    const arriveTick = this.tick + dashTicks(distance(unit.hex, to));
    this.events.push({ type: 'dash', tick: this.tick, unit: unit.id, from: unit.hex, to, departTick: this.tick, arriveTick, kind });
    unit.hex = to;
    return arriveTick;
  }

  private markPrey(team: Team): void {
    const prey = preyAmong(this.living(enemyOf(team)));
    this.prey[team] = prey;
    this.ampContexts[team] = { ...this.ampContexts[team], prey };
    if (prey !== null) this.events.push({ type: 'prey', tick: this.tick, team, unit: prey.id });
  }

  private preyHuntedBy(unit: Unit): Unit | null {
    return isNazgul(unit) && this.traits[unit.team].nazgul !== undefined ? this.prey[unit.team] : null;
  }

  private regenerate(first: Team): void {
    for (const unit of actionOrder(this.living(), first)) {
      if (this.outcome !== null) return;
      if (!unit.alive) continue;
      this.applyAll(entRegen(unit, this.traits[unit.team]));
      this.applyAll(itemsEachSecond(unit, this.tick, this.unitsFor));
      this.applyAll(giftRegen(unit, this.gifts[unit.team]));
    }
  }

  // Each is applied before the next is asked for, so a module that yields one at a time sees what
  // the one before did. Damage lands only on a living unit while the fight is on.
  private applyAll(happenings: Iterable<Happening>): void {
    for (const happening of happenings) this.apply(happening);
  }

  private apply(happening: Happening): void {
    switch (happening.kind) {
      case 'buff':
        return this.addPermanentBuff(happening.source, happening.target, happening.stat, happening.amount, happening.trait);
      case 'shield':
        return this.addShield(happening.source.id, happening.target.id, happening.amount, happening.seconds, happening.gift);
      case 'status':
        return this.applyStatus(happening.source.id, happening.target.id, happening.effect);
      case 'heal':
        return this.heal(happening.source, happening.target, happening.amount, happening.gift);
      case 'damage':
        if (this.outcome === null && happening.target.alive) {
          this.dealDamage(happening.source, happening.target, happening.raw, { type: happening.type, kind: happening.from });
        }
        return;
      case 'summon':
        this.summon(happening.team, happening.owner, happening.near, happening.unitId, happening.base);
        return;
      case 'gift':
        return this.giftEvent(happening.team, happening.gift, happening.units);
    }
  }

  private updateAuras(): void {
    const living = this.living();
    const aurasOn = auraField(living);
    for (const unit of living) this.setAuras(unit, aurasOn(unit));
  }

  private setAuras(unit: Unit, { shredPct, hastePct }: Auras): void {
    if (shredPct === unit.auraShredPct && hastePct === unit.auraHastePct) return;
    unit.auraShredPct = shredPct;
    unit.auraHastePct = hastePct;
    this.refreshStats(unit);
  }

  private addPermanentBuff(source: Unit, target: Unit, stat: BuffStat, amount: number, trait: StackTrait | null = null): void {
    target.statuses.addBuff(stat, amount, Infinity);
    this.events.push({ type: 'status', tick: this.tick, source: source.id, target: target.id, status: 'buff', stat, value: amount, expiresTick: null, trait });
    this.refreshStats(target);
  }

  applyStatus(sourceId: number, targetId: number, effect: StatusEffect): void {
    const target = this.units[targetId]!;
    if (!target.alive) return;
    const crowdControl = effect.kind === 'stun' || effect.kind === 'slow';
    const seconds = crowdControl ? (effect.seconds * (100 - overtimeCrowdControlCutPct(this.tick))) / 100 : effect.seconds;
    const expiresTick = this.tick + toTicks(seconds);
    const event: Omit<StatusEvent, 'stat' | 'value'> =
      { type: 'status', tick: this.tick, source: sourceId, target: targetId, status: effect.kind, expiresTick, trait: null };
    switch (effect.kind) {
      case 'stun':
      case 'silence':
      case 'stunImmune':
      case 'untargetable': {
        // Stun immunity comes first, so a stun it blocks spends no shrug. It doesn't block a silence.
        const control = effect.kind === 'silence' || (effect.kind === 'stun' && !target.statuses.has('stunImmune'));
        if (control && this.shrugsOff(target, sourceId, effect.kind)) return;
        if (!target.statuses.extend(effect.kind, expiresTick)) return;
        this.events.push({ ...event, stat: null, value: null });
        if (effect.kind === 'stun') this.interrupt(target, sourceId);
        if (effect.kind === 'untargetable') {
          for (const enemy of this.living(enemyOf(target.team))) {
            if (this.targetableTo(enemy, target)) continue;
            if (enemy.taunter === targetId) this.endTaunt(enemy);
            if (enemy.target === targetId) enemy.target = null;
          }
        }
        return;
      }
      case 'taunt': {
        if (!this.targetableTo(target, this.units[sourceId]!) || this.shrugsOff(target, sourceId, 'taunt')) return;
        target.taunter = sourceId;
        target.tauntUntil = expiresTick;
        target.target = sourceId;
        this.events.push({ ...event, stat: null, value: null });
        return;
      }
      case 'slow':
        target.statuses.addSlow(effect.pct, expiresTick);
        this.events.push({ ...event, stat: null, value: effect.pct });
        break;
      case 'reduce': {
        const pct = effect.bonusVs !== undefined && effect.bonusVs.origins.some((o) => hasOrigin(target, o)) ? effect.bonusVs.pct : effect.pct;
        for (const stat of effect.stats) {
          target.statuses.addReduction(stat, pct, expiresTick);
          this.events.push({ ...event, stat, value: pct });
        }
        break;
      }
      case 'buff':
        target.statuses.addBuff(effect.stat, effect.amount, expiresTick);
        this.events.push({ ...event, stat: effect.stat, value: effect.amount });
        break;
      case 'despair':
        target.statuses.addDespair(effect.pct, expiresTick);
        this.events.push({ ...event, stat: null, value: effect.pct });
        return;
    }
    this.refreshStats(target);
  }

  private shrugsOff(target: Unit, sourceId: number, status: ShrugEvent['status']): boolean {
    if (target.shrugs <= 0 || this.units[sourceId]!.team === target.team) return false;
    target.shrugs--;
    this.events.push({ type: 'shrug', tick: this.tick, unit: target.id, source: sourceId, status, left: target.shrugs });
    return true;
  }

  private endTaunt(unit: Unit): void {
    unit.taunter = null;
    unit.tauntUntil = 0;
    unit.target = null;
  }

  private displace(unit: Unit, source: Unit, kind: DisplaceEvent['kind'], path: readonly Hex[], arriveTick: number): void {
    unit.hex = path[path.length - 1]!;
    unit.displacedUntil = Math.max(unit.displacedUntil, arriveTick);
    unit.busyUntil = Math.max(unit.busyUntil, arriveTick);
    this.events.push({ type: 'displace', tick: this.tick, unit: unit.id, source: source.id, kind, path, departTick: this.tick, arriveTick });
  }

  private knockBack(caster: Unit, hexes: number, units: readonly Unit[], origin: Hex): void {
    const order = units
      .filter((u) => u.alive && !hexEquals(u.hex, origin))
      .sort((a, b) => distance(origin, b.hex) - distance(origin, a.hex) || compareHexes(caster.team, a.hex, b.hex));
    for (const unit of order) {
      if (!unit.alive || unit.large) continue;
      const path = knockbackRoom(caster.team, origin, unit.hex, hexes, this.isFreeFor(unit));
      if (path.length === 0 || this.shrugsOff(unit, caster.id, 'knockback')) continue;
      this.displace(unit, caster, 'knockback', [unit.hex, ...path], this.tick + dashTicks(path.length));
    }
  }

  addShield(sourceId: number, targetId: number, amount: number, seconds: number, gift: GiftId | null = null): void {
    const target = this.units[targetId]!;
    const rounded = Math.round((amount * (100 - overtimeHealShieldCutPct(this.tick))) / 100);
    if (!target.alive || rounded <= 0 || (isGripped(target) && sourceId !== targetId)) return;
    const expiresTick = this.tick + toTicks(seconds);
    target.statuses.addShield(rounded, expiresTick);
    this.events.push({ type: 'shield', tick: this.tick, source: sourceId, target: targetId, amount: rounded, expiresTick, gift });
  }

  private rampOvertime(): void {
    if (this.tick <= OVERTIME_START_TICK || (this.tick - OVERTIME_START_TICK) % TICKS_PER_SECOND !== 0) return;
    for (const unit of this.living()) this.refreshStats(unit);
  }

  private expireStatuses(): void {
    for (const unit of this.units) {
      if (!unit.alive) continue;
      if (unit.statuses.expire(this.tick)) this.refreshStats(unit);
      if (unit.taunter !== null && unit.tauntUntil <= this.tick) this.endTaunt(unit);
    }
  }

  private refreshStats(unit: Unit): void {
    unit.stats = finalStats(
      unit.base,
      combineModifiers(unit.staticBonus, unit.statuses.modifiers(), {
        magicResistReductionPct: unit.auraShredPct,
        attackSpeedPct: unit.auraHastePct + overtimeAttackSpeedPct(this.tick),
      }),
    );
  }

  private resolveQueue(): void {
    while (this.outcome === null) {
      const due = this.queue.filter((e) => e.dueTick === this.tick);
      if (due.length === 0) return;
      this.queue = this.queue.filter((e) => e.dueTick !== this.tick);
      for (const entry of due) {
        if (this.outcome !== null) return;
        this.resolve(entry);
      }
    }
  }

  private resolve(entry: QueueEntry): void {
    switch (entry.kind) {
      case 'projectile':
        if (this.targetableTo(entry.source, entry.target)) this.hit(entry.source, entry.target, entry.damagePct);
        return;
      case 'blow':
        if (this.blowLands(entry.source, entry.target)) this.hit(entry.source, entry.target, entry.damagePct);
        return;
      case 'depart': {
        const { unit } = entry;
        unit.claim = null;
        if (unit.alive) unit.hex = entry.to;
        return;
      }
      case 'swap': {
        this.claims = this.claims.filter((c) => !entry.claims.includes(c));
        const { caster, ally } = entry;
        if (!caster.alive || !ally.alive) return;
        const from = { caster: caster.hex, ally: ally.hex };
        if (!hexEquals(from.caster, entry.to)) this.displace(caster, caster, 'swap', [from.caster, entry.to], entry.arriveTick);
        if (!hexEquals(from.ally, entry.back)) this.displace(ally, caster, 'swap', [from.ally, entry.back], entry.arriveTick);
        return;
      }
      case 'lift': {
        const { caster, unit, claim } = entry;
        this.claims = this.claims.filter((c) => c !== claim);
        if (!caster.alive || claim === null || unit === null || unit.large || !this.targetableTo(caster, unit)) return;
        if (this.shrugsOff(unit, caster.id, entry.how)) return;
        this.displace(unit, caster, entry.how, [unit.hex, entry.to], entry.arriveTick);
        return;
      }
      case 'loose':
        if (entry.caster.alive) entry.shot.loosed = true;
        return;
      case 'landing':
        this.land(entry.landing);
        return;
      case 'athelas':
        if (entry.caster.alive) this.applyAll(castHeals(entry.caster, this.unitsFor));
        return;
      case 'growing': {
        const { caster } = entry;
        if (caster.alive) this.applyAll(growingPower(caster, this.living(caster.team), this.traits[caster.team]));
        return;
      }
      case 'feed': {
        const fed = entry.caster.alive ? fedUnitAmong(this.living(entry.caster.team)) : null;
        if (fed === null) return;
        const before = fed.mana;
        this.gainMana(fed, feedMana(this.traits[entry.caster.team])!);
        this.events.push({ type: 'feed', tick: this.tick, unit: entry.caster.id, target: fed.id, amount: fed.mana - before });
        return;
      }
      case 'delayed':
        if (entry.caster.alive) this.runDelayed(entry.caster, entry.steps);
        return;
      case 'flank':
        if (entry.source.alive && this.targetableTo(entry.source, entry.target)) {
          this.dealDamage(entry.source, entry.target, entry.damage, { type: 'physical', kind: 'trait' });
        }
        return;
      case 'poison':
        if (entry.target.alive) this.dealDamage(entry.source, entry.target, entry.value, { type: entry.damageType, kind: 'ability', poison: true });
        return;
    }
  }

  private blowLands(source: Unit, target: Unit): boolean {
    return source.alive && distance(source.hex, target.hex) <= source.stats.range && this.targetableTo(source, target);
  }

  private targetableTo(viewer: Unit, unit: Unit): boolean {
    if (!unit.alive) return false;
    if (unit.team === viewer.team || !unit.statuses.has('untargetable')) return true;
    return unit.ring !== null && (viewer.hunts === unit || (isNazgul(viewer) && this.traits[viewer.team].nazgul !== undefined));
  }

  private act(unit: Unit): void {
    if (!unit.alive || this.tick < unit.busyUntil || unit.statuses.has('stun')) return;
    if (this.tick < unit.betrayUntil) {
      this.betray(unit);
      return;
    }
    if (flankDue(this.traits[unit.team], unit, this.tick) && this.flankCharge(unit)) return;
    if (unit.ability !== null && unit.mana >= unit.base.maxMana && !unit.statuses.has('silence')) {
      this.cast(unit, unit.ability);
      return;
    }
    let target = this.ensureTarget(unit);
    if (target === null) return;

    if (distance(unit.hex, target.hex) > unit.stats.range) {
      const plan = planMove(
        unit.team,
        unit.hex,
        unit.stats.range,
        target,
        this.targetableEnemies(unit),
        this.targetingRules(unit),
        this.isFreeFor(unit),
      );
      if (plan === null) return;
      unit.target = plan.target.id;
      target = plan.target;
      if (plan.step !== null) {
        this.moveTo(unit, plan.step);
        return;
      }
    }

    if (this.tick >= unit.nextAttackTick) this.attack(unit, target);
  }

  private betray(unit: Unit): void {
    const ally = this.selectFor(unit, { kind: 'nearestAlly' }).units[0];
    if (ally === undefined || distance(unit.hex, ally.hex) > unit.stats.range || this.tick < unit.nextAttackTick) return;
    this.attack(unit, ally);
  }

  private cast(unit: Unit, ability: AbilityDef): void {
    unit.mana = 0;
    const release = this.tick + toTicks(ability.windupSeconds);
    const plan: CastPlan = {
      release,
      origin: unit.hex,
      strikeTick: release,
      partEnd: release,
      throwLanding: null,
      goes: [],
      landings: [],
      aims: [],
      dashes: [],
    };
    const delayed: QueueEntry[] = [];
    ability.steps.forEach((step, index) => {
      if ('delaySeconds' in step) {
        delayed.push({ kind: 'delayed', dueTick: release + toTicks(step.delaySeconds), caster: unit, steps: step.steps });
      } else {
        lockStep(this, unit, ability.delivery, step, index, plan);
      }
    });
    const readyTick = plan.partEnd + RECOVERY_TICKS;
    unit.busyUntil = readyTick;
    unit.castingUntil = readyTick;
    this.events.push({ type: 'cast', tick: this.tick, unit: unit.id, ability: ability.name, releaseTick: release, readyTick, aims: plan.aims });
    this.events.push(...plan.dashes);
    const entries: QueueEntry[] = [...plan.goes, ...plan.landings];
    if (healsOnCast(unit)) entries.push({ kind: 'athelas', dueTick: release, caster: unit });
    if (growsPower(unit, this.traits[unit.team])) entries.push({ kind: 'growing', dueTick: release, caster: unit });
    if (isSage(unit) && feedMana(this.traits[unit.team]) !== undefined) entries.push({ kind: 'feed', dueTick: release, caster: unit });
    entries.push(...delayed);
    this.queue.push(...entries);
    this.windUps.set(unit, { castTick: this.tick, release, entries: new Set(entries) });
  }

  private interrupt(unit: Unit, sourceId: number): void {
    const windUp = this.windUps.get(unit);
    if (windUp === undefined || this.tick >= windUp.release) return;
    this.windUps.delete(unit);
    this.events.push({ type: 'interrupt', tick: this.tick, unit: unit.id, source: sourceId, castTick: windUp.castTick });
    unit.mana = unit.base.maxMana;
    this.queue = this.queue.filter((e) => !windUp.entries.has(e));
    unit.claim = null;
    this.claims = this.claims.filter((c) => c.caster !== unit);
    unit.busyUntil = Math.max(this.tick, unit.displacedUntil);
    unit.castingUntil = this.tick;
  }

  private land(landing: Landing): void {
    const { caster, step } = landing;
    if (landing.shot === null ? !caster.alive : !landing.shot.loosed) return;
    let targets: Unit[];
    if (isHexSelector(step.selector)) {
      const candidates = step.enemy ? this.targetableEnemies(caster) : this.living(caster.team);
      const reached = (step.reached[landing.hit] ??= new Set());
      targets = standingOn(step.selector, landing.hexes, candidates).filter((u) => !reached.has(u));
      for (const u of targets) reached.add(u);
    } else {
      targets = landing.units.filter((u) => {
        if (step.stopped.has(u)) return false;
        const reachable = u.alive && (!step.enemy || this.targetableTo(caster, u));
        if (!reachable) step.stopped.add(u);
        return reachable;
      });
    }
    this.applyEffects(caster, landing.effects, targets, step.pushFrom ?? caster.hex);
  }

  private runDelayed(caster: Unit, steps: readonly AbilityStep[]): void {
    for (const step of steps) {
      if (this.outcome !== null) return;
      if ('delaySeconds' in step) {
        this.queue.push({ kind: 'delayed', dueTick: this.tick + toTicks(step.delaySeconds), caster, steps: step.steps });
      } else {
        this.applyEffects(caster, step.effects, this.selectFor(caster, step.select).units);
      }
    }
  }

  private applyEffects(caster: Unit, effects: readonly Effect[], units: readonly Unit[], pushFrom: Hex = caster.hex): void {
    let dealt = 0;
    for (const effect of effects) {
      if (this.outcome !== null) return;
      switch (effect.kind) {
        case 'damage':
          for (const target of units) {
            if (this.outcome === null && target.alive) dealt += this.abilityDamage(caster, target, effect);
          }
          break;
        case 'shield': {
          const amount = abilityValue('S', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
          for (const target of units) this.addShield(caster.id, target.id, amount, effect.seconds ?? ABILITIES.shieldSeconds);
          break;
        }
        case 'heal': {
          const amount = abilityValue('H', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
          for (const target of units) this.heal(caster, target, amount);
          break;
        }
        case 'healFromDamage':
          this.heal(caster, caster, (dealt * effect.pct) / 100);
          break;
        case 'dashAdjacentTo':
        case 'dashThroughLine':
        case 'swap':
        case 'throw':
        case 'pull':
          break;
        case 'drainMana':
          this.events.push(...drainMana(caster, units, effect.amount, this.tick));
          break;
        case 'buff':
          for (const target of units) {
            if (effect.seconds === undefined) this.addPermanentBuff(caster, target, effect.stat, effect.amount);
            else this.applyStatus(caster.id, target.id, { ...effect, seconds: effect.seconds });
          }
          break;
        case 'knockback':
          this.knockBack(caster, effect.hexes, units, pushFrom);
          break;
        case 'grace':
          for (const target of units) {
            const event = giveGrace(caster, target, effect, this.tick);
            if (event !== null) this.events.push(event);
          }
          break;
        case 'poison':
          for (const target of units) {
            const { events, entries } = poison(caster, target, effect, this.tick);
            this.events.push(...events);
            this.queue.push(...entries);
          }
          break;
        case 'execute':
          for (const target of units) {
            if (this.outcome !== null) return;
            if (target.alive && target.health * 100 < target.stats.maxHealth * effect.belowPct) this.kill(target, caster, undefined, true);
          }
          break;
        case 'summon':
          for (let i = 0; i < effect.count; i++) this.summon(caster.team, caster, caster.hex, effect.unit, gruntStats(this.stage));
          break;
        default:
          for (const target of units) this.applyStatus(caster.id, target.id, effect);
      }
    }
  }

  selectFor(
    unit: Unit,
    selector: Selector,
    options: { origin?: Hex; enemies?: readonly Unit[]; allies?: readonly Unit[]; throwLanding?: Hex | null } = {},
  ): Selection<Unit> {
    return select(selector, {
      caster: unit,
      allies: options.allies ?? this.living(unit.team),
      enemies: options.enemies ?? this.targetableEnemies(unit),
      target: () => this.ensureTarget(unit),
      origin: options.origin ?? unit.hex,
      throwLanding: options.throwLanding ?? null,
    });
  }

  private abilityDamage(caster: Unit, target: Unit, effect: Extract<Effect, { kind: 'damage' }>): number {
    const value = abilityValue('D', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
    const { bonusVs } = effect;
    const bonusPct = bonusVs !== undefined && bonusVs.origins.some((o) => hasOrigin(target, o)) ? bonusVs.pct : 100;
    const canCrit = effect.canCrit === true || critsAbilities(caster);
    const crit = canCrit && rollAttack(this.rng, caster.stats.critChancePct, 0).crit && !isCritImmune(target);
    const raw = (value * bonusPct * (crit ? caster.stats.critDamagePct : 100)) / 10_000;
    return this.dealDamage(caster, target, raw, { type: effect.type, kind: 'ability', crit, killBuff: effect.killBuff });
  }

  private heal(source: Unit, target: Unit, amount: number, gift: GiftId | null = null): void {
    if (!target.alive || (isGripped(target) && source !== target)) return;
    const received = (amount * (100 - overtimeHealShieldCutPct(this.tick)) * (100 - target.statuses.woundedPct())) / 10_000;
    const restored = Math.min(Math.round(received), target.stats.maxHealth - target.health);
    if (restored <= 0) return;
    target.health += restored;
    this.events.push({ type: 'heal', tick: this.tick, source: source.id, target: target.id, amount: restored, gift });
  }

  private summon(team: Team, owner: Unit | null, near: Hex, unitId: SummonId, base: BaseStats): Unit | null {
    const hex = summonHex(team, near, this.isFreeFor(null));
    if (hex === null) return null;
    // The next free slot: slots run from 0 with no gaps, dead units keeping theirs.
    const slot = this.units.filter((u) => u.team === team).length;
    const unit = createSummon(this.units.length, team, slot, unitId, hex, base);
    // It acts from the next tick, though an ability's summons appear in the queue, before units act.
    unit.busyUntil = this.tick + 1;
    if (overtimeAttackSpeedPct(this.tick) > 0) this.refreshStats(unit);
    this.addUnit(unit, owner);
    return unit;
  }

  isFreeFor(mover: Unit | null): (hex: Hex) => boolean {
    return freeTo(mover, this.units, this.claims);
  }

  private attack(unit: Unit, target: Unit): void {
    this.gainMana(unit, MANA.perAttack + attackMana(unit));
    this.applyAll(archerStack(unit, this.traits[unit.team]));
    this.applyAll(attackStacks(unit));
    unit.nextAttackTick = this.tick + TICKS_PER_SECOND / unit.stats.attackSpeed;
    const extras = extraAttacks(unit, target, this.unitsFor);
    this.fire(unit, target, 100);
    // The extra attacks fire after the main one. A melee holder's blows land in that order, so one
    // that dies to an Oakenshield on its first blow wastes the rest (section 12.4).
    for (const extra of extras) this.fire(unit, extra.target, extra.damagePct);
  }

  private fire(unit: Unit, target: Unit, damagePct: number): void {
    const ranged = !unit.melee;
    const hitTick = this.tick + (ranged ? flightTicks(distance(unit.hex, target.hex)) : MELEE_HIT_TICKS);
    this.events.push({ type: 'attack', tick: this.tick, unit: unit.id, target: target.id, ranged, hitTick });
    this.queue.push({ kind: ranged ? 'projectile' : 'blow', dueTick: hitTick, source: unit, target, damagePct });
  }

  private hit(source: Unit, target: Unit, damagePct: number): void {
    const { dodged, crit: rolled } = rollAttack(this.rng, source.stats.critChancePct, target.stats.dodgePct);
    if (dodged) {
      this.events.push({ type: 'dodge', tick: this.tick, unit: target.id, source: source.id });
      return;
    }
    const crit = rolled && !isCritImmune(target);
    const raw = (source.stats.attackDamage * (crit ? source.stats.critDamagePct : 100) * damagePct) / 10_000;
    const dealt = this.dealDamage(source, target, raw, { type: 'physical', kind: 'attack', crit });
    this.applyAll(reflections(target, source, dealt));
  }

  private dealDamage(source: Unit, target: Unit, raw: number, { type: damageType, kind, crit = false, killBuff, poison = false }: Blow): number {
    const final = finalDamage(raw, damageType, target.stats, {
      ampPct: damageAmpPct(source, target, this.ampContexts[source.team]),
      overtimePct: overtimePct(this.tick),
      reductionPct: damageReductionPct(source, target),
    });
    const absorbed = target.statuses.absorb(final);
    const { taken, grace } = save(target, final - absorbed);
    const amount = absorbed + taken;
    target.health -= taken;
    const savedBy = grace?.source ?? null;
    this.events.push({ type: 'damage', tick: this.tick, source: source.id, target: target.id, amount, absorbed, damageType, crit, kind, savedBy, poison });
    if (grace !== null) this.heal(this.units[grace.source]!, target, grace.heal);
    this.gainMana(target, manaFromDamage(amount));
    if (target.health <= 0) this.kill(target, source, killBuff);
    else if (this.outcome === null) this.applyAll(lowHealthEffects(target));
    if (this.outcome === null) this.applyAll(healsFromDamage(source, amount));
    return amount;
  }

  private kill(unit: Unit, killer: Unit, killBuff?: KillBuff, executed = false): void {
    unit.alive = false;
    unit.health = 0;
    for (const u of this.units) if (u.alive && u.taunter === unit.id) this.endTaunt(u);
    this.events.push({ type: 'death', tick: this.tick, unit: unit.id, executedBy: executed ? killer.id : null });
    // The tide of battle comes even on the death that ends the fight.
    this.applyAll(tideOfBattle(unit, this.units, this.traits));
    this.applyAll(killBuffs(killer));
    if (killBuff !== undefined && killer.alive) this.addPermanentBuff(killer, killer, killBuff.stat, killBuff.amount);
    if (!this.wipedOut()) {
      for (const team of TEAMS) if (this.prey[team] === unit) this.markPrey(team);
    }
    this.checkWipe();
  }

  private gainMana(unit: Unit, amount: number): void {
    if (this.tick < unit.castingUntil) return;
    unit.mana = Math.min(unit.mana + amount, unit.base.maxMana);
  }

  ensureTarget(unit: Unit): Unit | null {
    if (unit.taunter !== null) {
      const taunter = this.units[unit.taunter]!;
      if (this.targetableTo(unit, taunter)) {
        unit.target = taunter.id;
        return taunter;
      }
      this.endTaunt(unit);
    }
    if (unit.hunts?.alive === true) {
      unit.target = unit.hunts.id;
      return unit.hunts;
    }
    const current = unit.target === null ? null : this.units[unit.target]!;
    if (current !== null && this.targetableTo(unit, current)) return current;
    const chosen = chooseTarget(unit.team, unit.hex, this.targetableEnemies(unit), this.targetingRules(unit));
    unit.target = chosen?.id ?? null;
    return chosen;
  }

  private targetingRules(unit: Unit): TargetingRules {
    return { farthest: unit.targetsFarthest, prey: this.preyHuntedBy(unit) };
  }

  private moveTo(unit: Unit, to: Hex): void {
    const from = unit.hex;
    unit.hex = to;
    unit.busyUntil = this.tick + MOVE_TICKS;
    this.events.push({ type: 'move', tick: this.tick, unit: unit.id, from, to, arriveTick: unit.busyUntil });
  }

  living(team?: Team): Unit[] {
    return this.units.filter((u) => u.alive && (team === undefined || u.team === team));
  }

  targetableEnemies(unit: Unit): Unit[] {
    return this.living(enemyOf(unit.team)).filter((u) => this.targetableTo(unit, u));
  }

  private giftEvent(team: Team, gift: GiftId, units: readonly Unit[]): void {
    this.events.push({ type: 'gift', tick: this.tick, team, gift, units: units.map((u) => u.id) });
  }

  private addUnit(unit: Unit, owner: Unit | null = null): void {
    this.units.push(unit);
    this.events.push({
      type: 'spawn',
      tick: this.tick,
      unit: unit.id,
      unitId: unit.unitId,
      team: unit.team,
      hex: unit.hex,
      star: unit.star,
      summon: unit.summon,
      owner: owner?.id ?? null,
    });
  }

  private checkWipe(): void {
    const aliveA = this.units.some((u) => u.alive && u.team === 'A');
    const aliveB = this.units.some((u) => u.alive && u.team === 'B');
    if (!aliveA || !aliveB) this.end(aliveA ? 'A' : aliveB ? 'B' : 'draw');
  }

  private wipedOut(): boolean {
    return TEAMS.some((team) => !this.units.some((u) => u.alive && u.team === team));
  }

  private end(outcome: Outcome): void {
    this.outcome = outcome;
    this.events.push({ type: 'end', tick: this.tick, outcome });
  }
}

export function createCombat(input: CombatInput): Combat {
  return new Fight(input);
}

export function simulateCombat(input: CombatInput): CombatResult {
  const combat = createCombat(input);
  while (!combat.isOver()) combat.step();
  return combat.result();
}

function enemyOf(team: Team): Team {
  return team === 'A' ? 'B' : 'A';
}
