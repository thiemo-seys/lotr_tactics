import type { UnitId } from '@lotr-tactics/sim';

/**
 * Per-unit changes to a portrait's framing (render.ts), for models whose head bone alone frames them
 * badly, such as those that crouch: `zoom` above 1 shows more of the model, `lift` moves the frame up
 * and `shift` moves it to the right. Each is in lengths of the model's torso, as render.ts frames it.
 * `rise` sets how high the camera stands over the point it looks at, for each unit of its distance
 * (0.12 unless set, a little above; below 0 it looks up).
 */
export const PORTRAIT_FRAMING: Partial<Record<UnitId, { zoom?: number; lift?: number; shift?: number; rise?: number }>> = {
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
  // Shelob has neither a head bone nor hips, so she is framed by her height, from her knees' arch:
  // down, in close and to the left, to her fore-body, her cluster of eyes and her fangs, with her
  // forelegs' near segments round them. The camera looks up at her from below her eyes, so her long
  // fangs, foreshortened, hang close under them, and the eyes sit high in the cards' wide crop with
  // the fangs under them rather than both falling under the name. It stands back a little from the
  // closest framing (zoom 0.5), so more of the fangs show and the eyes come out smaller.
  shelob: { zoom: 0.6, lift: -0.47, shift: 0.35, rise: -0.3 },
};
