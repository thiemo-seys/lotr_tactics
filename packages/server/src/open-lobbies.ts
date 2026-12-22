import { LOBBY } from './config.js';
import type { Client, Lobby } from './lobby.js';
import type { OpenLobby } from './protocol.js';

export function listOpenLobbies(oldestFirst: readonly Lobby[]): OpenLobby[] {
  const list: OpenLobby[] = [];
  for (let i = oldestFirst.length - 1; i >= 0 && list.length < LOBBY.listed; i--) {
    const entry = oldestFirst[i]!.openEntry();
    if (entry !== null) list.push(entry);
  }
  return list;
}

export class LobbyWatchers {
  private readonly sent = new Map<Client, string>();
  private checkedAt: number | null = null;

  constructor(private readonly list: () => readonly OpenLobby[]) {}

  add(client: Client): void {
    if (this.sent.has(client)) return;
    const lobbies = this.list();
    this.sent.set(client, JSON.stringify(lobbies));
    client.send({ type: 'openLobbies', lobbies });
  }

  delete(client: Client): void {
    this.sent.delete(client);
  }

  update(now: number): void {
    if (this.sent.size === 0) return;
    if (this.checkedAt !== null && now - this.checkedAt < LOBBY.listSeconds * 1000) return;
    this.checkedAt = now;
    const lobbies = this.list();
    const key = JSON.stringify(lobbies);
    for (const [client, sent] of this.sent) {
      if (sent === key) continue;
      this.sent.set(client, key);
      client.send({ type: 'openLobbies', lobbies });
    }
  }
}
