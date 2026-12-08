// The order the pages load their files in (docs/game-spec.md section 12, Loading): a few at a time,
// most urgent first, so what a game shows first isn't held up behind what it may show later. No
// Three.js or DOM, so it can be tested.

/** How many files load at once: as many as a browser opens to one host over HTTP/1.1. */
export const LOAD_SLOTS = 6;

/** The priority of a file something on screen is waiting for now, such as a unit's model as it is drawn. */
export const URGENT = -1;

/** The priority of a file the opening of a game draws (load-order.ts), which the loading screen waits for. */
export const OPENING = 0;

interface Waiting {
  readonly key: string;
  priority: number;
  readonly start: () => Promise<unknown>;
}

/**
 * Loads in priority order, lowest first and in the order they were added within one priority, at
 * most `slots` at a time. A load behind the opening's, at a priority above `OPENING`, starts only
 * while none at `OPENING` or more urgent is running, so it doesn't share the connection with what is
 * being waited for. Each key loads once.
 */
export class LoadQueue {
  private readonly waiting: Waiting[] = [];
  /** Every key added, and whether it has started. */
  private readonly started = new Map<string, boolean>();
  private running = 0;
  /** How many of those running are at `OPENING` or more urgent. */
  private foreground = 0;

  constructor(private readonly slots: number = LOAD_SLOTS) {}

  /**
   * Adds a load with a key and a priority, or, for a key still waiting, moves it up to this priority
   * if that is more urgent. A key that has started is left as it is.
   */
  add(key: string, priority: number, start: () => Promise<unknown>): void {
    const begun = this.started.get(key);
    if (begun === true) return;
    if (begun === false) {
      const at = this.waiting.findIndex((entry) => entry.key === key);
      if (this.waiting[at]!.priority <= priority) return;
      const [entry] = this.waiting.splice(at, 1);
      entry!.priority = priority;
      this.insert(entry!);
    } else {
      this.started.set(key, false);
      this.insert({ key, priority, start });
    }
    this.pump();
  }

  /** How many loads are waiting for a slot. */
  get queued(): number {
    return this.waiting.length;
  }

  private insert(entry: Waiting): void {
    const at = this.waiting.findIndex((other) => other.priority > entry.priority);
    this.waiting.splice(at === -1 ? this.waiting.length : at, 0, entry);
  }

  private pump(): void {
    while (this.running < this.slots && this.waiting.length > 0) {
      const ahead = this.waiting[0]!.priority <= OPENING;
      if (!ahead && this.foreground > 0) return;
      const { key, start } = this.waiting.shift()!;
      this.started.set(key, true);
      this.running++;
      if (ahead) this.foreground++;
      new Promise((resolve) => resolve(start()))
        .catch(() => {})
        .finally(() => {
          this.running--;
          if (ahead) this.foreground--;
          this.pump();
        });
    }
  }
}

/** The queue both pages load their models and images through. */
export const loads = new LoadQueue();
