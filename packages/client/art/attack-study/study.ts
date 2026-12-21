import * as THREE from 'three';
import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { AbilityWatch } from '../../src/ability-watch.js';
import { attackFamily, byFamily, type AttackFamily } from '../../src/attack-families.js';
import { ATTACK_RULES, AttackWatch, type AttackPart, type AttackSounds } from '../../src/attack-watch.js';
import { assetUrl } from '../../src/assets.js';
import { Playback } from '../../src/playback.js';
import { FightScene } from '../../src/scene.js';
import { MIX } from '../../src/sound.js';
import '../../src/style.css';
import '../sound-study/study.css';
import './study.css';
import { audio, clock, output, playTone } from '../sound-study/player.js';
import { draw, shift, toneEnd, type Built } from '../sound-study/score.js';
import { STUDY_SECONDS, stage } from './staging.js';
import { STUDY, type CueTab, type FamilyTab, type StudyTab } from './takes.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LEAD = 0.2;
const TAIL = 1;
const FLIGHT = 0.3;
const SPREAD = 0.04;

const FAMILIES = STUDY.filter((t): t is FamilyTab => t.kind === 'family');
const cueTab = (id: CueTab['id']) => STUDY.find((t): t is CueTab => t.kind === 'cue' && t.id === id)!;

const PICKS_KEY = 'attack-sound-picks';
let picks: Record<string, number> = Object.fromEntries(STUDY.flatMap((t) => (t.chosen === undefined ? [] : [[t.id, t.chosen]])));
try {
  const kept = localStorage.getItem(PICKS_KEY);
  if (kept !== null) picks = JSON.parse(kept) as Record<string, number>;
} catch {}
let cur = { u: 0, k: picks[STUDY[0]!.id] ?? 0 };

const takeOf = (tab: StudyTab) => (tab === STUDY[cur.u] ? cur.k : (picks[tab.id] ?? tab.chosen ?? 0));

function sounds(): AttackSounds {
  const fam = byFamily((f) => {
    const t = FAMILIES.find((x) => x.id === f)!;
    return t.takes[takeOf(t)]!;
  });
  const cue = (id: CueTab['id']) => cueTab(id).takes[takeOf(cueTab(id))]!.play;
  const dodge = cue('dodge');
  return {
    families: fam,
    crit: cue('crit'),
    block: cue('block'),
    dodge: (k) => dodge(k, []),
  };
}

function built(tab: StudyTab, k: number): Built {
  if (tab.kind === 'family') {
    const take = tab.takes[k]!;
    const release = take.release?.(0) ?? [];
    const at = release.length > 0 ? FLIGHT : 0;
    const tones = [...release, ...shift(take.impact(0), at)];
    const marks =
      release.length > 0
        ? [
            { at: 0, label: 'leaves' },
            { at, label: 'lands' },
          ]
        : [{ at: 0, label: 'lands' }];
    return { tones, marks, length: Math.max(...tones.map(toneEnd)) };
  }
  const blade = FAMILIES[0]!;
  const tones = tab.takes[k]!.play(0, tab.id === 'dodge' ? [] : blade.takes[takeOf(blade)]!.impact(0));
  return {
    tones,
    marks: [
      {
        at: 0,
        label: tab.id === 'crit' ? 'crit lands' : tab.id === 'block' ? 'blocked' : 'dodged',
      },
    ],
    length: Math.max(...tones.map(toneEnd)),
  };
}

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/></svg>';

function renderTab(): void {
  const tab = STUDY[cur.u]!;
  $('right').style.setProperty('--c', tab.colour);
  $('uinfo').innerHTML = `<div class="ab">${tab.kind === 'family' ? 'Family' : 'Cue'}: ${tab.name}</div><p>${tab.does}</p>`;
  $('takes').innerHTML = tab.takes
    .map(
      (t, k) =>
        `<div class="take" data-k="${k}"><button class="play" data-k="${k}"><div class="mini"><svg data-k="${k}" aria-hidden="true"></svg></div><span><b>${t.name}${tab.chosen === k ? '<span class="badge">Chosen</span>' : ''}</b><small>${t.idea}</small></span></button><button class="pick" data-k="${k}" aria-label="Pick ${t.name} for ${tab.name}" aria-pressed="false">${STAR}</button></div>`,
    )
    .join('');
}

function drawAll(): void {
  const tab = STUDY[cur.u]!;
  $('tabs').innerHTML = STUDY.map(
    (x, i) =>
      `<button class="tab${x.kind === 'cue' ? ' cue' : ''}" role="tab" data-u="${i}" aria-selected="${i === cur.u}" tabindex="${i === cur.u ? 0 : -1}" style="--c:${x.colour}">${x.name}${picks[x.id] !== undefined ? STAR : ''}</button>`,
  ).join('');
  $('panel').style.setProperty('--c', tab.colour);
  $('sTitle').textContent = tab.takes[cur.k]!.name;
  $('sWho').textContent = `${tab.name}${tab.kind === 'cue' ? ', over the Blade pick' : ''}`;
  draw($('big') as unknown as SVGSVGElement, built(tab, cur.k), false, 0.4);
  for (const svg of document.querySelectorAll<SVGSVGElement>('.mini svg')) draw(svg, built(tab, Number(svg.dataset.k)), true, 0.4);
  for (const el of document.querySelectorAll<HTMLElement>('.take')) el.classList.toggle('on', Number(el.dataset.k) === cur.k);
  for (const el of document.querySelectorAll<HTMLElement>('.pick')) el.setAttribute('aria-pressed', String(picks[tab.id] === Number(el.dataset.k)));
  $('picks').innerHTML = STUDY.map((x) => `<div><span>${x.name}</span><span>${picks[x.id] !== undefined ? x.takes[picks[x.id]!]!.name : 'none yet'}</span></div>`).join('');
}

let urls: Record<string, string> = {};
try {
  const response = await fetch('./assets.json');
  urls = response.ok ? ((await response.json()) as Record<string, string>) : {};
} catch {}
const mapped = (url: string) => urls[url.split('?')[0]!.split('/').slice(-2).join('/')] ?? url;
THREE.DefaultLoadingManager.setURLModifier(mapped);

const scene = new FightScene($('view'));
let playback: Playback;

interface Run {
  readonly start: number;
  last: number;
  readonly attacks: AttackWatch;
  readonly abilities: AbilityWatch;
  readonly only: AttackFamily | 'all' | null;
}
let run: Run | null = null;

interface Buses {
  readonly attacks: GainNode;
  readonly abilities: GainNode;
  readonly music: GainNode;
}
let buses: Buses | null = null;
let musicSource: AudioBufferSourceNode | null = null;
let musicBuffer: Promise<AudioBuffer | null> | null = null;

function busesFor(c: AudioContext): Buses {
  if (buses !== null) return buses;
  const bus = (gain: number) => {
    const g = c.createGain();
    g.gain.value = gain;
    g.connect(output());
    return g;
  };
  buses = {
    attacks: bus(0),
    abilities: bus(MIX.abilities),
    music: bus(MIX.music),
  };
  return buses;
}

function level(): number {
  return (MIX.effects * Number($<HTMLInputElement>('level').value)) / 100;
}

function show(): void {
  playback = new Playback(stage(STUDY[cur.u]!.staging));
  playback.playing = false;
  scene.show(playback);
  run = null;
}

const select = (id: string) => Number($<HTMLSelectElement>(id).value);
const ticked = (id: string) => $<HTMLInputElement>(id).checked;

function play(): void {
  let c: AudioContext;
  try {
    c = audio();
    void c.resume();
  } catch {
    return;
  }
  const b = busesFor(c);
  b.attacks.gain.value = level();
  music(c, b);
  show();
  playback.speed = select('speed');
  playback.playing = true;
  const tab = STUDY[cur.u]!;
  const whole = $<HTMLSelectElement>('hear').value === 'fight';
  const rules = {
    ...ATTACK_RULES,
    voices: select('voices'),
    enemyPct: whole ? select('enemy') : 0,
    panPct: ticked('pan') ? ATTACK_RULES.panPct : 0,
  };
  run = {
    start: c.currentTime + LEAD,
    last: 0,
    attacks: new AttackWatch(sounds(), rules),
    abilities: new AbilityWatch(),
    only: whole ? null : tab.kind === 'family' ? tab.id : 'all',
  };
}

function playAlone(): void {
  let c: AudioContext;
  try {
    c = audio();
    void c.resume();
  } catch {
    return;
  }
  const b = busesFor(c);
  b.attacks.gain.value = level();
  const f = ticked('vary') ? 1 + (Math.random() * 2 - 1) * SPREAD : 1;
  for (const tone of built(STUDY[cur.u]!, cur.k).tones) playTone(c, tone, c.currentTime + 0.05, f, b.attacks);
}

function music(c: AudioContext, b: Buses): void {
  if (!ticked('music')) {
    musicSource?.stop();
    musicSource = null;
    return;
  }
  if (musicSource !== null) return;
  musicBuffer ??= fetch(mapped(assetUrl('music', 'battle-clash')))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((data) => c.decodeAudioData(data))
    .catch(() => null);
  void musicBuffer.then((buffer) => {
    if (buffer === null || musicSource !== null || !ticked('music')) return;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(b.music);
    source.start();
    musicSource = source;
  });
}

function heard(events: readonly CombatEvent[], only: Run['only']): readonly CombatEvent[] {
  if (only === null) return events;
  const units = playback.combat.state.units;
  const by = (unit: number) => units[unit]?.team === 'A' && (only === 'all' || attackFamily(units[unit]!.unitId) === only);
  return events.filter((e) => (e.type === 'attack' ? by(e.unit) : e.type === 'damage' ? by(e.source) : e.type === 'dodge' ? by(e.source) : false));
}

function sound(c: AudioContext, b: Buses, part: AttackPart): void {
  const gain = c.createGain();
  gain.gain.value = part.gain / 100;
  const pan = c.createStereoPanner();
  pan.pan.value = part.pan / 100;
  gain.connect(pan).connect(b.attacks);
  const f = (part.pitch / 100) * (ticked('vary') ? 1 + (Math.random() * 2 - 1) * SPREAD : 1);
  const at = c.currentTime + part.delay;
  for (const tone of part.tones) playTone(c, tone, at, f, gain);
  setTimeout(() => pan.disconnect(), (part.delay + Math.max(...part.tones.map(toneEnd), 0) + 0.3) * 1000);
}

function follow(): void {
  const c = clock();
  if (run === null || c === null || buses === null) return;
  const seconds = c.currentTime - run.start;
  if (seconds < 0) return;
  if (playback.time >= STUDY_SECONDS * TICKS_PER_SECOND) {
    playback.playing = false;
    if (seconds > run.last + TAIL) run = null;
    return;
  }
  const events = playback.advance(seconds - run.last);
  run.last = seconds;
  for (const part of run.attacks.hear(playback, heard(events, run.only), 'A')) sound(c, buses, part);
  if (run.only !== null) return;
  const hearing = run.abilities.hear(playback, events);
  for (const part of hearing.play) {
    const gain = c.createGain();
    gain.gain.value = part.gain / 100;
    gain.connect(buses.abilities);
    for (const tone of part.tones) playTone(c, tone, c.currentTime, 1, gain);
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

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    toast('Copying was refused');
  }
}

function selectTab(u: number): void {
  cur = { u, k: picks[STUDY[u]!.id] ?? STUDY[u]!.chosen ?? 0 };
  renderTab();
  drawAll();
  show();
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
    selectTab(Number(tab.dataset.u));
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
$('alone').addEventListener('click', playAlone);
$('level').addEventListener('input', () => {
  $('levelOut').textContent = `${$<HTMLInputElement>('level').value}%`;
  if (buses !== null) buses.attacks.gain.value = level();
});
$('music').addEventListener('change', () => {
  const c = clock();
  if (c !== null && buses !== null) music(c, buses);
});
$('copyPicks').addEventListener('click', () => {
  const mix = ['hear', 'enemy', 'voices', 'speed'].map((id) => `${id} ${$<HTMLSelectElement>(id).selectedOptions[0]?.textContent ?? ''}`);
  const lines = STUDY.map((t) => `${t.name}: ${picks[t.id] !== undefined ? t.takes[picks[t.id]!]!.name : 'no pick'}`);
  void copy([...lines, `Mix: ${mix.join(', ')}, level ${$<HTMLInputElement>('level').value}%, pan ${ticked('pan') ? 'on' : 'off'}`].join('\n'));
});
document.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('input, select, summary') !== null || e.altKey || e.ctrlKey || e.metaKey) return;
  const takes = STUDY[cur.u]!.takes.length;
  if (e.code === 'Space' && target.closest('button') === null) play();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') selectTake((cur.k + (e.key === 'ArrowDown' ? 1 : takes - 1)) % takes);
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const onTab = target.closest('.tab') !== null;
    selectTab((cur.u + (e.key === 'ArrowRight' ? 1 : STUDY.length - 1)) % STUDY.length);
    if (onTab) document.querySelector<HTMLElement>('.tab[aria-selected="true"]')?.focus();
  } else return;
  e.preventDefault();
});
new ResizeObserver(() => drawAll()).observe($('panel'));
renderTab();
drawAll();
show();
Object.assign(window, {
  study: {
    play,
    get time() {
      return playback.time;
    },
    get playing() {
      return run !== null;
    },
  },
});
