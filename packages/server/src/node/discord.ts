export interface Identity {
  readonly provider: string;
  readonly id: string;
  readonly name: string;
}

export interface SignInService {
  page(state: string, returnTo: string): string;
  whoIs(code: string, returnTo: string): Promise<Identity>;
}

export interface DiscordSettings {
  readonly clientId: string;
  readonly clientSecret: string;
}

const DISCORD = 'https://discord.com';
const ANSWER_MS = 10_000;

export function parseDiscordSettings(clientId = '', clientSecret = ''): DiscordSettings | null {
  if (clientId === '' && clientSecret === '') return null;
  if (clientId === '' || clientSecret === '') throw new Error('Set both DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET, or neither.');
  return { clientId, clientSecret };
}

export function discord({ clientId, clientSecret }: DiscordSettings, url = DISCORD): SignInService {
  const ask = async (path: string, init: RequestInit): Promise<Record<string, unknown>> => {
    const response = await fetch(`${url}/api/v10${path}`, { ...init, redirect: 'error', signal: AbortSignal.timeout(ANSWER_MS) });
    if (!response.ok) throw new Error(`Discord answered ${response.status} to ${path}.`);
    const answer: unknown = await response.json();
    if (typeof answer !== 'object' || answer === null) throw new Error(`Discord's answer to ${path} is not an object.`);
    return answer as Record<string, unknown>;
  };
  return {
    page: (state, returnTo) =>
      `${url}/oauth2/authorize?${new URLSearchParams({ client_id: clientId, response_type: 'code', scope: 'identify', prompt: 'none', redirect_uri: returnTo, state })}`,
    whoIs: async (code, returnTo) => {
      const { access_token: token } = await ask('/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'authorization_code', code, redirect_uri: returnTo }),
      });
      if (typeof token !== 'string') throw new Error('Discord sent no access token.');
      const user = await ask('/users/@me', { headers: { authorization: `Bearer ${token}` } });
      if (typeof user.id !== 'string' || !/^\d{1,20}$/.test(user.id)) throw new Error('Discord sent no user id.');
      const name = [user.global_name, user.username].find((each) => typeof each === 'string') as string | undefined;
      return { provider: 'discord', id: user.id, name: name ?? '' };
    },
  };
}
