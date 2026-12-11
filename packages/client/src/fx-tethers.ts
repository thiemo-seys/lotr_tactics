// Draws roster slice B's marks that tethers.ts says are live (docs/viewer-spec.md section 5, Pulls,
// drains, Despair and feeding): the pull's chain, the drain's wisp, the Despair circlet and the
// Sage's thread of light. Part of FxView (fx.ts): its glows, sparks and lines are FxView's own
// layers, and its chain links and circlets are layers FxView begins, ends and disposes with the rest,
// so a frame adds no draw call for a mark that isn't on screen and allocates nothing.

import * as THREE from 'three';
import { hash } from './easing.js';
import type { Effects } from './effects.js';
import type { FxUnits } from './fx.js';
import { Layer, UP, faceted, flatOn, paint } from './fx-parts.js';
import type { MutablePoint, Playback } from './playback.js';
import { TETHER_LOOKS } from './tether-looks.js';
import { SAGE_COLOUR, type FeedState, type Tethers } from './tethers.js';

/** How many pieces of each kind can be on screen at once; more are left out. */
const CAPACITY = { links: 120, circlets: 24 } as const;

/** FxView's layers the marks share: glows facing the camera, sparks, and lines of light. */
export interface SharedLayers {
  readonly glows: Layer;
  readonly sparks: Layer;
  readonly lines: Layer;
}

export class TetherView {
  /** The pull's chain links: faceted, lit like the models. */
  private readonly links: Layer;
  /** The Despair circlet, a ring with a gap, painted over its darker edge. */
  private readonly circlets: Layer;
  private readonly circletEdges: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly twist = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly circlet = { grow: 0, bob: 0 };
  private readonly feed: FeedState = { head: 0, strength: 0, burst: -1 };

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
  ) {
    this.links = new Layer(new THREE.OctahedronGeometry(1, 0), faceted({ emissive: 0x120c08 }), CAPACITY.links);
    const { gap } = TETHER_LOOKS.despair;
    const ring = (inner: number, outer: number) => flatOn(new THREE.RingGeometry(inner, outer, 14, 1, gap / 2, 2 * Math.PI - gap));
    this.circletEdges = new Layer(ring(0.66, 1.12), paint({ side: THREE.DoubleSide }), CAPACITY.circlets, 5, true);
    this.circlets = new Layer(ring(0.76, 1), paint({ side: THREE.DoubleSide }), CAPACITY.circlets, 6, true);
    this.layers = [this.links, this.circletEdges, this.circlets];
  }

  /** Fills the layers from the marks live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const t = fx.tethers;
    this.drawPulls(t, playback, units, time);
    this.drawWisps(t, playback, units, time);
    this.drawDespair(t, playback, units, time);
    this.drawFeeds(t, playback, units, time);
  }

  /** A pull's chain from the caster's hand to the unit's chest, over a thin line of light. */
  private drawPulls(t: Tethers, playback: Playback, units: FxUnits, time: number): void {
    const { links, link, width, dark, line, hand } = TETHER_LOOKS.pull;
    for (let n = 0; n < t.pulls.length; n++) {
      const pull = t.pulls[n]!;
      if (time < pull.start || time >= pull.end) continue;
      const reach = t.pullReach(pull, time);
      if (reach <= 0.001) continue;
      const from = playback.positionInto(this.at, pull.source, time);
      const facing = units.facing(pull.source);
      this.a.set(from.x + Math.sin(facing) * hand, units.chest(pull.source) + 0.1, from.z + Math.cos(facing) * hand);
      const to = playback.positionInto(this.at, pull.target, time);
      this.b.set(to.x, units.chest(pull.target), to.z).sub(this.a).multiplyScalar(reach).add(this.a);
      this.segment(this.shared.lines, this.a, this.b, line, pull.colour, 0.9);
      this.d.subVectors(this.b, this.a);
      const length = this.d.length();
      if (length < 1e-3) continue;
      this.q.setFromUnitVectors(UP, this.d.divideScalar(length));
      this.colour.setHex(pull.colour).multiplyScalar(dark);
      // As many links as fit, up to `links`, each turned a quarter about the chain from the last.
      const count = Math.min(links, Math.max(1, Math.round(length / link)));
      for (let i = 0; i < count; i++) {
        this.p.copy(this.a).addScaledVector(this.d, ((i + 0.5) / count) * length);
        this.twist.setFromAxisAngle(UP, i % 2 === 0 ? 0 : Math.PI / 2).premultiply(this.q);
        this.matrix.compose(this.p, this.twist, this.s.set(width, link * 0.55, width * 0.4));
        this.links.put(this.matrix, this.colour);
      }
    }
  }

  /** A drain's wisp, from the unit that lost the mana to the caster, in an arc, with a short trail. */
  private drawWisps(t: Tethers, playback: Playback, units: FxUnits, time: number): void {
    const { size, arc, trail } = TETHER_LOOKS.drain;
    for (let n = 0; n < t.wisps.length; n++) {
      const wisp = t.wisps[n]!;
      const share = t.wispShare(wisp, time);
      if (share < 0) continue;
      const from = playback.positionInto(this.at, wisp.from, wisp.start);
      this.a.set(from.x, units.chest(wisp.from), from.z);
      const to = playback.positionInto(this.at, wisp.to, time);
      this.b.set(to.x, units.chest(wisp.to), to.z);
      for (let i = 0; i < trail; i++) {
        const k = share - i * 0.06;
        if (k < 0) break;
        this.p.lerpVectors(this.a, this.b, k);
        this.p.y += arc * 4 * k * (1 - k);
        const fade = (1 - i / trail) * (1 - Math.max(0, share - 0.85) / 0.15);
        this.glow(this.p, size * (i === 0 ? 1 : 0.6) * fade, wisp.colour, (i === 0 ? 1.5 : 0.8) * fade);
      }
    }
  }

  /** The broken circlet hanging low over a unit in Despair, sinking and rising. */
  private drawDespair(t: Tethers, playback: Playback, units: FxUnits, time: number): void {
    const { colour, edge, size, above, tilt, opacity, bob } = TETHER_LOOKS.despair;
    for (let n = 0; n < t.despairs.length; n++) {
      const mark = t.despairs[n]!;
      if (time < mark.start || time >= mark.end) continue;
      const { grow, bob: sink } = t.despairInto(this.circlet, mark, time);
      if (grow <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, mark.unit, time);
      this.p.set(x, units.chest(mark.unit) / 0.85 + above + bob * sink, z);
      // Tipped forward a little, its gap to one side, each unit's its own way round.
      this.e.set(tilt, units.facing(mark.unit) + hash(mark.unit, 7) * Math.PI, 0, 'YXZ');
      this.q.setFromEuler(this.e);
      const scale = size * (0.6 + 0.4 * grow);
      this.matrix.compose(this.p, this.q, this.s.set(scale, 1, scale));
      this.circletEdges.put(this.matrix, this.colour.setHex(edge), opacity * grow);
      this.circlets.put(this.matrix, this.colour.setHex(colour), opacity * grow);
    }
  }

  /** A Sage's thread of light running to the fed unit's mana bar, with motes, and its burst there. */
  private drawFeeds(t: Tethers, playback: Playback, units: FxUnits, time: number): void {
    const { width, motes, burst, bar } = TETHER_LOOKS.feed;
    for (let n = 0; n < t.feeds.length; n++) {
      const thread = t.feeds[n]!;
      if (time < thread.start || time >= thread.end) continue;
      const f = t.feedInto(this.feed, thread, time);
      if (f.strength <= 0.001) continue;
      const from = playback.positionInto(this.at, thread.unit, time);
      this.a.set(from.x, units.chest(thread.unit), from.z);
      const to = playback.positionInto(this.at, thread.target, time);
      this.b.set(to.x, units.chest(thread.target) / 0.85 + bar, to.z);
      this.p.lerpVectors(this.a, this.b, f.head);
      this.segment(this.shared.lines, this.a, this.p, width, SAGE_COLOUR, f.strength);
      this.glow(this.p, 0.35, SAGE_COLOUR, f.strength);
      // Motes running along it towards its head; none under reduced motion.
      if (!t.still) {
        const run = ((time - thread.start) / 6) % 1;
        for (let i = 0; i < motes; i++) {
          const k = f.head * ((i + run + 0.3 * hash(thread.seed, i)) / motes) % Math.max(1e-6, f.head);
          this.d.lerpVectors(this.a, this.b, k);
          this.spark(this.d, 0.045, SAGE_COLOUR, f.strength);
        }
      }
      // The burst at the fed unit's mana bar as it arrives, when it fed some mana.
      if (f.burst < 0) continue;
      this.glow(this.b, 0.6 * (1 - f.burst), SAGE_COLOUR, 1.2 * (1 - f.burst));
      if (t.still) continue;
      for (let i = 0; i < burst; i++) {
        const angle = ((i + hash(thread.seed, i + 11)) / burst) * Math.PI * 2;
        const out = 0.1 + 0.45 * f.burst;
        this.d.set(this.b.x + Math.cos(angle) * out, this.b.y + 0.15 * Math.sin(angle * 3) * f.burst, this.b.z + Math.sin(angle) * out);
        this.spark(this.d, 0.05 * (1 - f.burst), SAGE_COLOUR, 1);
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

  /** A unit cylinder stretched from `a` to `b`, `radius` thick, in light. */
  private segment(layer: Layer, a: THREE.Vector3, b: THREE.Vector3, radius: number, colour: number, strength: number): void {
    this.d.subVectors(b, a);
    const length = this.d.length();
    if (length < 1e-4 || strength <= 0.001) return;
    this.q.setFromUnitVectors(UP, this.d.divideScalar(length));
    this.s.set(radius, length, radius);
    this.d.copy(a).lerp(b, 0.5);
    this.matrix.compose(this.d, this.q, this.s);
    layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
