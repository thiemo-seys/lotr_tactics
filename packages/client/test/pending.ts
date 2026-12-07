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
    gloin: 'Roster slice C: rendered from his 1★ model once it is built (`pnpm portraits`).',
    bandobras: 'Roster slice C: rendered from his 1★ model once it is built (`pnpm portraits`).',
    arwen: 'Roster slice C: rendered from her 1★ model once it is built (`pnpm portraits`).',
    alatar: 'Roster slice C: rendered from his 1★ model once it is built (`pnpm portraits`).',
  } as Pending<UnitId>,

  /**
   * Units, monsters and summons without their 1★ model, rigged, in public/models, or its script in
   * art/units (`pnpm models`): they show as pawns (docs/viewer-spec.md section 4, Models).
   */
  model: {
    bandobras: 'Roster slice C: a mounted Hobbit on a smaller horse, rigged at 1★, still to build in art/units.',
    arwen: 'Roster slice C: Arwen on white Asfaloth, rigged at 1★, still to build in art/units.',
    alatar: 'Roster slice C: a robed Blue Wizard, rigged at 1★, still to build in art/units.',
  } as Pending<UnitId | MonsterId | SummonId>,

  /**
   * Units whose models are built but no longer fit their template: their attack strikes or looses on
   * another tick than the sim's, or they have no muzzle though they now attack from range
   * (docs/viewer-spec.md section 4, Rigs and clips). The models play, out of step, until the
   * scripts in art/units are changed and the models rebuilt (`pnpm models`).
   */
  modelTiming: {} as Pending<UnitId>,

  /** Units without their 2★ gear model, `<id>-2`: the client shows the 1★ model at 2★. */
  gearModel: {
    bandobras: 'Roster slice C: his 2★ gear model comes with his models.',
    arwen: 'Roster slice C: her 2★ gear model comes with her models.',
    alatar: 'Roster slice C: his 2★ gear model comes with his models.',
  } as Pending<UnitId>,

  /** Units without their 3★ book model, `<id>-3`: the client shows the model of the level below. */
  bookModel: {
    bandobras: 'Roster slice C: his 3★ book model comes with his models.',
    arwen: 'Roster slice C: her 3★ book model comes with her models.',
    alatar: 'Roster slice C: his 3★ book model comes with his models.',
  } as Pending<UnitId>,

  /**
   * Units whose ability sound isn't a take chosen in the ability-sound study (art/sound-study/):
   * src/ability-sounds.ts gives them a stand-in, such as the study's first take for them or the take
   * chosen for the nearest ability, since every unit must have one there.
   */
  abilitySound: {
    gloin: 'Roster slice C: no takes in the study yet; the game plays Gimli’s.',
    bandobras: 'Roster slice C: no takes in the study yet; the game plays Beregond’s.',
    arwen: 'Roster slice C: no takes in the study yet; the game plays Elrond’s.',
    alatar: 'Roster slice C: no takes in the study yet; the game plays Radagast’s.',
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
      "214 characters, with his passive: six lines on the compact layout's unit card, which on the smallest screen (568 × 300) is 292 px tall in a 284 px tooltip, so it scrolls before a fight. Kept as it is on 7 December 2026, over shorter wording, an exception to the budget or a change to his design; any of those would close it.",
    arwen:
      '133 characters: the words for `lowestHealthPctAllyWithin` with `self` ("the unit, itself or an ally, with …") take Evenstar over 130. Naming the caster as included, as docs/content-checklist.md section 10 has it, closes it.',
  } as Pending<UnitId | MonsterId>,

  /**
   * Traits with no member beyond their top breakpoint (docs/content-checklist.md, Complexity
   * budget), so two players can't both reach it. docs/roster-plan.md, Target traits, gives each one
   * its spare.
   */
  traitSpare: {
    mordor: 'Six Mordor units for a top breakpoint of 6: Shelob is the seventh, in slice D.',
    burglar: 'Six Burglars for a top breakpoint of 6: Shelob is the seventh, in slice D.',
  } as Pending<TraitId>,
};

/** The ids that have their piece: those not listed as lacking it. */
export function ready<Id extends string>(ids: readonly Id[], pending: Pending<Id>): Id[] {
  return ids.filter((id) => !Object.hasOwn(pending, id));
}
