// Plays the play page's sound with Web Audio (docs/game-spec.md section 12, Sound): the interface's
// sounds, made from the tones in sound.ts, the units' ability sounds in fights (ability-sounds.ts), and
// the music: the tracks, crossfading between them, the call to arms as a fight starts, leading
// into the battle music, and the music for a won or lost fight in place of its sting. What plays when is worked out in sound.ts and ability-watch.ts; this only
// makes it heard.

import musicFiles from 'virtual:music';
import { ABILITY_FADE, type AbilityHearing } from './ability-watch.js';
import { assetUrl } from './assets.js';
import { OUTCOME_FADE, OUTCOME_LEVEL, OUTCOME_MUSIC, outcomeMusic } from './outcome-music.js';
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

/** A track's state: not asked for yet, loading, ready, or with no file to play. */
type Loaded = { state: 'loading' } | { state: 'ready'; buffer: AudioBuffer } | { state: 'missing' };

interface Playing {
  readonly file: MusicFile;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  /** The context's time at which it plays from `offset` seconds into its file. */
  readonly from: number;
  readonly offset: number;
}

/** The call to arms as a fight starts, and when it started in the context's time. */
interface CallToArms {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly at: number;
}

/** A Victory's or Defeat's music, playing once, and when it ends in the context's time. */
interface Outcome {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly end: number;
}

/** How many straight steps an equal-power fade is drawn with. */
const FADE_STEPS = 16;

/** A short ramp where a track comes in at full volume, so it doesn't click. */
const DECLICK = 0.02;

/** How far each cast's ability sound is pitched up or down at random, so a unit casting often doesn't sound like a loop. */
const ABILITY_SPREAD = 0.04;

/** One cast's ability sound: its own gain, so it can be cut off, its pitch, and when its last tone ends. */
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
  private music!: GainNode;
  /** Lowers the music under the big stings. */
  private duck!: GainNode;
  private noise!: AudioBuffer;
  private readonly files = new Map<MusicFile, Loaded>();
  private playing: Playing | null = null;
  private callToArms: CallToArms | null = null;
  private outcome: Outcome | null = null;
  /** Where each track that resumes left off, in seconds into its file. */
  private readonly positions = new Map<MusicFile, number>();
  private wanted: Track | null = null;
  /** When each sound last started, in the context's time, so the same sound can't pile up. */
  private readonly lastPlayed = new Map<Cue, number>();
  /** The casts whose ability sounds are playing, by cast. */
  private readonly voices = new Map<string, Voice>();

  constructor(private settings: SoundSettings) {
    listen((name) => this.play(name));
    // Browsers start sound only after the person presses something.
    const start = () => this.start();
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) window.addEventListener(type, start, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (this.context === null) return;
      if (document.hidden) void this.context.suspend();
      else void this.context.resume();
    });
  }

  /** Changes the settings, which take effect at once. */
  set(settings: SoundSettings): void {
    const battle = this.settings.battle;
    this.settings = settings;
    if (this.context === null) return;
    // A new choice of battle music loads now, so the next fight starts with it, and crossfades to
    // it at once if a fight is on.
    if (settings.battle !== battle) {
      this.load(this.context, musicFile('battle', settings));
      this.follow();
    }
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(settings.muted ? 0 : 1, now, 0.03);
    // The Effects volume sets both the interface's sounds and the ability sounds, each at its place in the mix.
    this.effects.gain.setTargetAtTime(MIX.effects * volumeGain(settings.effects), now, 0.03);
    this.abilities.gain.setTargetAtTime(MIX.abilities * volumeGain(settings.effects), now, 0.03);
    this.music.gain.setTargetAtTime(MIX.music * volumeGain(settings.music), now, 0.03);
  }

  /** The track the page wants now for its step, which plays once its file has loaded. */
  want(step: Show['kind']): void {
    const track = musicFor(step);
    if (this.wanted === track) return;
    const last = this.wanted;
    this.wanted = track;
    if (callToArmsFor(last, step)) this.callToFight();
    else if (this.context !== null) this.stopCallToArms(this.context.currentTime);
    this.follow();
  }

  /** Plays one of the interface's sounds. */
  play(name: Cue): void {
    const context = this.context;
    if (context === null || context.state !== 'running') return;
    if (this.playOutcome(context, name)) return;
    if (this.settings.muted || this.settings.effects === 0) return;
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

  /** Plays the parts of ability sounds due this frame, and cuts off the casts that ended early. */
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
    // Sounds already playing finish; new ones aren't started while nothing can be heard.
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
    // A cast whose sound has ended lets go of its gain.
    for (const [key, voice] of this.voices) {
      if (voice.end > now - 1) continue;
      this.voices.delete(key);
      voice.gain.disconnect();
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
    this.music = context.createGain();
    this.duck = context.createGain();
    this.music.connect(this.duck).connect(this.master);
    this.noise = noiseBuffer(context);
    this.set(this.settings);
    // Both tracks, the call to arms and the outcomes' music load now, so the first fight's music starts with it.
    for (const track of TRACKS) this.load(context, musicFile(track, this.settings));
    this.load(context, CALL_TO_ARMS);
    for (const file of Object.values(OUTCOME_MUSIC)) this.load(context, file);
    this.follow();
  }

  /**
   * The call to arms as a fight starts: the calm music fades out under it, and the battle music comes
   * in as it ends (`follow`). With the music off or the call to arms's file missing, the effects' short
   * call plays in its place.
   */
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

  /**
   * A Victory's or Defeat's music in place of its sting: the battle music fades out under it, and comes
   * back in once it ends. False, so the sting plays, when the sound has no music, the music is off or
   * its file isn't there.
   */
  private playOutcome(context: AudioContext, name: Cue): boolean {
    const file = outcomeMusic(name, this.settings);
    const loaded = file === null ? undefined : this.files.get(file);
    if (loaded?.state !== 'ready') return false;
    const now = context.currentTime;
    this.stopOutcome(now);
    // A fight skipped during its call to arms: the call gives way to the music too.
    this.stopCallToArms(now, OUTCOME_FADE);
    const source = context.createBufferSource();
    source.buffer = loaded.buffer;
    const gain = context.createGain();
    gain.gain.value = OUTCOME_LEVEL / 100;
    source.connect(gain).connect(this.music);
    source.start(now);
    // The track under it fades out and comes back as the music ends. A change of track meanwhile, as
    // planning comes, replaces both fades with its own, and the new track waits for the music to end (follow).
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
    return true;
  }

  /** Fades a Victory's or Defeat's music out, if it is playing: another takes its place, or a fight starts. */
  private stopOutcome(now: number): void {
    const outcome = this.outcome;
    if (outcome === null) return;
    this.outcome = null;
    fade(outcome.gain.gain, outcome.gain.gain.value, 0, now, OUTCOME_FADE);
    outcome.source.stop(now + OUTCOME_FADE + 0.05);
  }

  /** Fades the call to arms out over `length` seconds, if it is playing: the fight was left before it ended. */
  private stopCallToArms(now: number, length = CROSSFADE): void {
    const call = this.callToArms;
    if (call === null) return;
    this.callToArms = null;
    fade(call.gain.gain, call.gain.gain.value, 0, now, length);
    call.source.stop(now + length + 0.05);
  }

  /** Loads the wanted track's file if need be, and crossfades to it once it is ready. */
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
      // Nothing to play for this step: the other track fades out.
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
    // After the call to arms, the battle music comes in at full volume on its first beat, as the
    // call's last chord lets go; otherwise it crosses with the track before it, once a Victory's or
    // Defeat's music playing has ended.
    const entry = this.callToArms === null ? null : this.callToArms.at + CALL_ENTRY;
    const from = entry !== null && entry > now ? entry : Math.max(now, this.outcome?.end ?? now);
    fade(gain.gain, 0, 1, from, from === entry ? DECLICK : CROSSFADE);
    const offset = resumes(file) ? (this.positions.get(file) ?? 0) % loaded.buffer.duration : 0;
    source.connect(gain).connect(this.music);
    source.start(from, offset);
    this.playing = { file, source, gain, from, offset };
  }

  /** Fades out the track playing, over `length` seconds, remembering where it was if it resumes. */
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

/**
 * Fades a gain from `from` to `to` over `length` seconds from `start`, along the equal-power curve
 * drawn in straight steps, replacing any fade it was on.
 */
function fade(param: AudioParam, from: number, to: number, start: number, length: number): void {
  param.cancelScheduledValues(start);
  param.setValueAtTime(from, start);
  for (let i = 1; i <= FADE_STEPS; i++) param.linearRampToValueAtTime(fadeGain(from, to, i / FADE_STEPS), start + (length * i) / FADE_STEPS);
}

/** A gentle limiter before the speakers, so sounds that land together don't clip. */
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

/** Plays one tone of a sound into `out`, starting `now` plus its `at`, its pitch times `pitch`. */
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

/**
 * One of the interface's sounds rendered offline at full volume, as it would play: for listening to
 * each in turn, and for checking how loud it is.
 */
export function renderCue(name: Cue, sampleRate = 44100): Promise<AudioBuffer> {
  return renderTones(CUES[name].tones, sampleRate);
}

/** Tones rendered offline at full volume, as they would play, such as a cast's ability sound, for checking how loud they are. */
export function renderTones(tones: readonly Tone[], sampleRate = 44100): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(1, Math.ceil((cueLength({ tones }) + 0.1) * sampleRate), sampleRate);
  const out = context.createGain();
  out.connect(limiter(context));
  const noise = noiseBuffer(context);
  for (const tone of tones) playTone(context, out, noise, tone, 0);
  return context.startRendering();
}

/** Sets a pitch or a band's centre, times `pitch`, gliding to `to` by the tone's end if it has one. */
function glide(param: AudioParam, tone: Tone, start: number, end: number, pitch: number): void {
  param.setValueAtTime(tone.hz * pitch, start);
  if (tone.to !== undefined) param.exponentialRampToValueAtTime(tone.to * pitch, end);
}

/** A second of white noise, looped by the sounds that use it. */
function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
