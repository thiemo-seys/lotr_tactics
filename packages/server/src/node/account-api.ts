import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Account, AccountAnswer } from '../account.js';
import { SERVER } from '../config.js';
import type { Lobbies } from '../lobbies.js';
import { errorInfo, type Logger } from '../log.js';
import { originAllowed, pageOrigin } from '../security.js';
import { SESSION_DAYS, type Accounts, type Named } from './accounts.js';
import { readBody, refuse, sendJson, sendStatus } from './answers.js';
import type { SignInService } from './discord.js';
import { RequestWindow } from './request-window.js';
import { newToken } from './tokens.js';

export interface AccountApiOptions {
  readonly accounts: Accounts;
  readonly discord: SignInService;
  readonly lobbies: Pick<Lobbies, 'claim'>;
  readonly allowedOrigins: readonly string[];
  readonly log: Logger;
}

export const SIGN_IN_PATH = '/auth/discord';
export const RETURN_PATH = `${SIGN_IN_PATH}/callback`;
const GAMES_PATH = '/api/account/games';
const RATING_PATH = /^\/api\/account\/games\/([^/]+)\/rating$/;
export const LEADERBOARD_PATH = '/api/leaderboard';
const SESSION = 'tactics-session';
const STATE = 'tactics-sign-in';
const CHOOSING = 'tactics-new-account';
const STATE_SECONDS = 600;
const CHOOSING_SECONDS = 900;
const SESSION_SECONDS = SESSION_DAYS * 86_400;

export class AccountApi {
  private readonly window = new RequestWindow(SERVER.accountRequests, SERVER.accountSeconds);

  constructor(private readonly options: AccountApiOptions) {}

  async of(request: IncomingMessage): Promise<Account | null> {
    const token = cookie(request, SESSION);
    const { accounts, log } = this.options;
    if (token === null || !accounts.ready) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), SERVER.accountWaitSeconds * 1000)));
    try {
      return await Promise.race([accounts.bySession(token), late]);
    } catch (error) {
      log({ level: 'warn', event: 'account-not-checked', error: errorInfo(error) });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async answer(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    if (path === SIGN_IN_PATH || path === RETURN_PATH) {
      if (request.method !== 'GET') return refuse(request, response, 405);
      if (path === SIGN_IN_PATH) this.toDiscord(request, response);
      else await this.fromDiscord(request, response);
      return;
    }
    if (request.method === 'GET') {
      if (path === '/api/account') await this.show(request, response);
      else if (path === LEADERBOARD_PATH) await this.leaderboard(request, response);
      else if (path === GAMES_PATH || path.startsWith(`${GAMES_PATH}/`)) await this.pastGames(request, response, path);
      else sendStatus(response, 404);
      return;
    }
    if (!originAllowed(request.headers.origin, request.headers.host, this.options.allowedOrigins)) return refuse(request, response, 403);
    if (!this.window.take()) return refuse(request, response, 429);
    if (!this.options.accounts.ready) return refuse(request, response, 503);
    switch (`${request.method} ${path}`) {
      case 'POST /api/account':
        return this.name(request, response);
      case 'DELETE /api/account':
        return this.delete(request, response);
      case 'POST /api/account/picture':
        return this.picture(request, response);
      case 'POST /api/account/sign-out':
        return this.signOut(request, response);
      case 'POST /api/account/claim':
        return this.claim(request, response);
      default:
        refuse(request, response, 404);
    }
  }

  private toDiscord(request: IncomingMessage, response: ServerResponse): void {
    const origin = pageOrigin(request.headers);
    if (origin === null) return sendStatus(response, 400);
    if (!this.options.accounts.ready) return toPage(response, 'sign-in=failed');
    const state = newToken();
    setCookie(request, response, STATE, state, STATE_SECONDS);
    redirect(response, this.options.discord.page(state, origin + RETURN_PATH));
  }

  private async fromDiscord(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { accounts, discord, log } = this.options;
    const asked = new URL(request.url ?? '/', 'http://host').searchParams;
    const origin = pageOrigin(request.headers);
    const state = cookie(request, STATE);
    setCookie(request, response, STATE, '', 0);
    if (asked.get('error') === 'access_denied') return toPage(response);
    const code = asked.get('code');
    if (origin === null || state === null || code === null || !same(state, asked.get('state') ?? '') || !this.window.take()) return toPage(response, 'sign-in=failed');
    try {
      const identity = await discord.whoIs(code, origin + RETURN_PATH);
      const session = await accounts.signIn(identity);
      if (session !== null) this.signedIn(request, response, session);
      else setCookie(request, response, CHOOSING, accounts.chooseName(identity), CHOOSING_SECONDS);
      log({ level: 'info', event: 'signed-in', known: session !== null });
      toPage(response);
    } catch (error) {
      log({ level: 'warn', event: 'sign-in-failed', error: errorInfo(error) });
      toPage(response, 'sign-in=failed');
    }
  }

  private async show(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { accounts } = this.options;
    if (!accounts.ready) return sendStatus(response, 503);
    const session = cookie(request, SESSION);
    const account = session === null ? null : await accounts.bySession(session);
    if (session !== null && account !== null) {
      await accounts.extend(session);
      setCookie(request, response, SESSION, session, SESSION_SECONDS);
    }
    const choosing = account === null ? cookie(request, CHOOSING) : null;
    sendJson(response, { name: account?.name ?? null, picture: account?.picture ?? null, choosing: choosing === null ? null : accounts.suggestedName(choosing) } satisfies AccountAnswer);
  }

  private async pastGames(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    const { accounts } = this.options;
    if (!accounts.ready) return sendStatus(response, 503);
    const account = await this.signedInAs(request);
    if (account === null) return sendStatus(response, 401);
    if (path === GAMES_PATH) return sendJson(response, await accounts.pastGames(account, new URL(request.url ?? '/', 'http://host').searchParams.get('after')));
    const rated = RATING_PATH.exec(path)?.[1];
    const answer = rated === undefined ? await accounts.pastGame(account, path.slice(GAMES_PATH.length + 1)) : await accounts.gameRating(account, rated);
    if (answer === null) sendStatus(response, 404);
    else sendJson(response, answer);
  }

  private async leaderboard(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { accounts } = this.options;
    if (!accounts.ready) return sendStatus(response, 503);
    sendJson(response, await accounts.leaderboard(await this.signedInAs(request)));
  }

  private async name(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { accounts } = this.options;
    const name = await textIn(request, 'name');
    if (name === null) return refuse(request, response, 400);
    const account = await this.signedInAs(request);
    if (account !== null) return named(response, await accounts.rename(account, name));
    const choosing = cookie(request, CHOOSING);
    const made = choosing === null ? null : await accounts.create(choosing, name);
    if (made === null) return sendStatus(response, 401);
    if (made.session !== undefined) this.signedIn(request, response, made.session);
    named(response, made);
  }

  private async picture(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const picture = await textIn(request, 'picture');
    if (picture === null) return refuse(request, response, 400);
    const account = await this.signedInAs(request);
    if (account === null) return sendStatus(response, 401);
    sendStatus(response, (await this.options.accounts.setPicture(account, picture)) ? 204 : 400);
  }

  private async delete(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const account = await this.signedInAs(request);
    if (account === null) return sendStatus(response, 401);
    await this.options.accounts.delete(account);
    this.options.log({ level: 'info', event: 'account-deleted' });
    setCookie(request, response, SESSION, '', 0);
    sendStatus(response, 204);
  }

  private async signOut(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const session = cookie(request, SESSION);
    const choosing = cookie(request, CHOOSING);
    if (choosing !== null) this.options.accounts.stopChoosing(choosing);
    if (session !== null) await this.options.accounts.signOut(session);
    setCookie(request, response, SESSION, '', 0);
    setCookie(request, response, CHOOSING, '', 0);
    sendStatus(response, 204);
  }

  private async claim(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const token = await textIn(request, 'token');
    if (token === null) return refuse(request, response, 400);
    const account = await this.signedInAs(request);
    if (account === null) return sendStatus(response, 401);
    const claimed = this.options.lobbies.claim(token, account) ?? (await this.options.accounts.claim(account, token));
    sendStatus(response, claimed ? 204 : 409);
  }

  private async signedInAs(request: IncomingMessage): Promise<Account | null> {
    const session = cookie(request, SESSION);
    return session === null ? null : this.options.accounts.bySession(session);
  }

  private signedIn(request: IncomingMessage, response: ServerResponse, session: string): void {
    setCookie(request, response, SESSION, session, SESSION_SECONDS);
    setCookie(request, response, CHOOSING, '', 0);
  }
}

function named(response: ServerResponse, result: Named): void {
  if ('refused' in result) sendJson(response, { refused: result.refused }, 409);
  else sendJson(response, { name: result.account.name, picture: result.account.picture });
}

async function textIn(request: IncomingMessage, field: string): Promise<string | null> {
  const text = await readBody(request, SERVER.maxAccountBytes);
  try {
    const value = (JSON.parse(text ?? '') as Record<string, unknown> | null)?.[field];
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

function same(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

function cookie(request: IncomingMessage, name: string): string | null {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at >= 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null;
  }
  return null;
}

function setCookie(request: IncomingMessage, response: ServerResponse, name: string, value: string, seconds: number): void {
  const secure = pageOrigin(request.headers)?.startsWith('https:') === true ? '; Secure' : '';
  response.appendHeader('set-cookie', `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secure}`);
}

function redirect(response: ServerResponse, to: string): void {
  response.writeHead(302, { location: to, 'cache-control': 'no-store' }).end();
}

function toPage(response: ServerResponse, hash = ''): void {
  redirect(response, `/play.html${hash === '' ? '' : `#${hash}`}`);
}
