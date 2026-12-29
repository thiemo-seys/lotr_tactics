import type { CastAim, CastEvent } from '@lotr-tactics/sim';

export function shoots(aim: CastAim): boolean {
  return aim.delivery === 'projectile' || aim.delivery === 'slide';
}

export function looseTick(cast: CastEvent, aim: CastAim, unit: number, hit: number): number {
  if (aim.select === 'bounce') return cast.releaseTick;
  return cast.releaseTick + (aim.delivery === 'slide' ? unit : hit) * aim.hitGap;
}

export function drawsAimLine(aim: CastAim, unit: number): boolean {
  if (aim.select === 'bounce') return unit === 0;
  return aim.units.findIndex((u) => u.unit === aim.units[unit]!.unit) === unit;
}
