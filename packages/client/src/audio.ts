import musicFiles from 'virtual:music';
import { ABILITY_FADE, type AbilityHearing } from './ability-watch.js';
import type { AttackPart } from './attack-watch.js';
import { assetUrl } from './assets.js';
import { OUTCOME_FADE, OUTCOME_LEVEL, OUTCOME_MUSIC, outcomeOrSting, trackEntry } from './outcome-music.js';
import {
  CROSSFADE,
  CUE_GAP,
  CUES,
  MIX,
  CALL_TO_ARMS,
  CALL_ENTRY,
  CALL_FADE,
  TRACKS,
  cueLength,
  fadeGain,
  callToArmsFor,
  listen,
  musicFile,
  musicFor,
  resumes,
  volumeGain,
  type Cue,
  type MusicFile,
  type SoundSettings,
  type Tone,
  type Track,
} from './sound.js';
import type { Show } from './flow.js';

type Loaded = { state: 'loading' } | { state: 'ready'; buffer: AudioBuffer } | { state: 'missing' };

interface Playing {
  readonly file: MusicFile;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly from: number;
  readonly offset: number;
}

interface CallToArms {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly at: number;
}

interface Outcome {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly end: number;
}

const FADE_STEPS = 16;

const ABILITY_SPREAD = 0.04;

const ATTACK_SPREAD = 0.04;

interface Voice {
  readonly gain: GainNode;
  readonly pitch: number;
  end: number;
}

export class SoundSystem {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private effects!: GainNode;
  private abilities!: GainNode;
  private attacks!: GainNode;
  private music!: GainNode;
  private duck!: GainNode;
  private noise!: AudioBuffer;
  private readonly files = new Map<MusicFile, Loaded>();
  private playing: Playing | null = null;
  private callToArms: CallToArms | null = null;
  private outcome: Outcome | null = null;
  private readonly positions = new Map<MusicFile, number>();
  private wanted: Track | null = null;
  private readonly lastPlayed = new Map<Cue, number>();
  private readonly voices = new Map<string, Voice>();

  constructor(private settings: SoundSettings) {
    listen((name) => this.play(name));
    const start = () => this.start();
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) window.addEventListener(type, start, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (this.context === null) return;
      if (document.hidden) void this.context.suspend();
      else void this.context.resume();
    });
  }

  set(settings: SoundSettings): void {
    const battle = this.settings.battle;
    this.settings = settings;
    if (this.context === null) return;
    if (settings.battle !== battle) {
      this.load(this.context, musicFile('battle', settings));
      this.follow();
    }
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(settings.muted ? 0 : 1, now, 0.03);
    this.effects.gain.setTargetAtTime(MIX.effects * volumeGain(settings.effects), now, 0.03);
    this.abilities.gain.setTargetAtTime(MIX.abilities * volumeGain(settings.effects), now, 0.03);
    this.attacks.gain.setTargetAtTime(MIX.attacks * volumeGain(settings.effects), now, 0.03);
    this.music.gain.setTargetAtTime(MIX.music * volumeGain(settings.music), now, 0.03);
  }

  want(step: Show['kind']): void {
    const track = musicFor(step);
    if (this.wanted === track) return;
    const last = this.wanted;
    this.wanted = track;
    if (callToArmsFor(last, step)) this.callToFight();
    else if (this.context !== null) this.stopCallToArms(this.context.currentTime);
    this.follow();
  }

  play(name: Cue): void {
    const context = this.context;
    if (context === null || context.state !== 'running') return;
    const kind = outcomeOrSting(name, this.settings, (file) => this.files.get(file)?.state ?? null);
    if (kind === 'none') return;
    if (kind !== 'sting') {
      this.playOutcome(context, kind);
      return;
    }
    const now = context.currentTime;
    const last = this.lastPlayed.get(name);
    if (last !== undefined && now - last < CUE_GAP) return;
    this.lastPlayed.set(name, now);
    const sound = CUES[name];
    for (const tone of sound.tones) playTone(context, this.effects, this.noise, tone, now);
    if (sound.duck !== undefined) {
      const gain = this.duck.gain;
      const low = 1 - sound.duck / 100;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(low, now, 0.05);
      gain.setTargetAtTime(1, now + cueLength(sound), 0.4);
    }
  }

  hearAbilities(hearing: AbilityHearing): void {
    const context = this.context;
    if (context === null) return;
    const now = context.currentTime;
    for (const key of hearing.stop) {
      const voice = this.voices.get(key);
      if (voice === undefined) continue;
      this.voices.delete(key);
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + ABILITY_FADE);
      setTimeout(() => voice.gain.disconnect(), (ABILITY_FADE + 0.1) * 1000);
    }
    const silent = context.state !== 'running' || this.settings.muted || this.settings.effects === 0;
    for (const part of hearing.play) {
      if (silent) continue;
      let voice = this.voices.get(part.cast);
      if (voice === undefined) {
        const gain = context.createGain();
        gain.gain.value = part.gain / 100;
        gain.connect(this.abilities);
        voice = { gain, pitch: 1 + (Math.random() * 2 - 1) * ABILITY_SPREAD, end: now };
        this.voices.set(part.cast, voice);
      }
      for (const tone of part.tones) playTone(context, voice.gain, this.noise, tone, now, voice.pitch);
      voice.end = Math.max(voice.end, now + cueLength({ tones: part.tones }));
    }
    for (const [key, voice] of this.voices) {
      if (voice.end > now - 1) continue;
      this.voices.delete(key);
      voice.gain.disconnect();
    }
  }

  hearAttacks(parts: readonly AttackPart[]): void {
    const context = this.context;
    if (context === null || context.state !== 'running' || this.settings.muted || this.settings.effects === 0) return;
    const now = context.currentTime;
    for (const part of parts) {
      const gain = context.createGain();
      gain.gain.value = part.gain / 100;
      const pan = context.createStereoPanner();
      pan.pan.value = part.pan / 100;
      gain.connect(pan).connect(this.attacks);
      const pitch = (part.pitch / 100) * (1 + (Math.random() * 2 - 1) * ATTACK_SPREAD);
      for (const tone of part.tones) playTone(context, gain, this.noise, tone, now + part.delay, pitch);
      setTimeout(() => pan.disconnect(), (part.delay + cueLength({ tones: part.tones }) + 0.3) * 1000);
    }
  }

  private start(): void {
    if (this.context !== null) {
      if (this.context.state === 'suspended' && !document.hidden) void this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.connect(limiter(context));
    this.effects = context.createGain();
    this.effects.connect(this.master);
    this.abilities = context.createGain();
    this.abilities.connect(this.master);
    this.attacks = context.createGain();
    this.attacks.connect(this.master);
    this.music = context.createGain();
    this.duck = context.createGain();
    this.music.connect(this.duck).connect(this.master);
    this.noise = noiseBuffer(context);
    this.set(this.settings);
    for (const track of TRACKS) this.load(context, musicFile(track, this.settings));
    this.load(context, CALL_TO_ARMS);
    for (const file of Object.values(OUTCOME_MUSIC)) this.load(context, file);
    this.follow();
  }

  private callToFight(): void {
    const context = this.context;
    if (context === null || context.state !== 'running') return;
    const loaded = this.files.get(CALL_TO_ARMS);
    if (this.settings.muted || this.settings.music === 0 || loaded?.state !== 'ready') {
      this.play('fightStart');
      return;
    }
    const now = context.currentTime;
    this.stopCallToArms(now);
    this.stopOutcome(now);
    this.fadeOut(now, CALL_FADE);
    const source = context.createBufferSource();
    source.buffer = loaded.buffer;
    const gain = context.createGain();
    source.connect(gain).connect(this.music);
    source.start(now);
    const call: CallToArms = { source, gain, at: now };
    source.onended = () => {
      gain.disconnect();
      if (this.callToArms === call) this.callToArms = null;
    };
    this.callToArms = call;
  }

  private playOutcome(context: AudioContext, file: MusicFile): void {
    const loaded = this.files.get(file);
    if (loaded?.state !== 'ready') return;
    const now = context.currentTime;
    this.stopOutcome(now);
    this.stopCallToArms(now, OUTCOME_FADE);
    const source = context.createBufferSource();
    source.buffer = loaded.buffer;
    const gain = context.createGain();
    gain.gain.value = OUTCOME_LEVEL / 100;
    source.connect(gain).connect(this.music);
    source.start(now);
    const end = now + loaded.buffer.duration;
    const track = this.playing;
    if (track !== null) {
      fade(track.gain.gain, track.gain.gain.value, 0, now, OUTCOME_FADE);
      fade(track.gain.gain, 0, 1, end, CROSSFADE);
    }
    const outcome: Outcome = { source, gain, end };
    source.onended = () => {
      gain.disconnect();
      if (this.outcome === outcome) this.outcome = null;
    };
    this.outcome = outcome;
  }

  private stopOutcome(now: number): void {
    const outcome = this.outcome;
    if (outcome === null) return;
    this.outcome = null;
    fade(outcome.gain.gain, outcome.gain.gain.value, 0, now, OUTCOME_FADE);
    outcome.source.stop(now + OUTCOME_FADE + 0.05);
  }

  private stopCallToArms(now: number, length = CROSSFADE): void {
    const call = this.callToArms;
    if (call === null) return;
    this.callToArms = null;
    fade(call.gain.gain, call.gain.gain.value, 0, now, length);
    call.source.stop(now + length + 0.05);
  }

  private follow(): void {
    const context = this.context;
    if (context === null || this.wanted === null) return;
    const file = musicFile(this.wanted, this.settings);
    const loaded = this.files.get(file);
    if (loaded === undefined) {
      this.load(context, file);
      return;
    }
    if (loaded.state !== 'ready') {
      if (loaded.state === 'missing') this.fadeOut(context.currentTime, CROSSFADE);
      return;
    }
    if (this.playing?.file === file) return;
    const now = context.currentTime;
    this.fadeOut(now, CROSSFADE);
    const source = context.createBufferSource();
    source.buffer = loaded.buffer;
    source.loop = true;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    const { from, length } = trackEntry(now, this.callToArms === null ? null : this.callToArms.at + CALL_ENTRY, this.outcome?.end ?? null);
    fade(gain.gain, 0, 1, from, length);
    const offset = resumes(file) ? (this.positions.get(file) ?? 0) % loaded.buffer.duration : 0;
    source.connect(gain).connect(this.music);
    source.start(from, offset);
    this.playing = { file, source, gain, from, offset };
  }

  private fadeOut(now: number, length: number): void {
    const old = this.playing;
    if (old === null) return;
    this.playing = null;
    if (resumes(old.file) && old.source.buffer !== null) {
      this.positions.set(old.file, (old.offset + Math.max(0, now - old.from)) % old.source.buffer.duration);
    }
    fade(old.gain.gain, old.gain.gain.value, 0, now, length);
    old.source.stop(now + length + 0.05);
    old.source.onended = () => old.gain.disconnect();
  }

  private load(context: AudioContext, file: MusicFile): void {
    if (this.files.has(file)) return;
    if (!musicFiles.includes(file)) {
      this.files.set(file, { state: 'missing' });
      this.follow();
      return;
    }
    this.files.set(file, { state: 'loading' });
    fetch(assetUrl('music', file))
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .then(
        (buffer) => this.files.set(file, { state: 'ready', buffer }),
        () => this.files.set(file, { state: 'missing' }),
      )
      .finally(() => this.follow());
  }
}

function fade(param: AudioParam, from: number, to: number, start: number, length: number): void {
  param.cancelScheduledValues(start);
  param.setValueAtTime(from, start);
  for (let i = 1; i <= FADE_STEPS; i++) param.linearRampToValueAtTime(fadeGain(from, to, i / FADE_STEPS), start + (length * i) / FADE_STEPS);
}

function limiter(context: BaseAudioContext): DynamicsCompressorNode {
  const node = context.createDynamicsCompressor();
  node.threshold.value = -10;
  node.knee.value = 6;
  node.ratio.value = 8;
  node.attack.value = 0.003;
  node.release.value = 0.15;
  node.connect(context.destination);
  return node;
}

function playTone(context: BaseAudioContext, out: AudioNode, noise: AudioBuffer, tone: Tone, now: number, pitch = 1): void {
  const start = now + (tone.at ?? 0);
  const end = start + tone.attack + tone.decay;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(tone.gain / 100, start + tone.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  gain.connect(out);
  let source: AudioScheduledSourceNode;
  let into: AudioNode = gain;
  if (tone.wave === 'noise') {
    const buffer = context.createBufferSource();
    buffer.buffer = noise;
    buffer.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = tone.q ?? 1;
    glide(band.frequency, tone, start, end, pitch);
    band.connect(into);
    buffer.connect(band);
    source = buffer;
  } else {
    if (tone.lowpass !== undefined) {
      const low = context.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = tone.lowpass;
      low.connect(into);
      into = low;
    }
    const oscillator = context.createOscillator();
    oscillator.type = tone.wave;
    glide(oscillator.frequency, tone, start, end, pitch);
    oscillator.connect(into);
    source = oscillator;
  }
  source.start(start);
  source.stop(end + 0.02);
  source.onended = () => gain.disconnect();
}

export function renderCue(name: Cue, sampleRate = 44100): Promise<AudioBuffer> {
  return renderTones(CUES[name].tones, sampleRate);
}

export function renderTones(tones: readonly Tone[], sampleRate = 44100): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(1, Math.ceil((cueLength({ tones }) + 0.1) * sampleRate), sampleRate);
  const out = context.createGain();
  out.connect(limiter(context));
  const noise = noiseBuffer(context);
  for (const tone of tones) playTone(context, out, noise, tone, 0);
  return context.startRendering();
}

function glide(param: AudioParam, tone: Tone, start: number, end: number, pitch: number): void {
  param.setValueAtTime(tone.hz * pitch, start);
  if (tone.to !== undefined) param.exponentialRampToValueAtTime(tone.to * pitch, end);
}

function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
