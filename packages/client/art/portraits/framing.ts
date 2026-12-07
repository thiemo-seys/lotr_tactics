import type { UnitId } from '@lotr-tactics/sim';

/**
 * Per-unit changes to a portrait's framing (render.ts), for models whose head bone alone frames them
 * badly, such as those that crouch: `zoom` above 1 shows more of the model, `lift` moves the frame up
 * and `shift` moves it to the right. Each is in lengths of the model's torso, as render.ts frames it.
 */
export const PORTRAIT_FRAMING: Partial<Record<UnitId, { zoom?: number; lift?: number; shift?: number }>> = {
  // Orcs that hunch carry their heads low and forward of their hips; the lanky Grishnákh and the
  // upright Lurtz less so.
  gorbag: { lift: -0.1 },
  grishnakh: { lift: -0.1 },
  lurtz: { lift: -0.05 },
  ugluk: { lift: -0.25 },
  gothmog: { lift: -0.2 },
  // Sharku rides a warg, low and leaning.
  sharku: { lift: -0.3 },
  // Sauron's helm has spikes built into its crown.
  sauron: { lift: -0.1 },
  // Treebeard is tall from his crown of branches to his beard.
  treebeard: { zoom: 1.35, lift: -0.2 },
  // The Olog-hai's neck is a long bone inside his hunched shoulders, so his torso measures long.
  'olog-hai': { zoom: 0.65, lift: -0.2 },
};
