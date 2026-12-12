export const LOAD_SLOTS = 6;

export const URGENT = -1;

export const OPENING = 0;

interface Waiting {
  readonly key: string;
  priority: number;
  readonly start: () => Promise<unknown>;
}

export class LoadQueue {
  private readonly waiting: Waiting[] = [];
  private readonly started = new Map<string, boolean>();
  private running = 0;
  private foreground = 0;

  constructor(private readonly slots: number = LOAD_SLOTS) {}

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

export const loads = new LoadQueue();
