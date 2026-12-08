// Renders the menu's key art (docs/server-spec.md section 10, Menu), in the page that
// art/key-art/key-art.mjs opens in headless Chromium: heroes of the Fellowship at 3★ standing before
// the Balrog, from the game's own models, loaded the way the game does (src/models.ts), so they have
// their livery and trim. The camera looks up at them a little, a warm key light from the front left,
// fire behind the Balrog and a cold rim light; the figures stand on a clear background with their
// shadows, cropped to what is drawn: the menu draws the sky and the glow behind them.

import * as THREE from 'three';
import type { UnitState } from '@lotr-tactics/sim';
import { copyModel, loadModels } from '../../src/models.js';

type Figure = { readonly id: UnitState['unitId']; readonly star: 1 | 2 | 3; readonly at: readonly [number, number]; readonly turn?: number; readonly scale?: number };

/** Who stands where, in board units with +z towards the camera, turned in radians and scaled from their star level's size. */
const FIGURES: readonly Figure[] = [
  { id: 'balrog', star: 1, at: [0.2, -5], scale: 1.7 },
  { id: 'gandalf', star: 3, at: [0, 0.6] },
  { id: 'aragorn', star: 3, at: [-1.9, 0], turn: 0.3 },
  { id: 'legolas', star: 3, at: [1.9, -0.1], turn: -0.3 },
  { id: 'gimli', star: 3, at: [-1.05, 1.5], turn: 0.2 },
  { id: 'frodo', star: 3, at: [0.95, 1.7], turn: -0.2 },
  { id: 'eowyn', star: 3, at: [-3.4, -0.9], turn: 0.5 },
];

/** The render's size before it is cropped to what is drawn, in pixels. */
const WIDTH = 3200;
const HEIGHT = 1800;
/** Clear pixels kept round what is drawn when cropping. */
const MARGIN = 32;

const canvas = document.getElementById('key-art') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.setClearColor(0x000000, 0);
loadModels();

function lights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0x7f95c0, 0x2a160a, 0.55));
  const key = new THREE.DirectionalLight(0xffd9a0, 2.4);
  key.position.set(-5, 7, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 80 });
  key.shadow.bias = -0.0005;
  scene.add(key);
  const fire = new THREE.DirectionalLight(0xff7a2a, 7);
  fire.position.set(2, 4, -8);
  scene.add(fire);
  const rim = new THREE.DirectionalLight(0x6d8cff, 1.6);
  rim.position.set(8, 3, -4);
  scene.add(rim);
  const glow = new THREE.PointLight(0xff6a20, 40, 12, 2);
  glow.position.set(0, 2.5, -3.5);
  scene.add(glow);
  const crown = new THREE.PointLight(0xffb060, 25, 8, 2);
  crown.position.set(0.2, 5.5, -3.8);
  scene.add(crown);
}

/** Waits for each figure's model, then renders them and returns the image cropped to what is drawn, as a WebP data URL. */
async function keyArt(quality: number): Promise<string> {
  const copies = [];
  for (const figure of FIGURES) {
    let copy = copyModel(figure.id, figure.star);
    for (let i = 0; i < 600 && copy === null; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      copy = copyModel(figure.id, figure.star);
    }
    if (copy === null) throw new Error(`No model for ${figure.id} at ${figure.star}★`);
    copies.push({ figure, copy });
  }
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1a0a05, 13, 30);
  lights(scene);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  for (const { figure, copy } of copies) {
    copy.object.position.set(figure.at[0], 0, figure.at[1]);
    copy.model.rotation.y = figure.turn ?? 0;
    copy.object.scale.setScalar(figure.scale ?? 1);
    copy.object.traverse((part) => {
      if ((part as THREE.Mesh).isMesh) part.castShadow = part.receiveShadow = true;
    });
    scene.add(copy.object);
  }
  const camera = new THREE.PerspectiveCamera(26, WIDTH / HEIGHT, 0.1, 500);
  camera.position.set(0, 1, 12.5);
  camera.lookAt(0, 1.9, 0);
  renderer.render(scene, camera);
  return crop(quality);
}

/** The render cropped to its drawn pixels, with a margin, as a WebP data URL. */
function crop(quality: number): string {
  const flat = document.createElement('canvas');
  flat.width = WIDTH;
  flat.height = HEIGHT;
  const context = flat.getContext('2d')!;
  context.drawImage(canvas, 0, 0);
  const alpha = context.getImageData(0, 0, WIDTH, HEIGHT).data;
  let [left, top, right, bottom] = [WIDTH, HEIGHT, 0, 0];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (alpha[(y * WIDTH + x) * 4 + 3]! < 8) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  left = Math.max(0, left - MARGIN);
  top = Math.max(0, top - MARGIN);
  right = Math.min(WIDTH - 1, right + MARGIN);
  bottom = Math.min(HEIGHT - 1, bottom + MARGIN);
  const out = document.createElement('canvas');
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext('2d')!.drawImage(flat, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/webp', quality);
}

Object.assign(window, { keyArt });
