// The ability-polish study's page (README.md): the stage, the decisions and options, and the picks,
// kept in the browser and given in words to copy. Not part of the game.

import * as THREE from 'three';
import MODEL_FILES from 'virtual:models';
import { assetUrl } from '../../src/assets.js';
import { loadArena } from '../../src/arena.js';
import { ARENAS, CAMERA, CAMERA_FOV, DEFAULT_ARENA, MAX_PIXEL_RATIO } from '../../src/look.js';
import { copyModel } from '../../src/models.js';
import { Post } from '../../src/post.js';
import { preload, shippedAsJson } from '../motes-study/shipped.js';
import type { Decision, Option } from './decision.js';
import { DECISIONS } from './decisions/index.js';
import { Actor, buildBoard, floatNumber, type ActorSpec, type Ctx, type Timed, type View } from './stage.js';

// ---------------------------------------------------------------------------------------------
// The scene

const view = document.getElementById('view')!;
const flashEl = document.getElementById('flash')!;
const statusEl = document.getElementById('status')!;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
view.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 200);
const post = new Post();
const focus = new THREE.Vector3();
const lights = [0, 1].map(() => {
  const light = new THREE.PointLight(0xffffff, 0, 6, 1.6);
  scene.add(light);
  return light;
});
const arenaLook = ARENAS[DEFAULT_ARENA];
scene.background = new THREE.Color(arenaLook.atmosphere.colour);
scene.fog = new THREE.Fog(arenaLook.atmosphere.colour, arenaLook.atmosphere.fogNear, arenaLook.atmosphere.fogFar);
scene.add(new THREE.HemisphereLight(arenaLook.lights.sky, arenaLook.lights.ground, arenaLook.lights.ambient));
const sun = new THREE.DirectionalLight(arenaLook.lights.sun, arenaLook.lights.sunIntensity);
const [sx, sy, sz] = arenaLook.lights.sunFrom;
sun.position.set(sx, sy, sz);
scene.add(sun);
scene.add(buildBoard());
post.setGrade(arenaLook.grade);

function resize(): void {
  const w = view.clientWidth;
  const h = view.clientHeight;
  renderer.setSize(w, h);
  post.setSize(w, h, renderer.getPixelRatio());
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
resize();

interface Built {
  readonly decision: Decision;
  /** -1 for today's look. */
  readonly option: number;
  readonly root: THREE.Group;
  readonly actors: Actor[];
  readonly timed: Timed[];
  readonly each: ((t: number) => void)[];
  readonly stops: { t: number; d: number }[];
  readonly shakes: { t: number; a: number }[];
  readonly screens: { t: number; colour: string; strength: number; seconds: number }[];
  readonly duration: number;
  /** The close-up camera. */
  readonly view: View;
}

/** A close-up framed round the units where they start, from the game camera's angle. */
function frame(actors: readonly Actor[]): View {
  const xs = actors.map((a) => a.home.x);
  const zs = actors.map((a) => a.home.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const spread = Math.max((Math.max(...xs) - Math.min(...xs)) / 2, ((Math.max(...zs) - Math.min(...zs)) / 2) * 1.4) + 0.9;
  const d = 3.4 + spread * 2;
  return { position: [cx, 0.5 + d * 0.66, cz + 0.2 + d * 0.75], target: [cx, 0.5, cz + 0.2] };
}

let built: Built | null = null;

/** Waits for the models a scene needs. */
async function models(specs: readonly ActorSpec[]): Promise<void> {
  for (let tries = 0; tries < 900; tries++) {
    if (specs.every((s) => copyModel(s.unit, s.star ?? 1) !== null)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The models did not load.');
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry !== undefined && !(o instanceof THREE.SkinnedMesh)) mesh.geometry.dispose();
  });
}

function build(decision: Decision, option: number): void {
  if (built !== null) {
    scene.remove(built.root);
    disposeTree(built.root);
  }
  const root = new THREE.Group();
  scene.add(root);
  const actors: Actor[] = [];
  const timed: Timed[] = [];
  const each: ((t: number) => void)[] = [];
  const stops: Built['stops'] = [];
  const shakes: Built['shakes'] = [];
  const screens: Built['screens'] = [];
  const ctx: Ctx = {
    root,
    camera,
    add(x) {
      timed.push(x);
      return x;
    },
    each(f) {
      each.push(f);
    },
    stop(t, d = 0.08) {
      stops.push({ t, d });
    },
    shake(t, a = 0.14) {
      shakes.push({ t, a });
    },
    screen(t, colour, strength, seconds = 0.25) {
      screens.push({ t, colour, strength, seconds });
    },
    light: (i) => lights[i]!,
    number(actor, t, text, colour, o) {
      timed.push(floatNumber(root, actor, t, text, colour, o));
    },
  };
  const cast: Record<string, Actor> = {};
  for (const [name, spec] of Object.entries(decision.units)) {
    const actor = new Actor(copyModel(spec.unit, spec.star ?? 1)!, spec, actors.length);
    root.add(actor.group);
    actors.push(actor);
    cast[name] = actor;
  }
  const beats = decision.base(ctx, cast);
  const chosen: Option = option < 0 ? decision.current : decision.options[option]!;
  chosen.build(ctx, cast, beats);
  for (const a of actors) {
    if (a.face !== null) continue;
    let best: Actor | null = null;
    for (const b of actors) if (b.team !== a.team && (best === null || a.home.distanceTo(b.home) < a.home.distanceTo(best.home))) best = b;
    a.face = best;
  }
  stops.sort((a, b) => a.t - b.t);
  built = { decision, option, root, actors, timed, each, stops, shakes, screens, duration: decision.duration + stops.reduce((s, x) => s + x.d, 0), view: decision.view ?? frame(actors) };
}

/** The scene's own time at a display time: display time less the hit-stops before it. */
function sceneTime(b: Built, display: number): number {
  let offset = 0;
  for (const s of b.stops) {
    const start = s.t + offset;
    if (display < start) break;
    if (display < start + s.d) return s.t;
    offset += s.d;
  }
  return display - offset;
}

let cameraMode: 'close' | 'game' = 'close';

function draw(display: number): void {
  const b = built;
  if (b === null) return;
  const t = sceneTime(b, display);
  for (const light of lights) light.intensity = 0;
  for (const a of b.actors) a.update(t);
  for (const x of b.timed) x.update(t);
  for (const f of b.each) f(t);

  const v = cameraMode === 'close' ? b.view : CAMERA.board;
  let shake = 0;
  for (const s of b.shakes) {
    const ds = s.t + b.stops.filter((x) => x.t < s.t).reduce((sum, x) => sum + x.d, 0);
    const age = display - ds;
    if (age >= 0 && age < 0.5) shake += s.a * Math.exp(-age * 9);
  }
  camera.position.set(v.position[0] + shake * Math.sin(display * 97), v.position[1] + shake * 0.7 * Math.sin(display * 131 + 1.3), v.position[2] + shake * 0.4 * Math.sin(display * 71 + 2.1));
  focus.set(v.target[0], v.target[1], v.target[2]);
  camera.lookAt(focus);

  let flash = 0;
  let colour = '#ffffff';
  for (const s of b.screens) {
    const age = t - s.t;
    if (age < 0 || age >= s.seconds) continue;
    const k = s.strength * (1 - age / s.seconds) ** 2;
    if (k > flash) {
      flash = k;
      colour = s.colour;
    }
  }
  flashEl.style.opacity = String(flash);
  flashEl.style.background = colour;
  post.render(renderer, scene, camera, focus);
}

// ---------------------------------------------------------------------------------------------
// The picks, kept in this browser

const STORE = 'lotr-polish-study-v1';
interface Saved {
  picks: Record<string, string>;
  notes: Record<string, string>;
}
function readSaved(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Saved>;
    return { picks: raw.picks ?? {}, notes: raw.notes ?? {} };
  } catch {
    return { picks: {}, notes: {} };
  }
}
const saved = readSaved();
function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(saved));
  } catch {
    // Not kept: the page still works.
  }
}

// ---------------------------------------------------------------------------------------------
// The panel

const $ = (id: string) => document.getElementById(id)!;
const decisionsEl = $('decisions');
const optionsEl = $('options');
const note = $('note') as HTMLTextAreaElement;
const pickBtn = $('pick') as HTMLButtonElement;
let current = 0;
let option = 0;

function optionName(d: Decision, id: string | undefined): string | null {
  const o = d.options.find((x) => x.id === id);
  return o === undefined ? null : o.name;
}

function renderNav(): void {
  decisionsEl.replaceChildren(
    ...DECISIONS.map((d, i) => {
      const b = document.createElement('button');
      b.setAttribute('aria-current', String(i === current));
      const name = optionName(d, saved.picks[d.id]);
      const t = document.createElement('span');
      t.className = 't';
      t.textContent = d.title;
      const p = document.createElement('span');
      p.className = name === null ? 'p' : 'p done';
      p.textContent = name === null ? 'Not picked' : `✓ ${name}`;
      b.append(t, p);
      b.addEventListener('click', () => select(i, null));
      return b;
    }),
  );
  const done = DECISIONS.filter((d) => optionName(d, saved.picks[d.id]) !== null).length;
  ($('progress').firstElementChild as HTMLElement).style.width = `${(100 * done) / DECISIONS.length}%`;
}

function renderOptions(): void {
  const d = DECISIONS[current]!;
  const card = (o: Option, i: number) => {
    const b = document.createElement('button');
    b.className = `opt${o.aaa === true ? ' aaa' : ''}${i < 0 ? ' today' : ''}${saved.picks[d.id] === o.id ? ' picked' : ''}`;
    b.setAttribute('role', 'listitem');
    b.setAttribute('aria-current', String(i === option));
    const k = document.createElement('span');
    k.className = 'k';
    k.textContent = i < 0 ? 'Now' : String(i + 1);
    const n = document.createElement('span');
    n.className = 'n';
    n.textContent = o.name;
    if (o.aaa === true) {
      const tag = document.createElement('span');
      tag.className = 'tag aaa';
      tag.textContent = 'AAA';
      n.append(tag);
    }
    if (saved.picks[d.id] === o.id) {
      const tag = document.createElement('span');
      tag.className = 'tag pk';
      tag.textContent = 'Picked';
      n.append(tag);
    }
    const bl = document.createElement('span');
    bl.className = 'b';
    bl.textContent = i < 0 ? 'What the game draws today, to compare.' : o.blurb;
    b.append(k, n, bl);
    b.addEventListener('click', () => select(current, i));
    return b;
  };
  optionsEl.replaceChildren(card(d.current, -1), ...d.options.map((o, i) => card(o, i)));
  const pickedHere = option >= 0 && saved.picks[d.id] === d.options[option]!.id;
  pickBtn.disabled = option < 0;
  pickBtn.classList.toggle('on', pickedHere);
  pickBtn.textContent = option < 0 ? 'Today can’t be picked' : pickedHere ? '✓ Picked — click to unpick' : `Pick ${d.options[option]!.name}`;
}

function summary(): string {
  const lines = DECISIONS.map((d) => {
    const pick = d.options.findIndex((o) => o.id === saved.picks[d.id]);
    const n = saved.notes[d.id]?.trim();
    const what = pick < 0 ? 'not picked' : `${pick + 1}. ${d.options[pick]!.name}`;
    return `- ${d.title}: ${what}${n ? ` (${n.replace(/\s+/g, ' ')})` : ''}`;
  });
  return `Ability polish study picks:\n${lines.join('\n')}`;
}

function renderAll(): void {
  const d = DECISIONS[current]!;
  $('dTitle').textContent = d.title;
  $('dToday').innerHTML = '';
  const tb = document.createElement('b');
  tb.textContent = 'Today: ';
  $('dToday').append(tb, d.today);
  $('dScene').innerHTML = '';
  const sb = document.createElement('b');
  sb.textContent = 'Scene: ';
  $('dScene').append(sb, d.scene);
  $('capD').textContent = d.title;
  const o = option < 0 ? d.current : d.options[option]!;
  $('capO').textContent = option < 0 ? 'Today' : `${option + 1}. ${o.name}`;
  $('capO').className = `o${o.aaa === true ? ' aaa' : ''}`;
  note.value = saved.notes[d.id] ?? '';
  renderNav();
  renderOptions();
  $('out').textContent = summary();
}

let loading: Promise<void> = Promise.resolve();

/** Shows a decision and one of its options, or its first if `o` is null; -1 for today's look. */
function select(d: number, o: number | null): void {
  const changedDecision = d !== current;
  current = (d + DECISIONS.length) % DECISIONS.length;
  option = o ?? (changedDecision || built === null ? 0 : option);
  const decision = DECISIONS[current]!;
  if (location.hash.slice(1) !== decision.id) history.replaceState(null, '', `#${decision.id}`);
  renderAll();
  const want = { d: current, o: option };
  loading = loading.then(async () => {
    statusEl.textContent = 'Loading…';
    statusEl.hidden = false;
    await models(Object.values(decision.units));
    if (want.d !== current || want.o !== option) return;
    build(decision, option);
    statusEl.hidden = true;
    restart();
  });
}

// ---------------------------------------------------------------------------------------------
// Playback

let playing = true;
let speed = 1;
let display = 0;
let last = performance.now();
const scrub = $('scrub') as HTMLInputElement;
const clock = $('clock');
const LEAD = 0.3;
const TAIL = 0.6;

function restart(): void {
  display = -LEAD;
}

function tick(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (built !== null) {
    if (playing) {
      display += dt * speed;
      if (display > built.duration + TAIL) display = -LEAD;
    }
    draw(display);
    scrub.value = String(Math.round((1000 * (display + LEAD)) / (built.duration + LEAD + TAIL)));
    clock.textContent = `${Math.max(0, display).toFixed(1)} s`;
  }
  requestAnimationFrame(tick);
}

scrub.addEventListener('input', () => {
  if (built === null) return;
  playing = false;
  updatePlay();
  display = (Number(scrub.value) / 1000) * (built.duration + LEAD + TAIL) - LEAD;
});
function updatePlay(): void {
  const b = $('play');
  b.textContent = playing ? 'Pause' : 'Play';
  b.setAttribute('aria-pressed', String(!playing));
}
$('play').addEventListener('click', () => {
  playing = !playing;
  updatePlay();
});
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-speed]')) {
  b.addEventListener('click', () => {
    speed = Number(b.dataset.speed);
    for (const x of document.querySelectorAll('[data-speed]')) x.setAttribute('aria-pressed', String(x === b));
  });
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-cam]')) {
  b.addEventListener('click', () => {
    cameraMode = b.dataset.cam as 'close' | 'game';
    for (const x of document.querySelectorAll('[data-cam]')) x.setAttribute('aria-pressed', String(x === b));
  });
}

function togglePick(): void {
  if (option < 0) return;
  const d = DECISIONS[current]!;
  const id = d.options[option]!.id;
  if (saved.picks[d.id] === id) delete saved.picks[d.id];
  else saved.picks[d.id] = id;
  save();
  renderAll();
}
pickBtn.addEventListener('click', togglePick);
$('next').addEventListener('click', () => select(current + 1, null));
note.addEventListener('input', () => {
  const d = DECISIONS[current]!;
  if (note.value.trim() === '') delete saved.notes[d.id];
  else saved.notes[d.id] = note.value;
  save();
  $('out').textContent = summary();
});
$('copy').addEventListener('click', async () => {
  const text = summary();
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = 'Copied.';
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('out'));
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    $('copied').textContent = 'Selected: copy it with your keyboard.';
  }
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key >= '1' && e.key <= '5') select(current, Number(e.key) - 1);
  else if (e.key === '0' || e.key === 't') select(current, -1);
  else if (e.key === 'p' || e.key === 'P') togglePick();
  else if (e.key === 'ArrowRight') select(current + 1, null);
  else if (e.key === 'ArrowLeft') select(current - 1, null);
  else if (e.key === ' ') {
    playing = !playing;
    updatePlay();
  } else return;
  e.preventDefault();
});

// ---------------------------------------------------------------------------------------------
// Start

declare global {
  interface Window {
    study: { ready: Promise<void>; decisions: readonly string[]; show(decision: string, option: number): Promise<void>; draw(seconds: number): void; pause(): void };
  }
}

async function start(): Promise<void> {
  if (shippedAsJson(assetUrl('models', 'x'))) {
    let got = 0;
    statusEl.textContent = 'Loading the models…';
    await Promise.all(
      MODEL_FILES.map((name) =>
        preload(assetUrl('models', name)).then(() => {
          got++;
          statusEl.textContent = `Loading the models… ${got} of ${MODEL_FILES.length}`;
        }),
      ),
    );
    const arenaUrl = assetUrl('arenas', DEFAULT_ARENA);
    statusEl.textContent = 'Loading the arena…';
    await preload(arenaUrl, (loaded) => (statusEl.textContent = `Loading the arena… ${(loaded / 1e6).toFixed(1)} MB`));
  }
  const arena = await loadArena(DEFAULT_ARENA);
  if (arena !== null) scene.add(arena);
  const fromHash = DECISIONS.findIndex((d) => d.id === location.hash.slice(1));
  current = -1;
  select(Math.max(0, fromHash), null);
  await loading;
}

const ready = start();
requestAnimationFrame(tick);
window.study = {
  ready,
  decisions: DECISIONS.map((d) => d.id),
  async show(id, o) {
    select(Math.max(0, DECISIONS.findIndex((d) => d.id === id)), o);
    await loading;
  },
  draw(seconds) {
    playing = false;
    display = seconds;
    draw(seconds);
  },
  pause() {
    playing = false;
  },
};
