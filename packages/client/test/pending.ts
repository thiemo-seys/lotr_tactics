// Content in the game that still lacks something its definition of done asks for
// (docs/content-checklist.md), each with why. The test of each piece skips what is listed here for
// it, and test/content.test.ts fails on an entry that names no content, or whose piece has landed,
// so a gap shows here, by name, rather than as a test that quietly checks less, and the lists only
// shrink. Add an entry only for a gap the pull request says it leaves, with what will close it.

import type { ItemId, MonsterId, SummonId, TraitId, UnitId } from '@lotr-tactics/sim';

/** Ids that lack a piece, each with why and what will close the gap. */
export type Pending<Id extends string> = Readonly<Partial<Record<Id, string>>>;

export const PENDING = {
  /**
   * Units without a portrait in public/portraits (`pnpm portraits`): their shop cards show their
   * origin's icon instead (docs/viewer-spec.md section 4, Portraits).
   */
  portrait: {
    grima: 'Roster slice B: rendered once its model is built (docs/viewer-spec.md section 4, Models).',
    shagrat: 'Roster slice B: rendered once its model is built (docs/viewer-spec.md section 4, Models).',
    'olog-hai': 'Roster slice B: rendered once its model is built (docs/viewer-spec.md section 4, Models).',
    'mouth-of-sauron': 'Roster slice B: rendered once its model is built (docs/viewer-spec.md section 4, Models).',
  } as Pending<UnitId>,

  /**
   * Units, monsters and summons without their 1★ model, rigged, in public/models, or its script in
   * art/units (`pnpm models`): they show as pawns (docs/viewer-spec.md section 4, Models).
   */
  model: {
    grima: 'Roster slice B: its model, designed in docs/viewer-spec.md section 4, is still to build.',
    shagrat: 'Roster slice B: its model, designed in docs/viewer-spec.md section 4, is still to build.',
    'olog-hai': 'Roster slice B: its model, designed in docs/viewer-spec.md section 4, is still to build.',
    'mouth-of-sauron': 'Roster slice B: its model, designed in docs/viewer-spec.md section 4, is still to build.',
  } as Pending<UnitId | MonsterId | SummonId>,

  /**
   * Units whose models are built but no longer fit their template: their attack strikes or looses on
   * another tick than the sim's, or they have no muzzle though they now attack from range
   * (docs/viewer-spec.md section 4, Rigs and clips). The models play, out of step, until the
   * scripts in art/units are changed and the models rebuilt (`pnpm models`).
   */
  modelTiming: {
    ugluk: 'Roster slice B made him an Archer: his models need a bow, a muzzle and their shot loosed on tick 3, from his script (docs/viewer-spec.md section 4, Models).',
  } as Pending<UnitId>,

  /** Units without their 2★ gear model, `<id>-2`: the client shows the 1★ model at 2★. */
  gearModel: {
    grima: 'Roster slice B: comes with its 1★ model.',
    shagrat: 'Roster slice B: comes with its 1★ model.',
    'olog-hai': 'Roster slice B: comes with its 1★ model.',
    'mouth-of-sauron': 'Roster slice B: comes with its 1★ model.',
  } as Pending<UnitId>,

  /** Units without their 3★ book model, `<id>-3`: the client shows the model of the level below. */
  bookModel: {
    grima: 'Roster slice B: comes with its 1★ model.',
    shagrat: 'Roster slice B: comes with its 1★ model.',
    'olog-hai': 'Roster slice B: comes with its 1★ model.',
    'mouth-of-sauron': 'Roster slice B: comes with its 1★ model.',
  } as Pending<UnitId>,

  /**
   * Units whose ability sound isn't a take chosen in the ability-sound study (art/sound-study/):
   * src/ability-sounds.ts gives them a stand-in, such as the take chosen for the nearest ability,
   * since every unit must have one there.
   */
  abilitySound: {
    grima: 'Roster slice B: no take chosen in the study yet; it borrows the nearest ability’s.',
    shagrat: 'Roster slice B: no take chosen in the study yet; it borrows the nearest ability’s.',
    'olog-hai': 'Roster slice B: no take chosen in the study yet; it borrows the nearest ability’s.',
    'mouth-of-sauron': 'Roster slice B: no take chosen in the study yet; it borrows the nearest ability’s.',
  } as Pending<UnitId>,

  /** Items without their art in public/items, or without a pick in art/items/picks.json (`pnpm items`). */
  itemArt: {} as Pending<ItemId>,

  /**
   * Units and monsters whose ability text is over the budget (docs/content-checklist.md, Complexity
   * budget): longer than `ABILITY_TEXT.chars` as the unit card shows it, or more than
   * `ABILITY_TEXT.lines` lines.
   */
  abilityText: {
    'witch-king':
      "214 characters, with his passive: six lines on the compact layout's unit card, which on the smallest screen (568 × 300) is 292 px tall in a 284 px tooltip, so it scrolls before a fight. Shorter wording for his ability or his passive closes it.",
  } as Pending<UnitId | MonsterId>,

  /**
   * Traits with no member beyond their top breakpoint (docs/content-checklist.md, Complexity
   * budget), so two players can't both reach it. docs/roster-plan.md, Target traits, gives each one
   * its spare.
   */
  traitSpare: {
    hobbit: 'Six Hobbits for a top breakpoint of 6: Bandobras Took is the seventh, in slice C.',
    elf: 'Four Elves for a top breakpoint of 4: Arwen is the fifth, in slice C.',
    dwarf: 'Three Dwarves for a top breakpoint of 3: Glóin is the fourth, in slice C.',
    istari: 'Two Istari for a breakpoint of 2, Saruman gone to Isengard: Alatar is the third, in slice C.',
    mordor: 'Six Mordor units for a top breakpoint of 6: Shelob is the seventh, in slice D.',
    rider: 'Six Riders for a top breakpoint of 6: Bandobras and Arwen make eight, in slice C.',
    burglar: 'Six Burglars for a top breakpoint of 6: Shelob is the seventh, in slice D.',
    sage: 'Six Sages for a top breakpoint of 6: Arwen is the seventh, in slice C.',
  } as Pending<TraitId>,
};

/** The ids that have their piece: those not listed as lacking it. */
export function ready<Id extends string>(ids: readonly Id[], pending: Pending<Id>): Id[] {
  return ids.filter((id) => !Object.hasOwn(pending, id));
}
