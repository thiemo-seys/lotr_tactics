import { LOBBY, type AccountAnswer, type LobbyView } from '@lotr-tactics/server';
import { savedSeat } from '../connection.js';
import { KEEP_LATER, KEPT_ON_MENU, claimStep, keepOffer, type KeepOffer, type Keeping } from '../keep-game.js';
import { setText, show } from '../ui/dom.js';
import { setPicture } from '../ui/picture.js';
import { setTip } from '../ui/tooltip.js';
import { serverInfo } from './server-info.js';
import '../styles/account.css';
import '../styles/profile.css';

const SIGN_IN = '/auth/discord';
const CLAIM_KEY = 'lotr-tactics-claim';
const FAILED = "Couldn't sign in with Discord. Try again in a moment.";
const NO_ANSWER = "The server can't reach its accounts right now. Try again in a moment.";
const RUN_OUT = 'Your sign-in has run out. Sign in again.';
const DELETE = 'Delete your account? Your name, your picture and the link to Discord are deleted for good, and your games stay without your name.';

const GUEST_PARTS = ['profile-guest', 'sign-in', 'friends-guest'];
const ACCOUNT_PARTS = ['profile-account', 'history-open', 'profile-own'];

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class AccountPanel {
  picture: string | null = null;
  signIn = false;
  private name: string | null = null;
  private choosing = false;
  private claiming = storedClaim();
  private readonly keeping = new Map<string, Keeping>();
  private readonly dialog = element<HTMLDialogElement>('account');
  private readonly input = element<HTMLInputElement>('account-name-input');
  private readonly problem = element('account-problem');

  constructor(
    private readonly typed: HTMLInputElement,
    private readonly changed: () => void,
  ) {
    this.input.maxLength = LOBBY.nameLength;
    setTip(element('sign-in'), { title: 'With Discord' });
    element('sign-in').addEventListener('click', () => this.toDiscord(this.claiming));
    element('change-name').addEventListener('click', () => this.open(this.name ?? ''));
    element('account-close').addEventListener('click', () => this.dialog.close());
    element('sign-out').addEventListener('click', () => void this.signOut());
    element('account-delete').addEventListener('click', () => {
      if (confirm(DELETE)) void this.delete();
    });
    element('account-form').addEventListener('submit', (event) => {
      event.preventDefault();
      void this.save();
    });
    this.dialog.addEventListener('close', () => {
      if (this.choosing) void this.signOut();
      element('profile-open').focus();
    });
    if (takeFailure()) this.tell(FAILED);
    void this.load();
  }

  get playerName(): string {
    return this.name ?? this.typed.value;
  }

  get signedIn(): boolean {
    return this.name !== null;
  }

  get returning(): boolean {
    return this.claiming !== null;
  }

  offer(lobby: LobbyView | null, you: number): KeepOffer | null {
    return keepOffer({ signIn: this.signIn, signedIn: this.name !== null, token: savedSeat()?.token ?? null, states: this.keeping }, lobby, you);
  }

  keep(): void {
    const token = savedSeat()?.token;
    if (token === undefined) return;
    if (this.name === null) this.toDiscord(token);
    else void this.claim(token);
  }

  hush(): void {
    show(element('account-notice'), false);
  }

  private toDiscord(claim: string | null): void {
    storeClaim(claim);
    location.assign(SIGN_IN);
  }

  private async load(): Promise<void> {
    const info = await serverInfo();
    this.signIn = info?.signIn === true;
    const response = this.signIn ? await ask('GET', '') : null;
    const answer = response?.ok === true ? ((await response.json()) as AccountAnswer) : null;
    this.signedInAs(answer?.name ?? null, answer?.picture ?? null);
    const step = claimStep(info, answer);
    if (step === 'choose-name') {
      this.choosing = true;
      this.open(answer!.choosing!);
    } else if (step === 'add') await this.takeClaim();
    else if (step === 'drop') this.dropClaim();
    else if (this.claiming !== null) this.tell(KEEP_LATER);
  }

  async choosePicture(picture: string): Promise<string | null> {
    const response = await ask('POST', '/picture', { picture });
    if (response?.ok !== true) return response?.status === 401 ? RUN_OUT : NO_ANSWER;
    if (this.name !== null) this.signedInAs(this.name, picture);
    return null;
  }

  private signedInAs(name: string | null, picture: string | null): void {
    this.name = name;
    this.picture = picture;
    for (const id of GUEST_PARTS) show(element(id), name === null);
    for (const id of ACCOUNT_PARTS) show(element(id), name !== null);
    if (!this.signIn) show(element('sign-in'), false);
    setPicture(element('profile-picture'), picture);
    const profile = element('profile-open');
    profile.setAttribute('aria-label', name === null ? 'Your name and settings' : `Your profile, ${name}`);
    setTip(profile, name === null ? null : { title: name });
    setText(element('account-name'), name ?? '');
    setText(element('collected'), name === null ? 'Anonymous game data' : 'Game data');
    this.changed();
  }

  private open(name: string): void {
    const { choosing } = this;
    setText(element('account-title'), choosing ? 'Choose your name' : 'Your account');
    setText(element('account-save'), choosing ? 'Create account' : 'Rename');
    setText(element('account-close'), choosing ? 'Cancel' : 'Close');
    show(element('account-note'), choosing);
    show(element('account-delete'), !choosing);
    this.input.value = name;
    setText(this.problem, '');
    this.dialog.showModal();
    this.input.select();
  }

  private async save(): Promise<void> {
    const response = await ask('POST', '', { name: this.input.value });
    const answer = response?.status === 200 || response?.status === 409 ? ((await response.json()) as { name?: string; picture?: string; refused?: string }) : null;
    if (answer?.name === undefined) {
      setText(this.problem, answer?.refused ?? (response?.status === 401 ? RUN_OUT : NO_ANSWER));
      return;
    }
    this.choosing = false;
    this.signedInAs(answer.name, answer.picture ?? null);
    this.dialog.close();
    await this.takeClaim();
  }

  private async signOut(): Promise<void> {
    const response = await ask('POST', '/sign-out');
    if (!this.choosing && response?.ok !== true) return this.tell(NO_ANSWER);
    this.gone();
  }

  private async delete(): Promise<void> {
    const response = await ask('DELETE', '');
    if (response?.ok !== true && response?.status !== 401) {
      setText(this.problem, NO_ANSWER);
      return;
    }
    this.gone();
  }

  private gone(): void {
    this.hush();
    this.choosing = false;
    this.dropClaim();
    this.signedInAs(null, null);
    this.dialog.close();
  }

  private async takeClaim(): Promise<void> {
    const { claiming } = this;
    if (claiming === null) return;
    await this.claim(claiming);
    const how = this.keeping.get(claiming);
    if (how === 'offered') return this.tell(KEEP_LATER);
    this.tell(how === 'kept' ? KEPT_ON_MENU : "Your last game couldn't be added to your account.");
    this.dropClaim();
  }

  private async claim(token: string): Promise<void> {
    this.keeping.set(token, 'asking');
    const response = await ask('POST', '/claim', { token });
    this.keeping.set(token, response?.ok === true ? 'kept' : response?.status === 409 ? 'refused' : 'offered');
  }

  private dropClaim(): void {
    this.claiming = null;
    storeClaim(null);
  }

  private tell(text: string): void {
    setText(element('account-notice'), text);
    show(element('account-notice'), true);
  }
}

async function ask(method: string, path: string, body?: object): Promise<Response | null> {
  try {
    return await fetch(`/api/account${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch {
    return null;
  }
}

function takeFailure(): boolean {
  if (new URLSearchParams(location.hash.slice(1)).get('sign-in') !== 'failed') return false;
  history.replaceState(null, '', location.pathname);
  return true;
}

function storedClaim(): string | null {
  try {
    return sessionStorage.getItem(CLAIM_KEY);
  } catch {
    return null;
  }
}

function storeClaim(token: string | null): void {
  try {
    if (token === null) sessionStorage.removeItem(CLAIM_KEY);
    else sessionStorage.setItem(CLAIM_KEY, token);
  } catch {}
}
