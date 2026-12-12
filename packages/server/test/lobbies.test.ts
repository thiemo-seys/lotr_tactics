import { describe, expect, it } from 'vitest';
import { LOBBY, SERVER, TIMERS } from '../src/config.js';
import { Lobbies, OUT_OF_DATE } from '../src/lobbies.js';
import { cleanName, type Client } from '../src/lobby.js';
import { DEV_BUILD, PROTOCOL_VERSION, type ServerMessage } from '../src/protocol.js';
import { FakeHost, last } from './helpers.js';

/** A connection that keeps what it's sent, as JSON would deliver it. */
class FakeClient implements Client {
  readonly inbox: ServerMessage[] = [];

  send(message: ServerMessage): void {
    this.inbox.push(JSON.parse(JSON.stringify(message)) as ServerMessage);
  }

  last<T extends ServerMessage['type']>(type: T): Extract<ServerMessage, { type: T }> | undefined {
    return last(this.inbox, type);
  }
}

function setup() {
  const host = new FakeHost();
  const lobbies = new Lobbies(host, { build: 'build-1' });
  const greeted = new WeakSet<Client>();
  /** Sends a message from a connection, which says hello with this protocol version first. */
  const say = (client: Client, message: object | string) => {
    if (!greeted.has(client)) {
      greeted.add(client);
      lobbies.receive(client, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION }));
    }
    lobbies.receive(client, typeof message === 'string' ? message : JSON.stringify(message));
  };
  return { host, lobbies, say };
}

/** A lobby with people in it, the first being the host. Returns their connections and the code. */
function lobbyOf(names: string[]) {
  const t = setup();
  const clients = names.map(() => new FakeClient());
  t.say(clients[0]!, { type: 'create', name: names[0] });
  const code = clients[0]!.last('joined')!.code;
  for (let i = 1; i < names.length; i++) t.say(clients[i]!, { type: 'join', code, name: names[i] });
  return { ...t, clients, code };
}

describe('lobbies', () => {
  it('creates a lobby with a 5-character code and the creator as host in seat 0', () => {
    const { clients, code } = lobbyOf(['Frodo']);
    const joined = clients[0]!.last('joined')!;
    expect(joined.seat).toBe(0);
    expect(code).toMatch(new RegExp(`^[${LOBBY.codeAlphabet}]{5}$`));
    const lobby = clients[0]!.last('lobby')!.lobby;
    expect(lobby).toMatchObject({ code, host: 0, started: false });
    expect(lobby.seats[0]).toEqual({ kind: 'person', name: 'Frodo', connected: true });
    expect(lobby.seats.slice(1).every((s) => s.kind === 'empty')).toBe(true);
  });

  it('seats people in the lowest free seat, and codes ignore case', () => {
    const { clients, code, say } = lobbyOf(['Frodo', 'Sam', 'Merry']);
    expect(clients.map((c) => c.last('joined')!.seat)).toEqual([0, 1, 2]);
    say(clients[1]!, { type: 'leave' });
    expect(clients[1]!.last('left')).toBeDefined();
    const pippin = new FakeClient();
    say(pippin, { type: 'join', code: ` ${code.toLowerCase()} `, name: 'Pippin' });
    expect(pippin.last('joined')!.seat).toBe(1);
    expect(clients[0]!.last('lobby')!.lobby.seats.map((s) => s.name).slice(0, 3)).toEqual(['Frodo', 'Pippin', 'Merry']);
  });

  it('refuses unknown codes, full lobbies and started games', () => {
    const { clients, code, say } = lobbyOf(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    const late = new FakeClient();
    say(late, { type: 'join', code: 'ZZZZZ', name: 'Late' });
    expect(late.last('refused')).toEqual({ type: 'refused', request: 'join', reason: 'There is no lobby with that code.' });
    say(late, { type: 'join', code, name: 'Late' });
    expect(late.last('refused')!.reason).toBe('That lobby is full.');
    say(clients[7]!, { type: 'leave' });
    say(clients[0]!, { type: 'start' });
    say(late, { type: 'join', code, name: 'Late' });
    expect(late.last('refused')!.reason).toBe('That game has already started.');
  });

  it('refuses creating or joining from a connection already in a lobby', () => {
    const { clients, code, say } = lobbyOf(['Frodo']);
    say(clients[0]!, { type: 'join', code, name: 'Frodo' });
    expect(clients[0]!.last('refused')!.reason).toBe('Leave your lobby first.');
    say(clients[0]!, { type: 'create', name: 'Frodo' });
    expect(clients[0]!.last('refused')!.reason).toBe('Leave your lobby first.');
  });

  it('cleans names', () => {
    expect(cleanName('  Gandalf\u0007 the Grey  ', 0)).toBe('Gandalf the Grey');
    expect(cleanName('x'.repeat(50), 0)).toHaveLength(LOBBY.nameLength);
    expect(cleanName(' \n ', 4)).toBe('Player 5');
  });
});

describe('starting', () => {
  it('passes the host on when the host leaves before the start', () => {
    const { clients, say } = lobbyOf(['Frodo', 'Sam', 'Merry']);
    say(clients[1]!, { type: 'start' });
    expect(clients[1]!.last('refused')!.reason).toBe('Only the host can start the game.');
    say(clients[0]!, { type: 'leave' });
    expect(clients[1]!.last('lobby')!.lobby.host).toBe(1);
    say(clients[1]!, { type: 'start' });
    expect(clients[2]!.last('lobby')!.lobby.started).toBe(true);
  });

  it('fills the empty seats with bots and starts the game for everyone', () => {
    const { clients, say } = lobbyOf(['Frodo', 'Sam']);
    say(clients[0]!, { type: 'start' });
    const lobby = clients[1]!.last('lobby')!.lobby;
    expect(lobby.seats.map((s) => s.name)).toEqual(['Frodo', 'Sam', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6']);
    expect(lobby.seats.slice(2).every((s) => s.kind === 'bot')).toBe(true);
    const [a, b] = [clients[0]!.last('state')!.state, clients[1]!.last('state')!.state];
    expect([a.you, b.you]).toEqual([0, 1]);
    expect(a.step).toEqual({ kind: 'planning', ms: TIMERS.planning * 1000 });
    expect([a.stage, a.round, a.type]).toEqual([1, 1, 'pve']);
    expect(a.players).toEqual(b.players);
    // The lobby says the game started before the first state arrives.
    expect(clients[0]!.inbox.findIndex((m) => m.type === 'state')).toBeGreaterThan(clients[0]!.inbox.findLastIndex((m) => m.type === 'lobby'));
    say(clients[0]!, { type: 'start' });
    expect(clients[0]!.last('refused')!.reason).toBe('The game has already started.');
  });

  it('routes actions and Ready to the match, and refuses them before the start', () => {
    const { clients, say } = lobbyOf(['Frodo']);
    say(clients[0]!, { type: 'ready' });
    expect(clients[0]!.last('refused')).toEqual({ type: 'refused', request: 'ready', reason: 'The game has not started.' });
    say(clients[0]!, { type: 'start' });
    say(clients[0]!, { type: 'act', action: { type: 'equip', item: 0, to: { bench: 0 } } });
    expect(clients[0]!.last('state')!.state.me.bench[0]!.items).toHaveLength(1);
    say(clients[0]!, { type: 'act', action: { type: 'reroll' } });
    expect(clients[0]!.last('state')!.state.me.gold).toBe(1);
    expect(clients[0]!.last('round')).toBeUndefined();
    say(clients[0]!, { type: 'ready' });
    expect(clients[0]!.last('round')).toBeDefined();
    expect(clients[0]!.last('state')!.state.step.kind).toBe('fight');
  });
});

describe('rejoining', () => {
  it('gives a person their seat back with their token after a disconnect', () => {
    const { clients, code, lobbies, say } = lobbyOf(['Frodo', 'Sam']);
    say(clients[0]!, { type: 'start' });
    const token = clients[1]!.last('joined')!.token;
    lobbies.disconnect(clients[1]!);
    expect(clients[0]!.last('lobby')!.lobby.seats[1]).toEqual({ kind: 'person', name: 'Sam', connected: false });
    const again = new FakeClient();
    say(again, { type: 'rejoin', code, token: 'wrong' });
    expect(again.last('refused')!.reason).toBe('Your seat in that lobby is gone.');
    say(again, { type: 'rejoin', code, token });
    expect(again.inbox.map((m) => m.type)).toEqual(['welcome', 'refused', 'joined', 'lobby', 'state']);
    expect(again.last('joined')!.seat).toBe(1);
    expect(clients[0]!.last('lobby')!.lobby.seats[1]!.connected).toBe(true);
  });

  it('drops the older connection when a seat rejoins from somewhere else', () => {
    const { clients, code, say } = lobbyOf(['Frodo']);
    const token = clients[0]!.last('joined')!.token;
    const tab = new FakeClient();
    say(tab, { type: 'rejoin', code, token });
    expect(clients[0]!.last('left')!.reason).toBe('You joined this game from somewhere else.');
    say(clients[0]!, { type: 'start' });
    expect(clients[0]!.last('refused')!.reason).toBe("You aren't in a lobby.");
    say(tab, { type: 'start' });
    expect(tab.last('state')).toBeDefined();
  });

  it("doesn't let someone who left a started game back in", () => {
    const { clients, code, say } = lobbyOf(['Frodo', 'Sam']);
    say(clients[0]!, { type: 'start' });
    const token = clients[1]!.last('joined')!.token;
    say(clients[1]!, { type: 'leave' });
    say(clients[1]!, { type: 'rejoin', code, token });
    expect(clients[1]!.last('refused')!.reason).toBe('Your seat in that lobby is gone.');
  });
});

describe('closing lobbies', () => {
  it('closes a lobby 60 seconds after its last person disconnects', () => {
    const { clients, lobbies, host, say } = lobbyOf(['Frodo']);
    say(clients[0]!, { type: 'start' });
    lobbies.disconnect(clients[0]!);
    lobbies.update();
    host.wait(LOBBY.idleSeconds - 1);
    lobbies.update();
    expect(lobbies.count).toBe(1);
    host.wait(1);
    lobbies.update();
    expect(lobbies.count).toBe(0);
  });

  it('keeps a lobby open while someone comes back in time', () => {
    const { clients, code, lobbies, host, say } = lobbyOf(['Frodo']);
    const token = clients[0]!.last('joined')!.token;
    lobbies.disconnect(clients[0]!);
    lobbies.update();
    host.wait(LOBBY.idleSeconds - 1);
    say(new FakeClient(), { type: 'rejoin', code, token });
    host.wait(10);
    lobbies.update();
    expect(lobbies.count).toBe(1);
  });

  it('closes at once when everyone has left, or the game is over and nobody is connected', () => {
    const left = lobbyOf(['Frodo']);
    left.say(left.clients[0]!, { type: 'leave' });
    left.lobbies.update();
    expect(left.lobbies.count).toBe(0);

    const over = lobbyOf(['Frodo', 'Sam']);
    over.say(over.clients[0]!, { type: 'start' });
    // Sam leaves, then Frodo: nobody can come back to see the game, so it closes without being played on.
    over.say(over.clients[1]!, { type: 'leave' });
    over.say(over.clients[0]!, { type: 'leave' });
    // A clock that moves on a millisecond each time it is read: playing on would read it many times.
    over.host.now = () => ++over.host.time;
    const start = over.host.time;
    over.lobbies.update();
    expect(over.lobbies.count).toBe(0);
    expect(over.host.time - start).toBeLessThan(5);
  });

  it('refuses new lobbies when the server is full', () => {
    const { lobbies, say } = setup();
    for (let i = 0; i < LOBBY.maxLobbies; i++) say(new FakeClient(), { type: 'create', name: `P${i}` });
    expect(lobbies.count).toBe(LOBBY.maxLobbies);
    const late = new FakeClient();
    say(late, { type: 'create', name: 'Late' });
    expect(late.last('refused')!.reason).toBe('The server is full. Try again later.');
  });

  it('refuses a connection that creates lobbies too quickly, until a little time has passed', () => {
    const { host, say } = setup();
    const client = new FakeClient();
    for (let i = 0; i < LOBBY.creates; i++) {
      say(client, { type: 'create', name: 'Frodo' });
      say(client, { type: 'start' });
      say(client, { type: 'leave' });
    }
    say(client, { type: 'create', name: 'Frodo' });
    expect(client.last('refused')).toEqual({ type: 'refused', request: 'create', reason: 'You are making new games too quickly. Wait a moment.' });
    // Someone else isn't held up.
    const other = new FakeClient();
    say(other, { type: 'create', name: 'Sam' });
    expect(other.last('joined')).toBeDefined();
    host.wait(LOBBY.createSeconds);
    const refusals = client.inbox.filter((m) => m.type === 'refused').length;
    say(client, { type: 'create', name: 'Frodo' });
    expect(client.inbox.filter((m) => m.type === 'refused').length).toBe(refusals);
    expect(client.last('joined')).toBeDefined();
  });

  it('plays a chosen seed only on a server that takes chosen seeds', () => {
    const { lobbies, say } = setup();
    const refused = new FakeClient();
    say(refused, { type: 'create', name: 'Frodo', seed: 7 });
    expect(refused.last('refused')).toEqual({ type: 'refused', request: 'create', reason: "This server doesn't take chosen seeds." });
    expect(lobbies.count).toBe(0);

    // The same chosen seed gives the same game, and the server's own seed for the lobby isn't drawn.
    const firstShop = (seed: number | undefined, randomSeed: number) => {
      const lobbies = new Lobbies(new FakeHost(), { chosenSeeds: true, seed: () => randomSeed });
      const client = new FakeClient();
      lobbies.receive(client, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION }));
      lobbies.receive(client, JSON.stringify({ type: 'create', name: 'Frodo', seed }));
      lobbies.receive(client, JSON.stringify({ type: 'start' }));
      return client.last('state')!.state.me.shop;
    };
    expect(firstShop(7, 1)).toEqual(firstShop(7, 2));
    expect(firstShop(7, 1)).not.toEqual(firstShop(undefined, 1));
    expect(firstShop(undefined, 7)).toEqual(firstShop(7, 1));
  });

  it('plays a test start only on a server that takes chosen seeds', () => {
    const testStart = { stage: 3, round: 2, gold: 50 };
    const { lobbies, say } = setup();
    const refused = new FakeClient();
    say(refused, { type: 'create', name: 'Frodo', testStart });
    expect(refused.last('refused')).toEqual({ type: 'refused', request: 'create', reason: "This server doesn't take chosen seeds." });
    expect(lobbies.count).toBe(0);

    const allowed = new Lobbies(new FakeHost(), { chosenSeeds: true });
    const client = new FakeClient();
    allowed.receive(client, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION }));
    allowed.receive(client, JSON.stringify({ type: 'create', name: 'Frodo', seed: 7, testStart }));
    allowed.receive(client, JSON.stringify({ type: 'start' }));
    const state = client.last('state')!.state;
    expect([state.stage, state.round, state.step.kind]).toEqual([3, 2, 'planning']);
  });
});

describe('finishing games', () => {
  it('shares one budget of each update between the games the bots are finishing, taking them in turn', () => {
    const { host, lobbies, say } = setup();
    const clients = [new FakeClient(), new FakeClient(), new FakeClient()];
    for (const client of clients) {
      say(client, { type: 'create', name: 'Frodo' });
      say(client, { type: 'start' });
    }
    // A clock that moves on a millisecond each time it is read, so the budget runs out.
    host.now = () => ++host.time;
    const state = (client: FakeClient) => client.last('state')!.state;
    const out = (client: FakeClient) => state(client).me.placement !== null;
    // Each person says Ready until they are knocked out; a Council turn runs out on its timer.
    for (let i = 0; i < 2000 && !clients.every(out); i++) {
      const waiting = clients.filter((c) => !out(c));
      if (waiting.some((c) => state(c).step.kind === 'council')) {
        host.wait(TIMERS.councilPick);
        lobbies.update();
      } else for (const client of waiting) say(client, { type: 'ready' });
    }
    expect(clients.every(out)).toBe(true);
    expect(clients.some((c) => state(c).step.kind === 'over')).toBe(false);

    const budget = SERVER.finishingSeconds * 1000;
    let updates = 0;
    let since = clients.map(() => 0);
    while (!clients.every((c) => state(c).step.kind === 'over') && updates++ < 5000) {
      const seen = clients.map((c) => c.inbox.length);
      const start = host.time;
      lobbies.update();
      // One budget for all of them, and one step past it at most, which reads the clock a few dozen times.
      expect(host.time - start).toBeLessThan(budget + 60);
      since = since.map((n, i) => (clients[i]!.inbox.length > seen[i]! || state(clients[i]!).step.kind === 'over' ? 0 : n + 1));
      // Every game moves on at least once every 3 updates.
      expect(Math.max(...since)).toBeLessThan(clients.length);
    }
    expect(updates).toBeGreaterThan(clients.length);
    expect(clients.every((c) => state(c).step.kind === 'over')).toBe(true);
  });
});

describe('messages', () => {
  it('refuses malformed messages without changing anything', () => {
    const { clients, say } = lobbyOf(['Frodo']);
    say(clients[0]!, { type: 'start' });
    // Every change sends a new state, so getting only a refusal means nothing changed.
    const bad = [
      'not json',
      '[]',
      '{}',
      { type: 'join' },
      { type: 'join', code: 5, name: 'x' },
      { type: 'create', name: 'x'.repeat(201) },
      { type: 'create', name: 'x', seed: 1.5 },
      { type: 'create', name: 'x', seed: -1 },
      { type: 'create', name: 'x', seed: 0x100000000 },
      { type: 'create', name: 'x', seed: '7' },
      { type: 'create', name: 'x', testStart: { stage: 3, round: 2 } },
      { type: 'create', name: 'x', testStart: { stage: 0, round: 2, gold: 0 } },
      { type: 'create', name: 'x', testStart: { stage: 3, round: 2, gold: -1 } },
      { type: 'create', name: 'x', testStart: { stage: 3, round: 2, gold: 10000 } },
      { type: 'create', name: 'x', testStart: '3-2' },
      { type: 'act' },
      { type: 'act', action: 5 },
      { type: 'act', action: { slot: 0 } },
      { type: 'shout' },
      { type: 'hello' },
      { type: 'hello', protocol: String(PROTOCOL_VERSION) },
      { type: 'hello', protocol: 1.5 },
      { type: 'ping' },
      { type: 'ping', id: -1 },
      { type: 'ping', id: 0.5 },
      { type: 'ping', id: 0x100000000 },
      { type: 'ping', id: '1' },
    ];
    for (const message of bad) {
      clients[0]!.inbox.length = 0;
      say(clients[0]!, message);
      expect(clients[0]!.inbox).toEqual([{ type: 'refused', request: 'unknown', reason: "That message isn't understood." }]);
    }
    const odd = [
      { type: 'buy', slot: 99 },
      { type: 'buy', slot: '0' },
      { type: 'move', from: { bench: -1 }, to: { col: 0, row: 0 } },
      { type: 'lock', locked: 'yes' },
      { type: 'pick', option: 1.5 },
      { type: 'constructor' },
    ];
    for (const action of odd) {
      clients[0]!.inbox.length = 0;
      say(clients[0]!, { type: 'act', action });
      expect(clients[0]!.inbox.map((m) => m.type)).toEqual(['refused']);
    }
    const stranger = new FakeClient();
    say(stranger, { type: 'act', action: { type: 'reroll' } });
    expect(stranger.inbox).toEqual([
      { type: 'welcome', protocol: PROTOCOL_VERSION, build: 'build-1' },
      { type: 'refused', request: 'act', reason: "You aren't in a lobby." },
    ]);
  });
});

describe('the handshake', () => {
  const hello = (protocol: number) => JSON.stringify({ type: 'hello', protocol });

  it("answers every hello with the server's protocol version and build, whatever the client's version", () => {
    const { lobbies } = setup();
    const client = new FakeClient();
    lobbies.receive(client, hello(PROTOCOL_VERSION + 1));
    lobbies.receive(client, hello(PROTOCOL_VERSION));
    const welcome = { type: 'welcome', protocol: PROTOCOL_VERSION, build: 'build-1' };
    expect(client.inbox).toEqual([welcome, welcome]);
    // A server with no client build names the dev build.
    const dev = new FakeClient();
    new Lobbies(new FakeHost()).receive(dev, hello(PROTOCOL_VERSION));
    expect(dev.inbox).toEqual([{ ...welcome, build: DEV_BUILD }]);
  });

  it('refuses everything from a connection before its hello, or after one with another protocol version, and opens no lobby', () => {
    const { lobbies } = setup();
    // A client from before the handshake, which never says hello.
    const old = new FakeClient();
    lobbies.receive(old, JSON.stringify({ type: 'create', name: 'Gollum' }));
    lobbies.receive(old, JSON.stringify({ type: 'rejoin', code: 'ABCDE', token: 'token-1' }));
    expect(old.inbox).toEqual([
      { type: 'refused', request: 'create', reason: OUT_OF_DATE },
      { type: 'refused', request: 'rejoin', reason: OUT_OF_DATE },
    ]);
    // A client from another protocol version.
    const other = new FakeClient();
    lobbies.receive(other, hello(PROTOCOL_VERSION - 1));
    lobbies.receive(other, JSON.stringify({ type: 'create', name: 'Gollum' }));
    expect(other.inbox.slice(1)).toEqual([{ type: 'refused', request: 'create', reason: OUT_OF_DATE }]);
    expect(lobbies.count).toBe(0);
    // Saying hello with the server's version lets it in, and another version shuts it out again.
    lobbies.receive(other, hello(PROTOCOL_VERSION));
    lobbies.receive(other, JSON.stringify({ type: 'create', name: 'Sméagol' }));
    expect(other.last('joined')).toBeDefined();
    expect(lobbies.count).toBe(1);
    lobbies.receive(other, hello(PROTOCOL_VERSION + 1));
    lobbies.receive(other, JSON.stringify({ type: 'start' }));
    expect(other.inbox.at(-1)).toEqual({ type: 'refused', request: 'start', reason: OUT_OF_DATE });
  });
});

describe('ping', () => {
  it('answers a ping with a pong carrying its id, in a lobby or out of one, and changes nothing', () => {
    const { clients, say, lobbies } = lobbyOf(['Frodo', 'Sam']);
    clients[0]!.inbox.length = 0;
    clients[1]!.inbox.length = 0;
    say(clients[0]!, { type: 'ping', id: 7 });
    say(clients[0]!, { type: 'ping', id: 0xffffffff });
    // Only the sender is answered, and nothing else is sent: no lobby or state changed.
    expect(clients[0]!.inbox).toEqual([
      { type: 'pong', id: 7 },
      { type: 'pong', id: 0xffffffff },
    ]);
    expect(clients[1]!.inbox).toEqual([]);
    const outside = new FakeClient();
    say(outside, { type: 'ping', id: 1 });
    expect(outside.inbox.slice(1)).toEqual([{ type: 'pong', id: 1 }]);
    expect(lobbies.count).toBe(1);
  });

  it('is refused before the handshake, as every other message is', () => {
    const { lobbies } = setup();
    const old = new FakeClient();
    lobbies.receive(old, JSON.stringify({ type: 'ping', id: 1 }));
    expect(old.inbox).toEqual([{ type: 'refused', request: 'ping', reason: OUT_OF_DATE }]);
  });
});
