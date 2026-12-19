import '@fontsource/cinzel/latin-700.css';
import '@fontsource-variable/inter/wght.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ATTACKS, MOVEMENT, TICKS_PER_SECOND, fromOffset, toTicks } from '@lotr-tactics/sim';
import { Animator } from '../../src/animator.ts';
import { fightPoseInto, newPose } from '../../src/animation.ts';
import { Playback } from '../../src/playback.ts';
import { HEX_SPACING } from '../../src/layout.ts';
import { liveryOf } from '../../src/livery.ts';
import { starColour } from '../../src/stars.ts';
import { softwareStage } from './software.mjs';
import { ARENAS } from '../../src/look.ts';

const step = toTicks(MOVEMENT.secondsPerHex);
const attack = 2 * step;
const hit = attack + toTicks(ATTACKS.meleeHitSeconds);
const hex = col => fromOffset({ col, row: 3 });
const fight = {
  state: { units: [undefined, { hex: hex(4) }] },
  events: [
    { type: 'move', unit: 0, tick: 0, arriveTick: step, from: hex(1), to: hex(2) },
    { type: 'move', unit: 0, tick: step, arriveTick: attack, from: hex(2), to: hex(3) },
    { type: 'attack', unit: 0, tick: attack, hitTick: hit, target: 1, ranged: false },
  ],
};
const playback = new Playback(fight);
const query = selector => document.querySelector(selector);
const slider = query('input');
const play = query('#play');
const impact = query('#impact');
const lunge = query('#lunge');
let mode = 'full';
let angle = 'three';
let speed = 1;
let showLunge = true;
let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let start = 0;
let end = 0;
let tick = 0;
let last = 0;

function track(scene) {
  const tiles = new THREE.Group();
  scene.add(tiles);
  const slab = new THREE.CylinderGeometry(0.99, 0.98, 0.13, 6);
  const edge = new THREE.EdgesGeometry(slab);
  const stone = new THREE.MeshStandardMaterial({ color: 0x586269, roughness: 0.92 });
  const rim = new THREE.LineBasicMaterial({ color: 0x899297 });
  for (let i = -4; i <= 2; i++) {
    const tile = new THREE.Mesh(slab, stone);
    tile.add(new THREE.LineSegments(edge, rim));
    tile.position.set(i * HEX_SPACING, -0.065, 0);
    tile.receiveShadow = true;
    tiles.add(tile);
  }
  return tiles;
}

function stageRenderer(canvas, scene, camera) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) return softwareStage(canvas, scene, camera);
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const size = new THREE.Vector2();
  return (w, h) => {
    renderer.getSize(size);
    if (w !== size.x || h !== size.y) renderer.setSize(w, h, false);
    renderer.render(scene, camera);
  };
}

async function stage(canvas, path, variant) {
  const { scene: model, animations } = await new GLTFLoader().loadAsync(path);
  const clips = Object.fromEntries(animations.map(clip => [clip.name, clip]));
  const lengths = Object.fromEntries(animations.map(clip => [clip.name, clip.duration]));
  const animator = new Animator(model, clips, lengths);
  const pose = newPose();
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  const tiles = track(scene);
  model.rotation.y = Math.PI / 2;
  model.traverse(part => {
    if (!part.isMesh) return;
    part.castShadow = true;
    for (const mat of [part.material].flat()) {
      if (mat.name === 'team') mat.color.setHex(liveryOf('orc-grunt'));
      if (mat.name === 'trim') mat.color.setHex(starColour('trim', 1));
    }
  });
  scene.add(model);
  const light = ARENAS.ruins.lights;
  const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity);
  sun.position.set(...light.sunFrom);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
  sun.shadow.normalBias = 0.012;
  const rim = new THREE.DirectionalLight(0xffdb96, 2.4);
  rim.position.set(1, 3, -4);
  const fill = new THREE.DirectionalLight(0xc0e1ff, 1.25);
  fill.position.set(4, 3, 5);
  scene.add(new THREE.HemisphereLight(light.sky, light.ground, light.ambient), sun, rim, fill);
  const render = stageRenderer(canvas, scene, camera);

  function frame() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const half = Math.max(1.35, 1.03 * w / h);
    camera.left = -half;
    camera.right = half;
    camera.top = half * h / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    const [x, y, z] = { side: [0, 1, 9], three: [5, 3, 8], board: [0, 9, 9] }[angle];
    const focus = mode === 'move' ? 0.05 : showLunge ? 0.52 : 0.27;
    camera.position.set(x + focus, y + 0.65, z);
    camera.lookAt(focus, 0.65, 0);
    tiles.position.x = playback.position(0, attack).x - playback.position(0, tick).x;
    model.position.x = showLunge ? playback.lungeOffset(0, tick).x : 0;
    fightPoseInto(pose, playback, 0, lengths, tick);
    if (pose.clip === 'attack' && (!variant || mode !== 'full')) {
      pose.fromClip = null;
      pose.weight = 1;
    }
    animator.pose(pose);
    render(w, h);
  }

  return frame;
}

function choose(group, change) {
  const buttons = query(group).querySelectorAll('button');
  for (const button of buttons) button.onclick = () => {
    for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
    change(button.value);
  };
}

async function setup() {
  const paths = ['./original.glb', '/models/orc-grunt.glb', './sweep.glb'];
  const stages = await Promise.all([...document.querySelectorAll('canvas')].map((canvas, i) => stage(canvas, paths[i], i > 0)));
  query('#status').hidden = true;
  query('.transport').hidden = false;

  function draw() {
    for (const render of stages) render();
    slider.value = String(tick - start);
    query('output').value = `Tick ${Math.floor(tick - start)} / ${end - start}`;
    play.textContent = playing ? 'Pause' : 'Play';
  }

  function sequence(value) {
    mode = value;
    start = mode === 'move' ? step : mode === 'attack' ? attack : 0;
    end = mode === 'move' ? attack : attack + TICKS_PER_SECOND;
    tick = start;
    slider.max = String(end - start);
    impact.hidden = lunge.hidden = mode === 'move';
    draw();
  }

  function advance(now) {
    if (playing && last) {
      tick += Math.min(0.1, (now - last) / 1000) * TICKS_PER_SECOND * speed;
      if (tick >= end) tick = start + (tick - start) % (end - start);
      draw();
    }
    last = now;
    window.requestAnimationFrame(advance);
  }

  choose('#mode', sequence);
  choose('#angle', value => { angle = value; draw(); });
  choose('#rate', value => { speed = Number(value); });
  play.onclick = () => { playing = !playing; draw(); };
  lunge.onclick = () => {
    showLunge = !showLunge;
    lunge.setAttribute('aria-pressed', String(showLunge));
    draw();
  };
  impact.onclick = () => { playing = false; tick = hit; draw(); };
  slider.oninput = () => {
    playing = false;
    tick = Math.min(end - 0.001, start + Number(slider.value));
    draw();
  };
  window.addEventListener('resize', draw);
  sequence(mode);
  window.requestAnimationFrame(advance);
}

setup().catch(error => {
  query('#status').textContent = `Could not load the study. ${error.message}`;
});
