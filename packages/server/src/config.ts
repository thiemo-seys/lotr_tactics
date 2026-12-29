import { PLAYERS, TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';

export const TIMERS = {
  councilPick: 15,
  councilBotPick: 1.5,
  planning: 30,
  giftOffer: 15,
  fightLead: 1,
  giftTurn: 1,
  fightHold: 1,
  results: 6,
  slack: 2,
  firstGameIdle: 20 * 60,
  rejoined: 10,
} as const;

export function giftTurns(events: readonly CombatEvent[]): number {
  const turns = { A: 0, B: 0 };
  for (const e of events) {
    if (e.tick > 0) break;
    if (e.type === 'gift') turns[e.team]++;
  }
  return Math.max(turns.A, turns.B);
}

export function fightLeadSeconds(events: readonly CombatEvent[]): number {
  return TIMERS.fightLead + giftTurns(events) * TIMERS.giftTurn;
}

export function longestShown(fights: readonly { readonly result: { readonly finalTick: number; readonly events: readonly CombatEvent[] } }[]): number {
  return Math.max(0, ...fights.map((f) => fightLeadSeconds(f.result.events) + f.result.finalTick / TICKS_PER_SECOND));
}

export const MATCH = {
  maxInputs: 50000,
} as const;

export const LOBBY = {
  seats: PLAYERS.max,
  codeLength: 5,
  codeAlphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
  nameLength: 20,
  maxLobbies: 200,
  idleSeconds: 60,
  waitSeconds: 600,
  creates: 10,
  createSeconds: 60,
  listed: 50,
  listSeconds: 1,
} as const;

export const RATING = {
  start: 1500,
  startMu: 25,
  perMu: 40,
  provisionalGames: 5,
} as const;

export const SERVER = {
  port: 8080,
  updateSeconds: 0.1,
  maxMessageBytes: 4096,
  rateMessages: 100,
  rateSeconds: 5,
  pingSeconds: 30,
  finishingSeconds: 0.02,
  maxReportBytes: 256 * 1024,
  reportsPerWindow: 30,
  reportSeconds: 60,
  maxCountBytes: 8 * 1024,
  countsPerWindow: 300,
  countSeconds: 60,
  accountRequests: 300,
  accountSeconds: 60,
  accountWaitSeconds: 2,
  maxAccountBytes: 1024,
} as const;
