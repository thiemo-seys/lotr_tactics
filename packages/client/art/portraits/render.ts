import * as THREE from 'three';
import { UNITS, type UnitId } from '@lotr-tactics/sim';
import { copyModel, loadModels, modelShader } from '../../src/models.js';
import { PORTRAIT_FRAMING } from './framing.js';

const TURN = 0.45;
const FOV = 24;
const SPAN = 2.7;
const LIFT = -0.05;
const RISE = 0.12;

const canvas = document.getElementById('portrait') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0);

const ids = Object.keys(UNITS) as UnitId[];
loadModels();

function lights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a2414, 1.3));
  const key = new THREE.DirectionalLight(0xffe2b0, 2.6);
  key.position.set(2.5, 4, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc070, 2.2);
  rim.position.set(-3, 3, -3);
  scene.add(rim);
}

function portrait(id: UnitId, size: number, quality: number): string | null {
  const copy = copyModel(id, 1);
  if (copy === null) return null;
  const scene = new THREE.Scene();
  lights(scene);
  scene.add(copy.object);
  copy.model.rotation.y = TURN;
  copy.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(copy.object);
  const framing = PORTRAIT_FRAMING[id] ?? {};
  const bone = (name: string) => copy.model.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()) ?? null;
  const head = bone('head');
  const hips = bone('hips');
  const torso = head !== null && hips !== null ? head.distanceTo(hips) : (box.max.y - box.min.y) / 2.6;
  const at = head ?? new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - torso, (box.min.z + box.max.z) / 2);
  const span = torso * SPAN * (framing.zoom ?? 1);
  at.y += torso * (LIFT + (framing.lift ?? 0));
  at.x += torso * (framing.shift ?? 0);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 100);
  const distance = span / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
  camera.position.set(at.x, at.y + distance * (framing.rise ?? RISE), at.z + distance);
  camera.lookAt(at);
  renderer.setSize(size, size, false);
  renderer.render(scene, camera);
  return canvas.toDataURL('image/webp', quality);
}

async function portraits(size: number, quality: number): Promise<Record<string, string>> {
  const waiting = () => ids.some((id) => modelShader(id, 1) === null);
  for (let i = 0; i < 600 && waiting(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  const out: Record<string, string> = {};
  for (const id of ids) {
    const url = portrait(id, size, quality);
    if (url !== null) out[id] = url;
  }
  return out;
}

Object.assign(window, { portraits, unitIds: ids });
