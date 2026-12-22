import { describe, expect, it } from 'vitest';
import { LOBBY } from '../src/config.js';
import { Lobbies, OUT_OF_DATE } from '../src/lobbies.js';
import { FIRST_GAME_ALONE, type Client } from '../src/lobby.js';
import { PROTOCOL_VERSION, type ClientMessage, type OpenLobby, type ServerMessage } from '../src/protocol.js';
import { FakeHost, last } from './helpers.js';

class Person implements Client {
  readonly inbox: ServerMessage[] = [];

  constructor(private readonly lobbies: Lobbies) {
    this.say({ type: 'hello', protocol: PROTOCOL_VERSION });
  }

  send(message: ServerMessage): void {
    this.inbox.push(JSON.parse(JSON.stringify(message)) as ServerMessage);
  }

  say(message: ClientMessage): void {
    this.lobbies.receive(this, JSON.stringify(message));
  }

  last<T extends ServerMessage['type']>(type: T) {
    return last(this.inbox, type);
  }

  get lists(): (readonly OpenLobby[])[] {
    return this.inbox.flatMap((m) => (m.type === 'openLobbies' ? [m.lobbies] : []));
  }
}

function setup() {
  const host = new FakeHost();
  const lobbies = new Lobbies(host);
  const person = () => new Person(lobbies);
  const watcher = () => {
    const client = person();
    client.say({ type: 'watchLobbies' });
    return client;
  };
  const lobby = (name: string, open = true) => {
    const client = person();
    client.say({ type: 'create', name });
    if (open) client.say({ type: 'setOpen', open: true });
    return { client, code: client.last('joined')!.code };
  };
  const join = (code: string, name: string) => {
    const client = person();
    client.say({ type: 'join', code, name });
    return client;
  };
  const pass = () => {
    host.wait(LOBBY.listSeconds);
    lobbies.update();
  };
  return { host, lobbies, person, watcher, lobby, join, pass };
}

describe('opening a lobby (server-spec.md section 7)', () => {
  it('starts closed, and the lobby host opens and closes it', () => {
    const { lobby } = setup();
    const { client } = lobby('Frodo', false);
    expect(client.last('lobby')!.lobby.open).toBe(false);
    client.say({ type: 'setOpen', open: true });
    expect(client.last('lobby')!.lobby.open).toBe(true);
    client.say({ type: 'setOpen', open: false });
    expect(client.last('lobby')!.lobby.open).toBe(false);
  });

  it('refuses anyone else in it, someone outside a lobby, a started game and a first game', () => {
    const { lobby, join, person } = setup();
    const { client: frodo, code } = lobby('Frodo', false);
    const sam = join(code, 'Sam');
    sam.say({ type: 'setOpen', open: true });
    expect(sam.last('refused')).toEqual({ type: 'refused', request: 'setOpen', reason: 'Only the host can open or close the lobby.' });
    expect(frodo.last('lobby')!.lobby.open).toBe(false);

    const outside = person();
    outside.say({ type: 'setOpen', open: true });
    expect(outside.last('refused')!.reason).toBe("You aren't in a lobby.");

    frodo.say({ type: 'start' });
    frodo.say({ type: 'setOpen', open: true });
    expect(frodo.last('refused')!.reason).toBe('The game has already started.');

    const first = person();
    first.say({ type: 'create', name: 'Pippin', firstGame: true });
    first.say({ type: 'setOpen', open: true });
    expect(first.last('refused')!.reason).toBe(FIRST_GAME_ALONE);
  });

  it("stays open under the new lobby host's name when the host leaves", () => {
    const { lobby, join, watcher, pass } = setup();
    const { client: frodo, code } = lobby('Frodo');
    const sam = join(code, 'Sam');
    const menu = watcher();
    expect(menu.lists).toEqual([[{ code, hostName: 'Frodo', hostAccount: false, people: 2 }]]);
    frodo.say({ type: 'leave' });
    pass();
    expect(menu.lists.at(-1)).toEqual([{ code, hostName: 'Sam', hostAccount: false, people: 1 }]);
    sam.say({ type: 'setOpen', open: false });
    pass();
    expect(menu.lists.at(-1)).toEqual([]);
  });

  it('is joined with its code whether open or closed', () => {
    const { lobby, join } = setup();
    expect(join(lobby('Frodo').code, 'Sam').last('joined')!.seat).toBe(1);
    expect(join(lobby('Merry', false).code, 'Pippin').last('joined')!.seat).toBe(1);
  });
});

describe('watching the open lobbies (server-spec.md section 8)', () => {
  it('sends the list at once, without closed lobbies, first games or games against bots', () => {
    const { lobby, person, watcher } = setup();
    expect(watcher().lists).toEqual([[]]);
    lobby('Frodo', false);
    person().say({ type: 'create', name: 'Pippin', firstGame: true });
    const bots = person();
    bots.say({ type: 'create', name: 'Merry' });
    bots.say({ type: 'start' });
    const { code } = lobby('Sam');
    expect(watcher().lists).toEqual([[{ code, hostName: 'Sam', hostAccount: false, people: 1 }]]);
  });

  it('drops a lobby once full, and lists it again when a seat frees up', () => {
    const { lobby, join, watcher, pass } = setup();
    const { code } = lobby('Frodo');
    const others = Array.from({ length: LOBBY.seats - 2 }, (_, i) => join(code, `P${i}`));
    const menu = watcher();
    expect(menu.lists.at(-1)).toEqual([{ code, hostName: 'Frodo', hostAccount: false, people: LOBBY.seats - 1 }]);
    const last = join(code, 'Last');
    const late = join(code, 'Late');
    expect(last.last('joined')!.seat).toBe(LOBBY.seats - 1);
    expect(late.last('refused')).toEqual({ type: 'refused', request: 'join', reason: 'That lobby is full.' });
    pass();
    expect(menu.lists.at(-1)).toEqual([]);
    others[0]!.say({ type: 'leave' });
    pass();
    expect(menu.lists.at(-1)).toEqual([{ code, hostName: 'Frodo', hostAccount: false, people: LOBBY.seats - 1 }]);
  });

  it('drops a lobby once started, or when everyone has left', () => {
    const { lobby, watcher, pass } = setup();
    const { client: frodo } = lobby('Frodo');
    const { client: sam, code } = lobby('Sam');
    const menu = watcher();
    frodo.say({ type: 'start' });
    pass();
    expect(menu.lists.at(-1)).toEqual([{ code, hostName: 'Sam', hostAccount: false, people: 1 }]);
    sam.say({ type: 'leave' });
    pass();
    expect(menu.lists.at(-1)).toEqual([]);
  });

  it('leaves a lobby out while its host is away', () => {
    const { lobbies, lobby, join, person, watcher, pass } = setup();
    const { client: frodo, code } = lobby('Frodo');
    join(code, 'Sam');
    const menu = watcher();
    lobbies.disconnect(frodo);
    pass();
    expect(menu.lists.at(-1)).toEqual([]);
    person().say({ type: 'rejoin', code, token: frodo.last('joined')!.token });
    pass();
    expect(menu.lists.at(-1)).toEqual([{ code, hostName: 'Frodo', hostAccount: false, people: 2 }]);
  });

  it('sends a list only when it has changed, and at most once a second', () => {
    const { host, lobbies, lobby, watcher, pass } = setup();
    const menu = watcher();
    pass();
    pass();
    expect(menu.lists).toHaveLength(1);
    lobby('Frodo');
    host.wait(LOBBY.listSeconds / 2);
    lobbies.update();
    expect(menu.lists).toHaveLength(1);
    host.wait(LOBBY.listSeconds / 2);
    lobbies.update();
    expect(menu.lists).toHaveLength(2);
  });

  it('answers a second watch with nothing, and stops at a disconnect or once the watcher has a seat', () => {
    const { lobbies, lobby, watcher, pass } = setup();
    const { code } = lobby('Frodo');
    const [gone, seated, still] = [watcher(), watcher(), watcher()];
    still.say({ type: 'watchLobbies' });
    expect(still.lists).toHaveLength(1);
    lobbies.disconnect(gone);
    seated.say({ type: 'join', code, name: 'Sam' });
    pass();
    expect([gone, seated, still].map((c) => c.lists.length)).toEqual([1, 1, 2]);
    seated.say({ type: 'watchLobbies' });
    expect(seated.last('refused')).toEqual({ type: 'refused', request: 'watchLobbies', reason: 'Leave your lobby first.' });
  });

  it('lists the newest lobbies, newest first, up to the limit', () => {
    const { lobby, watcher } = setup();
    for (let i = 0; i < LOBBY.listed + 5; i++) lobby(`P${i}`);
    const names = watcher().lists[0]!.map((entry) => entry.hostName);
    expect(names).toEqual(Array.from({ length: LOBBY.listed }, (_, i) => `P${LOBBY.listed + 5 - 1 - i}`));
  });

  it('refuses a watch before the hello, and a setOpen without a boolean', () => {
    const { lobbies, lobby } = setup();
    const inbox: ServerMessage[] = [];
    lobbies.receive({ send: (m) => inbox.push(m) }, JSON.stringify({ type: 'watchLobbies' }));
    expect(inbox).toEqual([{ type: 'refused', request: 'watchLobbies', reason: OUT_OF_DATE }]);
    const { client } = lobby('Frodo', false);
    lobbies.receive(client, JSON.stringify({ type: 'setOpen', open: 'yes' }));
    expect(client.last('refused')!.request).toBe('unknown');
    expect(client.last('lobby')!.lobby.open).toBe(false);
  });
});
