import { PLAYER } from '@lotr-tactics/sim';
import { BOARD_EXTENT, BENCH_SPACING, benchToWorld } from './layout.js';
import { CAMERA, cameraAngles } from './look.js';

export function playFov(width: number, height: number): number {
  const view = CAMERA.bench;
  const { distance, polar } = cameraAngles(view);
  const sin = Math.sin(polar);
  const cos = Math.cos(polar);
  const far = BOARD_EXTENT.z - 1 + view.target[2];
  const head = 3.2;
  const top = (far * cos + head * sin) / (distance + far * sin - head * cos);
  const last = benchToWorld(PLAYER.benchSize - 1);
  const near = last.z + BENCH_SPACING / 2 - view.target[2];
  const depth = distance - near * sin;
  const bottom = near * cos / depth;
  const side = (last.x + BENCH_SPACING) / depth;
  const safe = (size: number, padding: number) => Math.max(0.35, 1 - 2 * padding / size);
  const slope = Math.max(top / safe(height, 94), bottom / safe(height, 64),
    side * height / (width * safe(width, Math.min(230, width * 0.19))));
  return 360 / Math.PI * Math.atan(slope);
}
