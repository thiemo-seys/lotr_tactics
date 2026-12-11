// Draws roster slice D's poison that poisons.ts says is live (docs/viewer-spec.md section 5, Poison and
// Wounded): drops of venom gathering at a poisoned unit's chest and falling to the ground, each
// leaving a small ring where it lands, or under reduced motion a still bead at the chest. Part of
// FxView (fx.ts): its glows and sparks are FxView's shared layers, and its drops, their rims and the
// rings are layers FxView begins, ends and disposes with the rest, so a frame adds no draw call for a
// unit that isn't poisoned and allocates nothing.

import * as THREE from 'three';
import { hash } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits } from './fx-types.js';
import { FORWARD, Layer, UP, flatOn, faceted, paint } from './fx-parts.js';
import type { MutablePoint, Playback } from './playback.js';
import { POISON_LOOKS } from './poison-looks.js';
import type { DropState } from './poisons.js';

/** How many drops, and rings, can be on screen at once; more are left out. */
const CAPACITY = 96;

/** A teardrop one unit tall about its middle, its point up, in six facets round. */
function teardrop(): THREE.BufferGeometry {
  const profile = [
    [0, -0.5],
    [0.26, -0.44],
    [0.36, -0.26],
    [0.34, -0.04],
    [0.2, 0.2],
    [0, 0.5],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 6);
}

export class PoisonView {
  /** The drops: faceted, lit like the models, in the venom's dark green. */
  private readonly drops: Layer;
  /** A pale rim round each, its back faces a little larger, so the drop's shape reads on any ground. */
  private readonly rims: Layer;
  /** The ring each leaves where it lands, flat on the ground. */
  private readonly rings: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  /** Turns a drop's point to the top of the screen, so its shape reads from the camera's height. */
  private readonly upright = new THREE.Quaternion();
  private readonly up = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly drop: DropState = { fall: 0, size: 0, ring: -1 };

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
  ) {
    const shape = teardrop();
    this.rims = new Layer(shape.clone(), new THREE.MeshBasicMaterial({ side: THREE.BackSide }), CAPACITY, 8);
    this.drops = new Layer(shape, faceted({ emissive: 0x16220a, roughness: 0.35 }), CAPACITY, 9);
    const { width } = POISON_LOOKS.ring;
    this.rings = new Layer(flatOn(new THREE.RingGeometry(1 - width, 1, 12)), paint({ side: THREE.DoubleSide }), CAPACITY, 2, true);
    this.layers = [this.rims, this.drops, this.rings];
  }

  /** Fills the layers from the poisons live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const poisons = fx.poisons;
    // Towards the camera and to its right, along the ground, inside the turned group.
    this.toCamera.copy(FORWARD).applyQuaternion(this.billboard).setY(0).normalize();
    this.side.set(1, 0, 0).applyQuaternion(this.billboard).setY(0).normalize();
    this.upright.setFromUnitVectors(UP, this.up.copy(UP).applyQuaternion(this.billboard));
    const { ahead, spread, size, rimScale, colour, rim, glowColour, glow } = POISON_LOOKS.drop;
    for (let n = 0; n < poisons.drips.length; n++) {
      const drip = poisons.drips[n]!;
      if (time < drip.start || time >= drip.end) continue;
      const { x, z } = playback.positionInto(this.at, drip.unit, Math.min(time, drip.died));
      const chest = units.chest(drip.unit);
      if (poisons.still) {
        // A still bead of venom at the chest, a little towards the camera.
        const grow = poisons.beadSize(drip, time);
        if (grow <= 0.001) continue;
        this.p.set(x, chest, z).addScaledVector(this.toCamera, ahead);
        this.put(this.p, POISON_LOOKS.bead.size * grow, colour, rim, rimScale);
        continue;
      }
      const last = poisons.lastDrop(drip, time);
      for (let k = poisons.firstDrop(drip, time); k <= last; k++) {
        if (!poisons.dropInto(this.drop, drip, k, time)) continue;
        // Each drop gathers at its own spot across the chest, to one side and then the other.
        const across = (k % 2 === 0 ? 1 : -1) * spread * (0.55 + 0.45 * hash(drip.unit * 131 + k, 7));
        this.p.set(x, chest, z).addScaledVector(this.toCamera, ahead).addScaledVector(this.side, across);
        const ground = POISON_LOOKS.ring.ground;
        if (this.drop.ring < 0) {
          this.p.y = chest + (ground + size / 2 - chest) * this.drop.fall;
          this.put(this.p, size * this.drop.size, colour, rim, rimScale);
          // A faint sickly glow behind it as it gathers.
          if (this.drop.fall === 0) this.glow(this.p, glow * this.drop.size, glowColour, 0.5 * this.drop.size);
        } else {
          this.ring(this.p.setY(ground), this.drop.ring, drip.unit * 131 + k, time < drip.died ? 1 : 0.5);
        }
      }
    }
  }

  /** A drop, its point to the top of the screen, `height` tall, with its pale rim round it. */
  private put(at: THREE.Vector3, height: number, colour: number, rim: number, rimScale: number): void {
    if (height <= 0.001) return;
    this.matrix.compose(at, this.upright, this.s.set(height * 0.9, height, height * 0.9));
    this.drops.put(this.matrix, this.colour.setHex(colour));
    this.matrix.compose(at, this.upright, this.s.set(height * 0.9 * rimScale, height * (1 + (rimScale - 1) * 0.6), height * 0.9 * rimScale));
    this.rims.put(this.matrix, this.colour.setHex(rim));
  }

  /** A drop's ring on the ground, spreading and fading, with a few tiny splashes round it. */
  private ring(at: THREE.Vector3, share: number, seed: number, strength: number): void {
    const { size, sparks, spark } = POISON_LOOKS.ring;
    const r = size * (0.3 + 0.7 * (1 - (1 - share) ** 2));
    const fade = (1 - share) * strength;
    this.q.identity();
    this.matrix.compose(at, this.q, this.s.set(r, 1, r));
    this.rings.put(this.matrix, this.colour.setHex(POISON_LOOKS.drop.rim), 0.85 * fade);
    for (let i = 0; i < sparks; i++) {
      const angle = ((i + hash(seed, i)) / sparks) * Math.PI * 2;
      const out = r * 0.9;
      this.a.set(at.x + Math.cos(angle) * out, at.y + 0.12 * Math.sin(Math.PI * share), at.z + Math.sin(angle) * out);
      this.matrix.compose(this.a, this.q, this.s.setScalar(spark * (1 - share)));
      this.shared.sparks.put(this.matrix, this.colour.setHex(POISON_LOOKS.drop.glowColour).multiplyScalar(fade));
    }
  }

  private glow(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.billboard, this.s.setScalar(size));
    this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
