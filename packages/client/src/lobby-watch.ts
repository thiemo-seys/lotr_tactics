import { LOBBY, PROTOCOL_VERSION, type ClientMessage, type OpenLobby, type ServerMessage } from '@lotr-tactics/server';

export const WATCH_RETRY_SECONDS = [5, 15, 30, 60];

export function lobbyCount(lobbies: readonly OpenLobby[] | null): string {
  if (lobbies === null) return '';
  const { length } = lobbies;
  return length === 0 ? 'No open lobbies' : length === 1 ? '1 open lobby' : `${length}${length === LOBBY.listed ? '+' : ''} open lobbies`;
}

export class LobbyWatch {
  lobbies: readonly OpenLobby[] | null = null;
  private watching = false;
  private socket: WebSocket | null = null;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly url: string) {}

  start(): void {
    if (this.watching) return;
    this.watching = true;
    this.failures = 0;
    this.open();
  }

  stop(): void {
    if (!this.watching) return;
    this.watching = false;
    clearTimeout(this.retry);
    this.drop();
  }

  private open(): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    const send = (message: ClientMessage) => socket.send(JSON.stringify(message));
    socket.addEventListener('open', () => {
      if (socket === this.socket) send({ type: 'hello', protocol: PROTOCOL_VERSION });
    });
    socket.addEventListener('message', (event) => {
      if (socket !== this.socket) return;
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.type === 'welcome') {
        if (message.protocol === PROTOCOL_VERSION) send({ type: 'watchLobbies' });
        else this.drop();
      } else if (message.type === 'openLobbies') {
        this.lobbies = message.lobbies;
        this.failures = 0;
      }
    });
    socket.addEventListener('close', () => {
      if (socket !== this.socket) return;
      this.drop();
      const seconds = WATCH_RETRY_SECONDS[Math.min(this.failures++, WATCH_RETRY_SECONDS.length - 1)]!;
      this.retry = setTimeout(() => this.open(), seconds * 1000);
    });
  }

  private drop(): void {
    const socket = this.socket;
    this.socket = null;
    this.lobbies = null;
    socket?.close();
  }
}
