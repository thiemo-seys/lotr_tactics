// For tests: a game against bots as the play page starts one on the server (`againstBots`), with the
// server's lobbies running in the test instead of behind a WebSocket, on a clock the test moves.

import { Lobbies, PROTOCOL_VERSION, type Client, type ClientMessage, type Host, type ServerMessage } from '@lotr-tactics/server';
import { againstBots, type Connection, type ConnectionEvents } from '../src/connection.js';

/** A host whose clock only moves when the test moves it. */
export function fakeHost(): Host & { time: number } {
  let tokens = 0;
  return { time: 0, now() { return this.time; }, random: () => 0.5, token: () => `token-${++tokens}` };
}

/** Lets the messages queued as microtasks arrive. */
export const flush = () => new Promise((done) => setTimeout(done, 0));

/** One person, called You, against 7 bots, in a lobby on a server running in the test. */
export class ServerGame implements Connection {
  private readonly lobbies: Lobbies;
  private readonly client: Client;

  constructor(seed: number, events: ConnectionEvents, host: Host = fakeHost()) {
    this.lobbies = new Lobbies(host, { seed: () => seed });
    this.client = {
      // Through JSON and a moment later, as messages from a server would arrive.
      send: (message) => {
        // The connection answers the handshake itself, as SocketConnection does.
        if (message.type === 'welcome') return;
        const copy = JSON.parse(JSON.stringify(message)) as ServerMessage;
        queueMicrotask(() => events.message(copy));
      },
    };
    this.send({ type: 'hello', protocol: PROTOCOL_VERSION });
    for (const message of againstBots('You')) this.send(message);
  }

  send(message: ClientMessage): void {
    this.lobbies.receive(this.client, JSON.stringify(message));
  }

  /** Runs the match's timers. */
  update(): void {
    this.lobbies.update();
  }

  close(): void {}
}
