import { renderTones } from '../../src/audio.js';
import { CUES, type Cue } from '../../src/sound.js';
import { SYNTH } from './synth.js';

const CURRENT: readonly Cue[] = ['victory', 'defeat', 'draw', 'champion', 'knockedOut'];

declare global {
  interface Window {
    renderAll: () => Promise<Record<string, { rate: number; samples: number[] }>>;
  }
}

window.renderAll = async () => {
  const sounds = {
    ...Object.fromEntries(CURRENT.map((cue) => [`current-${cue}`, CUES[cue].tones])),
    'synth-victory': SYNTH.victory.tones,
    'synth-defeat': SYNTH.defeat.tones,
  };
  const out: Record<string, { rate: number; samples: number[] }> = {};
  for (const [name, tones] of Object.entries(sounds)) {
    const buffer = await renderTones(tones, 44100);
    out[name] = { rate: buffer.sampleRate, samples: Array.from(buffer.getChannelData(0)) };
  }
  return out;
};
