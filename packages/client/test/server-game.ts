import { Lobbies, PROTOCOL_VERSION, type Client, type ClientMessage, type Host, type PlayedGame, type ServerMessage } from '@lotr-tactics/server';
import { againstBots, type Connection, type ConnectionEvents } from '../src/connection.js';

export function fakeHost(): Host & { time: number } {
  let tokens = 0;
  return { time: 0, now() { return this.time; }, random: () => 0.5, token: () => `token-${++tokens}` };
}

export const flush = () => new Promise((done) => setTimeout(done, 0));

export class ServerGame implements Connection {
  private readonly lobbies: Lobbies;
  private readonly client: Client;

  constructor(seed: number, events: ConnectionEvents, host: Host = fakeHost(), firstGame = false, onGame: (game: PlayedGame) => void = () => {}) {
    this.lobbies = new Lobbies(host, { seed: () => seed, onGame });
    this.client = {
      send: (message) => {
        if (message.type === 'welcome') return;
        const copy = JSON.parse(JSON.stringify(message)) as ServerMessage;
        queueMicrotask(() => events.message(copy));
      },
    };
    this.send({ type: 'hello', protocol: PROTOCOL_VERSION });
    for (const message of againstBots('You', null, null, firstGame)) this.send(message);
  }

  send(message: ClientMessage): void {
    this.lobbies.receive(this.client, JSON.stringify(message));
  }

  update(): void {
    this.lobbies.update();
  }

  close(): void {}
}
