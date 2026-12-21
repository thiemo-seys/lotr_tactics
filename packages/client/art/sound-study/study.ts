import * as THREE from 'three';
import { TICKS_PER_SECOND, UNITS } from '@lotr-tactics/sim';
import { Playback } from '../../src/playback.js';
import { FightScene } from '../../src/scene.js';
import type { Tone } from '../../src/sound.js';
import '../../src/style.css';
import './study.css';
import { audio, clock, playTone } from './player.js';
import { draw, shift, toneEnd, type Built } from './score.js';
import { stage, timing } from './staging.js';
import { STUDY, type Take } from './takes.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LEAD = 0.35;
const TAIL = 1.5;

const TIMINGS = STUDY.map(timing);

function build(i: number, take: Take): Built {
  const t = TIMINGS[i]!;
  const rel = t.releases.map((r) => r - t.cast);
  const imp = t.impacts.map((x) => x - t.cast);
  const tones: Tone[] = [...take.cast];
  rel.forEach((r, k) => take.release !== undefined && tones.push(...shift(take.release(k, ((rel.length === 1 ? imp.at(-1) : imp[k]) ?? r) - r), r)));
  imp.forEach((x, k) => tones.push(...shift(take.impact(k), x)));
  const first = imp[0] ?? 0;
  const strike = rel[0] === first;
  const marks = [{ at: 0, label: 'cast' }, ...(strike ? [{ at: first, label: 'strike' }] : [{ at: rel[0] ?? 0, label: 'release' }, { at: first, label: imp.length > 1 ? 'impacts' : 'impact' }])];
  return { tones, marks, length: Math.max(...tones.map(toneEnd)) };
}

const PICKS_KEY = 'ability-sound-picks-a1';
let picks: Record<string, number> = Object.fromEntries(STUDY.flatMap((u) => (u.chosen === undefined || u.changed !== undefined ? [] : [[u.id, u.chosen]])));
try {
  const kept = localStorage.getItem(PICKS_KEY);
  if (kept !== null) picks = JSON.parse(kept) as Record<string, number>;
} catch {}
const unchosen = STUDY.findIndex((u) => u.chosen === undefined);
const FIRST = Math.max(0, unchosen >= 0 ? unchosen : STUDY.findIndex((u) => u.changed !== undefined));
let cur = { u: FIRST, k: picks[STUDY[FIRST]!.id] ?? 0 };

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/></svg>';

function renderUnit(): void {
  const u = STUDY[cur.u]!;
  const unit = UNITS[u.id];
  $('right').style.setProperty('--c', u.colour);
  const was = u.changed === undefined ? '' : `<p class="was">Changed since its take was chosen; it was ${u.changed}.</p>`;
  const chips = [`${unit.cost}-cost`, ...u.chips];
  $('uinfo').innerHTML = `<div class="ab">${unit.ability.name}</div><p>${u.does}</p>${was}<div class="chips">${chips.map((c) => `<span>${c}</span>`).join('')}</div>`;
  $('takes').innerHTML = u.takes
    .map(
      (t, k) =>
        `<div class="take" data-k="${k}"><button class="play" data-k="${k}"><div class="mini"><svg data-k="${k}" aria-hidden="true"></svg></div><span><b>${t.name}${u.chosen === k ? `<span class="badge">${u.changed === undefined ? 'Chosen' : 'Current'}</span>` : ''}</b><small>${t.idea}</small></span></button><button class="pick" data-k="${k}" aria-label="Pick ${t.name} for ${unit.name}" aria-pressed="false">${STAR}</button></div>`,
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

try {
  const response = await fetch('./assets.json');
  const urls = response.ok ? ((await response.json()) as Record<string, string>) : {};
  THREE.DefaultLoadingManager.setURLModifier((url) => urls[url.split('/').slice(-2).join('/')] ?? url);
} catch {}

const scene = new FightScene($('view'));
let playback: Playback;
let staged = -1;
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

function follow(): void {
  const ctx = clock();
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
    } catch {}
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
  const travel = ((t.releases.length === 1 ? t.impacts.at(-1) : t.impacts[0]) ?? 0) - (t.releases[0] ?? 0);
  const parts = [`// ${UNITS[u.id].name}, ${UNITS[u.id].ability.name}: ${take.name}. Each part is timed from its own moment of the cast.`, `cast: ${fmt(take.cast)}`];
  if (take.release !== undefined) parts.push(`release: ${fmt(take.release(0, travel))}`);
  parts.push(`impact: ${fmt(take.impact(0))}`);
  void copy(parts.join('\n'));
});
$('copyPicks').addEventListener('click', () => void copy(STUDY.map((u) => `${UNITS[u.id].name} (${UNITS[u.id].ability.name}): ${picks[u.id] !== undefined ? u.takes[picks[u.id]!]!.name : 'no pick'}`).join('\n')));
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
show(FIRST);
function at(ui: number, seconds: number): void {
  show(ui);
  playback.playing = true;
  playback.advance(seconds);
  playback.playing = false;
}
Object.assign(window, { study: { play, at, get time() { return playback.time; }, get staged() { return staged; }, timings: TIMINGS } });
