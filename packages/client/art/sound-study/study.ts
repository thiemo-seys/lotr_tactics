// The ability-sound study (README.md): five units' abilities, five synthesized takes each, played
// over the game's own fight viewer. Each unit's cast is a short staged fight in the sim, with the
// caster at full mana, so the view shows the real models, clips and effects, and each part of a take
// is timed from the real `cast` event: the wind-up, each hit's release and each hit's landing.
//
// Open /art/sound-study/index.html in `pnpm dev`; `build.mjs <out dir>` builds it to stand alone.
// Not part of the game: the fights here are staged by setting a unit's mana by hand.

import * as THREE from 'three';
import { TICKS_PER_SECOND, UNITS, createCombat, type CastEvent, type Combat, type UnitState } from '@lotr-tactics/sim';
import { Playback } from '../../src/playback.js';
import { FightScene } from '../../src/scene.js';
import type { Tone } from '../../src/sound.js';
import '../../src/style.css';
import { STUDY, type StudyUnit, type Take } from './takes.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Real time before the staged fight starts moving, so the cast isn't the first thing drawn. */
const LEAD = 0.35;
/** How long the view runs on after the sound has died away. */
const TAIL = 1.5;

// ---------------------------------------------------------------------------------------------
// Staging and timing

type Writable = { -readonly [K in keyof UnitState]: UnitState[K] };

/** The unit's staged fight: created, with its caster at full mana and any hurt allies hurt. */
function stage(u: StudyUnit): { combat: Combat; caster: number } {
  const combat = createCombat({ seed: 1, stage: 2, teams: u.teams });
  const units = combat.state.units as unknown as Writable[];
  const caster = units.find((x) => x.team === 'A' && x.unitId === u.id);
  if (caster === undefined) throw new Error(`No ${u.id} in the staging`);
  caster.mana = caster.base.maxMana;
  for (const x of units) if (x.team === 'A' && u.hurt?.units.includes(x.unitId as never) === true) x.health = Math.round((x.stats.maxHealth * u.hurt.pct) / 100);
  return { combat, caster: caster.id };
}

/** When each part of the cast happens, in seconds from the fight's start. */
interface Timing {
  readonly cast: number;
  readonly releases: readonly number[];
  readonly impacts: readonly number[];
}

/** Runs the staged fight to the caster's first cast and reads its timing from the event. */
function timing(u: StudyUnit): Timing {
  const { combat, caster } = stage(u);
  let cast: CastEvent | undefined;
  while (cast === undefined && !combat.isOver() && combat.tick < 60) {
    cast = combat.step().find((e): e is CastEvent => e.type === 'cast' && e.unit === caster);
  }
  if (cast === undefined) throw new Error(`${u.id} didn't cast`);
  const s = (tick: number) => tick / TICKS_PER_SECOND;
  const delays = UNITS[u.id].ability.steps.flatMap((step) => ('delaySeconds' in step ? [step.delaySeconds] : []));
  const enemy = cast.aims.filter((a) => a.side === 'enemy');
  // What lands on enemies; a heal's on allies; Frodo's strike is a delayed step, which has no aim.
  const aims = enemy.length > 0 ? enemy : delays.length > 0 ? [] : cast.aims;
  const hits = Math.max(1, ...aims.map((a) => a.hits));
  const gap = Math.max(0, ...aims.map((a) => a.hitGap));
  const releases = Array.from({ length: hits }, (_, k) => s(cast.releaseTick + k * gap));
  const impacts = new Set<number>();
  for (const aim of aims) {
    const lands = [...aim.units.map((x) => x.landTick), ...aim.hexes.map((x) => x.landTick)];
    if (lands.length > 0) for (let k = 0; k < aim.hits; k++) impacts.add(Math.min(...lands) + k * aim.hitGap);
  }
  for (const d of delays) impacts.add(cast.releaseTick + Math.round(d * TICKS_PER_SECOND));
  return { cast: s(cast.tick), releases, impacts: [...impacts].sort((a, b) => a - b).map(s) };
}

const TIMINGS = STUDY.map(timing);

// ---------------------------------------------------------------------------------------------
// A take put together on its timing: every tone, from the cast

interface Built {
  readonly tones: readonly Tone[];
  readonly marks: readonly { readonly at: number; readonly label: string }[];
  /** Seconds from the cast to the last tone's end. */
  readonly length: number;
}

const toneEnd = (t: Tone) => (t.at ?? 0) + t.attack + t.decay;
const shift = (tones: readonly Tone[], by: number) => tones.map((t) => ({ ...t, at: (t.at ?? 0) + by }));

function build(i: number, take: Take): Built {
  const t = TIMINGS[i]!;
  const rel = t.releases.map((r) => r - t.cast);
  const imp = t.impacts.map((x) => x - t.cast);
  const tones: Tone[] = [...take.cast];
  rel.forEach((r, k) => take.release !== undefined && tones.push(...shift(take.release(k, (imp[k] ?? r) - r), r)));
  imp.forEach((x, k) => tones.push(...shift(take.impact(k), x)));
  const first = imp[0] ?? 0;
  const strike = rel[0] === first;
  const marks = [{ at: 0, label: 'cast' }, ...(strike ? [{ at: first, label: 'strike' }] : [{ at: rel[0] ?? 0, label: 'release' }, { at: first, label: imp.length > 1 ? 'impacts' : 'impact' }])];
  return { tones, marks, length: Math.max(...tones.map(toneEnd)) };
}

// ---------------------------------------------------------------------------------------------
// The score: pitch on a log scale over time, loudness as thickness

const LO = Math.log(30);
const HI = Math.log(14000);

function shape(t: Tone, x: (s: number) => number, y: (hz: number) => number, amp: number): string {
  const s = t.at ?? 0;
  const e = toneEnd(t);
  const noise = t.wave === 'noise';
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= 16; i++) {
    const tt = s + ((e - s) * i) / 16;
    const rel = tt - s;
    const env = rel < t.attack ? rel / t.attack : Math.exp((-4.6 * (rel - t.attack)) / t.decay);
    const hz = t.to !== undefined ? t.hz * (t.to / t.hz) ** (i / 16) : t.hz;
    const half = amp * (t.gain / 100) * env + (noise ? 0 : 0.6);
    const band = noise ? (0.5 / (t.q ?? 1)) * (y(hz / 2) - y(hz)) * env : 0;
    top.push(`${x(tt).toFixed(1)},${(y(hz) - half - band).toFixed(1)}`);
    bottom.unshift(`${x(tt).toFixed(1)},${(y(hz) + half + band).toFixed(1)}`);
  }
  const opacity = noise ? 1 : t.wave === 'sine' ? 0.9 : t.wave === 'triangle' ? 0.75 : 0.6;
  return `<polygon points="${top.join(' ')} ${bottom.join(' ')}" fill="${noise ? 'rgba(237,231,216,.28)' : 'var(--c)'}" opacity="${opacity}"/>`;
}

function draw(svg: SVGSVGElement, b: Built, mini: boolean): void {
  const W = svg.clientWidth;
  const H = svg.clientHeight;
  if (W === 0 || H === 0) return;
  const [L, R, Tp, Bt] = mini ? [4, 4, 4, 4] : [52, 16, 28, 28];
  const span = Math.max(b.length, 1);
  const x = (s: number) => L + ((W - L - R) * s) / span;
  const y = (hz: number) => Tp + (H - Tp - Bt) * (1 - (Math.log(hz) - LO) / (HI - LO));
  let out = '';
  if (!mini) {
    const release = b.marks[1]?.at ?? 0;
    out += `<rect x="${L}" y="${Tp}" width="${Math.max(0, x(release) - L)}" height="${H - Tp - Bt}" fill="var(--c)" opacity=".07"/>`;
    for (const hz of [100, 1000, 10000]) out += `<line x1="${L}" x2="${W - R}" y1="${y(hz)}" y2="${y(hz)}" stroke="#2a3444"/><text x="${L - 8}" y="${y(hz) + 4}" text-anchor="end">${hz < 1000 ? hz : `${hz / 1000}k`} Hz</text>`;
    const step = span > 2.4 ? 0.5 : span > 1.2 ? 0.25 : 0.1;
    const every = W < 520 ? 2 : 1;
    for (let i = 0, s = 0; s <= span + 1e-9; i++, s = i * step) if (i % every === 0) out += `<text x="${x(s)}" y="${H - 8}" text-anchor="middle">${+s.toFixed(2)} s</text>`;
    for (const m of b.marks) out += `<line x1="${x(m.at)}" x2="${x(m.at)}" y1="${Tp - 6}" y2="${H - Bt}" stroke="var(--c)" stroke-dasharray="3 4" opacity=".7"/><text class="ph" x="${x(m.at) + 6}" y="${Tp - 10}">${m.label}</text>`;
  }
  out += b.tones.map((t) => shape(t, x, y, mini ? 10 : 30)).join('');
  if (!mini) out += `<line id="head" x1="${L}" x2="${L}" y1="${Tp}" y2="${H - Bt}" stroke="#f3d27a" stroke-width="2" opacity="0"/>`;
  svg.innerHTML = out;
  svg.dataset.l = String(L);
  svg.dataset.w = String(W - L - R);
  svg.dataset.span = String(span);
}

// ---------------------------------------------------------------------------------------------
// Sound: as src/audio.ts plays a cue, with a pitch factor

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;

function audio(): AudioContext {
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

function playTone(c: AudioContext, t: Tone, now: number, f: number): void {
  const start = now + (t.at ?? 0);
  const stop = start + t.attack + t.decay;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(t.gain / 100, start + t.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, stop);
  gain.connect(out);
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

// ---------------------------------------------------------------------------------------------
// The page

const PICKS_KEY = 'ability-sound-picks';
// The takes chosen so far are the picks to start from, until the person picks in this browser.
let picks: Record<string, number> = Object.fromEntries(STUDY.flatMap((u) => (u.chosen === undefined ? [] : [[u.id, u.chosen]])));
try {
  const kept = localStorage.getItem(PICKS_KEY);
  if (kept !== null) picks = JSON.parse(kept) as Record<string, number>;
} catch {
  // Picks last only as long as the page.
}
let cur = { u: 0, k: picks[STUDY[0]!.id] ?? 0 };

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/></svg>';

/** The chosen unit's ability and takes, on the right. */
function renderUnit(): void {
  const u = STUDY[cur.u]!;
  const unit = UNITS[u.id];
  $('right').style.setProperty('--c', u.colour);
  $('uinfo').innerHTML = `<div class="ab">${unit.ability.name}</div><p>${u.does}</p><div class="chips">${u.chips.map((c) => `<span>${c}</span>`).join('')}</div>`;
  $('takes').innerHTML = u.takes
    .map(
      (t, k) =>
        `<div class="take" data-k="${k}"><button class="play" data-k="${k}"><div class="mini"><svg data-k="${k}" aria-hidden="true"></svg></div><span><b>${t.name}${u.chosen === k ? '<span class="badge">Chosen</span>' : ''}</b><small>${t.idea}</small></span></button><button class="pick" data-k="${k}" aria-label="Pick ${t.name} for ${unit.name}" aria-pressed="false">${STAR}</button></div>`,
    )
    .join('');
}

function drawAll(): void {
  const u = STUDY[cur.u]!;
  const take = u.takes[cur.k]!;
  $('tabs').innerHTML = STUDY.map(
    (x, i) =>
      `<button class="tab" role="tab" data-u="${i}" aria-selected="${i === cur.u}" tabindex="${i === cur.u ? 0 : -1}" style="--c:${x.colour}">${UNITS[x.id].name}${picks[x.id] !== undefined ? STAR : ''}</button>`,
  ).join('');
  $('panel').style.setProperty('--c', u.colour);
  $('sTitle').textContent = take.name;
  $('sWho').textContent = `${UNITS[u.id].name}, ${UNITS[u.id].ability.name}`;
  draw($<HTMLElement>('big') as unknown as SVGSVGElement, build(cur.u, take), false);
  for (const svg of document.querySelectorAll<SVGSVGElement>('.mini svg')) draw(svg, build(cur.u, u.takes[Number(svg.dataset.k)]!), true);
  for (const el of document.querySelectorAll<HTMLElement>('.take')) el.classList.toggle('on', Number(el.dataset.k) === cur.k);
  for (const el of document.querySelectorAll<HTMLElement>('.pick')) el.setAttribute('aria-pressed', String(picks[u.id] === Number(el.dataset.k)));
  $('picks').innerHTML = STUDY.map((x) => `<div><span>${UNITS[x.id].name}</span><span>${picks[x.id] !== undefined ? x.takes[picks[x.id]!]!.name : 'none yet'}</span></div>`).join('');
}

// Where the page is shared from a host that serves the models from elsewhere, `assets.json` beside
// it maps each model's path, such as `models/gandalf.glb`, to its URL. Without it they load as usual.
try {
  const response = await fetch('./assets.json');
  const urls = response.ok ? ((await response.json()) as Record<string, string>) : {};
  THREE.DefaultLoadingManager.setURLModifier((url) => urls[url.split('/').slice(-2).join('/')] ?? url);
} catch {
  // No map: the models load from beside the page.
}

// The view: the game's fight scene, showing the chosen unit's staged fight.
const scene = new FightScene($('view'));
let playback: Playback;
let staged = -1;
/** Where the shown run is in time: the audio clock's time at the fight's start, and when it stops. */
let run: { start: number; stop: number; cast: number } | null = null;

function show(ui: number): void {
  playback = new Playback(stage(STUDY[ui]!).combat);
  playback.playing = false;
  scene.show(playback);
  staged = ui;
  run = null;
}

function play(): void {
  const u = STUDY[cur.u]!;
  const b = build(cur.u, u.takes[cur.k]!);
  let c: AudioContext;
  try {
    c = audio();
    void c.resume();
  } catch {
    return;
  }
  show(cur.u);
  playback.playing = true;
  const t = TIMINGS[cur.u]!;
  const start = c.currentTime + LEAD;
  const f = $<HTMLInputElement>('vary').checked ? 1 + (Math.random() * 2 - 1) * 0.04 : 1;
  for (const tone of b.tones) playTone(c, tone, start + t.cast, f);
  run = { start, stop: t.cast + b.length + TAIL, cast: t.cast };
}

/** Moves the fight on to the audio clock, and the score's playhead with it. */
function follow(): void {
  if (run === null || ctx === null) return;
  const seconds = Math.min(ctx.currentTime - run.start, run.stop);
  if (seconds > 0) {
    const behind = seconds * TICKS_PER_SECOND - playback.poseTime;
    if (behind > 0) playback.advance(behind / TICKS_PER_SECOND);
  }
  const head = document.getElementById('head');
  const svg = $('big');
  if (head !== null) {
    const p = (seconds - run.cast) / Number(svg.dataset.span ?? 1);
    const px = Number(svg.dataset.l) + Number(svg.dataset.w) * Math.min(Math.max(p, 0), 1);
    head.setAttribute('x1', String(px));
    head.setAttribute('x2', String(px));
    head.setAttribute('opacity', p >= 0 && p <= 1 ? '1' : '0');
  }
}

requestAnimationFrame(function frame() {
  follow();
  scene.render();
  const { done, total } = scene.loadProgress();
  $('loading').hidden = done >= total;
  $('loading').textContent = `Loading the models, ${done} of ${total}`;
  requestAnimationFrame(frame);
});

const toast = (m: string) => {
  $('toast').textContent = m;
  setTimeout(() => ($('toast').textContent = ''), 1800);
};
const fmt = (tones: readonly Tone[]) =>
  `[\n${tones.map((t) => `  { ${Object.entries(t).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : +(+v).toFixed(k === 'hz' || k === 'to' ? 1 : 3)}`).join(', ')} },`).join('\n')}\n]`;
async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    toast('Copying was refused');
  }
}

/** Shows a unit's takes and its staged fight, at its pick. */
function selectUnit(ui: number): void {
  cur = { u: ui, k: picks[STUDY[ui]!.id] ?? 0 };
  renderUnit();
  drawAll();
  show(ui);
}

function selectTake(k: number): void {
  cur = { u: cur.u, k };
  drawAll();
  play();
}

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const tab = target.closest<HTMLElement>('.tab');
  if (tab !== null) {
    selectUnit(Number(tab.dataset.u));
    document.querySelector<HTMLElement>('.tab[aria-selected="true"]')?.focus();
    return;
  }
  const pick = target.closest<HTMLElement>('.pick');
  if (pick !== null) {
    const id = STUDY[cur.u]!.id;
    const k = Number(pick.dataset.k);
    if (picks[id] === k) delete picks[id];
    else picks[id] = k;
    try {
      localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
    } catch {
      // Picks last only as long as the page.
    }
    drawAll();
    return;
  }
  const button = target.closest<HTMLElement>('.play');
  if (button !== null) selectTake(Number(button.dataset.k));
});
$('replay').addEventListener('click', play);
$('copy').addEventListener('click', () => {
  const u = STUDY[cur.u]!;
  const take = u.takes[cur.k]!;
  const t = TIMINGS[cur.u]!;
  const travel = (t.impacts[0] ?? 0) - (t.releases[0] ?? 0);
  const parts = [`// ${UNITS[u.id].name}, ${UNITS[u.id].ability.name}: ${take.name}. Each part is timed from its own moment of the cast.`, `cast: ${fmt(take.cast)}`];
  if (take.release !== undefined) parts.push(`release: ${fmt(take.release(0, travel))}`);
  parts.push(`impact: ${fmt(take.impact(0))}`);
  void copy(parts.join('\n'));
});
$('copyPicks').addEventListener('click', () => void copy(STUDY.map((u) => `${UNITS[u.id].name} (${UNITS[u.id].ability.name}): ${picks[u.id] !== undefined ? u.takes[picks[u.id]!]!.name : 'no pick'}`).join('\n')));
// Space plays the take again, up and down play the take above or below, and left and right go
// from unit to unit.
document.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('input, summary') !== null || e.altKey || e.ctrlKey || e.metaKey) return;
  const takes = STUDY[cur.u]!.takes.length;
  if (e.code === 'Space' && target.closest('button') === null) play();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') selectTake((cur.k + (e.key === 'ArrowDown' ? 1 : takes - 1)) % takes);
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const onTab = target.closest('.tab') !== null;
    selectUnit((cur.u + (e.key === 'ArrowRight' ? 1 : STUDY.length - 1)) % STUDY.length);
    if (onTab) document.querySelector<HTMLElement>('.tab[aria-selected="true"]')?.focus();
  } else return;
  e.preventDefault();
});
new ResizeObserver(() => drawAll()).observe($('panel'));
renderUnit();
drawAll();
show(0);
// For checking the page in a headless browser: where the shown fight is, and its staging.
// `at(unit, seconds)` shows a unit's staged fight that far in, silently, for stills.
function at(ui: number, seconds: number): void {
  show(ui);
  playback.playing = true;
  playback.advance(seconds);
  playback.playing = false;
}
Object.assign(window, { study: { play, at, get time() { return playback.time; }, get staged() { return staged; }, timings: TIMINGS } });
