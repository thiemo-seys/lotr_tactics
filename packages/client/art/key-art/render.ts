import * as THREE from 'three';
import type { UnitState } from '@lotr-tactics/sim';
import { copyModel, loadModels } from '../../src/models.js';

type Figure = { readonly id: UnitState['unitId']; readonly star: 1 | 2 | 3; readonly at: readonly [number, number]; readonly turn?: number; readonly scale?: number };

const FIGURES: readonly Figure[] = [
  { id: 'balrog', star: 1, at: [0.2, -5], scale: 1.7 },
  { id: 'gandalf', star: 3, at: [0, 0.6] },
  { id: 'aragorn', star: 3, at: [-1.9, 0], turn: 0.3 },
  { id: 'legolas', star: 3, at: [1.9, -0.1], turn: -0.3 },
  { id: 'gimli', star: 3, at: [-1.05, 1.5], turn: 0.2 },
  { id: 'frodo', star: 3, at: [0.95, 1.7], turn: -0.2 },
  { id: 'eowyn', star: 3, at: [-3.4, -0.9], turn: 0.5 },
];

type Light = { readonly colour: number; readonly intensity: number; readonly from: readonly [number, number, number] };
type Lights = {
  readonly exposure: number;
  readonly sky: { readonly colour: number; readonly ground: number; readonly intensity: number };
  readonly key: Light;
  readonly rims: readonly Light[];
  readonly glows: readonly (Light & { readonly distance: number })[];
  readonly fog: { readonly colour: number; readonly near: number; readonly far: number };
};

const LIGHTS: Lights = {
  exposure: 1.2,
  sky: { colour: 0x9fb0cc, ground: 0x222833, intensity: 0.9 },
  key: { colour: 0xd6e0f0, intensity: 2.3, from: [-5, 7, 8] },
  rims: [
    { colour: 0x7d9cff, intensity: 3.2, from: [8, 3, -4] },
    { colour: 0xe9c873, intensity: 2.2, from: [-7, 5, -5] },
  ],
  glows: [
    { colour: 0xffb45a, intensity: 10, from: [0, 2.5, -3.5], distance: 9 },
    { colour: 0xf3d27a, intensity: 8, from: [0.2, 5.5, -3.8], distance: 7 },
  ],
  fog: { colour: 0x232c38, near: 13.5, far: 23 },
};

const GRADE = { warmth: [0.97, 1.0, 1.04], saturation: 0.85 } as const;

const WIDTH = 3200;
const HEIGHT = 1800;
const MARGIN = 32;

const canvas = document.getElementById('key-art') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = LIGHTS.exposure;
renderer.shadowMap.enabled = true;
renderer.setClearColor(0x000000, 0);
loadModels();

function lights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(LIGHTS.sky.colour, LIGHTS.sky.ground, LIGHTS.sky.intensity));
  const key = new THREE.DirectionalLight(LIGHTS.key.colour, LIGHTS.key.intensity);
  key.position.set(...LIGHTS.key.from);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 80 });
  key.shadow.bias = -0.0005;
  scene.add(key);
  for (const rim of LIGHTS.rims) {
    const light = new THREE.DirectionalLight(rim.colour, rim.intensity);
    light.position.set(...rim.from);
    scene.add(light);
  }
  for (const glow of LIGHTS.glows) {
    const light = new THREE.PointLight(glow.colour, glow.intensity, glow.distance, 2);
    light.position.set(...glow.from);
    scene.add(light);
  }
}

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
  scene.fog = new THREE.Fog(LIGHTS.fog.colour, LIGHTS.fog.near, LIGHTS.fog.far);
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

function crop(quality: number): string {
  const flat = document.createElement('canvas');
  flat.width = WIDTH;
  flat.height = HEIGHT;
  const context = flat.getContext('2d')!;
  context.drawImage(canvas, 0, 0);
  const image = context.getImageData(0, 0, WIDTH, HEIGHT);
  const pixels = image.data;
  let [left, top, right, bottom] = [WIDTH, HEIGHT, 0, 0];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const at = (y * WIDTH + x) * 4;
      if (pixels[at + 3]! < 8) continue;
      grade(pixels, at);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  context.putImageData(image, 0, 0);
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

function grade(pixels: Uint8ClampedArray, at: number): void {
  const [r, g, b] = [0, 1, 2].map((i) => pixels[at + i]! * GRADE.warmth[i]!) as [number, number, number];
  const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  pixels[at] = grey + (r - grey) * GRADE.saturation;
  pixels[at + 1] = grey + (g - grey) * GRADE.saturation;
  pixels[at + 2] = grey + (b - grey) * GRADE.saturation;
}

Object.assign(window, { keyArt });
