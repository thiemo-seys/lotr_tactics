// The motes study (README.md): Mordor, the default arena, with the game's board, lights, fog, blur
// and grade and a few idling units, and five ambient layers to turn on and off and tune, so the
// person can pick what moves in it. Not part of the game.
//
// Open /art/motes-study/index.html in `pnpm dev`, or build it to share with build.mjs.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  BOARD_HEXES,
  PLAYER,
  TEAM_ROWS,
  fromOffset,
  toOffset,
  type UnitId,
} from "@lotr-tactics/sim";
import { assetUrl } from "../../src/assets.js";
import { HEX_RADIUS, benchToWorld, hexToWorld } from "../../src/layout.js";
import {
  ARENAS,
  BOARD_COLOURS,
  CAMERA,
  CAMERA_FOV,
  CAMERA_LIMITS,
  MAX_PIXEL_RATIO,
} from "../../src/look.js";
import { copyModel, type ModelCopy } from "../../src/models.js";
import { Post } from "../../src/post.js";
import { stoneTiles } from "../../src/tiles.js";
import {
  Ash,
  Breath,
  Embers,
  Firelight,
  Gusts,
  Shimmer,
  Smoke,
  bankSpots,
  readArena,
  shared,
  spread,
  type Spawn,
} from "./layers.js";

const LOOK = ARENAS.mordor;

// ---------------------------------------------------------------------------------------------
// The choices

interface Slider {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly show: (v: number) => string;
}
interface Toggle {
  readonly key: string;
  readonly label: string;
  readonly value: boolean;
  /** The slider it turns on and off. */
  readonly slider?: string;
}
interface Option {
  readonly id: "embers" | "ash" | "lava" | "smoke" | "gusts";
  readonly name: string;
  readonly what: string;
  readonly sliders: readonly Slider[];
  readonly toggles?: readonly Toggle[];
}

const count = (v: number) => v.toLocaleString("en");
const percent = (v: number) => `${v}%`;
const times = (v: number) => `${v.toFixed(1)}×`;

const OPTIONS: readonly Option[] = [
  {
    id: "embers",
    name: "Embers",
    what: "Sparks lift off the rivers of fire and the hottest cracks, cooling from yellow to red as they rise and drift with the wind.",
    sliders: [
      {
        key: "amount",
        label: "Amount",
        min: 0,
        max: 2000,
        step: 50,
        value: 600,
        show: count,
      },
      {
        key: "rise",
        label: "Rise",
        min: 0.4,
        max: 2.5,
        step: 0.1,
        value: 1.1,
        show: times,
      },
      {
        key: "size",
        label: "Size",
        min: 40,
        max: 200,
        step: 10,
        value: 100,
        show: percent,
      },
    ],
  },
  {
    id: "ash",
    name: "Falling ash",
    what: "Pale flakes drift down through the whole scene, turning as they fall; a few glow where the fire lights them.",
    sliders: [
      {
        key: "amount",
        label: "Amount",
        min: 0,
        max: 8000,
        step: 100,
        value: 3000,
        show: count,
      },
      {
        key: "over",
        label: "Over the board",
        min: 0,
        max: 100,
        step: 5,
        value: 15,
        show: percent,
      },
      {
        key: "size",
        label: "Size",
        min: 40,
        max: 200,
        step: 10,
        value: 100,
        show: percent,
      },
    ],
  },
  {
    id: "lava",
    name: "Breathing lava",
    what: "The fire and the cracks swell and flow, heat shimmers over the rivers, and their banks flicker in the firelight.",
    sliders: [
      {
        key: "glow",
        label: "Glow",
        min: 0,
        max: 150,
        step: 5,
        value: 60,
        show: percent,
      },
      {
        key: "shimmer",
        label: "Shimmer",
        min: 0.5,
        max: 6,
        step: 0.5,
        value: 2.5,
        show: (v) => `${v.toFixed(1)} px`,
      },
    ],
    toggles: [
      { key: "heat", label: "Heat shimmer", value: true, slider: "shimmer" },
      { key: "firelight", label: "Firelight on the banks", value: true },
    ],
  },
  {
    id: "smoke",
    name: "Smoke and steam",
    what: "Dark banks roll along beyond the court, lit red from below over the fire, and steam rises off the rivers.",
    sliders: [
      {
        key: "amount",
        label: "Amount",
        min: 0,
        max: 160,
        step: 5,
        value: 90,
        show: count,
      },
      {
        key: "opacity",
        label: "Thickness",
        min: 10,
        max: 100,
        step: 5,
        value: 75,
        show: percent,
      },
    ],
  },
  {
    id: "gusts",
    name: "Ash gusts",
    what: "Dust skates along the ground in fronts that sweep across with the wind, stopping at the edge of the board.",
    sliders: [
      {
        key: "amount",
        label: "Amount",
        min: 0,
        max: 10000,
        step: 250,
        value: 5000,
        show: count,
      },
      {
        key: "speed",
        label: "Speed",
        min: 0.5,
        max: 5,
        step: 0.1,
        value: 2.2,
        show: (v) => `${v.toFixed(1)}/s`,
      },
    ],
  },
];

type OptionState = { on: boolean } & Record<string, number | boolean>;
type State = Record<Option["id"], OptionState> & {
  camera: CameraName;
  units: boolean;
  freeze: boolean;
  wind: number;
};
type CameraName = "fight" | "planning" | "orbit";

function defaults(on: readonly Option["id"][]): State {
  const state = {
    camera: "fight",
    units: true,
    freeze: false,
    wind: 0.45,
  } as State;
  for (const o of OPTIONS) {
    const s: OptionState = { on: on.includes(o.id) };
    for (const sl of o.sliders) s[sl.key] = sl.value;
    for (const t of o.toggles ?? []) s[t.key] = t.value;
    state[o.id] = s;
  }
  return state;
}

const PRESETS: readonly {
  name: string;
  on: readonly Option["id"][];
  tweak?: (s: State) => void;
}[] = [
  { name: "As today", on: [] },
  {
    name: "My suggestion: 1 + 3",
    on: ["embers", "lava"],
    tweak: (s) => (s.lava.heat = false),
  },
  { name: "All five", on: ["embers", "ash", "lava", "smoke", "gusts"] },
];

const STORE = "motes-study";
function restore(): State {
  const fresh = defaults([]);
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORE) ?? "null",
    ) as Partial<State> | null;
    if (saved === null) return fresh;
    for (const o of OPTIONS) Object.assign(fresh[o.id], saved[o.id] ?? {});
    if (
      saved.camera === "fight" ||
      saved.camera === "planning" ||
      saved.camera === "orbit"
    )
      fresh.camera = saved.camera;
    if (typeof saved.units === "boolean") fresh.units = saved.units;
    if (typeof saved.freeze === "boolean") fresh.freeze = saved.freeze;
    if (typeof saved.wind === "number") fresh.wind = saved.wind;
  } catch {
    // No storage, or something unreadable in it: start afresh.
  }
  return fresh;
}
let state = restore();
function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    // Not remembered, then.
  }
}

// ---------------------------------------------------------------------------------------------
// The scene, as the game draws it

const stage = document.getElementById("stage")!;
const statusEl = document.getElementById("status")!;
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 400);
const post = new Post();
const shimmerTarget: { current: THREE.WebGLRenderTarget | null } = {
  current: null,
};
// The shimmer needs the graded frame as a texture: while it is on, what Post draws to the canvas
// goes to the shimmer's target instead.
const toTarget = renderer.setRenderTarget.bind(renderer);
renderer.setRenderTarget = (target, face, level) =>
  toTarget(target ?? shimmerTarget.current, face, level);

scene.background = new THREE.Color(LOOK.atmosphere.colour);
scene.fog = new THREE.Fog(
  LOOK.atmosphere.colour,
  LOOK.atmosphere.fogNear,
  LOOK.atmosphere.fogFar,
);
shared.uFogNear.value = LOOK.atmosphere.fogNear;
shared.uFogFar.value = LOOK.atmosphere.fogFar;
scene.add(
  new THREE.HemisphereLight(
    LOOK.lights.sky,
    LOOK.lights.ground,
    LOOK.lights.ambient,
  ),
);
const sun = new THREE.DirectionalLight(
  LOOK.lights.sun,
  LOOK.lights.sunIntensity,
);
sun.position.set(...LOOK.lights.sunFrom);
scene.add(sun);
post.setGrade(LOOK.grade);

// The board and the bench, as scene.ts draws them.
function tiles(): THREE.Group {
  const group = new THREE.Group();
  const lathe = (radius: number, sides: number) =>
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(radius, -0.16),
        new THREE.Vector2(radius, -0.05),
        new THREE.Vector2(radius - 0.05, 0),
        new THREE.Vector2(0, 0),
      ],
      sides,
    );
  const material = new THREE.MeshStandardMaterial({
    flatShading: true,
    transparent: true,
    opacity: 0.72,
  });
  stoneTiles(material, HEX_RADIUS);
  const board = new THREE.InstancedMesh(
    lathe(HEX_RADIUS, 6),
    material,
    BOARD_HEXES.length,
  );
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  BOARD_HEXES.forEach((hex, i) => {
    const { x, z } = hexToWorld(hex);
    board.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    const { col, row } = toOffset(hex);
    board.setColorAt(
      i,
      colour.setHex(BOARD_COLOURS[row < TEAM_ROWS ? "A" : "B"][col % 2]!),
    );
  });
  board.renderOrder = -1;
  group.add(board);
  const bench = new THREE.InstancedMesh(
    lathe(0.7 * Math.SQRT2, 4),
    material,
    PLAYER.benchSize,
  );
  for (let slot = 0; slot < PLAYER.benchSize; slot++) {
    const { x, z } = benchToWorld(slot);
    bench.setMatrixAt(
      slot,
      matrix.makeRotationY(Math.PI / 4).setPosition(x, 0, z),
    );
    bench.setColorAt(slot, colour.setHex(BOARD_COLOURS.A[slot % 2]!));
  }
  bench.renderOrder = -1;
  group.add(bench);
  return group;
}
scene.add(tiles());

// The board and bench on the ground, which the layers keep clear.
const rect = {
  minX: Infinity,
  minZ: Infinity,
  maxX: -Infinity,
  maxZ: -Infinity,
};
const grow = (x: number, z: number, r: number) => {
  rect.minX = Math.min(rect.minX, x - r);
  rect.maxX = Math.max(rect.maxX, x + r);
  rect.minZ = Math.min(rect.minZ, z - r);
  rect.maxZ = Math.max(rect.maxZ, z + r);
};
for (const hex of BOARD_HEXES) {
  const { x, z } = hexToWorld(hex);
  grow(x, z, HEX_RADIUS);
}
for (let slot = 0; slot < PLAYER.benchSize; slot++) {
  const { x, z } = benchToWorld(slot);
  grow(x, z, 0.7);
}
shared.uBoard.value.set(rect.minX, rect.minZ, rect.maxX, rect.maxZ);
const fromBoard = (x: number, z: number) =>
  Math.hypot(
    Math.max(rect.minX - x, 0, x - rect.maxX),
    Math.max(rect.minZ - z, 0, z - rect.maxZ),
  );

// ---------------------------------------------------------------------------------------------
// Units idling on the board, with their health bars, to judge the layers against.

const CAST: readonly {
  unit: UnitId;
  team: "A" | "B";
  col: number;
  row: number;
  hp: number;
}[] = [
  { unit: "gandalf", team: "A", col: 3, row: 0, hp: 1 },
  { unit: "legolas", team: "A", col: 5, row: 1, hp: 0.9 },
  { unit: "aragorn", team: "A", col: 3, row: 3, hp: 0.8 },
  { unit: "gimli", team: "A", col: 2, row: 3, hp: 0.65 },
  { unit: "ugluk", team: "B", col: 3, row: 4, hp: 0.75 },
  { unit: "gorbag", team: "B", col: 4, row: 4, hp: 0.9 },
  { unit: "shagrat", team: "B", col: 2, row: 5, hp: 1 },
  { unit: "lurtz", team: "B", col: 4, row: 7, hp: 1 },
];
const TEAM_BAR = { A: 0x4f9be8, B: 0xe0503e } as const;
const units = new THREE.Group();
scene.add(units);
const mixers: THREE.AnimationMixer[] = [];

function bar(copy: ModelCopy, team: "A" | "B", hp: number): THREE.Group {
  const group = new THREE.Group();
  group.position.y = copy.labelHeight + 0.1;
  const sprite = (
    colour: number,
    order: number,
    width: number,
    height: number,
    x: number,
  ) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        color: colour,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    s.renderOrder = order;
    s.scale.set(width, height, 1);
    s.center.set(0.5 - x / width, 0.5);
    group.add(s);
  };
  sprite(0x1b1410, 10, 1.11, 0.17, 0);
  sprite(TEAM_BAR[team], 11, 1.05 * hp, 0.11, (1.05 * hp - 1.05) / 2);
  return group;
}

async function placeUnits(): Promise<void> {
  for (let tries = 0; tries < 400; tries++) {
    if (CAST.every((c) => copyModel(c.unit, 1) !== null)) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  CAST.forEach((c, i) => {
    const copy = copyModel(c.unit, 1);
    if (copy === null) return;
    const { x, z } = hexToWorld(fromOffset({ col: c.col, row: c.row }));
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    copy.object.rotation.y = c.team === "A" ? Math.PI : 0;
    holder.add(copy.object, bar(copy, c.team, c.hp));
    units.add(holder);
    const idle = copy.clips?.idle;
    if (idle !== undefined) {
      const mixer = new THREE.AnimationMixer(copy.model);
      mixer.clipAction(idle).play();
      mixer.setTime(0.37 * i);
      mixers.push(mixer);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// The arena and the layers

interface Layers {
  readonly embers: Embers;
  readonly ash: Ash;
  readonly breath: Breath;
  readonly firelight: Firelight;
  readonly shimmer: Shimmer;
  readonly smoke: Smoke;
  readonly gusts: Gusts;
}
let layers: Layers | null = null;

async function loadArena(): Promise<void> {
  const gltf = await new GLTFLoader().loadAsync(
    assetUrl("arenas", "mordor"),
    (event) => {
      const mb = (n: number) => (n / 1e6).toFixed(1);
      statusEl.textContent =
        event.total > 0
          ? `Loading Mordor… ${mb(event.loaded)} of ${mb(event.total)} MB`
          : `Loading Mordor… ${mb(event.loaded)} MB`;
    },
  );
  const arena = gltf.scene;
  // As arena.ts has it: shaded flat, and never moving.
  arena.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.Material;
    if (material instanceof THREE.MeshStandardMaterial)
      material.flatShading = true;
  });
  arena.updateMatrixWorld(true);
  arena.traverse((object) => (object.matrixAutoUpdate = false));
  scene.add(arena);

  const parts = readArena(arena, (x, z) => fromBoard(x, z) < 2);
  const spawns: Spawn[] = [];
  // Mostly the rivers, a few sparks from the cracks, mixed so any amount has both.
  for (
    let i = 0, k = 0;
    spawns.length < 2000 && (i < parts.lava.length || k < parts.cracks.length);
  ) {
    if (spawns.length % 6 === 5 && k < parts.cracks.length)
      spawns.push({ p: parts.cracks[k++]!, kind: 1 });
    else if (i < parts.lava.length)
      spawns.push({ p: parts.lava[i++]!, kind: 0 });
    else spawns.push({ p: parts.cracks[k++]!, kind: 1 });
  }
  const embers = new Embers(spawns);
  const ash = new Ash(8000);
  const breath = new Breath(arena);
  const lights = spread(
    parts.lava.filter((p) => fromBoard(p.x, p.z) > 9),
    7,
    6,
  ).map((p) => new THREE.Vector3(p.x, 0.5, p.z));
  const firelight = new Firelight(scene, lights);
  const shimmer = new Shimmer(
    parts.lavaMeshes,
    spread(parts.lava, 4, 40).map((p) => new THREE.Vector3(p.x, -0.85, p.z)),
  );
  const plumes = parts.lava
    .slice(0, 80)
    .map((p) => new THREE.Vector3(p.x, -0.5, p.z));
  const smoke = new Smoke(bankSpots(90), plumes);
  const gusts = new Gusts(10000, parts.ground);
  for (const layer of [embers, ash, smoke, gusts]) scene.add(layer.object);
  layers = { embers, ash, breath, firelight, shimmer, smoke, gusts };
  resize();
}

function apply(): void {
  shared.uWind.value.set(0.8, 0.6).normalize().multiplyScalar(state.wind);
  units.visible = state.units;
  controls.autoRotate = state.camera === "orbit" && !state.freeze;
  if (layers === null) return;
  const { embers, ash, breath, smoke, gusts, shimmer } = layers;
  const s = state;
  embers.visible = s.embers.on;
  embers.count = s.embers.amount as number;
  embers.uniforms.uRise.value = s.embers.rise as number;
  embers.uniforms.uSize.value = 0.13 * ((s.embers.size as number) / 100);
  ash.visible = s.ash.on;
  ash.count = s.ash.amount as number;
  ash.uniforms.uClear.value = 1 - (s.ash.over as number) / 100;
  ash.uniforms.uSize.value = 0.11 * ((s.ash.size as number) / 100);
  breath.uPulse.value = s.lava.on ? (s.lava.glow as number) / 100 : 0;
  shimmer.uAmount.value = s.lava.shimmer as number;
  smoke.visible = s.smoke.on;
  smoke.count = s.smoke.amount as number;
  smoke.uniforms.uOpacity.value = (s.smoke.opacity as number) / 100;
  gusts.visible = s.gusts.on;
  gusts.count = s.gusts.amount as number;
  gusts.uniforms.uSpeed.value = s.gusts.speed as number;
}

// ---------------------------------------------------------------------------------------------
// The camera

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = CAMERA_LIMITS.minDistance;
controls.maxDistance = CAMERA_LIMITS.maxDistance;
controls.maxPolarAngle = CAMERA_LIMITS.maxPolar;
controls.autoRotateSpeed = 0.7;
controls.enablePan = false;

function frame(name: CameraName): void {
  const view =
    name === "planning"
      ? CAMERA.bench
      : name === "orbit"
        ? { position: [0, 9, 18], target: [0, 0, 0] }
        : CAMERA.board;
  camera.position.set(...(view.position as [number, number, number]));
  controls.target.set(...(view.target as [number, number, number]));
  controls.update();
}

function resize(): void {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  renderer.setSize(width, height);
  const ratio = renderer.getPixelRatio();
  post.setSize(width, height, ratio);
  layers?.shimmer.setSize(width, height, ratio);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------------------------------------------------------------------------------------------
// Drawing

const clock = { time: 0, last: performance.now() };
const frameTimes: number[] = [];
const fpsEl = document.getElementById("fps")!;
const size = new THREE.Vector2();

function draw(now: number): void {
  const dt = Math.min(0.1, (now - clock.last) / 1000);
  clock.last = now;
  frameTimes.push(dt);
  if (frameTimes.length > 60) frameTimes.shift();
  if (!state.freeze) {
    clock.time += dt;
    for (const mixer of mixers) mixer.update(dt);
  }
  controls.update(dt);
  shared.uTime.value = clock.time;
  shared.uCam.value.copy(camera.position);
  renderer.getDrawingBufferSize(size);
  shared.uScale.value = (size.y * camera.projectionMatrix.elements[5]!) / 2;
  const shimmerOn =
    layers !== null && state.lava.on && state.lava.heat === true;
  layers?.firelight.update(
    clock.time,
    state.lava.on && state.lava.firelight === true,
  );
  if (shimmerOn) {
    shimmerTarget.current = layers!.shimmer.frame;
    post.render(renderer, scene, camera, controls.target);
    shimmerTarget.current = null;
    layers!.shimmer.finish(renderer, camera, post.target.depthTexture!, () =>
      toTarget(null),
    );
  } else {
    post.render(renderer, scene, camera, controls.target);
  }
  requestAnimationFrame(draw);
}

setInterval(() => {
  const mean =
    frameTimes.reduce((s, x) => s + x, 0) / Math.max(1, frameTimes.length);
  fpsEl.textContent = mean > 0 ? `${Math.round(1 / mean)} fps` : "";
}, 500);

// ---------------------------------------------------------------------------------------------
// The panel

const optionsEl = document.getElementById("options")!;
const presetsEl = document.getElementById("presets")!;
const pickEl = document.getElementById("pick")!;

function sliderHtml(id: string, sl: Slider): string {
  return `<label class="slider"><span>${sl.label}</span><output id="${id}-${sl.key}-out"></output>
    <input type="range" id="${id}-${sl.key}" data-option="${id}" data-key="${sl.key}" min="${sl.min}" max="${sl.max}" step="${sl.step}"></label>`;
}

optionsEl.innerHTML = OPTIONS.map(
  (o, i) => `
  <article class="card" id="card-${o.id}">
    <header>
      <span class="n" aria-hidden="true">${i + 1}</span>
      <h3>${o.name}</h3>
      <label class="switch"><input type="checkbox" id="${o.id}-on" data-option="${o.id}" data-key="on"><span class="track"><span class="knob"></span></span><span class="state"></span></label>
    </header>
    <p>${o.what}</p>
    ${(o.toggles ?? []).map((t) => `<label class="check"><input type="checkbox" id="${o.id}-${t.key}" data-option="${o.id}" data-key="${t.key}"> ${t.label}</label>`).join("")}
    ${o.sliders.map((sl) => sliderHtml(o.id, sl)).join("")}
  </article>`,
).join("");

presetsEl.innerHTML = PRESETS.map(
  (p, i) => `<button type="button" data-preset="${i}">${p.name}</button>`,
).join("");

function sync(): void {
  for (const o of OPTIONS) {
    const s = state[o.id];
    const on = document.getElementById(`${o.id}-on`) as HTMLInputElement;
    on.checked = s.on;
    on.closest(".switch")!.querySelector(".state")!.textContent = s.on
      ? "On"
      : "Off";
    document.getElementById(`card-${o.id}`)!.classList.toggle("off", !s.on);
    for (const t of o.toggles ?? []) {
      (
        document.getElementById(`${o.id}-${t.key}`) as HTMLInputElement
      ).checked = s[t.key] === true;
      if (t.slider !== undefined)
        document
          .getElementById(`${o.id}-${t.slider}`)!
          .closest(".slider")!
          .classList.toggle("off", s[t.key] !== true);
    }
    for (const sl of o.sliders) {
      const input = document.getElementById(
        `${o.id}-${sl.key}`,
      ) as HTMLInputElement;
      input.value = String(s[sl.key]);
      document.getElementById(`${o.id}-${sl.key}-out`)!.textContent = sl.show(
        s[sl.key] as number,
      );
    }
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-camera]"))
    b.setAttribute("aria-pressed", String(b.dataset.camera === state.camera));
  (document.getElementById("units") as HTMLInputElement).checked = state.units;
  (document.getElementById("freeze") as HTMLInputElement).checked =
    state.freeze;
  (document.getElementById("wind") as HTMLInputElement).value = String(
    state.wind,
  );
  document.getElementById("wind-out")!.textContent =
    `${state.wind.toFixed(2)}/s`;
  pickEl.textContent = summary();
  apply();
  save();
}

/** The choice in words, to paste back into the conversation. */
function summary(): string {
  const on = OPTIONS.map((o, i) => ({ o, i })).filter(
    ({ o }) => state[o.id].on,
  );
  if (on.length === 0) return "Nothing: Mordor as it is today.";
  const lines = on.map(({ o, i }) => {
    const s = state[o.id];
    const parts = o.sliders
      .filter(
        (sl) => o.id !== "lava" || sl.key !== "shimmer" || s.heat === true,
      )
      .map((sl) => `${sl.label.toLowerCase()} ${sl.show(s[sl.key] as number)}`);
    for (const t of o.toggles ?? [])
      parts.push(
        `${t.label.toLowerCase()} ${s[t.key] === true ? "on" : "off"}`,
      );
    return `${i + 1}. ${o.name}: ${parts.join(", ")}`;
  });
  return `Mordor motes: ${lines.join("; ")}; wind ${state.wind.toFixed(2)}/s.`;
}

document.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  const option = input.dataset.option as Option["id"] | undefined;
  if (option !== undefined) {
    const key = input.dataset.key!;
    state[option][key] =
      input.type === "checkbox" ? input.checked : Number(input.value);
  } else if (input.id === "units") state.units = input.checked;
  else if (input.id === "freeze") state.freeze = input.checked;
  else if (input.id === "wind") state.wind = Number(input.value);
  else return;
  sync();
});

document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (button === null) return;
  if (button.dataset.preset !== undefined) {
    const preset = PRESETS[Number(button.dataset.preset)]!;
    const keep = {
      camera: state.camera,
      units: state.units,
      freeze: state.freeze,
    };
    state = { ...defaults(preset.on), ...keep };
    preset.tweak?.(state);
    sync();
  } else if (button.dataset.camera !== undefined) {
    state.camera = button.dataset.camera as CameraName;
    frame(state.camera);
    sync();
  } else if (button.id === "copy") {
    navigator.clipboard.writeText(summary()).then(
      () => (button.textContent = "Copied"),
      () => (button.textContent = "Select the text to copy it"),
    );
    setTimeout(() => (button.textContent = "Copy"), 1800);
  }
});

// ---------------------------------------------------------------------------------------------

frame(state.camera);
sync();
resize();
requestAnimationFrame(draw);
void Promise.all([
  loadArena().then(() => {
    statusEl.hidden = true;
    apply();
  }),
  placeUnits(),
]).catch((error: unknown) => {
  statusEl.textContent = "The arena didn’t load.";
  console.error(error);
});

declare global {
  interface Window {
    /** For render.mjs: sets the state and the time, and draws. */
    study: {
      set(next: Partial<State>): void;
      ready(): boolean;
      seconds(t: number): void;
    };
  }
}
window.study = {
  set(next) {
    const merged = { ...state, ...next };
    for (const o of OPTIONS) merged[o.id] = { ...state[o.id], ...next[o.id] };
    state = merged;
    if (next.camera !== undefined) frame(next.camera);
    sync();
  },
  ready: () => layers !== null && mixers.length > 0,
  seconds(t) {
    clock.time = t;
  },
};
