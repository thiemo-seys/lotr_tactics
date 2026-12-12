import type { ItemId, MonsterId, SummonId, TraitId, UnitId } from '@lotr-tactics/sim';

export type Pending<Id extends string> = Readonly<Partial<Record<Id, string>>>;

export const PENDING = {
  portrait: {} as Pending<UnitId>,

  model: {} as Pending<UnitId | MonsterId | SummonId>,

  modelTiming: {} as Pending<UnitId>,

  gearModel: {} as Pending<UnitId>,

  bookModel: {} as Pending<UnitId>,

  abilitySound: {} as Pending<UnitId>,

  itemArt: {} as Pending<ItemId>,

  abilityText: {
    'witch-king':
      "214 characters, with his passive: over the budget's 130 characters in 2 lines. Kept as it is on 7 December 2026, over shorter wording, an exception to the budget or a change to his design; any of those would close it.",
  } as Pending<UnitId | MonsterId>,

  traitSpare: {} as Pending<TraitId>,
};

export function ready<Id extends string>(ids: readonly Id[], pending: Pending<Id>): Id[] {
  return ids.filter((id) => !Object.hasOwn(pending, id));
}
