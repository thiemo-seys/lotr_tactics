// Draws what unseen.ts says of units that can't be targeted, beside their bodies' ghosts
// (unseen-skins.ts; docs/viewer-spec.md section 5, Statuses, Into the Unseen): as one goes, a dark
// ripple and a pale ring running out across the ground and a cold flare of light; motes of pale light
// torn off it upward, then drifting round where it stands while it is unseen, over a dark spot on the
// ground; and as it comes back, the motes rushing in and a smaller flare. Part of FxView (fx.ts): its
// motes are FxView's own glows, its lights FxView's two, and its rings and spots layers FxView begins,
// ends, compiles and disposes with the rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { Layer, flatOn, glowTexture, light, paint } from './fx-parts.js';
import type { MutablePoint, Playback } from './playback.js';
import { unseenInto, type Unseen, type UnseenState } from './unseen.js';
import { UNSEEN_LOOKS } from './unseen-looks.js';

const T = TICKS_PER_SECOND;

/** How many units can be unseen at once; more are left out. */
const CAPACITY = 16;

/** Just above the tiles' tops (fx.ts, GROUND): the spot, then the rings over it. */
const SPOT = 0.026;
const RING = 0.045;

export class UnseenView {
  private readonly spots: Layer;
  private readonly dark: Layer;
  private readonly pale: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly state: UnseenState = { going: -1, coming: -1, body: 1, outline: 0, shadow: 0, age: 0, left: 0 };

  /** `billboard` turns the motes to face the camera, as FxView keeps it each frame; `lamp` lights the flares. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    const glow = glowTexture();
    this.spots = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), paint({ map: glow }), CAPACITY, 0, true);
    this.dark = new Layer(flatOn(new THREE.RingGeometry(0.87, 1, 48)), paint({ side: THREE.DoubleSide }), CAPACITY, 1, true);
    this.pale = new Layer(flatOn(new THREE.RingGeometry(0.98, 1, 48)), light({ side: THREE.DoubleSide }), CAPACITY, 2);
    this.layers = [this.spots, this.dark, this.pale];
  }

  /** Fills the layers from the units unseen at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { list, still } = fx.unseen;
    for (let i = 0; i < list.length; i++) {
      const unseen = list[i]!;
      if (time >= unseen.start && time < unseen.end) this.drawOne(unseen, still, playback, units, time);
    }
  }

  private drawOne(unseen: Unseen, still: boolean, playback: Playback, units: FxUnits, time: number): void {
    const { colour, shadow, ripple, light: flare } = UNSEEN_LOOKS;
    const s = unseenInto(this.state, unseen, time, still);
    const { x, z } = playback.positionInto(this.at, unseen.unit, time);
    const chest = units.chest(unseen.unit);
    // The dark spot under it while it is unseen.
    this.flat(this.spots, x, SPOT, z, shadow.size, 0x0a0814, shadow.darkness * s.shadow);
    if (still) return;
    // Its light: a cold flare as it goes, a smaller one as it comes back.
    const going = flare.flare * kick(s.age, flare.seconds, 0.1);
    if (going > 0.01) this.lamp(0, this.p.set(x, chest + 0.3, z), colour, going);
    const back = flare.back * kick(-s.left, flare.backSeconds, 0.1);
    if (back > 0.01) this.lamp(1, this.p.set(x, chest + 0.3, z), colour, back);
    // The ripple as it goes: a dark ring out across the ground, and a pale one just behind it.
    const out = s.age / ripple.seconds;
    if (out < 1) this.flat(this.dark, x, RING, z, ripple.from + (ripple.to - ripple.from) * easeOut(out), ripple.colour, ripple.darkness * (1 - easeIn(out)));
    const pale = (s.age - ripple.paleLag) / (ripple.seconds - ripple.paleLag);
    if (pale >= 0 && pale < 1) this.flat(this.pale, x, RING + 0.002, z, ripple.from + (ripple.paleTo - ripple.from) * easeOut(pale), colour, ripple.pale * (1 - easeIn(pale)));
    this.motes(unseen, s, x, z, chest, time);
  }

  /** The motes: torn off upward as it goes, drifting round it, rushing back in as it returns. */
  private motes(unseen: Unseen, s: UnseenState, x: number, z: number, chest: number, time: number): void {
    const { motes: look, form, colour } = UNSEEN_LOOKS;
    if (s.left <= 0) return;
    const top = chest * 1.9;
    const seconds = time / T;
    for (let i = 0; i < look.count; i++) {
      const r = (n: number) => hash(unseen.seed + i, n);
      const a = r(1) * Math.PI * 2 + seconds * (0.6 + 0.6 * r(2));
      const h = 0.15 + r(3) * (top - 0.1);
      const out = (s.age - r(4) * 0.25) / look.out;
      // Seconds into its rush back, which sets off before the body forms.
      const rush = (look.rush + form - 0.15 * r(5) - s.left) / look.rush;
      let spread = 0;
      let size = 0;
      if (rush >= 0) {
        spread = 1 - easeIn(rush);
        size = rush < 1 ? 0.8 * look.size : 0;
      } else if (out >= 0 && out < 1) {
        spread = easeOut(out);
        size = look.size * (1 - 0.4 * spread);
      } else if (out >= 1) {
        spread = 1;
        size = look.drift * (0.6 + 0.4 * Math.sin(seconds * 5 + i * 2));
      }
      if (size <= 0.002) continue;
      const radius = look.near + look.spread * spread;
      const bob = out >= 1 && rush < 0 ? 0.08 * Math.sin(seconds * 2 + i) : 0;
      this.p.set(x + Math.cos(a) * radius, h + look.rise * spread + bob, z + Math.sin(a) * radius);
      this.matrix.compose(this.p, this.billboard, this.s.setScalar(size * 2));
      this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(0.95));
    }
  }

  private flat(layer: Layer, x: number, y: number, z: number, size: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, y, z), this.q.identity(), this.s.setScalar(size));
    if (layer === this.pale) layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
    else layer.put(this.matrix, this.colour.setHex(colour), strength);
  }
}
