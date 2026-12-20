import { TICKS_PER_SECOND, type UnitState } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { smooth } from './easing.js';
import type { Effects } from './effects.js';
import { CurveRibbon } from './fx-parts.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxPart, FxUnits, Lamp } from './fx-types.js';
import type { Playback } from './playback.js';

const FIRE = 0xff6916;
const GOLD = 0xffefac;

export class MaceView implements FxPart {
  readonly layers = [];
  private readonly head = new THREE.Vector3();
  private readonly ring = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly colour = new THREE.Color();
  private readonly arc: CurveRibbon;
  private readonly tails = new WeakMap<UnitState, { frame: number; last: THREE.Vector3; point: THREE.Vector3 }>();

  constructor(private readonly shared: SharedLayers, private readonly billboard: THREE.Quaternion, private readonly lamp: Lamp) {
    this.arc = new CurveRibbon(shared.lines);
  }

  draw(fx: Effects, playback: Playback, units: FxUnits): void {
    if (fx.still) return;
    for (const unit of playback.combat.state.units) {
      if (unit.unitId !== 'sauron' || !unit.alive) continue;
      const seconds = units.attackPoint(unit.id, 'hand_r', this.head.set(-0.684, 0.105, -0.232));
      if (seconds === null) {
        this.tails.delete(unit);
        continue;
      }
      const frame = seconds * TICKS_PER_SECOND;
      if (frame >= 15) continue;
      const heat = smooth(frame / 5) * (1 - smooth((frame - 8) / 7));
      this.glow(this.head, 1.02, FIRE, heat);
      this.lamp(1, this.head, FIRE, 2.3 * heat);
      if (frame < 9 && units.attackPoint(unit.id, 'hand_l', this.ring.set(-0.023, 0.187, 0.006)) !== null) {
        this.glow(this.ring, 0.39, GOLD, smooth(frame / 2) * (1 - smooth((frame - 5) / 4)));
      }
      const tail = this.tails.get(unit);
      if (!tail || frame < tail.frame || frame - tail.frame > 2.5) {
        this.tails.set(unit, { frame, last: this.head.clone(), point: this.head.clone() });
        continue;
      }
      const elapsed = frame - tail.frame;
      tail.point.lerp(tail.last, 1 - Math.exp(-elapsed));
      tail.frame = frame;
      tail.last.copy(this.head);
      if (frame > 4 && frame < 10) {
        this.arc.a.copy(tail.point);
        this.arc.b.copy(this.head);
        this.arc.bend(0, 0.06, 1).draw(0, 1, 6, 0.042, FIRE, GOLD, seconds);
      }
    }
  }

  private glow(at: THREE.Vector3, diameter: number, colour: number, strength: number): void {
    this.matrix.compose(at, this.billboard, this.size.setScalar(diameter));
    this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
