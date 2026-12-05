// The ability-sound study's staged fights (README.md): a unit's cast set up in the sim, and when each
// part of it happens, read from the real `cast` event. No DOM, so it can be checked from a script.

import { TICKS_PER_SECOND, UNITS, createCombat, type CastEvent, type Combat, type UnitState } from '@lotr-tactics/sim';
import type { StudyUnit } from './takes.js';

type Writable = { -readonly [K in keyof UnitState]: UnitState[K] };

/** The unit's staged fight: created, with its caster at full mana, and any hurt allies and weakened enemies at their share of their health. */
export function stage(u: StudyUnit): { combat: Combat; caster: number } {
  const combat = createCombat({ seed: 1, stage: 2, teams: u.teams });
  const units = combat.state.units as unknown as Writable[];
  const caster = units.find((x) => x.team === 'A' && x.unitId === u.id);
  if (caster === undefined) throw new Error(`No ${u.id} in the staging`);
  caster.mana = caster.base.maxMana;
  for (const x of units) if (x.team === 'A' && u.hurt?.units.includes(x.unitId as never) === true) x.health = Math.round((x.stats.maxHealth * u.hurt.pct) / 100);
  for (const x of units) if (x.team === 'B' && u.weakened?.units.includes(x.unitId as never) === true) x.health = Math.round((x.stats.maxHealth * u.weakened.pct) / 100);
  return { combat, caster: caster.id };
}

/** When each part of the cast happens, in seconds from the fight's start. */
export interface Timing {
  readonly cast: number;
  readonly releases: readonly number[];
  readonly impacts: readonly number[];
}

/** How long after the release a dash or charge's blows are looked for. */
const STRIKE_WINDOW = 3 * TICKS_PER_SECOND;

/** Runs the staged fight to the caster's first cast and reads its timing from the event. */
export function timing(u: StudyUnit): Timing {
  const { combat, caster } = stage(u);
  let cast: CastEvent | undefined;
  while (cast === undefined && !combat.isOver() && combat.tick < 60) {
    cast = combat.step().find((e): e is CastEvent => e.type === 'cast' && e.unit === caster);
  }
  if (cast === undefined) throw new Error(`${u.id} didn't cast`);
  const s = (tick: number) => tick / TICKS_PER_SECOND;
  const delays = UNITS[u.id].ability.steps.flatMap((step) => ('delaySeconds' in step ? [step.delaySeconds] : []));
  const enemy = cast.aims.filter((a) => a.side === 'enemy');
  // What lands on enemies; a heal's on allies; Frodo's strike is a delayed step, which has no aim.
  const aims = enemy.length > 0 ? enemy : delays.length > 0 ? [] : cast.aims;
  const hits = Math.max(1, ...aims.map((a) => a.hits));
  const gap = Math.max(0, ...aims.map((a) => a.hitGap));
  const releases = Array.from({ length: hits }, (_, k) => s(cast.releaseTick + k * gap));
  const impacts = new Set<number>();
  const moving = aims.some((a) => a.delivery === 'charge' || a.delivery === 'dash');
  // A single shot that lands on several enemies one after another, a bounce's or a piercing line's.
  const passing = aims.some((a) => a.delivery === 'projectile' && a.hits === 1 && a.units.length + a.hexes.length > 1);
  if (moving || passing) {
    // A charge strikes each enemy as it reaches it, a dash when it arrives, and a bounce or a line
    // each enemy it passes: each blow is the ability's damage from the caster, read from the fight
    // as it plays on, to the shot's last landing.
    const last = Math.max(...aims.flatMap((a) => [...a.units, ...a.hexes].map((x) => x.landTick)));
    const until = moving ? cast.releaseTick + STRIKE_WINDOW : last + 1;
    while (!combat.isOver() && combat.tick < until) {
      for (const e of combat.step()) if (e.type === 'damage' && e.source === caster && e.kind === 'ability') impacts.add(e.tick);
    }
  } else {
    for (const aim of aims) {
      const lands = [...aim.units.map((x) => x.landTick), ...aim.hexes.map((x) => x.landTick)];
      if (lands.length > 0) for (let k = 0; k < aim.hits; k++) impacts.add(Math.min(...lands) + k * aim.hitGap);
    }
  }
  for (const d of delays) impacts.add(cast.releaseTick + Math.round(d * TICKS_PER_SECOND));
  return { cast: s(cast.tick), releases, impacts: [...impacts].sort((a, b) => a - b).map(s) };
}
