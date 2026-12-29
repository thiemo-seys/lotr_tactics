import type { Action, ActionResult, GameSeed } from '@lotr-tactics/sim';
import type { Account } from './account.js';
import { LOBBY } from './config.js';
import type { Host } from './host.js';
import type { Logger } from './log.js';
import { Match, type TestStart } from './match.js';
import { gameKind, type GameEnd, type GameLabel, type PlayedGame } from './played-game.js';
import type { LobbyView, OpenLobby, SeatView, ServerMessage } from './protocol.js';
import { matchReport, type GameReport } from './report.js';

export interface Client {
  send(message: ServerMessage): void;
  readonly id?: number;
  readonly account?: Account | null;
}

interface Member {
  name: string;
  account: Account | null;
  readonly token: string;
  client: Client | null;
  left: boolean;
}

function fail(reason: string): ActionResult {
  return { ok: false, reason };
}

export interface LobbySetup {
  readonly testStart?: TestStart;
  readonly firstGame?: boolean;
  readonly chosenSeed?: boolean;
}

export const FIRST_GAME_ALONE = 'That game is for one person.';

export function cleanName(name: string, seat: number): string {
  const clean = [...name.replace(/\p{Cc}/gu, '').trim()].slice(0, LOBBY.nameLength).join('').trim();
  return clean === '' ? `Player ${seat + 1}` : clean;
}

export class Lobby {
  private readonly members: (Member | null)[] = new Array<Member | null>(LOBBY.seats).fill(null);
  private hostSeat = 0;
  private open = false;
  private match: Match | null = null;
  idleSince: number | null = null;
  private kept = false;
  private gameId: string | null = null;

  constructor(
    readonly code: string,
    private readonly host: Host,
    private readonly seed: GameSeed,
    private readonly log: Logger,
    private readonly setup: LobbySetup = {},
  ) {}

  get firstGame(): boolean {
    return this.setup.firstGame === true;
  }

  get practice(): boolean {
    return this.setup.testStart !== undefined || this.setup.chosenSeed === true;
  }

  get game(): GameLabel | null {
    return this.match === null ? null : { kind: gameKind(this.people, this.firstGame), practice: this.practice };
  }

  private get people(): number {
    return this.match?.record().people.filter((person) => person).length ?? 0;
  }

  get started(): boolean {
    return this.match !== null;
  }

  get over(): boolean {
    return this.match?.isOver() ?? false;
  }

  get waiting(): boolean {
    return this.match?.waiting ?? false;
  }

  get connected(): boolean {
    return this.members.some((m) => m?.client != null);
  }

  get empty(): boolean {
    return this.members.every((m) => m === null || m.left);
  }

  join(client: Client, name: string): number | string {
    if (this.started) return 'That game has already started.';
    const seat = this.members.indexOf(null);
    if (seat < 0) return 'That lobby is full.';
    if (this.members.every((m) => m === null)) this.hostSeat = seat;
    const member: Member = { name: client.account?.name ?? cleanName(name, seat), account: client.account ?? null, token: this.host.token(), client, left: false };
    this.members[seat] = member;
    client.send({ type: 'joined', code: this.code, seat, token: member.token });
    this.broadcast();
    return seat;
  }

  tokenOf(account: Account | null | undefined): string | null {
    return this.members.find((m) => m !== null && !m.left && m.account !== null && m.account.id === account?.id)?.token ?? null;
  }

  claim(token: string, account: Account): boolean | null {
    const member = this.members.find((m) => m?.token === token);
    if (member == null || this.match === null || this.kept) return null;
    if (member.account !== null) return member.account.id === account.id;
    if (this.members.some((m) => m?.account?.id === account.id)) return false;
    member.account = account;
    member.name = account.name;
    this.broadcast();
    return true;
  }

  rejoin(client: Client, token: string): { seat: number; replaced: Client | null } | string {
    const seat = this.members.findIndex((m) => m !== null && !m.left && m.token === token);
    if (seat < 0) return 'Your seat in that lobby is gone.';
    const member = this.members[seat]!;
    const replaced = member.client;
    member.client = client;
    this.idleSince = null;
    client.send({ type: 'joined', code: this.code, seat, token });
    this.broadcast();
    if (replaced !== null) this.match?.resend(seat);
    else this.match?.setConnected(seat, true);
    return { seat, replaced };
  }

  leave(seat: number): void {
    const member = this.members[seat]!;
    member.client = null;
    if (this.match === null) {
      this.members[seat] = null;
      if (seat === this.hostSeat) {
        const next = this.members.findIndex((m) => m !== null);
        if (next >= 0) this.hostSeat = next;
      }
    } else {
      member.left = true;
      this.match.leave(seat);
    }
    this.broadcast();
  }

  disconnect(seat: number): void {
    this.members[seat]!.client = null;
    this.broadcast();
    this.match?.setConnected(seat, false);
  }

  setOpen(seat: number, open: boolean): string | null {
    if (this.started) return 'The game has already started.';
    if (seat !== this.hostSeat) return 'Only the host can open or close the lobby.';
    if (this.firstGame) return FIRST_GAME_ALONE;
    this.open = open;
    this.broadcast();
    return null;
  }

  openEntry(): OpenLobby | null {
    const host = this.members[this.hostSeat];
    if (!this.open || this.started || host?.client == null) return null;
    const people = this.members.filter((m) => m !== null).length;
    return people === LOBBY.seats ? null : { code: this.code, hostName: host.name, hostPicture: host.account?.picture ?? null, people };
  }

  start(seat: number): string | null {
    if (this.match !== null) return 'The game has already started.';
    if (seat !== this.hostSeat) return 'Only the host can start the game.';
    this.gameId = this.host.token();
    this.match = new Match({
      seed: this.seed,
      people: this.members.map((m) => m !== null),
      connected: this.members.map((m) => m?.client != null),
      host: this.host,
      send: (to, message) => this.members[to]?.client?.send(message),
      log: (entry) => this.log({ ...entry, lobby: this.code }),
      ...(this.setup.testStart === undefined ? {} : { testStart: this.setup.testStart }),
      ...(this.firstGame ? { firstGame: true } : {}),
    });
    this.broadcast();
    this.match.start();
    return null;
  }

  act(seat: number, action: Action): ActionResult {
    return this.match === null ? fail('The game has not started.') : this.match.act(seat, action);
  }

  ready(seat: number): ActionResult {
    return this.match === null ? fail('The game has not started.') : this.match.ready(seat);
  }

  update(deadline: number): void {
    this.match?.update(deadline);
  }

  report(version: string, error?: unknown): GameReport | null {
    if (this.match === null) return null;
    return matchReport(this.match, { version, lobby: this.code, error });
  }

  keep(end: GameEnd, server: { readonly version: string; readonly build: string }): PlayedGame | null {
    if (this.match === null || this.kept) return null;
    this.kept = true;
    return {
      id: this.gameId!,
      ...server,
      ...this.game!,
      end: this.over ? 'finished' : end,
      people: this.people,
      seconds: this.match.seconds,
      summary: this.match.summary(),
      owners: this.members.map((m) => (m === null ? null : m.account === null ? { token: m.token } : { account: m.account.id })),
      record: this.match.record(),
    };
  }

  close(reason: string): Client[] {
    const clients: Client[] = [];
    for (const member of this.members) {
      if (member?.client == null) continue;
      clients.push(member.client);
      member.client.send({ type: 'left', reason });
      member.client = null;
    }
    return clients;
  }

  view(): LobbyView {
    let bots = 0;
    const seats = this.members.map((m): SeatView => {
      if (m !== null) return { kind: 'person', name: m.name, account: m.account !== null, connected: m.client !== null };
      if (this.started) return { kind: 'bot', name: `Bot ${++bots}`, account: false, connected: false };
      return { kind: 'empty', name: '', account: false, connected: false };
    });
    return { code: this.code, host: this.hostSeat, started: this.started, open: this.open, practice: this.practice, gameId: this.gameId, seats };
  }

  private broadcast(): void {
    const lobby = this.view();
    for (const member of this.members) member?.client?.send({ type: 'lobby', lobby });
  }
}
