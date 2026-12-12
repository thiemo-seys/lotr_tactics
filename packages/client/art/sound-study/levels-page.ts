import type { UnitId } from '@lotr-tactics/sim';
import { ABILITY_SOUNDS, type AbilitySound } from '../../src/ability-sounds.js';
import { renderTones } from '../../src/audio.js';
import type { Tone } from '../../src/sound.js';

const WINDOW = 0.1;

async function loudest(tones: readonly Tone[]): Promise<number> {
  if (tones.length === 0) return -Infinity;
  const buffer = await renderTones(tones, 48000);
  const data = buffer.getChannelData(0);
  const width = Math.round(WINDOW * buffer.sampleRate);
  let sum = 0;
  let best = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i]! * data[i]!;
    if (i >= width) sum -= data[i - width]! * data[i - width]!;
    best = Math.max(best, sum / width);
  }
  return 10 * Math.log10(best);
}

declare global {
  interface Window {
    loudness: () => Promise<Record<string, number>>;
  }
}

window.loudness = async () => {
  const levels: Record<string, number> = {};
  for (const [id, sound] of Object.entries(ABILITY_SOUNDS) as [UnitId, AbilitySound][]) {
    const parts = [sound.cast, sound.release?.(0, 0.3) ?? [], sound.impact(0)];
    levels[id] = Math.max(...(await Promise.all(parts.map(loudest))));
  }
  return levels;
};
