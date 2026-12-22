import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export const DISCORD_SETTINGS = { clientId: 'the-game', clientSecret: 'keep it secret' };

export interface DiscordUser {
  readonly id: string;
  readonly username: string;
  readonly global_name: string | null;
}

export interface FakeDiscord {
  readonly url: string;
  user: DiscordUser;
  down: boolean;
  close(): Promise<void>;
}

export async function fakeDiscord(user: DiscordUser): Promise<FakeDiscord> {
  const codes = new Map<string, { readonly returnTo: string; readonly user: DiscordUser }>();
  const tokens = new Map<string, DiscordUser>();
  const http = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://discord');
    const answer = (status: number, body: object = {}) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (fake.down) return answer(500);
    if (pathname === '/oauth2/authorize') {
      if (searchParams.get('client_id') !== DISCORD_SETTINGS.clientId || searchParams.get('scope') !== 'identify') return answer(400);
      const returnTo = searchParams.get('redirect_uri')!;
      const code = `code-${codes.size + 1}`;
      codes.set(code, { returnTo, user: fake.user });
      response.writeHead(302, { location: `${returnTo}?${new URLSearchParams({ code, state: searchParams.get('state')! })}` }).end();
      return;
    }
    if (pathname === '/api/v10/users/@me') {
      const found = tokens.get((request.headers.authorization ?? '').replace('Bearer ', ''));
      return found === undefined ? answer(401) : answer(200, { ...found, email: 'never@asked.for' });
    }
    if (pathname !== '/api/v10/oauth2/token' || request.method !== 'POST') return answer(404);
    let text = '';
    request.on('data', (chunk: Buffer) => (text += String(chunk)));
    request.on('end', () => {
      const form = new URLSearchParams(text);
      const given = codes.get(form.get('code') ?? '');
      const right = given !== undefined && form.get('redirect_uri') === given.returnTo && form.get('client_secret') === DISCORD_SETTINGS.clientSecret && form.get('client_id') === DISCORD_SETTINGS.clientId;
      if (!right) return answer(400);
      codes.delete(form.get('code')!);
      const token = `token-${tokens.size + 1}`;
      tokens.set(token, given.user);
      answer(200, { access_token: token });
    });
  });
  await new Promise<void>((done) => http.listen(0, '127.0.0.1', done));
  const fake: FakeDiscord = {
    url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`,
    user,
    down: false,
    close: () => new Promise((done) => http.close(() => done())),
  };
  return fake;
}
