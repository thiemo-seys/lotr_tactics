// Draws roster slice C's Grace and the save that graces.ts says are live (docs/viewer-spec.md section
// 5, Grace and the save): the Evenstar's gem at a unit's chest, the fall of light as Grace lands, and
// the save's burst of rays and ring of sparks. Part of FxView (fx.ts): its glows, sparks and lines are
// FxView's own layers, and its gems and settings are layers FxView begins, ends and disposes with the
// rest, so a frame adds no draw call for a mark that isn't on screen and allocates nothing.

import * as THREE from 'three';
import { hash } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits } from './fx.js';
import { FORWARD, Layer, UP, faceted, paint } from './fx-parts.js';
import { GRACE_LOOKS } from './grace-looks.js';
import type { GemState, Graces } from './graces.js';
import type { MutablePoint, Playback } from './playback.js';

/** How many gems can be on screen at once; more are left out. */
const CAPACITY = 24;

export class GraceView {
  /** The crescent setting, open at the top, painted over its darker edge, facing the camera. */
  private readonly settings: Layer;
  private readonly settingEdges: Layer;
  /** The gem in it: faceted, lit like the models, and bright. */
  private readonly gems: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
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

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
  ) {
    const { arc } = GRACE_LOOKS.gem;
    // A ring in the plane facing +z, its gap at the top, so it cradles the gem as a crescent.
    const crescent = (inner: number, outer: number) => new THREE.RingGeometry(inner, outer, 18, 1, Math.PI * 1.5 - arc / 2, arc);
    this.settingEdges = new Layer(crescent(0.5, 1.12), paint({ side: THREE.DoubleSide }), CAPACITY, 7, true);
    this.settings = new Layer(crescent(0.62, 1), paint({ side: THREE.DoubleSide }), CAPACITY, 8, true);
    this.gems = new Layer(new THREE.OctahedronGeometry(1, 0), faceted({ emissive: 0xb4c4dc }), CAPACITY, 9);
    this.layers = [this.settingEdges, this.settings, this.gems];
  }

  /** Fills the layers from the marks live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const g = fx.graces;
    // The camera's frame inside the turned group: towards it, and its right and up.
    this.toCamera.copy(FORWARD).applyQuaternion(this.billboard);
    this.side.set(1, 0, 0).applyQuaternion(this.billboard);
    this.up.copy(UP).applyQuaternion(this.billboard);
    this.drawGems(g, playback, units, time);
    this.drawFalls(g, playback, units, time);
    this.drawSaves(g, playback, units, time);
  }

  /** The gem in its crescent at the unit's chest, a little towards the camera, with its faint glinting glow. */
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
      // The gem sits in the crescent's cup, a tall diamond rising above its horns.
      this.a.copy(this.p).addScaledVector(this.up, -0.1 * scale);
      const g2 = across * (0.5 + 0.5 * grow);
      this.matrix.compose(this.a, this.billboard, this.s.set(g2 * 0.75, g2, g2 * 0.6));
      this.gems.put(this.matrix, this.colour.setHex(shine));
      this.glow(this.a, glow * grow, shine, glint * grow);
    }
  }

  /** A beam of light falling onto the unit as Grace lands, in the ability's colour, with a glow at its head. */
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

  /** The save: eight rays of white light bursting from the chest in the camera's plane, a ring of pale sparks, and a flash. */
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
        // Each ray's inner end leaves the chest a little behind its tip.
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

  /** Where a unit's chest is at `time`, into `this.p`. */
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

  /** A unit cylinder stretched from `a` to `b`, `radius` thick, in light. */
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
