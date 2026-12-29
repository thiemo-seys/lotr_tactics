import * as THREE from 'three';
import type { Effects } from './effects.js';
import { Layer, faceted } from './fx-parts.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxPart, FxUnits } from './fx-types.js';
import type { MutablePoint, Playback, StepRecord } from './playback.js';
import { SURF_LOOK, surfAt, surfInto, surfSparkInto } from './surfs.js';

const CAPACITY = 16;
const SIDES = 10;

export class SurfView implements FxPart {
  private readonly wood = new Layer(new THREE.CylinderGeometry(0.94, 0.8, 0.09, SIDES), faceted({}), CAPACITY);
  private readonly rim = new Layer(new THREE.TorusGeometry(0.95, 0.07, 4, SIDES).rotateX(Math.PI / 2), faceted({}), CAPACITY);
  private readonly boss = new Layer(new THREE.OctahedronGeometry(0.24, 0).scale(1, 0.4, 1).translate(0.72, 0.04, 0), faceted({}), CAPACITY);
  readonly layers: readonly Layer[] = [this.wood, this.rim, this.boss];

  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly state = { size: 0, tilt: 0 };
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly colour = new THREE.Color();

  private readonly spark = { along: 0, aside: 0, height: 0, size: 0 };

  constructor(private readonly shared: SharedLayers) {}

  draw(fx: Effects, playback: Playback, _units: FxUnits, time: number): void {
    const { radius, lift, wood, rim, boss } = SURF_LOOK;
    for (const { id } of playback.combat.state.units) {
      const { steps, death } = playback.history(id);
      const step = surfAt(steps, time);
      if (step === null || (death !== null && death <= time)) continue;
      if (!fx.still) this.scrape(step, time);
      const { size, tilt } = surfInto(this.state, step, time);
      if (size <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, id, time);
      this.euler.set(0, Math.atan2(step.from.z - step.to.z, step.to.x - step.from.x), tilt, 'YXZ');
      this.turn.setFromEuler(this.euler);
      this.matrix.compose(this.place.set(x, lift, z), this.turn, this.size.setScalar(radius * size));
      this.wood.put(this.matrix, this.colour.setHex(wood));
      this.rim.put(this.matrix, this.colour.setHex(rim));
      this.boss.put(this.matrix, this.colour.setHex(boss));
    }
  }

  private scrape(step: StepRecord, time: number): void {
    const { spark } = this;
    const { from, to } = step;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    for (let i = 0; i < SURF_LOOK.sparks; i++) {
      if (!surfSparkInto(spark, step, i, time)) continue;
      this.place.set(from.x + dx * spark.along - (dz / length) * spark.aside, spark.height, from.z + dz * spark.along + (dx / length) * spark.aside);
      this.matrix.compose(this.place, this.turn.identity(), this.size.setScalar(spark.size));
      this.shared.sparks.put(this.matrix, this.colour.setHex(SURF_LOOK.spark));
    }
  }
}
