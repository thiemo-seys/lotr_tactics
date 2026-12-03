// The camera's limits, the fog and the blur round the board (docs/viewer-spec.md section 3).

import { BOARD_HEXES, BOARD_ROWS, PLAYER, TEAM_ROWS, toOffset } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { benchToWorld, hexToWorld, pointDistance, type Point } from '../src/layout.js';
import { ARENA_IDS, ARENAS, BLUR, CAMERA, CAMERA_LIMITS, COMPACT_ROOM, blurAt, cameraAngles, compactView, framedBox, framesIn, projectPoint, type CameraView, type Room } from '../src/look.js';
import { SMALLEST_SCREEN } from '../src/screen.js';

/** How far a hex's corners reach from its centre, as the board draws them. */
const HEX_RADIUS = 0.94;

/** How far a bench tile's corners reach from its centre. */
const BENCH_RADIUS = 0.7 * Math.SQRT2;

const ground = (point: readonly [number, number, number]): Point => ({ x: point[0], z: point[2] });

/** How far the furthest point of the board reaches from a point on the ground. */
function boardReach(from: Point, rows = BOARD_ROWS): number {
  return Math.max(...BOARD_HEXES.filter((hex) => toOffset(hex).row < rows).map((hex) => pointDistance(from, hexToWorld(hex)) + HEX_RADIUS));
}

/**
 * Phones in landscape, from the smallest page to the widest phone's whole screen, under the browser's
 * bars and full screen (docs/game-spec.md section 12, Phones and tablets).
 */
const PHONES: readonly (readonly [number, number])[] = [
  [SMALLEST_SCREEN.width, SMALLEST_SCREEN.height],
  [568, 320],
  [756, 308],
  [734, 343],
  [756, 352],
  [838, 390],
  [945, 396],
  [932, 430],
  [956, 440],
];

/**
 * The room the compact layout leaves the near half and the bench while the shop's drawer is open in
 * planning, at its tallest: the drawer's cards and padding above the strip.
 */
const DRAWER_ROOM: Room = { ...COMPACT_ROOM, bottom: COMPACT_ROOM.bottom + 6 + 116 };

/** The views of the whole board the scene starts with: the desktop's, and the compact layout's for fights on each phone. */
const WHOLE_VIEWS: readonly CameraView[] = [...Object.values(CAMERA), ...PHONES.map(([width, height]) => compactView(width, height, COMPACT_ROOM))];

/** The compact layout's planning views on each phone, of the near half and the bench, with the drawer shut and open. */
const NEAR_VIEWS: readonly CameraView[] = PHONES.flatMap(([width, height]) => [compactView(width, height, COMPACT_ROOM, 'near'), compactView(width, height, DRAWER_ROOM, 'near')]);

/** Every view the scene starts with. */
const VIEWS: readonly CameraView[] = [...WHOLE_VIEWS, ...NEAR_VIEWS];

describe('the camera', () => {
  it('starts every view within the limits the mouse is held to, so none jumps when it is first moved', () => {
    for (const view of VIEWS) {
      const { distance, polar } = cameraAngles(view);
      expect(polar).toBeLessThanOrEqual(CAMERA_LIMITS.maxPolar);
      expect(distance).toBeGreaterThanOrEqual(CAMERA_LIMITS.minDistance);
      expect(distance).toBeLessThanOrEqual(CAMERA_LIMITS.maxDistance);
      expect(Math.hypot(view.target[0], view.target[2])).toBeLessThanOrEqual(CAMERA_LIMITS.maxPan);
    }
  });

  it("never sees an arena's fog on a unit: it starts past the furthest unit, on the board or the bench, from anywhere the camera can go", () => {
    // How far a unit can stand from the board's centre, to the corner of its hex or bench tile.
    const centre = { x: 0, z: 0 };
    let reach = boardReach(centre);
    for (let slot = 0; slot < PLAYER.benchSize; slot++) reach = Math.max(reach, pointDistance(centre, benchToWorld(slot)) + BENCH_RADIUS);
    // The camera sits `distance` from what it looks at, tipped `polar` from straight down, and that
    // point is panned at most maxPan from the centre. Along the ground the camera is then at most
    // distance·sin(polar) + maxPan + reach from a unit, and above it at most distance·cos(polar),
    // which together are furthest at the furthest distance and the widest angle. The fog goes by
    // depth along the camera's view, which is never more than this.
    const { maxDistance, maxPolar, maxPan } = CAMERA_LIMITS;
    const across = maxDistance * Math.sin(maxPolar) + maxPan + reach;
    const up = maxDistance * Math.cos(maxPolar);
    for (const id of ARENA_IDS) {
      const { fogNear, fogFar } = ARENAS[id].atmosphere;
      expect(fogNear, id).toBeGreaterThan(Math.hypot(across, up));
      expect(fogFar, id).toBeGreaterThan(fogNear);
    }
  });
});

describe("the compact layout's view", () => {
  it('frames the board and the bench inside the room the overlay leaves, on every phone', () => {
    for (const [width, height] of PHONES) {
      const view = compactView(width, height, COMPACT_ROOM);
      const [left, top, right, bottom] = framedBox(view, width, height);
      expect(left).toBeGreaterThanOrEqual(COMPACT_ROOM.left - 0.5);
      expect(right).toBeLessThanOrEqual(width - COMPACT_ROOM.right + 0.5);
      expect(top).toBeGreaterThanOrEqual(COMPACT_ROOM.top - 0.5);
      expect(bottom).toBeLessThanOrEqual(height - COMPACT_ROOM.bottom + 0.5);
      // Filling it: touching the room's sides or its top and bottom.
      expect(Math.min(left - COMPACT_ROOM.left, top - COMPACT_ROOM.top)).toBeLessThan(2);
      // Every hex and bench tile's centre inside the room too, the bench's below the board's.
      for (const hex of BOARD_HEXES) {
        const { x, z } = hexToWorld(hex);
        const [sx, sy] = projectPoint(view, width, height, [x, 0, z])!;
        expect(sx).toBeGreaterThan(COMPACT_ROOM.left);
        expect(sx).toBeLessThan(width - COMPACT_ROOM.right);
        expect(sy).toBeGreaterThan(COMPACT_ROOM.top);
        expect(sy).toBeLessThan(height - COMPACT_ROOM.bottom);
      }
    }
  });

  it('frames the near half and the bench in planning on every phone, and above the open drawer on phones at least 340 pixels tall', () => {
    for (const [width, height] of PHONES) {
      const rooms = height >= 340 ? [COMPACT_ROOM, DRAWER_ROOM] : [COMPACT_ROOM];
      for (const room of rooms) {
        const view = compactView(width, height, room, 'near');
        expect(framesIn(view, width, height, room, 'near')).toBe(true);
        // Every bench tile's centre is above the strip, or the drawer.
        for (let slot = 0; slot < PLAYER.benchSize; slot++) {
          const { x, z } = benchToWorld(slot);
          expect(projectPoint(view, width, height, [x, 0, z])![1]).toBeLessThan(height - room.bottom);
        }
      }
    }
  });

  it('draws units in planning, drawer shut, at least as big as in fights', () => {
    const size = (view: CameraView, width: number, height: number) => projectPoint(view, width, height, [0, 0, 5])![1] - projectPoint(view, width, height, [0, 2, 5])![1];
    for (const [width, height] of PHONES) {
      expect(size(compactView(width, height, COMPACT_ROOM, 'near'), width, height)).toBeGreaterThanOrEqual(size(compactView(width, height, COMPACT_ROOM), width, height));
    }
  });

  it('draws the board bigger on a bigger phone', () => {
    const near = (width: number, height: number) => {
      const view = compactView(width, height, COMPACT_ROOM);
      return projectPoint(view, width, height, [1, 0, 5])![0] - projectPoint(view, width, height, [0, 0, 5])![0];
    };
    expect(near(756, 352)).toBeGreaterThan(near(568, 300));
    expect(near(956, 440)).toBeGreaterThan(near(756, 352));
  });

  it('projects as the camera draws: what it looks at in the middle, and nearer points lower', () => {
    const view: CameraView = { position: [0, 10, 10], target: [0, 0, 0] };
    expect(projectPoint(view, 800, 400, [0, 0, 0])).toEqual([400, 200]);
    expect(projectPoint(view, 800, 400, [0, 0, 2])![1]).toBeGreaterThan(200);
    expect(projectPoint(view, 800, 400, [2, 0, 0])![0]).toBeGreaterThan(400);
    expect(projectPoint(view, 800, 400, [0, 0, 30])).toBeNull();
  });
});

describe('blurAt', () => {
  it('leaves the whole board in focus from where each view of it looks', () => {
    for (const view of WHOLE_VIEWS) expect(blurAt(boardReach(ground(view.target)))).toBe(0);
  });

  it("leaves the near half in focus from where the compact layout's planning views look", () => {
    for (const view of NEAR_VIEWS) expect(blurAt(boardReach(ground(view.target), TEAM_ROWS))).toBe(0);
  });

  it("leaves the bench in focus from where the compact layout's views look", () => {
    for (const view of VIEWS.slice(Object.keys(CAMERA).length)) {
      for (let slot = 0; slot < PLAYER.benchSize; slot++) expect(blurAt(pointDistance(ground(view.target), benchToWorld(slot)) + BENCH_RADIUS)).toBe(0);
    }
  });

  it("leaves the board and the bench in focus from where the play page's view looks", () => {
    const focus = ground(CAMERA.bench.target);
    expect(blurAt(boardReach(focus))).toBe(0);
    for (let slot = 0; slot < PLAYER.benchSize; slot++) {
      expect(blurAt(pointDistance(focus, benchToWorld(slot)) + BENCH_RADIUS)).toBe(0);
    }
  });

  it('grows smoothly to the whole blur', () => {
    expect(blurAt(BLUR.inner)).toBe(0);
    expect(blurAt((BLUR.inner + BLUR.outer) / 2)).toBeCloseTo(0.5, 10);
    expect(blurAt(BLUR.outer)).toBe(1);
    expect(blurAt(BLUR.outer + 50)).toBe(1);
    let last = 0;
    for (let d = BLUR.inner; d <= BLUR.outer; d += 0.5) {
      expect(blurAt(d)).toBeGreaterThanOrEqual(last);
      last = blurAt(d);
    }
  });
});
