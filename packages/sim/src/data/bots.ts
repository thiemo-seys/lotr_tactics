import { MAX_ITEMS, type ComponentId, type RingOfPowerId } from './items.js';
import type { TemplateId } from './templates.js';

type Widen<T> = T extends boolean
  ? boolean
  : T extends number
    ? number
    : T extends string
      ? T
      : T extends readonly (infer U)[]
        ? readonly Widen<U>[]
        : { readonly [K in keyof T]: Widen<T[K]> };

export type ItemRole = 'attacker' | 'caster' | 'tank';

export const BOT = {
  goldFloor: [0, 10, 20, 30, 50] as readonly number[],
  panicHp: 40,
  levelTargets: [
    { stage: 2, round: 1, level: 4 },
    { stage: 2, round: 5, level: 5 },
    { stage: 3, round: 2, level: 6 },
    { stage: 4, round: 1, level: 7 },
    { stage: 5, round: 1, level: 8 },
    { stage: 6, round: 1, level: 9 },
  ],
  rollFromStage: 4,
  rollFloor: 20,
  maxRerollsPerRound: 8,
  want: { merge: 100, copy: 30, focusTrait: 20, perCost: 2 },
  buyThreshold: 20,
  freeBenchSlots: 2,
  focusTraits: 2,
  focusFromStage: 2,
  tasteWeight: 1.5,
  dwarfEarly: [0, 1, 0.5, 0] as readonly number[],
  dwarfPerHeat: 0.3,
  isengardEarly: [0, 0.5, 0.25, 0] as readonly number[],
  isengardPerStack: 0.1,
  guardPrey: true,
  preyHoldsFront: ['tank', 'bruiser'] as readonly TemplateId[],
  captainLead: 4,
  gifts: { focusCrest: 40, otherCrest: 5, combat: 20, economy: 15, greedHp: 70, greedBonus: 10, rerollBelow: 20 },
  ringTakeBelowHp: 60,
  ringOfPowerWant: 40,
  tongsMinItems: 2,
  itemRoles: {
    blade: 'attacker',
    bow: 'attacker',
    mail: 'tank',
    cloak: 'tank',
    lembas: 'tank',
    staff: 'caster',
    narya: 'attacker',
    nenya: 'tank',
    vilya: 'caster',
    'ring-of-the-seven': 'tank',
    'ring-of-the-nine': 'attacker',
  } as Readonly<Record<ComponentId | RingOfPowerId, ItemRole>>,
} as const;

export type BotTuning = Widen<typeof BOT>;

export const FIRST_GAME_BOTS: Partial<BotTuning> = {
  levelTargets: [
    { stage: 2, round: 1, level: 3 },
    { stage: 2, round: 5, level: 4 },
    { stage: 3, round: 2, level: 5 },
    { stage: 4, round: 1, level: 6 },
    { stage: 5, round: 1, level: 7 },
    { stage: 6, round: 1, level: 8 },
  ],
  rollFromStage: 5,
  maxRerollsPerRound: 6,
  panicHp: 30,
  focusTraits: 1,
  captainLead: 0,
  guardPrey: false,
  tongsMinItems: MAX_ITEMS + 1,
  gifts: { ...BOT.gifts, rerollBelow: 0 },
};

export const FIRST_GAME_BOT_TUNING: BotTuning = { ...BOT, ...FIRST_GAME_BOTS };
