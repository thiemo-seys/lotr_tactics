export * from './hex.js';
export * from './rng.js';
export type * from './types.js';
export * from './data/rules.js';
export * from './data/templates.js';
export * from './data/traits.js';
export * from './data/units.js';
export * from './data/monsters.js';
export * from './data/economy.js';
export * from './data/items.js';
export * from './data/gifts.js';
export * from './data/ring.js';
export * from './data/rounds.js';
export * from './data/pve.js';
export * from './data/names.js';
export * from './combat/stats.js';
export * from './combat/time.js';
export * from './combat/items.js';
export { createCombat, simulateCombat } from './combat/combat.js';
export type {
  Combat,
  CombatInput,
  CombatResult,
  CombatState,
  PlacedUnit,
  StatusEffect,
  Survivor,
  UnitState,
} from './combat/combat.js';
export type { ReducibleStat, StatusKind, StatusState, TimedStatus } from './combat/statuses.js';
export { ampSourceOf, giftStatModifiers, isUnitId, preyOf, teamGiftAmpPct, teamTraitCounts } from './combat/fighters.js';
export { fedUnitOf } from './combat/sage.js';
export { standingAmpPct, type AmpSource } from './combat/modifiers.js';
export type { TraitHolder } from './combat/fighters.js';
export { traitLevelsOf } from './combat/traits.js';
export type { TraitCounts } from './combat/traits.js';
export type * from './combat/events.js';
export * from './combat/credit.js';
export { UNIT_IDS, copiesIn } from './game/pool.js';
export { TEAM_ROWS, boardPlace, boardSlot, isPlace, ownedUnits, placeOf, samePlace, unitAt } from './game/places.js';
export type { BoardPlace, OwnedUnit, Owner, Place } from './game/places.js';
export { boardFill, interestOn, ringGold, sellPrice, shopOdds, shopOddsLevel, streakGold, xpForNextLevel } from './game/player.js';
export type { GiftRecord, PlayerView } from './game/player.js';
export { BENCH_FULL, addItem, checkAction, completesMerge } from './game/rules.js';
export type { ActionContext, ActionResult } from './game/rules.js';
export { baseIncome, councilCosts, nextRound, playerDamage, pveRound, roundType, roundsInStage, stageDamage } from './game/schedule.js';
export { createGame } from './game/game.js';
export type { RoundGold } from './game/game.js';
export type { RingState, RingView } from './game/ring.js';
export type { RingSupplyView } from './game/ring-supply.js';
export type {
  Action,
  CouncilOptionView,
  CouncilState,
  FightReport,
  Game,
  GameConfig,
  GameState,
  Phase,
  PoolView,
  RoundReport,
} from './game/game.js';
export { BOT, FIRST_GAME_BOTS, FIRST_GAME_BOT_TUNING } from './data/bots.js';
export type { BotTuning } from './data/bots.js';
export { Bot } from './bots/bot.js';
export { Autopilot, playBotGame } from './bots/autopilot.js';
