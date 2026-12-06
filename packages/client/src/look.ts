// How the scene looks round the units (docs/viewer-spec.md section 3): where the camera sits and how
// far the mouse can move it, the arena the board stands in, the lights, the fog, and the blur, grade
// and vignette laid over each frame (post.ts). No Three.js and no DOM, so it can be tested.

import { BOARD_COLS, BOARD_HEXES, BOARD_ROWS, PLAYER, TEAM_ROWS, toOffset } from '@lotr-tactics/sim';
import { HEX_RADIUS, benchToWorld, hexToWorld } from './layout.js';

/** A point or direction in the scene, as x, y and z. */
export type Vec3 = readonly [number, number, number];

/**
 * Where the camera starts, behind the near side's back row. `board` frames the board alone, for the
 * fight viewer. `bench` stands higher and further back, so the bench in front fits too, for the
 * play page in planning and fights alike. The camera stays where the person puts it: a fight with
 * the person as team B is drawn turned round, so their side is near, rather than the camera moving.
 */
export const CAMERA = {
  board: { position: [0, 12.5, 12.5], target: [0, 0, -0.4] },
  bench: { position: [0, 14, 13], target: [0, 0, 2.4] },
} as const satisfies Record<string, { position: Vec3; target: Vec3 }>;

/** How the camera frames the board: the board alone, or the board and the bench. */
export type Framing = keyof typeof CAMERA;

/**
 * How long a camera the person hasn't moved takes to ease from one start to another, in seconds:
 * in the compact layout, as planning gives way to a fight or the shop's drawer opens or shuts.
 */
export const CAMERA_GLIDE = 0.4;

/** The camera's vertical field of view, in degrees. */
export const CAMERA_FOV = 45;

/** The most device pixels the scene draws per CSS pixel (docs/game-spec.md section 12, Phones and tablets). */
export const MAX_PIXEL_RATIO = 2;

/** A camera view: where it is and what it looks at. */
export interface CameraView {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** The room an overlay leaves the board, in CSS pixels in from each edge of the view. */
export interface Room {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The room the play page's compact layout leaves the board at its smallest, with no notch: the top
 * bar above, the traits and items down the left edge, the players' medallions down the right, and the
 * bottom strip below (docs/game-spec.md section 12, Phones and tablets). It matches the `--room-*`
 * tokens in style.css, from which the page measures the room it really has, notch included.
 */
export const COMPACT_ROOM: Room = { left: 100, right: 100, top: 46, bottom: 50 };

/**
 * The compact layout's view, on a phone in landscape: tipped this far from straight down, in
 * radians, lower than the desktop's so the board's depth takes less of a short screen, and as close
 * as lets the board and bench fill the room the overlay leaves them.
 */
export const COMPACT_CAMERA = { polar: 0.9 } as const;

/** How far a bench tile's drawn corners reach from its centre, in world units. */
const BENCH_HALF = 0.7;

/** How high above the ground a unit's label stands, which framing keeps in the room too. */
const FRAMED_HEIGHT = 2;

/**
 * What the compact layout's view frames: the whole board and the bench, for fights, or only the
 * near half, the person's own, and the bench, for planning and the Council, when the far half is
 * empty, so their units are drawn bigger (docs/viewer-spec.md section 3).
 */
export type Focus = 'whole' | 'near';

/**
 * The points the compact view keeps in the room for each focus: the corners of the outer hexes of
 * the board, or of its near half, and of the bench's tiles, on the ground and at a label's height
 * above them.
 */
const FRAMED: Record<Focus, readonly Vec3[]> = (() => {
  const points = (lastRow: number): Vec3[] => {
    const ground: [number, number][] = [];
    for (const hex of BOARD_HEXES) {
      const { col, row } = toOffset(hex);
      if (row > lastRow) continue;
      if (row !== 0 && row !== lastRow && col !== 0 && col !== BOARD_COLS - 1) continue;
      const { x, z } = hexToWorld(hex);
      for (let i = 0; i < 6; i++) {
        const angle = Math.PI / 6 + (i * Math.PI) / 3;
        ground.push([x + HEX_RADIUS * Math.cos(angle), z + HEX_RADIUS * Math.sin(angle)]);
      }
    }
    for (let slot = 0; slot < PLAYER.benchSize; slot++) {
      const { x, z } = benchToWorld(slot);
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) ground.push([x + dx * BENCH_HALF, z + dz * BENCH_HALF]);
    }
    return ground.flatMap(([x, z]) => [[x, 0, z] as Vec3, [x, FRAMED_HEIGHT, z] as Vec3]);
  };
  return { whole: points(BOARD_ROWS - 1), near: points(TEAM_ROWS - 1) };
})();

/**
 * Where a point in the scene falls in a view `width` × `height` CSS pixels, from the left and top,
 * through a camera with `CAMERA_FOV`, as Three.js draws it; null if it is behind the camera.
 */
export function projectPoint(view: CameraView, width: number, height: number, point: Vec3): [number, number] | null {
  const [px, py, pz] = view.position;
  // The camera's forward, right and up directions, with the world's up as up.
  let fx = view.target[0] - px;
  let fy = view.target[1] - py;
  let fz = view.target[2] - pz;
  const fl = Math.hypot(fx, fy, fz);
  fx /= fl;
  fy /= fl;
  fz /= fl;
  // right = forward × up(0, 1, 0)
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz);
  rx /= rl;
  rz /= rl;
  // up = right × forward
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const dx = point[0] - px;
  const dy = point[1] - py;
  const dz = point[2] - pz;
  const depth = dx * fx + dy * fy + dz * fz;
  if (depth <= 0) return null;
  const tan = Math.tan((CAMERA_FOV * Math.PI) / 360);
  const ndcX = (dx * rx + dz * rz) / (depth * tan * (width / height));
  const ndcY = (dx * ux + dy * uy + dz * uz) / (depth * tan);
  return [((ndcX + 1) / 2) * width, ((1 - ndcY) / 2) * height];
}

/** The box the framed points of `focus` fill in a view: left, top, right and bottom, in CSS pixels. */
export function framedBox(view: CameraView, width: number, height: number, focus: Focus = 'whole'): [number, number, number, number] {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const point of FRAMED[focus]) {
    const at = projectPoint(view, width, height, point);
    if (at === null) return [-Infinity, -Infinity, Infinity, Infinity];
    left = Math.min(left, at[0]);
    right = Math.max(right, at[0]);
    top = Math.min(top, at[1]);
    bottom = Math.max(bottom, at[1]);
  }
  return [left, top, right, bottom];
}

/**
 * The compact layout's starting view for a view `width` × `height` CSS pixels whose overlay leaves
 * `room`: looking down at `COMPACT_CAMERA.polar`, at the point that centres what `focus` frames (the
 * whole board or its near half, and the bench) in the room, as close as keeps it all inside it,
 * within the camera's limits.
 */
export function compactView(width: number, height: number, room: Room, focus: Focus = 'whole'): CameraView {
  const { polar } = COMPACT_CAMERA;
  const centre = [(room.left + width - room.right) / 2, (room.top + height - room.bottom) / 2];
  const viewAt = (distance: number, x: number, z: number): CameraView => ({
    position: [x, distance * Math.cos(polar), z + distance * Math.sin(polar)],
    target: [x, 0, z],
  });
  // Moving what the camera looks at along z moves the board up and down the screen, and along x
  // across it, so each is found by halving the range it can be in.
  const centred = (distance: number): CameraView => {
    let x = 0;
    let z = 0;
    for (let pass = 0; pass < 2; pass++) {
      let low: number = -CAMERA_LIMITS.maxPan;
      let high: number = CAMERA_LIMITS.maxPan;
      for (let i = 0; i < 24; i++) {
        z = (low + high) / 2;
        const [, top, , bottom] = framedBox(viewAt(distance, x, z), width, height, focus);
        // Looking further forward (lower z) moves the board down the screen.
        if ((top + bottom) / 2 > centre[1]!) low = z;
        else high = z;
      }
      low = -CAMERA_LIMITS.maxPan;
      high = CAMERA_LIMITS.maxPan;
      for (let i = 0; i < 24; i++) {
        x = (low + high) / 2;
        const [left, , right] = framedBox(viewAt(distance, x, z), width, height, focus);
        // Looking further right moves the board left on the screen.
        if ((left + right) / 2 > centre[0]!) low = x;
        else high = x;
      }
    }
    return viewAt(distance, x, z);
  };
  const fits = (view: CameraView) => framesIn(view, width, height, room, focus);
  let near: number = CAMERA_LIMITS.minDistance;
  let far: number = CAMERA_LIMITS.maxDistance;
  if (fits(centred(near))) return centred(near);
  for (let i = 0; i < 24; i++) {
    const distance = (near + far) / 2;
    if (fits(centred(distance))) far = distance;
    else near = distance;
  }
  return centred(far);
}

/** Whether a view keeps everything `focus` frames inside `room`, in a view `width` × `height` CSS pixels. */
export function framesIn(view: CameraView, width: number, height: number, room: Room, focus: Focus = 'whole'): boolean {
  const [left, top, right, bottom] = framedBox(view, width, height, focus);
  const slack = 0.5;
  return left >= room.left - slack && right <= width - room.right + slack && top >= room.top - slack && bottom <= height - room.bottom + slack;
}

/**
 * How far the mouse can move the camera, so it always looks down into the arena and never past its
 * edge: the angle from straight down it can tip to, in radians; how near and far it can zoom, in
 * world units from what it looks at; and how far from the board's centre it can pan, along the
 * ground.
 */
export const CAMERA_LIMITS = { maxPolar: 1.05, minDistance: 8, maxDistance: 24, maxPan: 9 } as const;

/** How high over the bench, in world units, the note that it is full stands (docs/game-spec.md section 12). */
export const BENCH_NOTE_HEIGHT = 2.6;

/**
 * The colour of the pawns, on both sides alike: a unit looks the same whichever side it fights for,
 * and only the colour of its health bar tells the sides apart (docs/viewer-spec.md section 4). The
 * models' livery colours are in livery.ts.
 */
export const PAWN_COLOUR = 0x8a8378;

/**
 * The sides' colours: the near side's (A) blue and the far side's red, on health bars and the edges of
 * telegraphs and aim lines. style.css has them as `--team-near` and `--team-far`, and the art scripts
 * copy them (test/board-copies.test.ts).
 */
export const TEAM_COLOURS = { A: 0x4a90d9, B: 0xd9534f } as const;

/**
 * Each half of the board in two shades of stone, alternating by column: the near side's half as A,
 * pale sandstone, and the other as B, a darker, redder stone. The art scripts copy them too.
 */
export const BOARD_COLOURS = { A: [0xc9ac84, 0xbfa17a], B: [0x9e7a62, 0x94705a] } as const;

/**
 * The blur round the board, as a lens with a shallow focus has it: none within `inner` of what the
 * camera looks at (the board, the bench and the units on them), along the ground, growing to
 * `maxRadius` CSS pixels at `outer` and beyond, and on the background.
 */
export const BLUR = { inner: 11, outer: 20, maxRadius: 8 } as const;

/**
 * How an arena is lit and coloured. `atmosphere`: the background, which the fog fades into, and the
 * fog's range in world units from the camera, which starts past the board's far corner from any
 * camera the limits allow, so it never dims a unit. `lights`: a sky over a ground, and a sun from
 * `sunFrom`. `grade`, laid over the frame in display colours: warmth multiplies red, green and blue;
 * then saturation and contrast. The board and units get `centre` of it, so the livery and health
 * bars stay true, and the rest of the arena all of it, as the blur grows. The vignette darkens the
 * corners to `1 - vignette`, from `vignetteInner` to `vignetteOuter` of the way out.
 */
export interface ArenaLook {
  /** Its name in the settings. */
  readonly name: string;
  readonly atmosphere: { readonly colour: number; readonly fogNear: number; readonly fogFar: number };
  readonly lights: {
    readonly sky: number;
    readonly ground: number;
    readonly ambient: number;
    readonly sun: number;
    readonly sunIntensity: number;
    readonly sunFrom: Vec3;
  };
  readonly grade: {
    readonly warmth: Vec3;
    readonly saturation: number;
    readonly contrast: number;
    readonly centre: number;
    readonly vignette: number;
    readonly vignetteInner: number;
    readonly vignetteOuter: number;
  };
}

/** Mordor's fog, lights and grade, which its three arenas share. */
const MORDOR = {
  atmosphere: { colour: 0x3a1610, fogNear: 43, fogFar: 150 },
  lights: { sky: 0xffb08a, ground: 0x4a1c10, ambient: 1.45, sun: 0xffc49a, sunIntensity: 2.0, sunFrom: [-9, 11, 7] },
  grade: { warmth: [1.05, 0.98, 0.92], saturation: 0.95, contrast: 1.08, centre: 0.35, vignette: 0.48, vignetteInner: 0.32, vignetteOuter: 0.95 },
} as const;

/**
 * The arenas the board can stand in (docs/viewer-spec.md section 3, Arena), each a .glb in
 * public/arenas built from packages/client/art/arenas/<id>.py, in the order the settings list them.
 * Which one is drawn is the person's choice; it changes nothing in a fight.
 */
export const ARENAS = {
  ruins: {
    name: 'Ruins',
    atmosphere: { colour: 0x2a2018, fogNear: 43, fogFar: 85 },
    lights: { sky: 0xfff1da, ground: 0x5e4b3a, ambient: 1.55, sun: 0xffe6c0, sunIntensity: 1.9, sunFrom: [-7, 13, 9] },
    grade: { warmth: [1.05, 1.0, 0.88], saturation: 0.86, contrast: 1.06, centre: 0.35, vignette: 0.42, vignetteInner: 0.35, vignetteOuter: 0.95 },
  },
  osgiliath: {
    name: 'Osgiliath',
    atmosphere: { colour: 0x353254, fogNear: 43, fogFar: 100 },
    lights: { sky: 0xc6caff, ground: 0x5a4a3a, ambient: 1.45, sun: 0xffb468, sunIntensity: 2.1, sunFrom: [-12, 8, 6] },
    grade: { warmth: [1.04, 1.0, 0.94], saturation: 0.95, contrast: 1.06, centre: 0.35, vignette: 0.42, vignetteInner: 0.35, vignetteOuter: 0.95 },
  },
  edoras: {
    name: 'Edoras',
    atmosphere: { colour: 0xa7c3c8, fogNear: 43, fogFar: 175 },
    lights: { sky: 0xeff8ff, ground: 0x6a6834, ambient: 1.6, sun: 0xfff4de, sunIntensity: 2.0, sunFrom: [-7, 13, 9] },
    grade: { warmth: [1.02, 1.0, 0.96], saturation: 0.98, contrast: 1.05, centre: 0.35, vignette: 0.32, vignetteInner: 0.4, vignetteOuter: 1.0 },
  },
  moria: {
    name: 'Moria',
    atmosphere: { colour: 0x0e1117, fogNear: 43, fogFar: 95 },
    lights: { sky: 0x9fb0cc, ground: 0x3a2618, ambient: 1.35, sun: 0xffae66, sunIntensity: 2.3, sunFrom: [-9, 10, 7] },
    grade: { warmth: [1.0, 1.0, 0.97], saturation: 0.92, contrast: 1.1, centre: 0.35, vignette: 0.5, vignetteInner: 0.3, vignetteOuter: 0.95 },
  },
  lothlorien: {
    name: 'Lothlórien',
    atmosphere: { colour: 0x2b3d44, fogNear: 43, fogFar: 95 },
    lights: { sky: 0xe8f1ff, ground: 0x3e5236, ambient: 1.55, sun: 0xfff0c4, sunIntensity: 1.9, sunFrom: [-8, 14, 6] },
    grade: { warmth: [1.0, 1.0, 1.0], saturation: 0.95, contrast: 1.05, centre: 0.35, vignette: 0.4, vignetteInner: 0.35, vignetteOuter: 0.95 },
  },
  mordor: { name: 'Mordor', ...MORDOR },
  // Two high-poly versions of Mordor, under its lights, while playtesting picks one of the three: the
  // Mordor study's design 2 and its refinement 2b (art/mordor-study/), named after them.
  'mordor-fine': { name: 'Mordor 2', ...MORDOR },
  'mordor-refined': { name: 'Mordor 2b', ...MORDOR },
} as const satisfies Record<string, ArenaLook>;

export type ArenaId = keyof typeof ARENAS;

/** Every arena, in the order the settings list them. */
export const ARENA_IDS = Object.keys(ARENAS) as readonly ArenaId[];

/** The arena until the person chooses one. */
export const DEFAULT_ARENA: ArenaId = 'mordor-refined';

/** A remembered choice, such as one read from the browser, as an arena: the default if it names none. */
export function arenaOf(saved: string | null | undefined): ArenaId {
  return saved !== null && saved !== undefined && Object.hasOwn(ARENAS, saved) ? (saved as ArenaId) : DEFAULT_ARENA;
}

/** How far a camera view's position is from its target, and its angle from straight down, in radians. */
export function cameraAngles(view: { position: Vec3; target: Vec3 }): { distance: number; polar: number } {
  const [dx, dy, dz] = [0, 1, 2].map((i) => view.position[i]! - view.target[i]!) as [number, number, number];
  const distance = Math.hypot(dx, dy, dz);
  return { distance, polar: Math.acos(dy / distance) };
}

/** How much a point on the ground `distance` from what the camera looks at is blurred, from 0 to 1, as the shader works it out. */
export function blurAt(distance: number): number {
  const t = Math.min(Math.max((distance - BLUR.inner) / (BLUR.outer - BLUR.inner), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * The stone pattern on the board's hexes (tiles.ts), as how far each part moves the tile's colour,
 * up or down, as a share of it: broad mottling, fine grain, hairline cracks (darkening), wear along
 * the edges (darkening, over about `edgeWidth` world units in from them), pale scuffs, and a border
 * carved `borderInset` world units in from the edges (darkening, with a pale lip inside it).
 */
export const TILE_TEXTURE = {
  mottle: 0.2,
  grain: 0.07,
  cracks: 0.38,
  edgeWidth: 0.14,
  edgeDarken: 0.26,
  scuffs: 0.08,
  borderInset: 0.15,
  border: 0.24,
} as const;

// ---------------------------------------------------------------------------------------------
// Effects (docs/viewer-spec.md section 5, Effects): the punchy style, from the study in
// art/effects-study/ (its `STYLES.punchy`). Colours are sRGB hex, sizes world units, times seconds.

/** What an ability's projectile is, when it has one. */
export type ProjectileKind = 'arrow' | 'bolt' | 'stone' | 'fireball';

/** How an ability looks: its colour, and its projectile's kind if it looses or lobs one. */
export interface AbilityLook {
  readonly colour: number;
  readonly projectile?: ProjectileKind;
}

/**
 * Each ability's look, by its name: every unit's and every monster's (a test checks there is one for
 * each, with a projectile for those delivered by `projectile` or `lob`). An ability missing from the
 * table takes its damage type's default (`EFFECTS.abilityDefault`).
 */
export const ABILITY_LOOKS: Readonly<Record<string, AbilityLook>> = {
  // 1-cost
  Loyal: { colour: 0xffd98a },
  'Barrow-blade': { colour: 0xbfe0ff },
  'Stone toss': { colour: 0xe8c890, projectile: 'stone' },
  'Shield bash': { colour: 0xdfe6f0 },
  Doorward: { colour: 0xffc94d },
  Sneak: { colour: 0xa6c75a },
  'Warg bite': { colour: 0xe0573e },
  Volley: { colour: 0xe08a3c, projectile: 'arrow' },
  // 2-cost
  'Slip away': { colour: 0xd8e4ff },
  'Lórien volley': { colour: 0xd4ecb0, projectile: 'arrow' },
  "Ranger's shot": { colour: 0xffd56a, projectile: 'arrow' },
  'Horn of the Hornburg': { colour: 0xffd34d },
  'Lord of Moria': { colour: 0x9fc0ff },
  'Piercing arrow': { colour: 0xff7a3c, projectile: 'arrow' },
  Flock: { colour: 0xb6d97a, projectile: 'bolt' },
  'Black Breath': { colour: 0x9fe6c0, projectile: 'bolt' },
  // 3-cost
  'Riddles in the Dark': { colour: 0xc8a8ff },
  'My precious': { colour: 0xf0c040 },
  'And my axe!': { colour: 0xffa040 },
  'Horn of Gondor': { colour: 0xffc94d },
  'Spear thrust': { colour: 0xd8e070 },
  Shieldmaiden: { colour: 0xfff0c0 },
  'Bred for war': { colour: 0xd04a2a },
  'Shadow ride': { colour: 0x8fdcb0 },
  // 4-cost
  Flurry: { colour: 0xe8f0ff, projectile: 'arrow' },
  'Healer of Rivendell': { colour: 0x9cf0b0 },
  Andúril: { colour: 0xcfe6ff },
  'Forth Eorlingas!': { colour: 0xffd34d },
  'Iron Hills': { colour: 0xff8a3c },
  'Fire of Orthanc': { colour: 0xff7a2a, projectile: 'fireball' },
  'Unleash the Orcs': { colour: 0xe06a2a },
  // 5-cost
  'You shall not pass': { colour: 0x9fd0ff },
  'Light of the Eldar': { colour: 0xe8f4ff },
  'Morgul mace': { colour: 0x9ae06a },
  'Hoom, hom!': { colour: 0xb8a070, projectile: 'stone' },
  Sweep: { colour: 0xff5a1e },
  // Monsters
  Smash: { colour: 0xd09050 },
  Tentacles: { colour: 0x6ad0c0 },
  Trample: { colour: 0xe0b070 },
  'Whip of flame': { colour: 0xff6a1a },
};

/** What a ranged basic attack looses: an arrow, a thrown stone, or a bolt of light. */
export type ShotKind = 'arrow' | 'stone' | 'bolt';

/**
 * How a ranged basic attack looks: what it looses, and its colour, which its streak or glow takes.
 * An arrow's `shaft`, when given, tints the arrow itself, dark for the Orcs' black-fletched arrows.
 */
export interface ShotLook {
  readonly kind: ShotKind;
  readonly colour: number;
  readonly shaft?: number;
}

/**
 * Each ranged unit's and monster's basic attack, by its id (a test checks there is one for each with
 * a range of 2 or more). A unit missing from the table, such as one an item gave range, takes
 * `EFFECTS.shot.default`.
 */
export const SHOT_LOOKS: Readonly<Record<string, ShotLook>> = {
  // Archers
  pippin: { kind: 'stone', colour: 0xe8c890 },
  gorbag: { kind: 'arrow', colour: 0xe0703a, shaft: 0x5a4a44 },
  haldir: { kind: 'arrow', colour: 0xd4ecb0 },
  faramir: { kind: 'arrow', colour: 0xffd56a },
  lurtz: { kind: 'arrow', colour: 0xff6a3c, shaft: 0x5a4a44 },
  legolas: { kind: 'arrow', colour: 0xe8f0ff },
  // Sorcerers
  radagast: { kind: 'bolt', colour: 0xb6d97a },
  elrond: { kind: 'bolt', colour: 0x9cf0b0 },
  saruman: { kind: 'bolt', colour: 0xffb060 },
  gandalf: { kind: 'bolt', colour: 0x9fd0ff },
  galadriel: { kind: 'bolt', colour: 0xe8f4ff },
  // Monsters
  'goblin-archer': { kind: 'arrow', colour: 0xc8783a, shaft: 0x5a4a44 },
  watcher: { kind: 'bolt', colour: 0x6ad0c0 },
  balrog: { kind: 'bolt', colour: 0xff6a1a },
};

export const EFFECTS = {
  /**
   * A ranged basic attack's shot (SHOT_LOOKS), lighter than an ability's projectile. It leaves from
   * the shooter's muzzle (models.ts: where its attack clip looses it, or `ahead` of its chest without
   * one) and flies to the target's chest, rising in an arc of `arc` times the distance along the
   * ground. An arrow is drawn `across` and `along` times its model, with a `streak` long behind it
   * and `width` times an ability's streak; a stone `stone` big with a shorter streak; a bolt a
   * spinning shard of light `size` across and `stretch` times that long, in a glow `glow` across,
   * with `trail` glowing copies behind it, the first `trailSize` across. A `flash` glows at the
   * muzzle as it leaves, bright for a bolt and faint for an arrow or stone; and `impact` sparks burst
   * where one lands, in its colour.
   */
  shot: {
    default: { kind: 'bolt', colour: 0xffc850 } as ShotLook,
    ahead: 0.3,
    arc: { arrow: 0.07, stone: 0.16, bolt: 0.02 },
    arrow: { across: 1.25, along: 0.95 },
    streak: { arrow: 1.5, stone: 0.7, width: 0.6 },
    stone: 0.17,
    bolt: { size: 0.12, stretch: 2.2, glow: 1.05, trail: 8, trailSize: 0.7 },
    flash: { seconds: 0.14, bolt: 0.95, arrow: 0.45 },
    impact: { count: 5, speed: 3.5, seconds: 0.22, glow: 0.7 },
  },
  /** An ability not in ABILITY_LOOKS: physical gold, magic blue-white, true white. */
  abilityDefault: {
    physical: { colour: 0xffc850, projectile: 'arrow' },
    magic: { colour: 0xbfe0ff, projectile: 'bolt' },
    true: { colour: 0xffffff, projectile: 'bolt' },
  },
  /** Sparks at a unit an ability reaches, by damage type; more for a big moment. */
  sparks: { physical: 0xffd27a, magic: 0x8ac8ff, true: 0xffffff, count: 8, bigCount: 16, seconds: 0.3, speed: 6 },
  /** The edges of telegraphs and aim lines, in the sides' colours. */
  sides: TEAM_COLOURS,
  /** The glow gathering at a caster through its wind-up, fading out this long after the release. */
  gather: { size: 1.4, fade: 0.1 },
  /** A telegraphed hex flashes for this long after it lands. */
  telegraph: { linger: 0.35 },
  /**
   * A cast a stun interrupts in its wind-up (section 5, Interrupt): its telegraph, aim lines and glow
   * drop to nothing over `drop` seconds, and its glow breaks into a fizzle: `count` sparks, fewer and
   * smaller than an impact's, in the ability's colour dulled `dull` of the way to `grey` and dimmed to
   * `dim` of its brightness, which scatter out at up to `speed` and fall under `gravity` over `seconds`.
   */
  interrupt: { drop: 0.1, fizzle: { seconds: 0.3, count: 6, speed: 1.6, gravity: 7, size: 0.035, grey: 0x8c8a86, dull: 0.6, dim: 0.65 } },
  /** An aim line's width, from the start of the wind-up to its end. */
  aimLine: { from: 0.012, to: 0.032 },
  /**
   * A lob's arc above the line from caster to landing: low enough that it stays below the
   * labels of the units between caster and target from the starting camera, rather than behind them.
   */
  lob: { arc: 1.3, trail: 1.1 },
  /** How much bigger an arrow is drawn than its model, across and along: thick enough to read in a volley. */
  arrow: { across: 1.9, along: 1.3 },
  /**
   * The streak behind an arrow or a thrown stone: a bright core in the ability's colour, light added
   * to what is behind, over a wider edge painted at `edgeOpacity` in a deep, saturated cut of that
   * colour (`edgeLightness`), so it reads on pale stone and shells too, where added light washes out.
   */
  streak: { length: 3.2, width: 0.08, edge: 0.15, edgeOpacity: 0.6, edgeLightness: 0.3, stoneLength: 1.6 },
  /** A thrown stone's size (a lobbed one's is bigger) and colour, dark, to stand out from the sandstone. */
  stone: { size: 0.28, lobSize: 0.34, colour: 0x5e5244 },
  /** A charge's ribbon: how far back it trails, in seconds of the charge, how wide, and its fade after. */
  ribbon: { seconds: 0.35, width: 1.1, fade: 0.35 },
  /**
   * A shockwave ring on landing, out to the aim's hexes; its band as a share of its radius; and for a
   * cone, how long after its nearest hex's ring each further hex's comes, in seconds per world unit.
   * Rings fade out over `edgeFade` world units across the board's edge, half inside it and half past it.
   */
  shockwave: { seconds: 0.45, width: 0.07, sweep: 0.025, edgeFade: 0.5 },
  /** A lob's scorch on the ground. */
  scorch: { colour: 0x1a1008, strength: 0.55, seconds: 2.2, radius: 1.5 },
  /** A wave on the ground from the caster, for an ally aim: dimmer than a shockwave, as it threatens nothing. */
  wave: { seconds: 0.5, strength: 0.4 },
  /** A glow at a unit an ability reaches. */
  impactGlow: { seconds: 0.18, size: 1, bigSize: 1.6 },
  /** Every hit: a push away from the source and back, and a squash that springs back. */
  hit: { push: 0.22, pushSeconds: 6 / 30, squash: 0.16, squashSeconds: 0.22 },
  /** The health bar's pale chunk for health just lost: it holds, then drains. */
  drain: { hold: 0.25, seconds: 0.35 },
  /** Floating numbers pop in from this many times their size over `seconds`. */
  numbers: { pop: 1.7, seconds: 4 / 30 },
  /**
   * Big moments: an ability reaching `units` or more enemies on one landing, or reaching one with a
   * wind-up of `windup` seconds or more. The camera shakes by up to `shake`, dying away over
   * `shakeSeconds`; the caster and the units reached hold their pose `hitStop` seconds, then catch
   * up at twice the speed; an area of radius `flashRadius` or a lob flashes the screen.
   */
  big: { units: 3, windup: 0.5, shake: 0.14, shakeSeconds: 0.5, hitStop: 0.08, flashRadius: 2, flash: 0.22, flashSeconds: 0.3 },
  /** Gold stars circling a stunned unit's head. */
  stun: { colour: 0xffd34d, count: 3, size: 0.13, radius: 0.36, turnsPerSecond: 1, grow: 0.15 },
  /** The thin ring under a unit while a buff lasts, in its stat's colour. */
  buff: {
    colours: { attackDamagePct: 0xff8a4a, attackSpeedPct: 0xffd34d, armor: 0xffc94d, magicResist: 0xb89cff, abilityPower: 0x7fc8ff },
  },
  /**
   * A Rider's flank charge (section 5, The flank charge): its ribbon, and the dust behind it, as an
   * ability's charge has, in the Rider trait's colour, the horsemen's green-gold.
   */
  flank: { colour: 0xc8e070 },
  /**
   * The Nazgûl's prey (section 5, The prey), in the hunting side's colour (`sides`), for the rest of
   * the fight: a mark beside its health bar, which pulses gently, and its hex on the ground under it,
   * outlined `size` times a status ring's hex at `strength` and lit faintly at `fill`, growing in over
   * `grow` seconds, with a ping running out from it to `ping` times its size, `pulse` times a second.
   */
  prey: { grow: 0.25, pulse: 0.8, size: 1.1, ping: 1.4, strength: 1, fill: 0.45 },
  /**
   * A Hobbit shrugging off a control effect (section 5, Shrugs): a brief gold flare, `size` across,
   * over `seconds`, with `count` motes thrown out: at its head, where a stun's stars or a silence's or
   * taunt's mark would have shown; or for a knockback or throw at its feet, `side` towards the unit
   * it came from, the motes thrown out along the ground on that side.
   */
  shrug: { colour: 0xffe08a, seconds: 0.3, size: 1.1, count: 6, speed: 2.4, side: 0.35 },
  /**
   * The Captain's file in planning (section 5, The Captain's file): its hexes lit faintly in this
   * colour, a pale steel blue apart from the drop marker's gold and red, `fill` and `edge` strong.
   */
  file: { colour: 0xd8e4ff, fill: 0.16, edge: 0.55 },
  /** Thin rings under slowed and reduced units, icy blue and dark red. */
  rings: { slow: 0x9fd8ff, reduce: 0x8a1f1a, grow: 0.15 },
  /**
   * The shell round a shielded unit: it pops in, and ripples when it absorbs damage. Faint, so the
   * unit and its swing read through it: the faceted edges carry the look. Its radius is `size` times
   * the unit's chest height, plus `pad`, at most `maxRadius`.
   */
  shield: { colour: 0x9fd8ff, fill: 0.035, edges: 0.4, size: 0.85, pad: 0.05, maxRadius: 0.82, pop: 0.35, popSeconds: 0.35, grow: 0.22, ripple: 0.25 },
  /** A dying unit breaks into shards in its livery colour, which fall and fade. */
  shards: { count: 16, seconds: 0.7, size: [0.06, 0.14], speed: [1.5, 3.5], gravity: 10 },
  /** Dust thrown up behind a charge, a puff every `every` seconds of it. */
  dust: { colour: 0x8a7660, every: 0.1, seconds: 0.8, size: 0.2 },
  /**
   * A knockback (section 5, Knockback): dust kicked up at the unit's feet as it sets off, `kick` puffs
   * `kickSize` across, and trailing behind it along its path, a puff every `every` seconds `size`
   * across, each fading over `seconds`; all of it gone `fade` seconds after it arrives.
   */
  knockback: { fade: 0.3, kick: 6, kickSize: 0.26, every: 0.05, size: 0.17, seconds: 0.3 },
  /** A swap's faint ribbon after each unit (section 5, Swap): `width` of a charge's, at `strength` of its brightness. */
  swap: { width: 0.45, strength: 0.45 },
  /**
   * A unit thrown in the lob's arc (section 5, Travel, Throw): it tumbles `tumble` whole turns over
   * its flight, about its chest, with the lob's trail of glows behind it. The thrower's own boulder
   * (Treebeard's `boulder` bone) is hidden for `hideBoulder` seconds from the release, as his cast
   * clip shows it leaving his hand, until he tears up another.
   */
  throw: { tumble: 1, trail: 12, hideBoulder: 0.3 },
  /**
   * An execute (section 5, Execute): a slash `length` long and `width` wide across the unit, cutting
   * across in its first `cut` of `seconds` and fading over the rest; and `count` dark-red sparks
   * (`sparks`), flying out at up to `speed`, over `sparkSeconds`.
   */
  execute: { seconds: 0.4, cut: 0.25, length: 1.8, width: 0.1, tilt: 0.6, sparks: 0x9a1410, count: 18, speed: 5, sparkSeconds: 0.45 },
  /**
   * A silenced unit's seal over its head (section 5, Statuses, Silence): an eight-sided ring of cold
   * grey `size` across, `above` its head, painted at `opacity`, turning `turnsPerSecond`, with `motes`
   * puffs of dark mist circling it; it grows in and out over `grow` seconds.
   */
  silence: { colour: 0x6f7a86, mist: 0x2a3038, size: 0.42, above: 0.38, opacity: 0.85, turnsPerSecond: 0.2, motes: 5, moteSize: 0.075, grow: 0.15 },
  /**
   * A taunt's line from the taunted unit's chest to its taunter's (section 5, Statuses, Taunt), in
   * the taunter's side's colour, `width` thick at `strength`, pulsing down by `pulse` `rate` times a second.
   */
  taunt: { width: 0.03, strength: 0.8, pulse: 0.45, rate: 1.2 },
} as const;

/**
 * How the Gifts that act at tick 0 look in a fight (docs/viewer-spec.md section 5, Effects, Gifts),
 * from their `gift` events; effects.ts works out what is live and fx.ts draws it. Times in seconds,
 * sizes in world units.
 *
 * - `tiers`: each Gift tier's colour, as the `--tier-*` tokens in style.css.
 * - `sweep` (stat Gifts): one band of light a team crossing its half left to right on screen over
 *   `seconds`, from `pad` past one side of the board to `pad` past the other: a soft strip `band` wide
 *   at `strength`, its head bright, and behind it each hex of the half lighting to `hex` as the head
 *   passes and fading over `hexFade`, its edge painted in a deep cut of the colour (`edgeLightness`)
 *   at up to `edgeOpacity`, so a silver one reads on pale stone.
 * - `ring` (stat Gifts): a twelve-sided ring at the feet of each unit listed, as the sweep passes it
 *   (at once under reduced motion), swelling from `from` to `to` across over the first `swell` of
 *   `seconds` and fading over the rest; a bright core at `strength` over a painted edge `edge` wider.
 * - `mana`: fireworks over each unit listed: a mote rises from its chest to `above` its head over
 *   `rise`, then bursts into `count` faceted sparks streaking out at up to `speed` and falling under
 *   `gravity`, `size` across and `stretch` times that long, gone `seconds` from the start, with a
 *   flash `flash` across.
 * - `column` (Light of Valinor): a hexagonal column of warm gold `height` tall and `radius` wide, at
 *   `strength`, drops onto each unit listed over `drop`, with a pale core `core` of its width, then
 *   thins to `thin` of its width and fades, gone `seconds` from the start; a glow `glow` across where
 *   it lands, and its hex lit.
 * - `horn` (Horn of Helm Hammerhand): `count` rings, `gap` apart, each rolling out over `seconds`
 *   from the middle of the Horn team's back edge across the enemy half, a thin band `width` of its
 *   radius on the ground with a low wall `wall` tall over it, fading upwards, at `strength`.
 */
export const GIFT_FX = {
  tiers: { silver: 0xcfd8e3, gold: 0xe9bb4b, mithril: 0x7fe0f2 },
  sweep: { seconds: 0.6, band: 1.1, pad: 1.6, hex: 0.5, hexFade: 0.15, strength: 0.5, edgeLightness: 0.42, edgeOpacity: 0.75 },
  ring: { seconds: 0.8, swell: 0.3, from: 0.35, to: 0.82, strength: 0.95, edge: 0.06, edgeLightness: 0.3, edgeOpacity: 0.7 },
  mana: { seconds: 0.75, rise: 0.14, above: 0.35, count: 16, speed: 2.2, gravity: 3.2, size: 0.035, stretch: 3.5, flash: 1.2 },
  column: { seconds: 0.6, drop: 0.1, height: 3.6, radius: 0.36, core: 0.4, thin: 0.25, strength: 0.4, colour: 0xffcf6a, glow: 1.8 },
  horn: { count: 3, gap: 0.3, seconds: 1, width: 0.018, wall: 0.45, strength: 0.9 },
} as const;

/**
 * The star-up (docs/viewer-spec.md section 4, Star-up), "Gathering + Forge": its times in seconds
 * from its start, sizes in world units, and colours, silver at 2★ and gold at 3★. starup.ts works out
 * what is live and how far through from them, and fx.ts and scene.ts draw it.
 *
 * - `stagger`: how far apart merges found in one view start, in the order of their places.
 * - `shards`: each spent copy's shards: `count` of them, each setting off up to `delay` after the
 *   first and flying `seconds`, up to `arc` above the straight line at the middle of its arc and
 *   `wander` to its side there, from `spread` round where the copy stood, `rise` above the ground,
 *   into the kept copy's chest; `size` across. One from outside the board and bench comes from
 *   `below` the screen's bottom edge, in world units at the ground.
 * - `brace` (2★): the kept copy squashes `squash` and glows `glow` over `seconds`, from `at`.
 * - `swap`: when the new model takes the old one's place at 2★; at 3★ the crack does.
 * - `spring`: the new model springs up `up` and settles over `seconds`, from a squash of `from`.
 * - `glow`: the new model's glow, from `strength`, fading over `seconds`.
 * - `flash`: a flash at the kept copy's chest, as wide as given for each star level, over `seconds`.
 * - `rings`: hex-shaped rings on the ground from `from` out to each of `to`, each `gap` behind the
 *   one before, over `seconds` (the second `later` longer).
 * - `medal`: the label's medallion turns `turn` degrees, swaps its badge edge-on, and turns back
 *   over `seconds`, swelling by `pop`; rays burst behind it from the swap, over `raySeconds`, out to
 *   `rays` times their size.
 * - `shell` (3★): the kept copy's model in gold, lit from within at `glow`, shrinking from `from` to
 *   `to` times its size over `seconds`, from `at`.
 * - `blow` (3★): one hammer blow at `at`: `sparks` sparks over `sparkSeconds`, the shell pulsing to
 *   `pulse` over `pulseSeconds`, a squash of `squash` over `seconds`, and a shake of `shake`
 *   dying away over `shakeSeconds`.
 * - `crack` (3★): at `at`, after a hit-stop of `hitStop`: `shards` gold shards fly out over
 *   `seconds`, and the camera shakes by `shake` over `shakeSeconds`.
 * - `pillar` (3★): a pillar of light `height` tall and `radius` wide, which thins and fades over `seconds`.
 * - `still`: under reduced motion, the old model fades out as the new one fades in over `seconds`.
 */
export const STAR_UP = {
  stagger: 0.25,
  colours: { 2: 0xdfe6ee, 3: 0xf3d27a },
  shards: { 2: 11, 3: 18, delay: 0.16, seconds: { 2: 0.55, 3: 0.7 }, arc: [0.9, 1.7], wander: 0.6, spread: 0.32, rise: 0.6, size: [0.055, 0.11], below: 1.5 },
  brace: { at: 0.44, seconds: 0.32, squash: 0.14, glow: 0.4 },
  swap: 0.8,
  spring: { 2: { from: 0.14, up: 0.14 }, 3: { from: 0, up: 0.18 }, seconds: 0.6 },
  glow: { 2: 1.1, 3: 1, seconds: 0.6 },
  flash: { 2: 1.9, 3: 2.5, seconds: 0.42 },
  rings: { 2: [1.15], 3: [1.7, 2.6], from: 0.3, gap: 0.16, seconds: 0.65, later: 0.14 },
  medal: { 2: { turn: 90, pop: 0.2, rays: 1 }, 3: { turn: 450, pop: 0.35, rays: 1.5 }, seconds: { 2: 0.46, 3: 0.66 }, raySeconds: { 2: 0.56, 3: 0.8 } },
  shell: { at: 0.4, seconds: 0.44, from: 1.3, to: 1.07, glow: 0.55 },
  blow: { at: 0.94, sparks: 14, sparkSeconds: 0.66, pulse: 1.85, pulseSeconds: 0.26, squash: 0.11, seconds: 0.22, shake: 0.04, shakeSeconds: 0.26 },
  crack: { at: 1.26, hitStop: 0.12, shards: 36, seconds: 1.05, shake: 0.09, shakeSeconds: 0.52 },
  pillar: { height: 5.5, radius: 0.55, seconds: 1.15 },
  still: { seconds: 0.3 },
} as const;

// ---- Gifts made clear: row Gifts lighting their rows while a unit is dragged (client-engineer's block).

/**
 * While the person drags a unit in planning, each row a row Gift reaches (docs/game-spec.md section
 * 12, Drag and drop) has its hexes' stone mixed `tint` of the way to its tier's colour, `colours`, the
 * --tier-* tokens of style.css; its tag stands `tagGap` to the left of the row's leftmost hex. In the
 * compact layout, where the side columns cover the board's sides, it starts `tagInset` left of that
 * hex's centre instead, at its edge, and lies over the row.
 */
export const GIFT_ROWS = {
  tint: 0.62,
  colours: { silver: 0xcfd8e3, gold: 0xe9bb4b, mithril: 0x7fe0f2 },
  tagGap: 0.7,
  tagInset: 0.75,
} as const;
