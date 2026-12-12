// Timers and limits for matches, lobbies and the server (docs/server-spec.md).
// All numbers are placeholders. Durations are in seconds.

import { PLAYERS, TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';

export const TIMERS = {
  /** A Council group's turn to pick. */
  councilPick: 15,
  /**
   * How long a bot takes over its Council pick, counted from the start of its group's turn or from
   * the pick before it, so people see the picks come one by one.
   */
  councilBotPick: 1.5,
  /** docs/design.md section 9. */
  planning: 30,
  /** Extra planning time when someone has a Gift offer to choose from. */
  giftOffer: 15,
  /** How long a fight's board stands still on screen before its Gifts' turns (docs/viewer-spec.md section 5, The lead-in). */
  fightLead: 1,
  /** Each Gift's turn in a fight's lead-in, one after another on each side, before the fight starts. */
  giftTurn: 1,
  /** How long a finished fight stays on screen before the results. */
  fightHold: 1,
  /** How long the results stay on screen. */
  results: 4,
  /** Extra time in a fight step for slow connections. */
  slack: 2,
} as const;

/** The most `gift` events either side has in a fight (they all come at tick 0): the Gift turns of its lead-in. */
export function giftTurns(events: readonly CombatEvent[]): number {
  const turns = { A: 0, B: 0 };
  for (const e of events) {
    if (e.tick > 0) break;
    if (e.type === 'gift') turns[e.team]++;
  }
  return Math.max(turns.A, turns.B);
}

/**
 * How long a fight's lead-in lasts before tick 0, in seconds (docs/viewer-spec.md section 5, The
 * lead-in): the still board, then a turn for each Gift on the side with the most.
 */
export function fightLeadSeconds(events: readonly CombatEvent[]): number {
  return TIMERS.fightLead + giftTurns(events) * TIMERS.giftTurn;
}

/** The longest of a round's fights with its lead-in, in seconds. */
export function longestShown(fights: readonly { readonly result: { readonly finalTick: number; readonly events: readonly CombatEvent[] } }[]): number {
  return Math.max(0, ...fights.map((f) => fightLeadSeconds(f.result.events) + f.result.finalTick / TICKS_PER_SECOND));
}

export const MATCH = {
  /**
   * The most inputs a match keeps for its record (section 13.1): far more than a game needs, so
   * that only a person moving units back and forth for hours can fill it.
   */
  maxInputs: 50000,
} as const;

export const LOBBY = {
  seats: PLAYERS.max,
  codeLength: 5,
  /** Leaves out I, L, O, 0 and 1, which look alike. */
  codeAlphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
  nameLength: 20,
  maxLobbies: 200,
  /** How long a lobby stays open with nobody connected. */
  idleSeconds: 60,
  /** A connection can create at most this many lobbies in `createSeconds`. */
  creates: 10,
  createSeconds: 60,
} as const;

export const SERVER = {
  port: 8080,
  /** How often lobbies run their timers. */
  updateSeconds: 0.1,
  maxMessageBytes: 4096,
  /** A connection that sends more than this many messages in `rateSeconds` is closed. */
  rateMessages: 100,
  rateSeconds: 5,
  /** Connections that don't answer a ping within this time are dropped. */
  pingSeconds: 30,
  /**
   * How long, in each update, the matches whose people are all out may spend playing the rest of
   * their games, all of them together. A step that starts in time may run past it.
   */
  finishingSeconds: 0.02,
  /** The largest error report a page may send to `POST /report` (section 13.3), in bytes. */
  maxReportBytes: 256 * 1024,
  /** At most this many reports are taken in `reportSeconds`, from everyone together; the rest are turned away. */
  reportsPerWindow: 30,
  reportSeconds: 60,
} as const;
