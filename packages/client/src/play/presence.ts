import type { Connection } from '../connection.js';
import type { PlayFlow } from '../flow.js';
import { touchDevice } from '../ui/device.js';
import { show } from '../ui/dom.js';
import { BackGuard } from './back-guard.js';
import '../styles/reconnecting.css';

const NOTICE_MS = 1000;

export class Presence {
  private lostAt: number | null = null;
  private screenLock: WakeLockSentinel | null = null;
  private askedForLock = false;
  private readonly backGuard = new BackGuard();

  constructor(
    private readonly flow: PlayFlow,
    private readonly notice: HTMLElement,
    private readonly connection: () => Connection | null,
  ) {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.back();
      else if (touchDevice && flow.waitsForYou) connection()?.sleep?.();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) this.back();
    });
    window.addEventListener('online', () => this.back());
  }

  readonly lost = (): void => {
    if (this.flow.waitsForYou) this.flow.clock.hold(performance.now());
  };

  render(now: number): void {
    const { flow } = this;
    const reconnecting = flow.inGame && !flow.finished && this.connection()?.net?.state === 'reconnecting';
    this.lostAt = reconnecting ? (this.lostAt ?? now) : null;
    show(this.notice, this.lostAt !== null && now - this.lostAt >= NOTICE_MS);
    this.backGuard.see(flow.inGame);
    if (touchDevice) this.keepScreenOn(flow.inGame && !flow.finished);
  }

  private back(): void {
    this.askedForLock = false;
    this.connection()?.wake?.();
  }

  private keepScreenOn(on: boolean): void {
    if (!on) {
      this.askedForLock = false;
      void this.screenLock?.release();
      this.screenLock = null;
    } else if (this.screenLock === null && !this.askedForLock && 'wakeLock' in navigator) {
      this.askedForLock = true;
      navigator.wakeLock.request('screen').then(
        (lock) => {
          this.screenLock = lock;
          lock.addEventListener('release', () => {
            if (this.screenLock === lock) this.screenLock = null;
          });
        },
        () => {},
      );
    }
  }
}
