import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { PICTURES, accountName, nameKey, nameRefusal } from '../src/account.js';
import type { Leaderboard } from '../src/leaderboard.js';
import { SILENT } from '../src/log.js';
import { Accounts, CLAIM_HOURS, SESSION_DAYS, forgetExpired } from '../src/node/accounts.js';
import { discord, parseDiscordSettings } from '../src/node/discord.js';
import { rateEveryGame } from '../src/node/ratings.js';
import { Storage } from '../src/node/storage.js';
import type { PastGames } from '../src/past-games.js';
import { PROTOCOL_VERSION, type ClientMessage, type LobbyView, type ServerMessage } from '../src/protocol.js';
import { startServer, type RunningServer } from '../src/server.js';
import { testDatabase, type TestDatabase } from './database.js';
import { DISCORD_SETTINGS, fakeDiscord, type DiscordUser, type FakeDiscord } from './discord.js';

const FRODO: DiscordUser = { id: '1001', username: 'mrunderhill', global_name: 'Frodo' };
const SAM: DiscordUser = { id: '1002', username: 'samwise', global_name: null };

let database: TestDatabase;
let storage: Storage;
let server: RunningServer;
let fake: FakeDiscord;

class Browser {
  private readonly jar = new Map<string, string>();

  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const own = path.startsWith('/') || path.startsWith(`http://localhost:${server.port}`);
    const url = path.startsWith('/') ? `http://localhost:${server.port}${path}` : path;
    const response = await fetch(url, { redirect: 'manual', ...init, headers: { ...(own ? { cookie: this.cookies } : {}), ...init.headers } });
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...rest] = line.split('; ');
      const at = pair!.indexOf('=');
      if (rest.includes('Max-Age=0')) this.jar.delete(pair!.slice(0, at));
      else this.jar.set(pair!.slice(0, at), pair!.slice(at + 1));
    }
    return response;
  }

  get cookies(): string {
    return [...this.jar].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  async signIn(user: DiscordUser): Promise<string> {
    fake.user = user;
    const start = await this.fetch('/auth/discord');
    const consent = await this.fetch(start.headers.get('location')!);
    const back = await this.fetch(consent.headers.get('location')!);
    return back.headers.get('location')!;
  }

  async call(method: string, path: string, body?: object): Promise<number> {
    return (await this.fetch(`/api/account${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })).status;
  }

  async me(): Promise<unknown> {
    return (await this.fetch('/api/account')).json();
  }

  async named(user: DiscordUser, name: string): Promise<this> {
    await this.signIn(user);
    expect(await this.call('POST', '', { name })).toBe(200);
    return this;
  }

  async play(): Promise<Player> {
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: { cookie: this.cookies } });
    const player = new Player(ws);
    await new Promise((done, fail) => ws.once('open', done).once('error', fail));
    player.say({ type: 'hello', protocol: PROTOCOL_VERSION });
    return player;
  }
}

class Player {
  readonly inbox: ServerMessage[] = [];

  constructor(readonly ws: WebSocket) {
    ws.on('message', (data) => this.inbox.push(JSON.parse(String(data)) as ServerMessage));
  }

  say(message: ClientMessage): void {
    this.ws.send(JSON.stringify(message));
  }

  async got<T extends ServerMessage['type']>(type: T, more: (message: Extract<ServerMessage, { type: T }>) => boolean = () => true): Promise<Extract<ServerMessage, { type: T }>> {
    const find = () => this.inbox.findLast((m): m is Extract<ServerMessage, { type: T }> => m.type === type && more(m as Extract<ServerMessage, { type: T }>));
    await expect.poll(find).toBeDefined();
    return find()!;
  }

  async lobby(more: (lobby: LobbyView) => boolean = () => true): Promise<LobbyView> {
    return (await this.got('lobby', (m) => more(m.lobby))).lobby;
  }
}

async function playAndLeave(browser: Browser, name = 'typed'): Promise<string> {
  const player = await browser.play();
  player.say({ type: 'create', name });
  player.say({ type: 'start' });
  const { token } = await player.got('joined');
  await player.got('state');
  player.say({ type: 'leave' });
  await player.got('left');
  await expect.poll(() => server.lobbies.count).toBe(0);
  player.ws.close();
  return token;
}

const seats = () => database.query<{ name: string | null; player_deleted: boolean; claim_hash: string | null }>(
  'select players.name, player_deleted, claim_hash from game_seats left join players on players.id = player_id where person',
);

beforeAll(async () => {
  database = await testDatabase();
  fake = await fakeDiscord(FRODO);
  storage = new Storage({ database, version: '1.0.0', log: SILENT, retryMs: 20 });
  server = await startServer({ port: 0, clientDir: null, storage, discord: discord(DISCORD_SETTINGS, fake.url) });
  await storage.settled();
});
afterAll(async () => {
  await server.close();
  await fake.close();
});

const clear = () => database.transaction(async (sql) => {
  await sql.query('delete from games');
  await sql.query('delete from players');
});

describe('signing in with Discord (accounts-spec section 2)', () => {
  it('asks a new player for a name, with the Discord name filled in, and stores nothing before it is chosen', async () => {
    await clear();
    const browser = new Browser();
    expect(await browser.signIn(FRODO)).toBe('/play.html');
    expect(await browser.me()).toEqual({ name: null, picture: null, choosing: 'Frodo' });
    expect(await database.query('select * from player_identities')).toEqual([]);
    expect(await browser.call('POST', '', { name: '  Frodo   of the Shire ' })).toBe(200);
    expect(await browser.me()).toEqual({ name: 'Frodo of the Shire', picture: expect.any(String), choosing: null });
  });

  it('gives the same account on another device, and keeps the Discord id, the name and hashed sessions alone', async () => {
    await clear();
    await new Browser().named(FRODO, 'Frodo');
    const phone = new Browser();
    expect(await phone.signIn({ ...FRODO, global_name: 'Mr. Underhill' })).toBe('/play.html');
    expect(await phone.me()).toEqual({ name: 'Frodo', picture: expect.any(String), choosing: null });
    const stored = JSON.stringify([
      await database.query('select * from players'),
      await database.query('select * from player_identities'),
      await database.query('select * from sessions'),
    ]);
    expect(stored).toContain('1001');
    for (const kept of ['never@asked.for', 'mrunderhill', 'Underhill', 'token-', phone.cookies.split('=')[1]!]) expect(stored).not.toContain(kept);
  });

  it('refuses an answer from Discord this browser never asked for, or one used twice', async () => {
    await clear();
    const attacker = new Browser();
    fake.user = SAM;
    const start = await attacker.fetch('/auth/discord');
    const back = (await attacker.fetch(start.headers.get('location')!)).headers.get('location')!;
    const victim = new Browser();
    for (const setUp of [() => Promise.resolve(), () => victim.fetch('/auth/discord')]) {
      await setUp();
      expect((await victim.fetch(back)).headers.get('location')).toBe('/play.html#sign-in=failed');
      expect(await victim.me()).toEqual({ name: null, picture: null, choosing: null });
    }
    expect((await attacker.fetch(back)).headers.get('location')).toBe('/play.html');
    expect((await attacker.fetch(back)).headers.get('location')).toBe('/play.html#sign-in=failed');
  });

  it('returns to the page with nothing said after a "no" at Discord, and with a reason when Discord is down', async () => {
    const browser = new Browser();
    expect((await browser.fetch('/auth/discord/callback?error=access_denied&state=x')).headers.get('location')).toBe('/play.html');
    const start = await browser.fetch('/auth/discord');
    const back = (await browser.fetch(start.headers.get('location')!)).headers.get('location')!;
    fake.down = true;
    expect((await browser.fetch(back)).headers.get('location')).toBe('/play.html#sign-in=failed');
    fake.down = false;
  });

  it('sends cookies scripts and other sites cannot use, for https alone behind a proxy that has it', async () => {
    const browser = new Browser();
    const plain = (await browser.fetch('/auth/discord')).headers.getSetCookie()[0]!;
    expect(plain).toMatch(/; HttpOnly; SameSite=Lax$/);
    const secure = await browser.fetch('/auth/discord', { headers: { 'x-forwarded-proto': 'https' } });
    expect(secure.headers.getSetCookie()[0]).toMatch(/; HttpOnly; SameSite=Lax; Secure$/);
    expect(new URL(secure.headers.get('location')!).searchParams.get('redirect_uri')).toBe(`https://localhost:${server.port}/auth/discord/callback`);
    expect((await browser.fetch('/api/account/sign-out', { method: 'POST', headers: { origin: 'https://evil.example' } })).status).toBe(403);
  });

  it('takes both Discord settings or neither', () => {
    expect(parseDiscordSettings(undefined, '')).toBeNull();
    expect(parseDiscordSettings('a', 'b')).toEqual({ clientId: 'a', clientSecret: 'b' });
    expect(() => parseDiscordSettings('a')).toThrow('DISCORD_CLIENT_SECRET');
  });
});

describe('account names (accounts-spec section 3)', () => {
  it('refuses a name someone has, whatever its capitals, for a new account and a rename', async () => {
    await clear();
    const frodo = await new Browser().named(FRODO, 'Frodo');
    const sam = new Browser();
    await sam.signIn(SAM);
    expect(await sam.me()).toEqual({ name: null, picture: null, choosing: 'samwise' });
    expect(await sam.call('POST', '', { name: 'FRODO' })).toBe(409);
    expect(await sam.call('POST', '', { name: 'Sam' })).toBe(200);
    expect(await sam.call('POST', '', { name: 'fRoDo' })).toBe(409);
    expect(await frodo.call('POST', '', { name: 'FRODO' })).toBe(200);
    expect(await frodo.me()).toEqual({ name: 'FRODO', picture: expect.any(String), choosing: null });
  });

  it('refuses the names the game gives, and cleans and shortens the rest', () => {
    for (const name of ['Bot 1', 'bot12', 'PLAYER 3', 'Guest', 'Deleted player', '', '!?', 'ＢＯＴ 1']) expect(nameRefusal(name), name).not.toBeNull();
    for (const name of ['Bot', 'Botanist 1', 'Éowyn', '山', 'Player One']) expect(nameRefusal(name), name).toBeNull();
    expect(accountName(' a\u200b\u202e\n b ')).toBe('a b');
    expect(accountName('a \u200b b')).toBe('a b');
    expect(accountName('x'.repeat(30))).toBe('x'.repeat(20));
    expect(nameKey('ÉOWYN')).toBe(nameKey('éowyn'));
  });
});

describe('profile pictures (accounts-spec section 3)', () => {
  const picture = async (browser: Browser) => ((await browser.me()) as { picture: string | null }).picture;

  it('gives a new account one from the list, keeps the one chosen on every device and through a rename, and refuses any other', async () => {
    await clear();
    const frodo = await new Browser().named(FRODO, 'Frodo');
    expect(PICTURES).toContain(await picture(frodo));
    for (const chosen of ['gollum', 'arwen']) {
      expect(await frodo.call('POST', '/picture', { picture: chosen })).toBe(204);
      expect(await picture(frodo)).toBe(chosen);
    }
    for (const body of [{ picture: 'balin' }, { picture: '' }, { picture: 7 }, {}]) expect(await frodo.call('POST', '/picture', body), JSON.stringify(body)).toBe(400);
    const renamed = await frodo.fetch('/api/account', { method: 'POST', body: JSON.stringify({ name: 'Frodo Baggins' }) });
    expect([renamed.status, await renamed.json()]).toEqual([200, { name: 'Frodo Baggins', picture: 'arwen' }]);
    const phone = new Browser();
    await phone.signIn(FRODO);
    expect(await picture(phone)).toBe('arwen');
    expect(await new Browser().call('POST', '/picture', { picture: 'sam' })).toBe(401);
  });
});

describe('playing with an account (accounts-spec section 4)', () => {
  it('uses the account name with a mark, whatever the page sends, and leaves a guest as they were', async () => {
    await clear();
    const browser = await new Browser().named(FRODO, 'Frodo');
    expect(await browser.call('POST', '/picture', { picture: 'treebeard' })).toBe(204);
    const frodo = await browser.play();
    frodo.say({ type: 'create', name: 'Gandalf' });
    const { code } = await frodo.lobby();
    const guest = await new Browser().play();
    guest.say({ type: 'join', code, name: 'Frodo' });
    expect((await guest.lobby()).seats.slice(0, 3)).toEqual([
      { kind: 'person', name: 'Frodo', account: true, connected: true },
      { kind: 'person', name: 'Frodo', account: false, connected: true },
      { kind: 'empty', name: '', account: false, connected: false },
    ]);
    frodo.say({ type: 'setOpen', open: true });
    const watcher = await new Browser().play();
    watcher.say({ type: 'watchLobbies' });
    expect((await watcher.got('openLobbies')).lobbies).toEqual([{ code, hostName: 'Frodo', hostPicture: 'treebeard', people: 2 }]);
    for (const player of [frodo, guest, watcher]) {
      player.say({ type: 'leave' });
      player.ws.close();
    }
  });

  it('gives an account its own seat back when it joins the same lobby again, never a second one', async () => {
    await clear();
    const browser = await new Browser().named(FRODO, 'Frodo');
    const [laptop, phone] = [await browser.play(), await browser.play()];
    laptop.say({ type: 'create', name: '' });
    const { code } = await laptop.lobby();
    phone.say({ type: 'join', code, name: '' });
    expect((await phone.lobby()).seats.filter((seat) => seat.kind === 'person')).toHaveLength(1);
    expect((await laptop.got('left')).reason).toContain('somewhere else');
    phone.say({ type: 'leave' });
    for (const player of [laptop, phone]) player.ws.close();
  });

  it('stores a game under its account, and carries on without one while the database is down', async () => {
    await clear();
    const browser = await new Browser().named(FRODO, 'Frodo');
    const player = await browser.play();
    player.say({ type: 'create', name: '' });
    player.say({ type: 'start' });
    const seat = await player.got('joined');
    database.down = true;
    player.ws.close();
    const again = await browser.play();
    again.say({ type: 'rejoin', code: seat.code, token: seat.token });
    await again.got('state');
    expect((await again.lobby()).seats[0]).toMatchObject({ name: 'Frodo', account: true });
    expect(await browser.call('POST', '', { name: 'Bilbo' })).toBe(503);
    expect(await browser.call('GET', '/games')).toBe(503);
    const guest = await browser.play();
    guest.say({ type: 'create', name: 'Frodo' });
    expect((await guest.lobby()).seats[0]).toMatchObject({ name: 'Frodo', account: false });
    guest.say({ type: 'leave' });
    database.down = false;
    again.say({ type: 'leave' });
    await expect.poll(async () => {
      await storage.settled();
      return seats();
    }).toEqual([{ name: 'Frodo', player_deleted: false, claim_hash: null }]);
    for (const each of [again, guest]) each.ws.close();
  });
});

describe('keeping a game played without an account (accounts-spec section 5)', () => {
  it('adds a stored game to the account with its seat token, once', async () => {
    await clear();
    const token = await playAndLeave(new Browser());
    const [frodo, sam] = [await new Browser().named(FRODO, 'Frodo'), await new Browser().named(SAM, 'Sam')];
    expect(await sam.call('POST', '/claim', { token: 'guess' })).toBe(409);
    expect(await new Browser().call('POST', '/claim', { token })).toBe(401);
    expect(await frodo.call('POST', '/claim', { token })).toBe(204);
    expect(await sam.call('POST', '/claim', { token })).toBe(409);
    const list = async (browser: Browser) => ((await (await browser.fetch('/api/account/games')).json()) as PastGames).games;
    const [mine] = await list(frodo);
    expect(mine).toMatchObject({ botsOnly: true, place: null, left: { stage: 1, round: 1 } });
    expect(await list(sam)).toEqual([]);
    expect([await frodo.call('GET', `/games/${mine!.id}`), await sam.call('GET', `/games/${mine!.id}`), await new Browser().call('GET', '/games')]).toEqual([200, 404, 401]);
    expect(await seats()).toEqual([{ name: 'Frodo', player_deleted: false, claim_hash: null }]);
  });

  it('adds a game that still goes on, shows the account name in it, and gives an account one seat in a game', async () => {
    await clear();
    const [first, second] = [await new Browser().play(), await new Browser().play()];
    first.say({ type: 'create', name: 'a' });
    const { code } = await first.lobby();
    second.say({ type: 'join', code, name: 'b' });
    await first.lobby((lobby) => lobby.seats[1]!.kind === 'person');
    first.say({ type: 'start' });
    await second.got('state');
    const tokens = [(await first.got('joined')).token, (await second.got('joined')).token];
    const [frodo, sam] = [await new Browser().named(FRODO, 'Frodo'), await new Browser().named(SAM, 'Sam')];
    expect(await frodo.call('POST', '/claim', { token: tokens[0] })).toBe(204);
    expect(await frodo.call('POST', '/claim', { token: tokens[0] })).toBe(204);
    expect(await frodo.call('POST', '/claim', { token: tokens[1] })).toBe(409);
    expect(await sam.call('POST', '/claim', { token: tokens[0] })).toBe(409);
    expect((await second.lobby((lobby) => lobby.seats[0]!.account)).seats[0]!.name).toBe('Frodo');
    for (const player of [first, second]) player.say({ type: 'leave' });
    await expect.poll(async () => {
      await storage.settled();
      return (await seats()).map((seat) => [seat.name, seat.claim_hash !== null]);
    }).toEqual(expect.arrayContaining([['Frodo', false], [null, true]]));
    expect(await frodo.call('POST', '/claim', { token: tokens[1] })).toBe(409);
    for (const player of [first, second]) player.ws.close();
  });

  it(`forgets who may claim a game after ${CLAIM_HOURS} hours, and a session after ${SESSION_DAYS} days`, async () => {
    await clear();
    const token = await playAndLeave(new Browser());
    await new Browser().named(FRODO, 'Frodo');
    const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    const [{ id }] = (await database.query<{ id: string }>('select id from players')) as [{ id: string }];
    expect(await new Accounts(storage, () => inHours(CLAIM_HOURS + 1)).claim({ id, name: 'Frodo', picture: 'frodo' }, token)).toBe(false);
    await forgetExpired(database, inHours(CLAIM_HOURS - 1));
    expect((await seats())[0]!.claim_hash).not.toBeNull();
    await forgetExpired(database, inHours(CLAIM_HOURS + 1));
    expect((await seats())[0]!.claim_hash).toBeNull();
    expect(await database.query('select * from sessions')).toHaveLength(1);
    await forgetExpired(database, inHours(SESSION_DAYS * 24 + 1));
    expect(await database.query('select * from sessions')).toEqual([]);
  });
});

describe('signing out and deleting (accounts-spec section 6)', () => {
  it(`lasts ${SESSION_DAYS} days from the last time the play page opened`, async () => {
    await clear();
    const browser = await new Browser().named(FRODO, 'Frodo');
    const session = browser.cookies.split('tactics-session=')[1]!.split(';')[0]!;
    const inDays = (days: number) => new Accounts(storage, () => new Date(Date.now() + days * 86_400_000)).bySession(session);
    expect(await inDays(SESSION_DAYS - 1)).toMatchObject({ name: 'Frodo' });
    expect(await inDays(SESSION_DAYS + 1)).toBeNull();
    await database.query("update sessions set expires_at = now() + interval '1 day'");
    expect(await inDays(2)).toBeNull();
    expect(await browser.me()).toMatchObject({ name: 'Frodo' });
    expect(await inDays(SESSION_DAYS - 1)).toMatchObject({ name: 'Frodo' });
    await database.query("update sessions set expires_at = now() - interval '1 minute'");
    expect(await browser.me()).toMatchObject({ name: null });
  });

  it('ends this session on signing out, and no other', async () => {
    await clear();
    const laptop = await new Browser().named(FRODO, 'Frodo');
    const stolen = laptop.cookies;
    const phone = new Browser();
    await phone.signIn(FRODO);
    expect(await laptop.call('POST', '/sign-out')).toBe(204);
    expect(laptop.cookies).toBe('');
    expect(await (await new Browser().fetch('/api/account', { headers: { cookie: stolen } })).json()).toEqual({ name: null, picture: null, choosing: null });
    expect(await phone.me()).toEqual({ name: 'Frodo', picture: expect.any(String), choosing: null });
  });

  it('leaves no Discord id or name after deleting, and past games and one still going without a player', async () => {
    await clear();
    const browser = await new Browser().named(FRODO, 'Frodo');
    await playAndLeave(browser);
    const player = await browser.play();
    player.say({ type: 'create', name: '' });
    player.say({ type: 'start' });
    await player.got('state');
    await storage.settled();
    expect(await browser.call('DELETE', '')).toBe(204);
    expect(await browser.call('DELETE', '')).toBe(401);
    player.say({ type: 'leave' });
    await expect.poll(async () => {
      await storage.settled();
      return seats();
    }).toEqual([0, 1].map(() => ({ name: null, player_deleted: true, claim_hash: null })));
    for (const table of ['players', 'player_identities', 'sessions']) expect(await database.query(`select * from ${table}`), table).toEqual([]);
    player.ws.close();
    await browser.signIn(FRODO);
    expect(await browser.me()).toEqual({ name: null, picture: null, choosing: 'Frodo' });
  });
});

describe('a server without Discord settings (accounts-spec section 1)', () => {
  it('says there is no sign-in, and has no part of it', async () => {
    const plain = await startServer({ port: 0, clientDir: null });
    const get = (path: string) => fetch(`http://localhost:${plain.port}${path}`, { redirect: 'manual' });
    expect(await (await get('/api/info')).json()).toEqual({ collects: false, signIn: false });
    for (const path of ['/api/account', '/auth/discord', '/auth/discord/callback']) expect((await get(path)).status, path).toBe(404);
    await plain.close();
  });
});

describe('the leaderboard over HTTP (ratings-spec section 6)', () => {
  const games = async (browser: Browser, path: string) => browser.fetch(`/api/account/games/${path}`);

  it('is open to anyone, marks the row of whoever asks, and rates a finished game of two accounts', async () => {
    await clear();
    const [frodo, sam] = [await new Browser().named(FRODO, 'Frodo'), await new Browser().named(SAM, 'Sam')];
    const [host, friend] = [await frodo.play(), await sam.play()];
    host.say({ type: 'create', name: '' });
    const { code, gameId } = await host.lobby();
    expect(gameId).toBeNull();
    friend.say({ type: 'join', code, name: '' });
    await host.lobby((lobby) => lobby.seats[1]!.kind === 'person');
    host.say({ type: 'start' });
    const id = (await friend.lobby((lobby) => lobby.gameId !== null)).gameId!;
    expect((await games(frodo, `${id}/rating`)).status).toBe(404);
    for (const player of [host, friend]) player.say({ type: 'leave' });
    await expect.poll(async () => (await games(frodo, `${id}/rating`)).status).toBe(200);
    expect(await (await games(frodo, `${id}/rating`)).json()).toEqual({ notRated: 'called-off' });
    expect((await games(new Browser(), `${id}/rating`)).status).toBe(401);
    await database.query("update games set ended = 'finished' where id = $1", [id]);
    await database.query('update game_seats set place = seat + 1, left_stage = null, left_round = null where game_id = $1', [id]);
    await database.transaction(rateEveryGame);
    expect(await (await games(frodo, `${id}/rating`)).json()).toMatchObject({ provisional: true });
    for (const [browser, picture] of [[frodo, 'bilbo'], [sam, 'gimli']] as const) await browser.call('POST', '/picture', { picture });
    const rows = async (browser: Browser) => ((await (await browser.fetch('/api/leaderboard')).json()) as Leaderboard).rows.map(({ name, picture, you }) => [name, picture, you]);
    expect(await rows(sam)).toEqual([['Frodo', 'bilbo', false], ['Sam', 'gimli', true]]);
    expect(await rows(new Browser())).toEqual([['Frodo', 'bilbo', false], ['Sam', 'gimli', false]]);
    database.down = true;
    await new Promise((done) => setTimeout(done, 0));
    expect((await frodo.fetch('/api/leaderboard')).status).toBe(503);
    database.down = false;
    for (const player of [host, friend]) player.ws.close();
  });
});
