import type { UnitState } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { Layer } from './fx-parts.js';
import { UNIT_SHADOWS } from './look.js';
import { shadowShapeInto, type ShadowShape } from './shadow-shape.js';
import { isLarge } from './units.js';

const CAPACITY = 64;
const DRAW_ORDER = -0.5;

export interface Grounded {
  readonly group: THREE.Object3D;
  readonly unitId: UnitState['unitId'];
  readonly minor: boolean;
  readonly body: { readonly model: boolean };
}

const VERTEX = `
  varying vec2 vSpot;
  varying float vStrength;
  void main() {
    vSpot = uv * 2.0 - 1.0;
    vStrength = instanceColor.r;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = `
  uniform float darkness;
  uniform float core;
  varying vec2 vSpot;
  varying float vStrength;
  void main() {
    float fall = 1.0 - smoothstep(core, 1.0, length(vSpot));
    gl_FragColor = vec4(0.0, 0.0, 0.0, darkness * vStrength * fall);
  }
`;

export class GroundShadows {
  private readonly layer: Layer;
  private readonly at = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly size = new THREE.Vector3();
  private readonly strength = new THREE.Color();
  private readonly shape: ShadowShape = { radius: 0, strength: 0 };

  constructor() {
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { darkness: { value: UNIT_SHADOWS.darkness }, core: { value: UNIT_SHADOWS.core } },
      transparent: true,
      depthWrite: false,
    });
    this.layer = new Layer(new THREE.PlaneGeometry(2, 2), material, CAPACITY, DRAW_ORDER);
  }

  get mesh(): THREE.Object3D {
    return this.layer.mesh;
  }

  cast(unit: Grounded, opacity: number): void {
    if (!shown(unit.group)) return;
    unit.group.getWorldPosition(this.at);
    const { radius, strength } = shadowShapeInto(this.shape, this.at.y, isLarge(unit.unitId), unit.minor && !unit.body.model, opacity);
    if (strength <= 0) return;
    this.at.y = UNIT_SHADOWS.lift;
    this.matrix.compose(this.at, this.flat, this.size.setScalar(radius));
    this.layer.put(this.matrix, this.strength.setRGB(strength, strength, strength));
  }

  end(): void {
    this.layer.end();
    this.layer.begin();
  }
}

function shown(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node !== null; node = node.parent) if (!node.visible) return false;
  return true;
}
