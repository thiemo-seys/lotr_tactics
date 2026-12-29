import { restoredMemory, type LessonMemory } from '../lessons.js';
import { restoredNudges, type NudgeMemory } from '../nudges.js';
import { keepWithSeat, keptWithSeat } from '../ui/seat-storage.js';

const KEY = 'lotr-tactics-lessons';

export function saveMemory(seat: string, memory: LessonMemory, nudges: NudgeMemory): void {
  keepWithSeat(KEY, JSON.stringify({ seat, memory, nudges }));
}

export function loadMemory(seat: string): { memory: LessonMemory; nudges: NudgeMemory | null } | null {
  for (const text of keptWithSeat(KEY)) {
    const saved = parsed(text);
    const memory = saved?.seat === seat ? restoredMemory(saved.memory) : null;
    if (memory !== null) return { memory, nudges: restoredNudges(saved!.nudges) };
  }
  return null;
}

function parsed(text: string): { seat?: unknown; memory?: unknown; nudges?: unknown } | null {
  try {
    return JSON.parse(text) as { seat?: unknown; memory?: unknown; nudges?: unknown } | null;
  } catch {
    return null;
  }
}
