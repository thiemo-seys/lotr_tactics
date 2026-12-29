import { TICKS_PER_SECOND, UNITS, type CastEvent, type CombatEvent, type UnitId } from '@lotr-tactics/sim';
import { ABILITY_LEVELS } from './ability-levels.js';
import { ABILITY_SOUNDS, type AbilitySound } from './ability-sounds.js';
import { cueLength, type Tone } from './sound.js';
import { looseTick } from './volley.js';

export const ABILITY_VOICES = 6;

export const ABILITY_FADE = 0.05;

const STRUCK_WINDOW = 3 * TICKS_PER_SECOND;

export interface AbilityPart {
  readonly cast: string;
  readonly tones: readonly Tone[];
  readonly gain: number;
}

export interface AbilityHearing {
  readonly play: readonly AbilityPart[];
  readonly stop: readonly string[];
}

export interface Watched {
  readonly combat: { readonly state: { readonly units: readonly { readonly unitId: string }[] } };
  readonly time: number;
  readonly speed: number;
}

interface Pending {
  readonly key: string;
  readonly unit: number;
  readonly sound: AbilitySound;
  readonly gain: number;
  readonly releaseTick: number;
  releases: { readonly tick: number; readonly k: number; readonly travel: number }[];
  impacts: { readonly tick: number; readonly needs: number }[];
  readonly struckUntil: number | null;
  lastStruck: number;
  k: number;
  holdUntil: number;
}

const NOTHING: AbilityHearing = { play: [], stop: [] };

export class AbilityWatch {
  private fight: Watched | null = null;
  private readonly casts = new Map<string, Pending>();

  hear(fight: Watched | null, events: readonly CombatEvent[]): AbilityHearing {
    const stop: string[] = [];
    if (fight !== this.fight) {
      stop.push(...this.casts.keys());
      this.casts.clear();
      this.fight = fight;
    }
    if (fight === null) return stop.length === 0 ? NOTHING : { play: [], stop };
    const play: AbilityPart[] = [];
    const part = (cast: Pending, tones: readonly Tone[]) => {
      if (tones.length === 0) return;
      play.push({ cast: cast.key, tones, gain: cast.gain });
      cast.holdUntil = Math.max(cast.holdUntil, fight.time + cueLength({ tones }) * TICKS_PER_SECOND * fight.speed);
    };

    for (const event of events) {
      if (event.type === 'cast') {
        const cast = this.begin(fight, event);
        if (cast !== null) part(cast, cast.sound.cast);
      } else if (event.type === 'interrupt') {
        this.cut(`${event.unit}@${event.castTick}`, stop);
      } else if (event.type === 'death') {
        for (const cast of this.casts.values()) {
          if (cast.unit !== event.unit) continue;
          if (cast.releaseTick > event.tick) this.cut(cast.key, stop);
          else {
            cast.releases = cast.releases.filter((r) => r.tick <= event.tick);
            cast.impacts = cast.impacts.filter((i) => i.needs <= event.tick);
          }
        }
      } else if (event.type === 'damage' && event.kind === 'ability' && !event.poison) {
        for (const cast of this.casts.values()) {
          const { struckUntil } = cast;
          if (cast.unit !== event.source || struckUntil === null || event.tick < cast.releaseTick || event.tick > struckUntil || event.tick === cast.lastStruck) continue;
          cast.lastStruck = event.tick;
          part(cast, cast.sound.impact(cast.k++));
        }
      }
    }

    for (const cast of this.casts.values()) {
      while (cast.releases.length > 0 && cast.releases[0]!.tick <= fight.time) {
        const { k, travel } = cast.releases.shift()!;
        if (cast.sound.release) part(cast, cast.sound.release(k, travel / TICKS_PER_SECOND / fight.speed));
      }
      while (cast.impacts.length > 0 && cast.impacts[0]!.tick <= fight.time) {
        cast.impacts.shift();
        part(cast, cast.sound.impact(cast.k++));
      }
      const listening = cast.struckUntil !== null && fight.time <= cast.struckUntil;
      if (cast.releases.length === 0 && cast.impacts.length === 0 && !listening && fight.time >= cast.holdUntil) this.casts.delete(cast.key);
    }
    const cut = new Set(stop);
    const heard = play.filter((p) => !cut.has(p.cast));
    return heard.length === 0 && stop.length === 0 ? NOTHING : { play: heard, stop };
  }

  get sounding(): number {
    return this.casts.size;
  }

  private begin(fight: Watched, event: CastEvent): Pending | null {
    const unitId = fight.combat.state.units[event.unit]?.unitId;
    if (unitId === undefined || !Object.hasOwn(ABILITY_SOUNDS, unitId) || this.casts.size >= ABILITY_VOICES) return null;
    const id = unitId as UnitId;
    const delays = UNITS[id].ability.steps.flatMap((step) => ('delaySeconds' in step ? [Math.round(step.delaySeconds * TICKS_PER_SECOND)] : []));
    const enemy = event.aims.filter((a) => a.side === 'enemy');
    const aims = enemy.length > 0 ? enemy : delays.length > 0 ? [] : event.aims;
    const hits = Math.max(1, ...aims.map((a) => a.hits));
    const arrows = aims.find((a) => a.delivery === 'slide')?.units;
    const gap = Math.max(0, ...aims.map((a) => a.hitGap));
    const lands = aims.flatMap((a) => (a.units.length > 0 ? a.units : a.hexes).map((x) => x.landTick));
    const last = Math.max(event.releaseTick, ...lands);
    const moving = aims.some((a) => a.delivery === 'charge' || a.delivery === 'dash');
    const passing = aims.some((a) => a.delivery === 'projectile' && a.hits === 1 && a.units.length + a.hexes.length > 1);
    const impacts = new Map<number, number>();
    const add = (tick: number, needs: number) => impacts.set(tick, Math.min(needs, impacts.get(tick) ?? needs));
    if (!moving && !passing) {
      for (const aim of aims) {
        if (aim.delivery === 'slide') {
          for (const [i, u] of aim.units.entries()) add(u.landTick, looseTick(event, aim, i, 0));
          continue;
        }
        const ticks = [...aim.units, ...aim.hexes].map((x) => x.landTick);
        if (ticks.length === 0) continue;
        for (let k = 0; k < aim.hits; k++) {
          const tick = Math.min(...ticks) + k * aim.hitGap;
          add(tick, aim.delivery === 'strike' ? tick : event.releaseTick + k * aim.hitGap);
        }
      }
    }
    for (const delay of delays) add(event.releaseTick + delay, event.releaseTick + delay);
    const landings = [...impacts].map(([tick, needs]) => ({ tick, needs })).sort((a, b) => a.tick - b.tick);
    const releases = Array.from({ length: arrows?.length ?? hits }, (_, k) => {
      const tick = event.releaseTick + k * gap;
      const lands = arrows?.[k]?.landTick ?? (hits === 1 ? (landings.at(-1)?.tick ?? last) : (landings[k]?.tick ?? tick));
      return { tick, k, travel: Math.max(0, lands - tick) };
    });
    const cast: Pending = {
      key: `${event.unit}@${event.tick}`,
      unit: event.unit,
      sound: ABILITY_SOUNDS[id],
      gain: ABILITY_LEVELS[id],
      releaseTick: event.releaseTick,
      releases,
      impacts: landings,
      struckUntil: moving ? Math.min(Math.max(event.readyTick, last), event.releaseTick + STRUCK_WINDOW) : passing ? last : null,
      lastStruck: -1,
      k: 0,
      holdUntil: fight.time,
    };
    this.casts.set(cast.key, cast);
    return cast;
  }

  private cut(key: string, stop: string[]): void {
    if (this.casts.delete(key)) stop.push(key);
  }
}
