import type { AccountAnswer, LobbyView, ServerInfo } from '@lotr-tactics/server';

export type Keeping = 'offered' | 'asking' | 'kept' | 'refused';

export interface KeepOffer {
  readonly state: Keeping;
  readonly label: string;
}

const KEPT = 'Added to your account';
const REFUSED = "This game can't be added to your account.";
export const KEPT_ON_MENU = 'Your last game was added to your account.';

export const KEEP_LATER = "Your last game couldn't be added yet. Reload the page to try again.";

export type ClaimStep = 'add' | 'choose-name' | 'later' | 'drop';

export function claimStep(info: ServerInfo | null, account: AccountAnswer | null): ClaimStep {
  if (info?.signIn === false) return 'drop';
  if (info === null || account === null) return 'later';
  if (account.choosing !== null) return 'choose-name';
  return account.name === null ? 'drop' : 'add';
}

export interface Keeper {
  readonly signIn: boolean;
  readonly signedIn: boolean;
  readonly token: string | null;
  readonly states: ReadonlyMap<string, Keeping>;
}

export function keepOffer({ signIn, signedIn, token, states }: Keeper, lobby: LobbyView | null, you: number): KeepOffer | null {
  if (!signIn || token === null || lobby === null || lobby.practice) return null;
  const state = states.get(token) ?? 'offered';
  if (state === 'kept') return { state, label: KEPT };
  if (state === 'refused') return { state, label: REFUSED };
  if (lobby.seats[you]?.account !== false) return null;
  return { state, label: signedIn ? 'Add this game to your account' : 'Sign in to keep this game' };
}
