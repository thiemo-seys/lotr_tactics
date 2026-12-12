import type { Team } from '@lotr-tactics/sim';
import type { Effects } from './effects.js';
import type { HealedGlow } from './heals.js';
import type { FedGlow } from './tethers.js';
import type { LabelMarks } from './ui/labels.js';

export function noMarks(): LabelMarks {
  return { prey: null, shrugs: 0, istari: 0, rohan: 0, manaLost: 0, fed: 0, fedGlow: 0, healHeld: 0, healed: 0, healedGlow: 0 };
}

const fed: FedGlow = { amount: 0, strength: 0 };
const healed: HealedGlow = { amount: 0, strength: 0 };

export function labelMarksInto(out: LabelMarks, effects: Effects, unit: number, near: Team): LabelMarks {
  const hunter = effects.preyHunter(unit);
  out.prey = hunter === null ? null : hunter === near ? 'A' : 'B';
  out.shrugs = effects.shrugsLeft(unit);
  out.istari = effects.stacks(unit, 'istari');
  out.rohan = effects.stacks(unit, 'rohan');
  out.manaLost = effects.tethers.manaLost(unit);
  effects.tethers.fedInto(fed, unit);
  out.fed = fed.amount;
  out.fedGlow = fed.strength;
  const time = effects.playback.time;
  out.healHeld = effects.graces.healHeld(unit) + effects.heals.healHeld(unit, time) + effects.lifesteal.healHeld(unit, time);
  effects.heals.healedInto(healed, unit, time);
  out.healed = healed.amount;
  out.healedGlow = healed.strength;
  return out;
}
