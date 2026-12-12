import * as THREE from 'three';
import { hash } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits } from './fx.js';
import { FORWARD, Layer, UP, faceted, paint } from './fx-parts.js';
import { GRACE_LOOKS } from './grace-looks.js';
import type { GemState, Graces } from './graces.js';
import type { MutablePoint, Playback } from './playback.js';

const CAPACITY = 24;

export class GraceView {
  private readonly settings: Layer;
  private readonly settingEdges: Layer;
  private readonly gems: Layer;
  readonly layers: readonly Layer[];

  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly toCamera = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly gem: GemState = { grow: 0, glint: 0 };

  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
  ) {
    const { arc } = GRACE_LOOKS.gem;
    const crescent = (inner: number, outer: number) => new THREE.RingGeometry(inner, outer, 18, 1, Math.PI * 1.5 - arc / 2, arc);
    this.settingEdges = new Layer(crescent(0.5, 1.12), paint({ side: THREE.DoubleSide }), CAPACITY, 7, true);
    this.settings = new Layer(crescent(0.62, 1), paint({ side: THREE.DoubleSide }), CAPACITY, 8, true);
    this.gems = new Layer(new THREE.OctahedronGeometry(1, 0), faceted({ emissive: 0xb4c4dc }), CAPACITY, 9);
    this.layers = [this.settingEdges, this.settings, this.gems];
  }

  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const g = fx.graces;
    this.toCamera.copy(FORWARD).applyQuaternion(this.billboard);
    this.side.set(1, 0, 0).applyQuaternion(this.billboard);
    this.up.copy(UP).applyQuaternion(this.billboard);
    this.drawGems(g, playback, units, time);
    this.drawFalls(g, playback, units, time);
    this.drawSaves(g, playback, units, time);
  }

  private drawGems(g: Graces, playback: Playback, units: FxUnits, time: number): void {
    const { colour, edge, shine, size, gem: across, ahead, glow } = GRACE_LOOKS.gem;
    for (let n = 0; n < g.gems.length; n++) {
      const mark = g.gems[n]!;
      if (time < mark.start || time >= mark.end) continue;
      const { grow, glint } = g.gemInto(this.gem, mark, time);
      if (grow <= 0.001) continue;
      this.chest(playback, units, mark.unit, time).addScaledVector(this.toCamera, ahead);
      const scale = size * (0.5 + 0.5 * grow);
      this.matrix.compose(this.p, this.billboard, this.s.setScalar(scale));
      this.settingEdges.put(this.matrix, this.colour.setHex(edge), 0.85 * grow);
      this.settings.put(this.matrix, this.colour.setHex(colour), 0.95 * grow);
      this.a.copy(this.p).addScaledVector(this.up, -0.1 * scale);
      const g2 = across * (0.5 + 0.5 * grow);
      this.matrix.compose(this.a, this.billboard, this.s.set(g2 * 0.75, g2, g2 * 0.6));
      this.gems.put(this.matrix, this.colour.setHex(shine));
      this.glow(this.a, glow * grow, shine, glint * grow);
    }
  }

  private drawFalls(g: Graces, playback: Playback, units: FxUnits, time: number): void {
    const { from, tail, width, glow } = GRACE_LOOKS.fall;
    for (let n = 0; n < g.falls.length; n++) {
      const fall = g.falls[n]!;
      const share = g.fallShare(fall, time);
      if (share < 0) continue;
      this.chest(playback, units, fall.unit, time);
      const head = from * (1 - share * share);
      const fade = 1 - Math.max(0, share - 0.7) / 0.3;
      this.a.copy(this.p).setY(this.p.y + head);
      this.b.copy(this.p).setY(this.p.y + Math.min(from, head + tail));
      this.segment(this.a, this.b, width, fall.colour, 1.2 * fade);
      this.glow(this.a, glow, fall.colour, 1.3 * fade);
    }
  }

  private drawSaves(g: Graces, playback: Playback, units: FxUnits, time: number): void {
    const { rays, length, width, colour, sparks, spread, spark, flash } = GRACE_LOOKS.save;
    for (let n = 0; n < g.saves.length; n++) {
      const save = g.saves[n]!;
      const share = g.burstShare(save, time);
      if (share < 0) continue;
      this.chest(playback, units, save.unit, time).addScaledVector(this.toCamera, 0.2);
      const strength = (1 - share) ** 1.5;
      const out = 0.15 + 0.85 * (1 - (1 - share) ** 3);
      this.glow(this.p, flash * (0.5 + 0.5 * out), colour, 1.6 * strength);
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2 + Math.PI / rays;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        this.d.copy(this.side).multiplyScalar(c).addScaledVector(this.up, s);
        this.a.copy(this.p).addScaledVector(this.d, 0.12 + 0.35 * length * out * 0.5);
        this.b.copy(this.p).addScaledVector(this.d, 0.12 + length * out * (i % 2 === 0 ? 1 : 0.7));
        this.segment(this.a, this.b, width * (1 - 0.5 * share), colour, 1.4 * strength);
      }
      for (let i = 0; i < sparks; i++) {
        const angle = ((i + 0.6 * hash(save.seed, i)) / sparks) * Math.PI * 2;
        const r = 0.2 + spread * out;
        this.d.set(this.p.x + Math.cos(angle) * r, this.p.y - 0.25 * share * share + 0.08 * Math.sin(angle * 2), this.p.z + Math.sin(angle) * r);
        this.spark(this.d, 0.05 * (1 - 0.6 * share), spark, strength);
      }
    }
  }

  private chest(playback: Playback, units: FxUnits, unit: number, time: number): THREE.Vector3 {
    const { x, z } = playback.positionInto(this.at, unit, time);
    return this.p.set(x, units.chest(unit), z);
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

  private segment(a: THREE.Vector3, b: THREE.Vector3, radius: number, colour: number, strength: number): void {
    this.d.subVectors(b, a);
    const length = this.d.length();
    if (length < 1e-4 || strength <= 0.001) return;
    this.q.setFromUnitVectors(UP, this.d.divideScalar(length));
    this.mid.copy(a).lerp(b, 0.5);
    this.matrix.compose(this.mid, this.q, this.s.set(radius, length, radius));
    this.shared.lines.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
