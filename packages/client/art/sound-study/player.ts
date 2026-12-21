import type { Tone } from '../../src/sound.js';

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;

export function audio(): AudioContext {
  if (ctx !== null) return ctx;
  ctx = new AudioContext();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;
  limiter.connect(ctx.destination);
  out = ctx.createGain();
  out.connect(limiter);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

export function playTone(c: AudioContext, t: Tone, now: number, f: number, into: AudioNode = out): void {
  const start = now + (t.at ?? 0);
  const stop = start + t.attack + t.decay;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(t.gain / 100, start + t.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, stop);
  gain.connect(into);
  const glide = (p: AudioParam) => {
    p.setValueAtTime(t.hz * f, start);
    if (t.to !== undefined) p.exponentialRampToValueAtTime(t.to * f, stop);
  };
  let source: AudioScheduledSourceNode;
  if (t.wave === 'noise') {
    const buffer = c.createBufferSource();
    buffer.buffer = noise;
    buffer.loop = true;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = t.q ?? 1;
    glide(band.frequency);
    buffer.connect(band).connect(gain);
    source = buffer;
  } else {
    let into: AudioNode = gain;
    if (t.lowpass !== undefined) {
      const low = c.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = t.lowpass;
      low.connect(gain);
      into = low;
    }
    const osc = c.createOscillator();
    osc.type = t.wave;
    glide(osc.frequency);
    osc.connect(into);
    source = osc;
  }
  source.start(start);
  source.stop(stop + 0.02);
  source.onended = () => gain.disconnect();
}

export function clock(): AudioContext | null {
  return ctx;
}

export function output(): GainNode {
  audio();
  return out;
}
