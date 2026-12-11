// What a fighting unit's label marks besides its bars, from the fight's effects (docs/viewer-spec.md
// section 4, Overlay; section 5, Effects): the prey's mark, a Hobbit's shrugs left, the stacks'
// counts, roster slice B's chunk of drained mana and glow of fed mana, roster slice C's Grace
// heal held back as the health bar fills from its sliver, and an ability's heal filling the bar and
// glowing on it. No Three.js and no DOM, and it allocates nothing, as it runs for each unit every
// frame.

import type { Team } from '@lotr-tactics/sim';
import type { Effects } from './effects.js';
import type { HealedGlow } from './heals.js';
import type { FedGlow } from './tethers.js';
import type { LabelMarks } from './ui/labels.js';

/** No marks, to fill afresh for each unit. */
export function noMarks(): LabelMarks {
  return { prey: null, shrugs: 0, istari: 0, rohan: 0, manaLost: 0, fed: 0, fedGlow: 0, healHeld: 0, healed: 0, healedGlow: 0 };
}

const fed: FedGlow = { amount: 0, strength: 0 };
const healed: HealedGlow = { amount: 0, strength: 0 };

/**
 * Writes a unit's marks at the playback's display time into `out`. `near` is the team drawn as the
 * near side, so the prey's mark takes the colour of the side hunting it as drawn (A near, B far).
 */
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
