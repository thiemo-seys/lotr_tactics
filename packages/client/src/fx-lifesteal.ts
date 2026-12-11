// Draws the lifesteal that lifesteal.ts says is live (docs/viewer-spec.md section 5, Lifesteal): the
// ribbon of gold light each hit tears out of the unit struck into the unit that drinks it, with a glow
// at its head and one on the drinker as it arrives; for an ability's bite, shards torn out of the unit
// bitten towards the drinker, a flash on it, a red light on it and a gold one on the drinker; and the
// hunger, a faceted gold ring turning at the drinker's feet over a pool of light, brighter with each
// bite, with sparks rising from its feet as it is fed. Part of FxView (fx.ts): its glows, sparks and
// lines are FxView's own layers, its lights FxView's two, and its rings, halos and pools layers FxView
// begins, ends, compiles and disposes with the rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { hash, kick } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { CurveRibbon, Layer, UP, faceted, flatOn, glowTexture, light } from './fx-parts.js';
import type { HungerState, Lifesteal, Sip, SipState } from './lifesteal.js';
import { LIFESTEAL_LOOKS } from './lifesteal-looks.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many hungers can be on screen at once; more are left out. */
const CAPACITY = 8;

/** Just above the tiles' tops, under the other effects' marks (fx.ts, GROUND). */
const POOL = 0.03;
/** Where the ring floats, above the pool. */
const RING = 0.07;

export class LifestealView {
  /** The hungers' gold rings: faceted, lit like the models, fading by instance. */
  private readonly rings: Layer;
  /** A glow along each ring, brighter as it is fed. */
  private readonly halos: Layer;
  /** The pools of gold light under them. */
  private readonly pools: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly sip: SipState = { tail: 0, head: 0 };
  private readonly hunger: HungerState = { strength: 0, fed: 0, pulse: 0 };
  /** The ribbon being drawn, from the unit struck to the drinker. */
  private readonly curve: CurveRibbon;

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame; `lamp` lights the drinker and the unit bitten. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    this.curve = new CurveRibbon(shared.lines);
    const { radius } = LIFESTEAL_LOOKS.hunger;
    const ring = flatOn(new THREE.TorusGeometry(radius, 0.04, 6, 40));
    this.rings = new Layer(ring, faceted({ emissive: LIFESTEAL_LOOKS.colour, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.3, transparent: true, depthWrite: false }), CAPACITY, 4, true);
    this.halos = new Layer(flatOn(new THREE.TorusGeometry(radius, 0.09, 4, 40)), light(), CAPACITY, 5);
    this.pools = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: glowTexture() }), CAPACITY, 1);
    this.layers = [this.rings, this.halos, this.pools];
  }

  /** Fills the layers from the lifesteal live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const lifesteal = fx.lifesteal;
    for (let n = 0; n < lifesteal.sips.length; n++) this.drawSip(lifesteal, lifesteal.sips[n]!, playback, units, time);
    this.drawHungers(lifesteal, playback, time);
  }

  /** A sip's ribbon, the glows at its head and on the drinker, and for a bite its shards, flash and lights. */
  private drawSip(lifesteal: Lifesteal, sip: Sip, playback: Playback, units: FxUnits, time: number): void {
    if (time < sip.start || time >= sip.end) return;
    const { ribbon, bite, colour, core } = LIFESTEAL_LOOKS;
    const k = sip.bite ? 1 : ribbon.item;
    const curve = this.curve;
    const { x: tx, z: tz } = playback.positionInto(this.at, sip.unit, time);
    curve.b.set(tx, units.chest(sip.unit), tz);
    const { x: sx, z: sz } = playback.positionInto(this.at, sip.from, time);
    // From the chest of the unit struck, a little towards the drinker.
    curve.a.set(sx, units.chest(sip.from), sz);
    this.d.subVectors(curve.b, curve.a).setY(0);
    if (this.d.lengthSq() > 1e-6) curve.a.addScaledVector(this.d.normalize(), 0.2);
    const age = (time - sip.start) / T;
    const arrived = (time - sip.arrive) / T;
    // The glow on the drinker as it arrives, and its light.
    this.glow(curve.b, ribbon.arrive * k, core, 0.75 * kick(arrived, 0.35, 0.1));
    if (sip.bite) {
      this.glow(curve.a, bite.flash, bite.flashColour, kick(age, 0.2, 0.1));
      this.lamp(1, this.p.copy(curve.a).setY(curve.a.y + 0.3), bite.lightColour, bite.light * kick(age, 0.25, 0.08));
      this.lamp(0, this.p.copy(curve.b).setY(curve.b.y + 0.7), colour, bite.drink * kick(arrived, 0.4, 0.08));
    }
    if (lifesteal.still) return;
    const { tail, head } = lifesteal.sipInto(this.sip, sip, time);
    if (head > 0 && tail < 1) {
      curve.bend(ribbon.swing, ribbon.arc, sip.side).draw(tail, head, ribbon.segments, ribbon.width * k, colour, core, time / T);
      if (head < 1) this.glow(curve.point(head, this.p), ribbon.glow * k, 0xffffff, k);
    }
    if (!sip.bite || age >= bite.seconds) return;
    // Shards torn out of the unit bitten, flung towards the drinker and spreading.
    this.d.subVectors(curve.b, curve.a).normalize();
    for (let i = 0; i < bite.shards; i++) {
      const life = bite.seconds * (0.6 + 0.4 * hash(sip.seed, i));
      const s = age / life;
      if (s >= 1) continue;
      const a = (hash(sip.seed, i + 20) - 0.5) * 1.6;
      const speed = 2 + 2 * hash(sip.seed, i + 40);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const dx = this.d.x * cos - this.d.z * sin;
      const dz = this.d.x * sin + this.d.z * cos;
      const up = 0.3 + 0.9 * hash(sip.seed, i + 60);
      this.p.set(curve.a.x + dx * speed * age, curve.a.y + up * speed * age - 2 * age * age, curve.a.z + dz * speed * age);
      this.spark(this.p, (0.03 + 0.04 * hash(sip.seed, i + 80)) * (1 - s), i % 3 === 0 ? core : bite.shard, 1 - s);
    }
  }

  /** Each hunger's ring at its drinker's feet, while the drinker lives. */
  private drawHungers(lifesteal: Lifesteal, playback: Playback, time: number): void {
    const { hunger, colour, core } = LIFESTEAL_LOOKS;
    const seconds = time / T;
    for (let n = 0; n < lifesteal.hungers.length; n++) {
      const mark = lifesteal.hungers[n]!;
      const { strength: k, fed, pulse } = lifesteal.hungerInto(this.hunger, mark, time);
      const death = playback.history(mark.unit).death;
      if (k <= 0.001 || (death !== null && death <= time)) continue;
      const { x, z } = playback.positionInto(this.at, mark.unit, time);
      const still = lifesteal.still;
      const size = 0.85 + 0.15 * k + hunger.swell * pulse;
      this.q.setFromAxisAngle(UP, still ? 0 : seconds * hunger.turn);
      this.matrix.compose(this.p.set(x, RING + (still ? 0 : 0.04 * Math.sin(seconds * 3)), z), this.q, this.s.setScalar(size));
      this.rings.put(this.matrix, this.colour.setHex(0xffd36a).multiplyScalar(0.8 + 0.4 * fed), k);
      this.halos.put(this.matrix, this.colour.setHex(colour).multiplyScalar(k * (0.12 + 0.3 * fed + 0.6 * pulse)));
      this.matrix.compose(this.p.set(x, POOL, z), this.q.identity(), this.s.setScalar(hunger.pool));
      this.pools.put(this.matrix, this.colour.setHex(colour).multiplyScalar(k * (0.2 + 0.3 * fed + 0.4 * pulse)));
      this.lamp(0, this.p.set(x, 1.2, z), colour, 0.3 * k);
      // As it is fed, pale gold sparks rise from its feet.
      if (still || mark.arrivals.length < hunger.bites) continue;
      const fedAt = mark.arrivals[hunger.bites - 1]!;
      const age = (time - fedAt) / T;
      if (age < 0 || age >= 0.8) continue;
      for (let i = 0; i < hunger.sparks; i++) {
        const life = 0.5 + 0.3 * hash(fedAt, i);
        const s = age / life;
        if (s >= 1) continue;
        const a = hash(fedAt, i + 20) * Math.PI * 2;
        const out = 1 + 1.2 * hash(fedAt, i + 40);
        this.p.set(x + Math.cos(a) * out * age, 0.15 + 3 * age - age * age, z + Math.sin(a) * out * age);
        this.spark(this.p, (0.02 + 0.03 * hash(fedAt, i + 60)) * (1 - s), core, 1 - s);
      }
    }
  }

  private glow(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.billboard, this.s.setScalar(size));
    this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(Math.min(1.5, strength)));
  }

  private spark(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.q.identity(), this.s.setScalar(size));
    this.shared.sparks.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
