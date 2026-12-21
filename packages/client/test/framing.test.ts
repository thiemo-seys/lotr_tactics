import { BOARD_HEXES, PLAYER } from '@lotr-tactics/sim';
import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { playFov } from '../src/framing.js';
import { benchToWorld, hexToWorld } from '../src/layout.js';
import { CAMERA } from '../src/look.js';

it.each([[1280, 622], [1440, 722], [1024, 590], [1920, 902], [960, 440]])(
  'clears the stage tracker, side panels and controls at %i × %i',
  (width, height) => {
    const camera = new PerspectiveCamera(playFov(width, height), width / height);
    camera.position.set(...CAMERA.bench.position);
    camera.lookAt(...CAMERA.bench.target);
    camera.updateMatrixWorld();
    function check(point: Vector3): void {
      const p = point.project(camera);
      expect((1 - p.y) * height / 2).toBeGreaterThan(90);
      expect((1 + p.y) * height / 2).toBeGreaterThan(60);
      expect((1 - Math.abs(p.x)) * width / 2).toBeGreaterThan(Math.min(210, width * 0.18));
    }
    for (const hex of BOARD_HEXES) {
      const { x, z } = hexToWorld(hex);
      check(new Vector3(x, 3.2, z));
      check(new Vector3(x, 0, z - 1));
    }
    for (let slot = 0; slot < PLAYER.benchSize; slot++) {
      const { x, z } = benchToWorld(slot);
      check(new Vector3(x + Math.sign(x) * 0.8, 0, z + 0.8));
    }
  },
);
