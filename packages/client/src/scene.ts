// The Three.js scene: board, units, overlays and effects (docs/viewer-spec.md sections 3–5; the
// effects are worked out in effects.ts and drawn by fx.ts), the
// marker that shows where a dragged unit or item would go while planning, and which unit is under
// the pointer, for its hover card and for dragging. Units are drawn as the model for their star
// level once loaded (models.ts), monsters and summons as their 1★ models, playing the clips
// animation.ts picks if it is rigged, and as pawns until then.

import {
  BOARD_COLS,
  BOARD_HEXES,
  GIFTS,
  PLAYER,
  TEAM_ROWS,
  TICKS_PER_SECOND,
  boardIndex,
  boardPlace,
  fromPlacement,
  toOffset,
  type BoardPlace,
  type ItemId,
  type OwnedUnit,
  type Place,
  type Star,
  type Team,
  type UnitState,
} from '@lotr-tactics/sim';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { loadArena } from './arena.js';
import { CLIPS, fightFacing, fightPoseInto, labelLift, newPose, planningPoseInto, sinkDelay, type ClipLengths, type ClipSet, type PoseBuffer } from './animation.js';
import { HEX_RADIUS, benchToWorld, hexToWorld, placeAtPoint, type Point } from './layout.js';
import type { Box } from './tip-place.js';
import { fileOf, isCaptain } from './captain-file.js';
import { ModelSwaps, Redraws } from './drawing.js';
import type { PlanningRing } from './flow.js';
import { copyModel, firstModelsSettled, loadModels, modelShader, modelShaders, modelsLoaded, shaderSample, type BowShot, type ModelCopy, type ModelShader, type Muzzle, type Shell } from './models.js';
import type { Progress } from './loading.js';
import { TurnHold } from './gestures.js';
import { Effects, shotLook, type HitState, type ScreenState, type ThrownState, type Vec3Out } from './effects.js';
import { FxView, type FxUnits, type StarUpPieces } from './fx.js';
import { giftManaOf, type GiftMana } from './callouts.js';
import type { GiftRow } from './gifts.js';
import { liveryOf } from './livery.js';
import { icon } from './ui/dom.js';
import { EFFECT_TICKS, FLOATING_TEXT, type FloatingText, type MutablePoint, type Playback } from './playback.js';
import { ARENAS, BENCH_NOTE_HEIGHT, BOARD_COLOURS, GIFT_ROWS, CAMERA, CAMERA_FOV, CAMERA_GLIDE, CAMERA_LIMITS, DEFAULT_ARENA, EFFECTS, MAX_PIXEL_RATIO, PAWN_COLOUR, STAR_UP, compactView, framesIn, type ArenaId, type ArenaLook, type CameraView, type Focus, type Framing, type Room } from './look.js';
import { Post } from './post.js';
import { stoneTiles } from './tiles.js';
import { LABEL, LARGE_PAWN_SCALE, MINOR_PAWN_SCALE } from './stars.js';
import { StarUps, drawnStar, newStarUpFrame, starUpInto, type PlayerUnits, type StarUp } from './starup.js';
import { FloatView } from './ui/float.js';
import { CalloutView } from './ui/callouts.js';
import { UnitLabel, type LabelMarks } from './ui/labels.js';
import { isLarge, modelStar } from './units.js';

/** How far a board hex's corners are from its centre. */
const HEX_TILE_RADIUS = HEX_RADIUS;

/** How opaque the board's hexes are, so the paving under them shows through a little and they sit in the arena. */
const BOARD_OPACITY = 0.72;

/** The bench's tiles: darker stone, set into the paving. */
const BENCH_COLOUR = 0x5f4c3b;

/** How far a board hex and a bench tile stand, from the paving up to their tops at 0, and how much their top edges are bevelled. */
const TILE_HEIGHT = 0.16;
const TILE_BEVEL = 0.05;

/** The space between a unit's label and the floating numbers above it, in pixels. */
const TEXT_GAP = 2;

/** Opacity of an untargetable unit. */
const UNTARGETABLE_OPACITY = 0.35;

/** No Gift mana, for a scene without a fight. */
const NO_GIFT_MANA: ReadonlyMap<number, GiftMana> = new Map();

/** The drop marker's colours: where a drag can go, and where it can't. */
const MARKER_COLOURS = { ok: 0xf3d27a, no: 0xe35d5b } as const;

/** How high a pawn's chest is, before the pawn is scaled: where projectiles leave it and strike it. */
const PAWN_CHEST = 0.9;

/** The longest the models wait for a shader to compile in the background, in milliseconds. */
const COMPILE_WAIT_MS = 3000;

/** A player's board and bench, as their view gives them, with whose they are. */
export type PlanningBoard = PlayerUnits;

interface UnitView {
  /**
   * Placed and pushed by the scene; holds the body, in `squash`, and the label. Only the body's
   * model or pawn turns.
   */
  readonly group: THREE.Group;
  /** Holds the body, and squashes it as a hit lands. */
  readonly squash: THREE.Group;
  readonly unitId: UnitState['unitId'];
  /** The star level it is drawn at: its own, or the old one until its star-up's swap. */
  star: Star;
  /** Its own star level. */
  readonly owned: Star;
  /** The team whose half it faces from. */
  readonly team: Team;
  readonly look: Team;
  /** Summons, which have no star level. */
  readonly summon: boolean;
  /** Summons other than the Eye's Nazgûl, which are smaller pawns. */
  readonly minor: boolean;
  /** The unit's id: its index in the fight, or its owned unit's id while planning. */
  readonly key: number;
  body: Body;
  readonly label: CSS2DObject;
  readonly overlay: UnitLabel;
  /** What its star-up adds (section 4, Star-up), and whether it shows one, to put back once it is over. */
  starUp: StarUpParts | null;
}

/** What a star-up adds to a unit's view while it plays. */
interface StarUpParts {
  /** Under reduced motion, the old model, fading out over the new one. */
  old: Body | null;
  /** At 3★, the shell, and its own copy of the shell material. */
  shell: Shell | null;
  shellMaterial: THREE.MeshStandardMaterial | null;
  /** How long its hit-stop has held it so far, which holds the unit's idle. */
  held: number;
}

/** What draws an effect, marked with the last frame its effect was in the playback's lists (`sync`). */
interface EffectView {
  seen: number;
}

/** A floating number. */
interface TextView extends EffectView {
  readonly object: CSS2DObject;
  /** Its elements: the positioned one, and the one inside it that pops in (ui/float.ts). */
  readonly float: FloatView<HTMLElement>;
  /** How far up it is moved, in pixels, to clear its unit's label. */
  lift: number;
}

/**
 * What draws a unit, monster or summon: its model, or a pawn while its model is missing or
 * loading.
 */
interface Body {
  /** What the unit's group holds: the model or the pawn. */
  readonly object: THREE.Object3D;
  /** What turns to face: the model or the pawn. */
  readonly turn: THREE.Object3D;
  /** Whether it is the unit's model rather than a pawn. */
  readonly model: boolean;
  /**
   * Whose model it is and at which star level, so another view of that unit can take it up again,
   * on either side; null for a pawn.
   */
  readonly unitId: UnitState['unitId'] | null;
  readonly star: Star | null;
  /**
   * Where the bottom edge of the unit's label goes, holding still through planning and fights: 1.8
   * above the ground, times the model's scale, clear of what it reaches in its attacks and casts
   * (stars.ts, labelHeight).
   */
  readonly labelHeight: number;
  /** How much higher the label goes in `victory`, to clear the weapon the unit raises. */
  readonly labelRise: number;
  /** The height of its chest as it stands, which projectiles leave from and strike. */
  readonly chest: number;
  /**
   * How far to its left it shoots, in radians (aim.ts): `turn` faces this far to the right of where
   * the unit faces, so its shot goes where the unit faces. 0 for a pawn.
   */
  readonly aim: number;
  /** Where its shot leaves its bow, for a rigged archer's model (models.ts); null otherwise. */
  readonly bow: BowShot | null;
  /** Where its ranged attack's shot leaves, in its own frame facing +z; null for a pawn, or a model without one. */
  readonly muzzle: Muzzle | null;
  /** Plays a rigged model's clips; null for a static model or a pawn. */
  readonly animator: Animator | null;
  /** Fades the whole body, for untargetable and dying units. */
  fade(opacity: number): void;
  /** Lights it from within in a colour, for a star-up; 0 puts it back. */
  glow(colour: number, strength: number): void;
  /** A star-up's shell: a copy of it in `material`, which follows its pose. */
  shell(material: THREE.Material): Shell;
  /** Makes a body taken off the scene ready to show again, unfaded and posed afresh. */
  reset(): void;
  dispose(): void;
}

/** A unit under the pointer: one in the fight by its id, or a planning unit by its owned id, with its label. */
export type UnitPick =
  | { readonly kind: 'fight'; readonly id: number; readonly label: HTMLElement }
  | { readonly kind: 'planning'; readonly id: number; readonly label: HTMLElement };

/**
 * A tile with its top at 0 and its top edge bevelled: a prism of `sides` sides, `radius` from its
 * centre to a corner, the first corner towards +z (pointy-top for a hex).
 */
function tile(radius: number, sides: number, phase = 0): THREE.BufferGeometry {
  // From the bottom edge up and in, so the faces point out.
  const profile = [
    new THREE.Vector2(radius, -TILE_HEIGHT),
    new THREE.Vector2(radius, -TILE_BEVEL),
    new THREE.Vector2(radius - TILE_BEVEL, 0),
    new THREE.Vector2(0, 0),
  ];
  return new THREE.LatheGeometry(profile, sides, phase);
}

const geometry = {
  hex: tile(HEX_TILE_RADIUS, 6),
  body: new THREE.CylinderGeometry(0.3, 0.42, 0.9, 6),
  head: new THREE.IcosahedronGeometry(0.25, 0),
  nose: new THREE.ConeGeometry(0.09, 0.28, 4),
  // Drop markers: a hex outline and fill matching the board's pointy-top hexes, and a square for bench tiles.
  hexOutline: new THREE.RingGeometry(0.78, HEX_TILE_RADIUS, 6, 1, Math.PI / 2),
  hexFill: new THREE.CircleGeometry(0.78, 6, Math.PI / 2),
  tileOutline: new THREE.RingGeometry(0.84, 0.99, 4, 1, Math.PI / 4),
  tileFill: new THREE.CircleGeometry(0.84, 4, Math.PI / 4),
};

/** The size of a bench tile. */
const BENCH_TILE = 1.4;

const noseMaterial = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, flatShading: true });

export class FightScene {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly labels = new CSS2DRenderer();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
  private readonly controls: OrbitControls;
  /**
   * The room the page's compact layout leaves the board, which its starting view is framed for, or
   * null for the framing's own view (docs/viewer-spec.md section 3).
   */
  private room: Room | null = null;
  /** What the compact layout's starting view frames: the whole board, or its near half for planning. */
  private focus: Focus = 'whole';
  /** The room above the shop's drawer, while it is open in planning, which the view keeps to where it fits. */
  private above: Room | null = null;
  /** Whether the person has moved the camera since it was put where it starts. */
  private moved = false;
  /** Whether a press on the board is under way, which the controls turn the camera for. */
  private pressing = false;
  /** Whether the page itself is putting the camera somewhere, which isn't the person moving it. */
  private aiming = false;
  /** The camera easing from one start to another, by the page's clock in milliseconds, or null. */
  private glide: { from: CameraView; to: CameraView; start: number } | null = null;
  /**
   * Everything that belongs to the current fight, or the planning board's units. Turned half round
   * for a fight with team B near.
   */
  private fightLayer = new THREE.Group();
  /** The bench's units, in planning and during fights: never turned. */
  private benchLayer = new THREE.Group();
  private playback: Playback | null = null;
  private units: UnitView[] = [];
  private readonly texts = new Map<FloatingText, TextView>();
  /**
   * Each fight label's height in pixels, which floating numbers rise from above. A ResizeObserver
   * keeps it, so reading it never makes the page lay itself out again mid-frame.
   */
  private readonly labelHeights = new WeakMap<Element, number>();
  private readonly labelSizes = new ResizeObserver((entries) => {
    for (const entry of entries) this.labelHeights.set(entry.target, entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height);
  });
  /** What the fight's abilities, hits and statuses show (effects.ts), and what draws it (fx.ts). */
  private effects: Effects | null = null;
  private readonly fx = new FxView();
  /** How a hit leaves the unit being drawn, written afresh for each, and each unit's shell's ripple. */
  private readonly hit: HitState = { x: 0, z: 0, squash: 0, ripple: 0 };
  private readonly ripples: number[] = [];
  /** The camera's shake this frame, and the screen's flash. */
  private readonly shake: Vec3Out = { x: 0, y: 0, z: 0 };
  private readonly screen: ScreenState = { colour: 0xffffff, strength: 0 };
  /** The flash over the whole view, and what it last showed, so a frame without a change writes nothing. */
  private readonly flashOverlay = document.createElement('div');
  private readonly flashShown = { strength: -1, colour: -1 };
  /** What the effects need of the units, by id. */
  private readonly fxUnits: FxUnits = {
    count: () => this.units.length,
    chest: (unit) => this.units[unit]?.body.chest ?? PAWN_CHEST,
    bow: (unit, out) => bowInto(out, this.units[unit]?.body),
    muzzle: (unit, out) => muzzleInto(out, this.units[unit]?.body),
    shot: (unit) => shotLook(this.playback!.combat.state.units[unit]!.unitId),
    facing: (unit) => facingOf(this.units[unit]?.body),
    livery: (unit) => {
      const view = this.units[unit];
      return view?.body.model === true ? liveryOf(view.unitId) : PAWN_COLOUR;
    },
    team: (unit) => this.playback!.combat.state.units[unit]!.team,
    breakDelay: (unit) => sinkDelay(this.units[unit]?.body.animator?.lengths ?? null),
    shielded: (unit) => {
      const state = this.playback?.combat.state.units[unit];
      return state !== undefined && state.alive && state.statuses.shield > 0;
    },
    ripple: (unit) => this.ripples[unit] ?? 0,
  };
  /** The team drawn as the near side. */
  private side: Team = 'A';
  /** The board's hexes, the near half in the near stone and the far half in the far one, by `tintBoard`. */
  private readonly board = new THREE.InstancedMesh(
    geometry.hex,
    new THREE.MeshStandardMaterial({ flatShading: true, transparent: true, opacity: BOARD_OPACITY }),
    BOARD_HEXES.length,
  );
  /** Bench tiles, shown while planning, and during fights on the play page. */
  private readonly bench = new THREE.Group();
  /** The blur, grade and vignette laid over each frame. */
  private readonly post = new Post();
  /** The person's own units by owned unit id: the planning board's and bench's, or the bench's during a fight. */
  private planning = new Map<number, UnitView>();
  /** The bench and One Ring the bench was last built for during a fight. */
  private benchKey = '';
  /** The view of the person the bench was last seen in during a fight, so an unchanged one isn't compared again. */
  private benchFor: PlanningBoard | null = null;
  /** The star-ups playing on the planning board and bench, or the bench during a fight (section 4, Star-up). */
  private readonly starUps = new StarUps();
  /** What draws each star-up (fx.ts), by star-up, and the ones drawn this frame. */
  private readonly starUpPieces = new Map<StarUp, StarUpPieces>();
  private readonly starUpList: StarUpPieces[] = [];
  /** A star-up at a moment, worked out for a view made while it plays (drawnStar). */
  private readonly starUpScratch = newStarUpFrame();
  /** The star-ups' bells due this frame. */
  private readonly bells: Star[] = [];
  /** Whether the last frame drawn showed a star-up, so the frame after the last one ends is drawn too. */
  private starUpShown = false;
  /**
   * The material a star-up's shell is drawn in: gold, lit from within. Each shell has its own copy,
   * which shares its shader, compiled as the scene starts (`compileEffects`) and with the models'.
   */
  private readonly shellMaterial = new THREE.MeshStandardMaterial({
    color: STAR_UP.colours[3],
    emissive: STAR_UP.colours[3],
    emissiveIntensity: STAR_UP.shell.glow,
    flatShading: true,
    roughness: 0.35,
    metalness: 0.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  /** Where a star-up's kept copy stands, as the frame is drawn. */
  private readonly worldAt = new THREE.Vector3();
  /** Plays a star-up's bell for the star level it reaches: the play page's sound. */
  onStarUpBell: ((star: Star) => void) | null = null;
  /** Each unit's view by its group, to find the unit a ray hits from the mesh it hits (`viewAt`). */
  private readonly viewOf = new WeakMap<THREE.Object3D, UnitView>();
  private planningKey = '';
  /**
   * The shaders the models need, one for rigged models and one for static ones, each set up in the
   * background before the first model that needs it is drawn, so the frame that draws it doesn't
   * stall to compile it (`compileShaders`). Until its shader is ready, a unit is a pawn.
   */
  private readonly shaders = new Map<ModelShader, 'compiling' | 'ready'>();
  /** How many of the shaders are ready. */
  private shadersReady = 0;
  /** Whether the arena has loaded, or failed to. */
  private arenaSettled = false;
  /** The arena the person chose, and the one drawn, which follows it once it has loaded. */
  private arenaChosen: ArenaId = DEFAULT_ARENA;
  private arenaDrawn: THREE.Object3D | null = null;
  /** The arena's sky over its ground, and its sun (look.ts, ArenaLook). */
  private readonly sky = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  /** When pawns swap for their models: once their shader is ready, a few a frame. */
  private readonly swaps = new ModelSwaps();
  /**
   * Whether a frame has anything new to show. One with nothing new draws nothing, so a paused or
   * finished fight, planning under reduced motion, and the board behind the menu cost next to nothing.
   */
  private readonly redraws = new Redraws();
  /**
   * How many planning units play `idle`, as the last frame drawn counted them. Whatever changes the
   * planning units changes what is on screen too, so the frame after it counts them afresh.
   */
  private idlers = 0;
  /**
   * Bodies taken off the scene, disposed of once the next frame is drawn: by then the bodies that
   * replace them use the same shaders, so the renderer keeps them rather than building them again.
   * Until then a new view of the same unit in the same look takes its model up again, as when
   * planning gives way to a fight or a unit is moved, rather than copying it and setting up its
   * materials anew.
   */
  private readonly retired: Body[] = [];
  /** The board, One Ring and look the planning view was last built for, so an unchanged one isn't compared again. */
  private planningFor: {
    readonly player: PlanningBoard;
    readonly bearer: number | null;
    readonly corruption: number | null;
    readonly look: Team;
  } | null = null;
  /** Counts frames, to mark the views of effects still in the playback's lists (`sync`). */
  private frame = 0;
  /** The pose each rigged unit is set to, written afresh for each, so a frame allocates nothing. */
  private readonly pose = newPose();
  /** Where a unit, text or ring is drawn, and a unit's lunge, written afresh for each likewise. */
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly lunge: MutablePoint = { x: 0, z: 0 };
  /** A thrown unit's lift and tumble (effects.ts, thrownInto), and scratch to turn it about its chest. */
  private readonly flying: ThrownState = { lift: 0, tumble: 0, way: 0 };
  private readonly tumbleAxis = new THREE.Vector3();
  private readonly tumbleUp = new THREE.Vector3();
  /** What a fighting unit's label marks, written afresh for each likewise. */
  private readonly marks: LabelMarks = { prey: null, shrugs: 0, istari: 0, rohan: 0 };
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  /** Where a dragged unit or item would go while planning. */
  private readonly marker = new THREE.Group();
  private readonly markerOutline = new THREE.MeshBasicMaterial({ color: MARKER_COLOURS.ok, transparent: true, opacity: 0.95, depthWrite: false });
  private readonly markerFill = new THREE.MeshBasicMaterial({ color: MARKER_COLOURS.ok, transparent: true, opacity: 0.22, depthWrite: false });
  private readonly hexMarker = new THREE.Group();
  private readonly tileMarker = new THREE.Group();
  /** The planning unit whose label is marked as where a dragged item would go. */
  private marked: number | null = null;
  /**
   * The board places whose Captain's file lights (section 5, The Captain's file): a dragged Captain's,
   * which comes first, and the one under the pointer or whose card shows. Null for none.
   */
  private readonly fileFrom: { drag: BoardPlace | null; point: BoardPlace | null } = { drag: null, point: null };
  /** The centres of the lit file's hexes, worked out when it changes. */
  private filePoints: Point[] = [];
  private fileKey = '';
  /** A corner of a file's hex, projected onto the screen (`fileBoxInto`). */
  private readonly fileCorner = new THREE.Vector3();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** The note over the bench that says it is full, shown for a moment by its CSS. */
  private readonly benchNote = document.createElement('div');
  /**
   * The tags at the left end of the rows row Gifts reach, while a unit is dragged in planning, one
   * for each row a Gift can reach, made on first use; and what they and the board's tint last showed.
   */
  private readonly giftRowTags: { readonly object: CSS2DObject; readonly element: HTMLElement }[] = [];
  private giftRowsShown = '';
  /** The plaques naming the fight's Gifts as their events play, over the view. */
  private readonly callouts: CalloutView;
  /** The mana each fighting unit's Gifts gave it, by unit id, tinted on its label until its first cast. */
  private giftMana: ReadonlyMap<number, GiftMana> = NO_GIFT_MANA;
  private readonly raycaster = new THREE.Raycaster();

  constructor(
    private readonly container: HTMLElement,
    private readonly framing: Framing = 'board',
    arena: ArenaId = DEFAULT_ARENA,
  ) {
    // Units are pawns until their models arrive.
    loadModels();
    // At most two device pixels per CSS pixel: a phone's third costs more than it shows.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.labels.domElement.className = 'labels';
    // A big moment's flash over the whole view (effects.ts), under the labels.
    this.flashOverlay.className = 'screen-flash';
    container.append(this.renderer.domElement, this.flashOverlay, this.labels.domElement);

    // The label layer sits on top of the canvas, so it takes the mouse.
    this.controls = new OrbitControls(this.camera, this.labels.domElement);
    // It always looks down into the arena, and never past its edge.
    this.controls.maxPolarAngle = CAMERA_LIMITS.maxPolar;
    this.controls.minDistance = CAMERA_LIMITS.minDistance;
    this.controls.maxDistance = CAMERA_LIMITS.maxDistance;
    this.controls.maxTargetRadius = CAMERA_LIMITS.maxPan;
    this.controls.screenSpacePanning = false;
    // The person has moved the camera once a press of theirs changes it, not when it only presses:
    // a tap on the board, which closes the drawer, leaves the start to follow the page.
    this.controls.addEventListener('change', () => {
      this.redraws.change();
      if (this.pressing && !this.aiming) {
        this.moved = true;
        this.glide = null;
      }
    });
    this.controls.addEventListener('end', () => (this.pressing = false));
    // One finger off the units turns the camera only once it has gone a little way, so a drag that
    // misses its unit doesn't tip the board (docs/game-spec.md section 12, Touch). The hold sits on
    // the container, whose capture comes before the controls on the label layer inside it.
    const hold = new TurnHold();
    container.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && hold.down(event.pointerId, event.clientX, event.clientY), { capture: true });
    container.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'touch' && this.controls.enabled && !hold.move(event.pointerId, event.clientX, event.clientY)) event.stopPropagation();
      },
      { capture: true },
    );
    for (const type of ['pointerup', 'pointercancel'] as const) container.addEventListener(type, (event) => hold.up(event.pointerId), { capture: true });
    this.controls.addEventListener('start', () => (this.pressing = true));
    this.reducedMotion.addEventListener('change', () => this.redraws.change());
    // A WebGL context restored after it was lost starts with a cleared canvas, as a resize does, so
    // the frame is drawn again, even where nothing moves: a paused or finished fight, or the results.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.redraws.change());
    // Behind the near side's back row, looking across the board. A double click on the board, off
    // the units, puts the camera back there; by touch, a double tap does (play/touch.ts).
    this.aim(this.startView());
    this.labels.domElement.addEventListener('dblclick', (event) => {
      if (this.unitAt(event.clientX, event.clientY, event.target) === null) this.resetCamera();
    });

    // The background, fog and lights are the arena's (setArena), set as it arrives.
    this.scene.background = new THREE.Color();
    this.callouts = new CalloutView(container);
    this.scene.fog = new THREE.Fog(0, 1, 2);
    this.scene.add(this.sky, this.sun);
    this.light(ARENAS[arena]);
    // The effects' lights are in the scene from the start, unlit, so every shader is built with them
    // and the first effect that lights the ground compiles nothing (section 5, Effects, Cost).
    this.scene.add(this.fx.group, ...this.fx.lights);
    this.setArena(arena);
    this.buildBoard();
    this.buildBench();
    this.buildBenchNote();
    this.buildMarker();
    this.scene.add(this.fightLayer, this.benchLayer);
    this.compileEffects();
    this.resize();
    // Panels such as the shop bar change the container's size without resizing the window.
    new ResizeObserver(() => this.resize()).observe(container);
  }


  /**
   * Stands the board in another arena (docs/viewer-spec.md section 3, Arena). The one drawn stays
   * until the new one has loaded, then the arena, its background, fog, lights and grade change
   * together. It changes nothing in a fight.
   */
  setArena(id: ArenaId): void {
    this.arenaChosen = id;
    void loadArena(id).then((arena) => {
      // Another chosen while this one loaded.
      if (this.arenaChosen !== id) return;
      this.arenaSettled = true;
      if (this.arenaDrawn !== null) this.scene.remove(this.arenaDrawn);
      this.arenaDrawn = arena;
      if (arena !== null) this.scene.add(arena);
      this.light(ARENAS[id]);
      this.redraws.change();
    });
  }

  /** The background, fog, lights and grade of an arena. */
  private light({ atmosphere, lights, grade }: ArenaLook): void {
    (this.scene.background as THREE.Color).setHex(atmosphere.colour);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(atmosphere.colour);
    fog.near = atmosphere.fogNear;
    fog.far = atmosphere.fogFar;
    this.sky.color.setHex(lights.sky);
    this.sky.groundColor.setHex(lights.ground);
    this.sky.intensity = lights.ambient;
    this.sun.color.setHex(lights.sun);
    this.sun.intensity = lights.sunIntensity;
    this.sun.position.set(...lights.sunFrom);
    this.post.setGrade(grade);
  }
  /**
   * How much of what the scene draws with has loaded, or failed for good, for the play page's loading
   * screen: every unit's 1★ model, the arena, and the models' shaders, which count once every 1★
   * model has settled and each shader they need is ready.
   */
  loadProgress(): Progress {
    const models = firstModelsSettled();
    const settled = models.done >= models.total;
    const shaders = settled && modelShaders().every((shader) => this.shaders.get(shader) === 'ready');
    return { done: models.done + (this.arenaSettled ? 1 : 0) + (shaders ? 1 : 0), total: models.total + 2 };
  }

  /** The element that takes the mouse, for dragging units. */
  get pointerTarget(): HTMLElement {
    return this.labels.domElement;
  }

  /** Turns the mouse controls on or off, so dragging a unit doesn't also turn the camera. */
  set cameraControls(enabled: boolean) {
    this.controls.enabled = enabled;
  }

  /** Whether a fight is shown, rather than the planning board and bench. */
  get showsFight(): boolean {
    return this.playback !== null;
  }

  /** Puts the camera back where it starts. */
  resetCamera(): void {
    this.glide = null;
    this.aim(this.startView());
    this.moved = false;
    this.redraws.change();
  }

  /** Whether the person has moved the camera from where it starts, so the page can offer to put it back. */
  get cameraMoved(): boolean {
    return this.moved;
  }

  /**
   * Frames the camera's start for the room the page's compact layout leaves the board, or with null
   * for the framing's own view, and for what it frames there: the whole board, or the near half in
   * planning. A camera the person hasn't moved goes there, easing when only what it frames or the
   * room's bottom changed; one they have stays where they put it, and goes there when they put it back.
   */
  frameRoom(room: Room | null, focus: Focus = 'whole', above: Room | null = null): void {
    const sameRoom = (a: Room | null, b: Room | null) => a === b || (a !== null && b !== null && (Object.keys(a) as (keyof Room)[]).every((side) => a[side] === b[side]));
    if (sameRoom(room, this.room) && sameRoom(above, this.above) && focus === this.focus) return;
    const ease = this.room !== null && room !== null;
    this.room = room;
    this.above = above;
    this.focus = focus;
    this.restart(ease);
  }

  /**
   * Where the camera starts: its framing's view, or one framed for the compact layout's room, or
   * for the smaller room above the shop's drawer where what it frames fits there.
   */
  private startView(): CameraView {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (this.room === null || width === 0 || height === 0) return CAMERA[this.framing];
    if (this.above !== null) {
      const view = compactView(width, height, this.above, this.focus);
      if (framesIn(view, width, height, this.above, this.focus)) return view;
    }
    return compactView(width, height, this.room, this.focus);
  }

  /**
   * Puts a camera the person hasn't moved where it now starts, after the view's size, room or focus
   * changed: at once, or easing there (`ease`) unless the person asks for less motion.
   */
  private restart(ease = false): void {
    if (this.moved) return;
    const to = this.startView();
    if (!ease || this.reducedMotion.matches) {
      this.glide = null;
      this.aim(to);
    } else {
      const { target } = this.controls;
      const from: CameraView = { position: [this.camera.position.x, this.camera.position.y, this.camera.position.z], target: [target.x, target.y, target.z] };
      this.glide = { from, to, start: performance.now() };
    }
    this.redraws.change();
  }

  /** Moves an easing camera on to where it is at `now`, and ends the ease when it gets there. */
  private stepGlide(now: number): void {
    const glide = this.glide;
    if (glide === null) return;
    const t = Math.min(1, (now - glide.start) / (CAMERA_GLIDE * 1000));
    // Ease out: quick to start, settling gently.
    const k = 1 - (1 - t) * (1 - t) * (1 - t);
    const mix = (a: readonly number[], b: readonly number[]) => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * k) as unknown as readonly [number, number, number];
    this.aim({ position: mix(glide.from.position, glide.to.position), target: mix(glide.from.target, glide.to.target) });
    if (t >= 1) this.glide = null;
    this.redraws.change();
  }

  /**
   * Shows a new fight, replacing what was shown. `side` is drawn as the near team, in blue, on the
   * near, pale half: a fight with team B near is turned half round, so the camera needn't move.
   */
  show(playback: Playback, side: Team = 'A'): void {
    this.clear();
    this.playback = playback;
    this.effects = new Effects(playback);
    this.side = side;
    // What the fight's Gifts show in the page: a plaque for each, and the mana they gave (section 5, Effects, Gifts).
    this.callouts.show(playback.combat.events, side);
    this.giftMana = giftManaOf(playback.combat.events, playback.combat.state.units);
    this.fightLayer.rotation.y = side === 'B' ? Math.PI : 0;
    this.fx.group.rotation.y = this.fightLayer.rotation.y;
    this.fx.side = side;
  }

  /**
   * During a fight, shows the person's bench, which they can still use while it plays; `ring`
   * marks the One Ring's bearer among them. A merge on the bench plays its star-up, without shake or
   * hit-stop while the fight plays; one on the board, made as the fight phase ends, waits for the
   * planning board.
   */
  showBench(player: PlanningBoard, force = false, ring: PlanningRing | null = null): void {
    if (this.playback === null) return;
    if (player !== this.benchFor) {
      this.benchFor = player;
      const seeing = { benchOnly: true, calm: !this.playback.combat.isOver(), still: this.reducedMotion.matches };
      this.starUps.see(player, performance.now() / 1000, seeing);
    }
    const bench = player.bench;
    const key = JSON.stringify([bench, ring]);
    if (!force && key === this.benchKey) return;
    this.benchKey = key;
    this.clearBench();
    this.bench.visible = true;
    bench.forEach((unit, slot) => {
      if (unit !== null) this.addOwn(unit, benchToWorld(slot), ring, 'A', this.benchLayer);
    });
    this.redraws.change();
  }

  /**
   * Shows a player's board and bench for planning, in their own perspective. `ring` marks the One
   * Ring's bearer among them, if the player holds it. `look` is A for the person's own units, in
   * blue, and B for another player's, in red.
   */
  showPlanning(player: PlanningBoard, force = false, ring: PlanningRing | null = null, look: Team = 'A'): void {
    const last = this.planningFor;
    const bearer = ring?.bearer ?? null;
    const corruption = ring?.corruption ?? null;
    // The same view of the player as last frame shows the same board, without comparing it again.
    if (
      !force &&
      this.playback === null &&
      last !== null &&
      last.player === player &&
      last.bearer === bearer &&
      last.corruption === corruption &&
      last.look === look
    ) {
      return;
    }
    this.planningFor = { player, bearer, corruption, look };
    // Merges since the last view of the same player play their star-ups; only the person's own ring (hearOwn).
    this.starUps.see(player, performance.now() / 1000, { benchOnly: false, calm: false, still: this.reducedMotion.matches });
    const key = JSON.stringify([player.board, player.bench, ring, look]);
    if (!force && this.playback === null && key === this.planningKey) return;
    this.clear();
    this.planningKey = key;
    this.side = 'A';
    this.bench.visible = true;
    player.board.forEach((unit, i) => {
      if (unit !== null) this.addOwn(unit, hexToWorld(fromPlacement('A', boardPlace(i))), ring, look, this.fightLayer);
    });
    player.bench.forEach((unit, slot) => {
      if (unit !== null) this.addOwn(unit, benchToWorld(slot), ring, look, this.benchLayer);
    });
  }

  /**
   * Adds a view of one of a player's own units at a point, to a layer: at its old star level while
   * its star-up hasn't reached its swap.
   */
  private addOwn(unit: OwnedUnit, at: Point, ring: PlanningRing | null, look: Team, layer: THREE.Group): void {
    const corruption = ring !== null && ring.bearer === unit.id ? ring.corruption : null;
    const star = drawnStar(this.starUps.of(unit.id), unit.star, performance.now() / 1000, this.starUpScratch);
    const view = this.createView(unit.id, unit.unitId, star, 'A', look, false, unit.items, corruption, false, false, unit.star);
    view.group.position.set(at.x, 0, at.z);
    layer.add(view.group);
    this.planning.set(unit.id, view);
  }

  /**
   * Shows the board alone, as when the page opens: no fight and no units, so nothing on it moves and
   * no frame is drawn until something changes. The play page shows it behind the menu and the lobby.
   */
  showBoard(): void {
    // A new game's first view is no merge.
    this.starUps.forget();
    if (this.playback === null && this.planningKey === '') return;
    this.clear();
    // The next planning view is built afresh, even from the same view of the player.
    this.planningFor = null;
    this.side = 'A';
  }

  /**
   * The person's own view, whichever board is on screen, given before the board or bench is shown:
   * each of their merges rings its bell once, at its star-up's swap or crack, or at once when it
   * can't be shown (viewer-spec section 4, Star-up).
   */
  hearOwn(player: PlanningBoard): void {
    this.starUps.hear(player);
  }

  /** Moves a planning unit to a point, lifted, while it is dragged. Dragging it ends its star-up at once. */
  drag(unitId: number, point: Point): void {
    this.starUps.end(unitId);
    this.planning.get(unitId)?.group.position.set(point.x, 0.4, point.z);
    this.redraws.change();
  }

  /** Marks the hex or bench tile a drag would go to, in gold if it can go there and in red if not; null hides the marker. */
  markPlace(place: Place | null, ok = true): void {
    this.redraws.change();
    this.marker.visible = place !== null;
    if (place === null) return;
    const bench = 'bench' in place;
    this.hexMarker.visible = !bench;
    this.tileMarker.visible = bench;
    const { x, z } = bench ? benchToWorld(place.bench) : hexToWorld(fromPlacement('A', place));
    this.marker.position.set(x, 0.015, z);
    const colour = ok ? MARKER_COLOURS.ok : MARKER_COLOURS.no;
    this.markerOutline.color.setHex(colour);
    this.markerFill.color.setHex(colour);
  }

  /**
   * Lights the rows of the person's board that their row Gifts reach, while they drag a unit in
   * planning (docs/game-spec.md section 12, Drag and drop): each row's hexes in its tier's colour,
   * with a tag at its left end naming the Gifts. None puts the board back.
   */
  markGiftRows(rows: readonly GiftRow[]): void {
    const key = rows.map((r) => `${r.row}:${r.tier}:${r.gifts.join(',')}`).join('|');
    if (key === this.giftRowsShown) return;
    this.giftRowsShown = key;
    this.tintBoard();
    const stone = new THREE.Color();
    const tint = new THREE.Color();
    rows.forEach((giftRow, i) => {
      tint.setHex(GIFT_ROWS.colours[giftRow.tier]);
      let left = Infinity;
      let z = 0;
      for (let col = 0; col < BOARD_COLS; col++) {
        const hex = fromPlacement('A', { col, row: giftRow.row });
        const index = boardIndex(hex);
        this.board.getColorAt(index, stone);
        this.board.setColorAt(index, stone.lerp(tint, GIFT_ROWS.tint));
        const at = hexToWorld(hex);
        if (at.x < left) {
          left = at.x;
          z = at.z;
        }
      }
      const tag = this.giftRowTag(i);
      tag.element.className = `gift-row-tag tier-${giftRow.tier}`;
      tag.element.replaceChildren(icon('brooch'), giftRow.gifts.map((id) => GIFTS[id].name).join(' · '));
      // Left of the row, or, in the compact layout, over its left end, clear of the side columns.
      const compact = this.room !== null;
      tag.object.center.set(compact ? 0 : 1, 0.5);
      tag.object.position.set(left - (compact ? GIFT_ROWS.tagInset : GIFT_ROWS.tagGap), 0.05, z);
      tag.object.visible = true;
    });
    for (let i = rows.length; i < this.giftRowTags.length; i++) this.giftRowTags[i]!.object.visible = false;
    this.board.instanceColor!.needsUpdate = true;
    this.redraws.change();
  }

  /** The tag for the `i`th lit row, made the first time it is needed. */
  private giftRowTag(i: number): { readonly object: CSS2DObject; readonly element: HTMLElement } {
    let tag = this.giftRowTags[i];
    if (tag === undefined) {
      const element = document.createElement('div');
      const object = new CSS2DObject(element);
      this.scene.add(object);
      tag = { object, element };
      this.giftRowTags[i] = tag;
    }
    return tag;
  }

  /**
   * Where a place on the person's board or bench is on the page, in CSS pixels, a little above the
   * ground, for what flies to it, such as a Gift's units.
   */
  placeOnScreen(place: Place): { x: number; y: number } {
    const { x, z } = 'bench' in place ? benchToWorld(place.bench) : hexToWorld(fromPlacement('A', place));
    const point = new THREE.Vector3(x, 0.6, z).project(this.camera);
    const rect = this.container.getBoundingClientRect();
    return { x: rect.left + ((point.x + 1) / 2) * rect.width, y: rect.top + ((1 - point.y) / 2) * rect.height };
  }

  /**
   * Lights the file of a dragged Captain over a board place (section 5, The Captain's file), or with
   * null, stops; the drag's file comes before the pointer's.
   */
  markFile(place: BoardPlace | null): void {
    this.fileFrom.drag = place;
    this.showFile();
  }

  /**
   * Lights the file of the planning Captain whose label `label` is, such as the one whose card shows,
   * if it stands on the board; with null, or anything else, the pointer's file goes.
   */
  markFileOf(label: Element | null): void {
    let place: BoardPlace | null = null;
    if (label !== null && this.playback === null) {
      for (const view of this.planning.values()) {
        if (view.overlay.element !== label || !isCaptain(view.unitId)) continue;
        this.at.x = view.group.position.x;
        this.at.z = view.group.position.z;
        const at = placeAtPoint(this.at);
        if (at !== null && !('bench' in at)) place = at;
        break;
      }
    }
    this.fileFrom.point = place;
    this.showFile();
  }

  private showFile(): void {
    const place = this.playback === null ? (this.fileFrom.drag ?? this.fileFrom.point) : null;
    const key = place === null ? '' : `${place.col},${place.row}`;
    if (key === this.fileKey) return;
    this.fileKey = key;
    this.filePoints = place === null ? [] : fileOf(place).map((p) => hexToWorld(fromPlacement('A', p)));
    this.redraws.change();
  }

  /**
   * The lit Captain's file's bounds on screen, in CSS pixels, written into `out`; false while none
   * is lit. The Captain's card keeps clear of it (tip-place.ts).
   */
  fileBoxInto(out: Box): boolean {
    if (this.filePoints.length === 0) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    out.left = Infinity;
    out.top = Infinity;
    out.right = -Infinity;
    out.bottom = -Infinity;
    for (const point of this.filePoints) {
      for (let i = 0; i < 6; i++) {
        // A pointy-top hex's corners.
        const angle = Math.PI / 6 + (i * Math.PI) / 3;
        const corner = this.fileCorner.set(point.x + HEX_TILE_RADIUS * Math.cos(angle), 0, point.z + HEX_TILE_RADIUS * Math.sin(angle));
        this.fx.group.localToWorld(corner).project(this.camera);
        const x = rect.left + ((corner.x + 1) / 2) * rect.width;
        const y = rect.top + ((1 - corner.y) / 2) * rect.height;
        out.left = Math.min(out.left, x);
        out.right = Math.max(out.right, x);
        out.top = Math.min(out.top, y);
        out.bottom = Math.max(out.bottom, y);
      }
    }
    return true;
  }

  /** Marks the label of the planning unit a dragged item would go to, or none. */
  markUnit(unitId: number | null): void {
    if (unitId === this.marked) return;
    const label = (id: number | null) => (id === null ? null : (this.planning.get(id)?.label.element ?? null));
    label(this.marked)?.classList.remove('drop-target');
    label(unitId)?.classList.add('drop-target');
    this.marked = unitId;
  }

  /**
   * The unit under a screen position, in the fight or on the planning board and bench: its model or its
   * pawn as the last frame drew them, or its label when `target`, the element under the
   * pointer, is in one, as an item chip on it is. Null if there is none, or it is dead or dying.
   */
  unitAt(clientX: number, clientY: number, target: EventTarget | null = null): UnitPick | null {
    const label = target instanceof Element ? target.closest('.unit-label') : null;
    if (label !== null) {
      for (const view of this.shownViews()) if (view.overlay.element === label) return this.pickOf(view);
      return null;
    }
    return this.viewAt(clientX, clientY, this.pickOf);
  }

  /**
   * The unit under a screen position as `unitAt` finds it, or else, for a finger, the one whose
   * middle is nearest it within `radius` CSS pixels, so a small unit can be hit across a finger's width.
   */
  unitNear(clientX: number, clientY: number, target: EventTarget | null, radius: number): UnitPick | null {
    const hit = this.unitAt(clientX, clientY, target);
    if (hit !== null) return hit;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector3();
    let best: UnitPick | null = null;
    let bestDistance = radius;
    for (const view of this.shownViews()) {
      const pick = this.pickOf(view);
      if (pick === null) continue;
      view.group.getWorldPosition(point);
      point.y += 0.8;
      point.project(this.camera);
      const distance = Math.hypot(rect.left + ((point.x + 1) / 2) * rect.width - clientX, rect.top + ((1 - point.y) / 2) * rect.height - clientY);
      if (distance <= bestDistance) {
        best = pick;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** The point on the ground under a screen position, or null if the ray misses it. */
  groundPoint(clientX: number, clientY: number): Point | null {
    this.aimRay(clientX, clientY);
    const hit = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    return hit === null ? null : { x: hit.x, z: hit.z };
  }

  /** The id of the person's own unit (on the planning board, or on the bench) whose model or pawn is under a screen position, if any. */
  planningUnitAt(clientX: number, clientY: number): number | null {
    return this.viewAt(clientX, clientY, (view) => (this.isOwn(view) ? view.key : null));
  }

  /** The units on screen: the fight's, and the planning board's and bench's or the bench's during a fight. */
  private shownViews(): UnitView[] {
    return [...this.units, ...this.planning.values()];
  }

  /** Whether a view is of one of the person's own units rather than a fighter. */
  private isOwn(view: UnitView): boolean {
    return this.planning.get(view.key) === view;
  }

  /** A unit the pointer is on: one of the player's own units, or one in the fight while it lives. */
  private readonly pickOf = (view: UnitView): UnitPick | null => {
    if (!view.group.visible) return null;
    const label = view.overlay.element;
    if (this.isOwn(view)) return { kind: 'planning', id: view.key, label };
    return this.playback?.combat.state.units[view.key]?.alive === true ? { kind: 'fight', id: view.key, label } : null;
  };

  /**
   * What `pick` makes of the nearest unit on screen under a screen position that it takes: the ray
   * hits its model or pawn as the last frame drew them, a rigged model in its pose then. A
   * unit `pick` passes over, such as a dying one, lets the ray go on to the units behind it.
   */
  private viewAt<T>(clientX: number, clientY: number, pick: (view: UnitView) => T | null): T | null {
    this.aimRay(clientX, clientY);
    const groups: THREE.Object3D[] = [];
    for (const view of this.shownViews()) if (view.group.visible) groups.push(view.group);
    for (const hit of this.raycaster.intersectObjects(groups, true)) {
      for (let object: THREE.Object3D | null = hit.object; object !== null; object = object.parent) {
        const view = this.viewOf.get(object);
        if (view === undefined) continue;
        const picked = pick(view);
        if (picked !== null) return picked;
        break;
      }
    }
    return null;
  }

  private aimRay(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
  }

  /** Puts the camera at a view: behind the near side's back row, as the framing or the room places it. */
  private aim({ position, target }: CameraView): void {
    this.aiming = true;
    this.camera.position.set(position[0], position[1], position[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.update();
    this.aiming = false;
  }

  /** A new, empty layer in place of one, with its labels taken out of the page. */
  private replaceLayer(layer: THREE.Group): THREE.Group {
    // Removing the layer doesn't take its labels out of the page, so remove them here.
    layer.traverse((object) => {
      if (object instanceof CSS2DObject) object.element.remove();
    });
    this.scene.remove(layer);
    const fresh = new THREE.Group();
    this.scene.add(fresh);
    return fresh;
  }

  /** Removes the bench's units. */
  private clearBench(): void {
    for (const [id, view] of this.planning) {
      if (view.group.parent !== this.benchLayer) continue;
      this.dropStarUp(view);
      this.retired.push(view.body);
      this.planning.delete(id);
      if (this.marked === id) this.marked = null;
    }
    this.benchLayer = this.replaceLayer(this.benchLayer);
  }

  /** Removes the fight or planning units, and the bench's. */
  private clear(): void {
    for (const view of this.units) this.retired.push(view.body);
    for (const view of this.planning.values()) {
      this.dropStarUp(view);
      this.retired.push(view.body);
    }
    this.fightLayer = this.replaceLayer(this.fightLayer);
    this.benchLayer = this.replaceLayer(this.benchLayer);
    this.benchKey = '';
    this.benchFor = null;
    this.labelSizes.disconnect();
    this.callouts.clear();
    this.giftMana = NO_GIFT_MANA;
    this.playback = null;
    this.effects = null;
    this.ripples.length = 0;
    this.units = [];
    this.texts.clear();
    this.planning = new Map();
    this.planningKey = '';
    this.marked = null;
    this.bench.visible = false;
    this.redraws.change();
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    // Resizing the canvas clears it.
    this.redraws.change();
    this.renderer.setSize(width, height);
    this.post.setSize(width, height, this.renderer.getPixelRatio());
    this.labels.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // The compact layout's start depends on the view's shape.
    if (this.room !== null) this.restart();
  }

  /**
   * Draws a frame, if it has something new to show: a fight whose pose time has moved, after its
   * afterglow too, planning units idling, or a change. Otherwise the canvas keeps the last one.
   */
  render(): void {
    this.swapInModels();
    const now = performance.now();
    this.stepGlide(now);
    const seconds = now / 1000;
    // A star-up's bell plays on time, whether or not this frame is drawn.
    for (const star of this.starUps.bellsInto(this.bells, seconds)) this.onStarUpBell?.(star);
    this.starUps.update(seconds);
    const still = this.reducedMotion.matches;
    if (!this.redraws.due(this.playback, this.idlers, still, this.starUps.list.length > 0 || this.starUpShown)) return;
    this.frame++;
    // The camera first, as the effects' billboards face it.
    this.controls.update();
    const { playback, effects } = this;
    const fight = playback !== null && effects !== null;
    if (fight) {
      effects.still = still;
      effects.update();
      this.callouts.update(playback.time / TICKS_PER_SECOND, still);
      this.updateUnits(playback, effects);
      this.updateTexts(playback, effects);
      effects.shakeInto(this.shake);
      effects.screenInto(this.screen);
    } else {
      this.shake.x = this.shake.y = this.shake.z = 0;
      this.screen.strength = 0;
    }
    this.showScreenFlash();
    // The planning board and bench, or the bench during a fight, with their star-ups.
    this.updateStarUps(seconds);
    this.updatePlanning(seconds);
    const starUps = this.starUpList;
    this.starUpShown = starUps.length > 0;
    const file = fight ? [] : this.filePoints;
    if (fight || starUps.length > 0 || file.length > 0) {
      this.fx.begin(this.camera);
      if (fight) this.fx.drawFight(effects, playback, this.fxUnits);
      this.fx.drawFile(file);
      this.fx.drawStarUps(starUps);
      this.fx.end();
    } else {
      this.fx.hide();
    }
    // A 3★ star-up's hammer blow and crack shake the camera, as a big moment does, but never while
    // a fight plays, as one that started in planning would as the fight starts.
    let shake = 0;
    for (let i = 0; i < starUps.length; i++) if (starUps[i]!.shown && starUps[i]!.frame.shake > shake) shake = starUps[i]!.frame.shake;
    if (shake > 0 && !still && !(fight && !playback.combat.isOver())) {
      this.shake.x += shake * Math.sin(seconds * 97);
      this.shake.y += shake * 0.7 * Math.sin(seconds * 131 + 1.3);
      this.shake.z += shake * 0.4 * Math.sin(seconds * 71 + 2.1);
    }
    // A big moment shakes the camera for this frame only, never the controls' state.
    const { position } = this.camera;
    position.x += this.shake.x;
    position.y += this.shake.y;
    position.z += this.shake.z;
    this.post.render(this.renderer, this.scene, this.camera, this.controls.target);
    // The renderer has just brought every matrix up to date, so the labels needn't do it again.
    this.scene.matrixWorldAutoUpdate = false;
    this.labels.render(this.scene, this.camera);
    this.scene.matrixWorldAutoUpdate = true;
    position.x -= this.shake.x;
    position.y -= this.shake.y;
    position.z -= this.shake.z;
    this.camera.updateMatrixWorld();
    for (const body of this.retired) body.dispose();
    this.retired.length = 0;
  }

  /**
   * Compiles the effects' shaders as the scene starts, for the texture it is drawn into (post.ts),
   * so the first effect of each kind compiles nothing (section 5, Effects, Cost).
   */
  private compileEffects(): void {
    this.renderer.setRenderTarget(this.post.target);
    this.renderer.compile(this.fx.group, this.camera, this.scene);
    // A pawn's star-up shell; a model's is compiled with the model's shader (`compileShaders`).
    this.renderer.compile(pawnBody(1).shell(this.shellMaterial).object, this.camera, this.scene);
    this.renderer.setRenderTarget(null);
  }

  /** Shows a big moment's flash over the view, writing to the page only when it changes. */
  private showScreenFlash(): void {
    const strength = Math.round(this.screen.strength * 100) / 100;
    const shown = this.flashShown;
    if (strength === shown.strength && (strength === 0 || this.screen.colour === shown.colour)) return;
    shown.strength = strength;
    this.flashOverlay.style.opacity = String(strength);
    if (strength > 0 && this.screen.colour !== shown.colour) {
      shown.colour = this.screen.colour;
      this.flashOverlay.style.background = `#${this.screen.colour.toString(16).padStart(6, '0')}`;
    }
  }

  private buildBoard(): void {
    stoneTiles(this.board.material as THREE.MeshStandardMaterial, HEX_TILE_RADIUS);
    const matrix = new THREE.Matrix4();
    BOARD_HEXES.forEach((hex, i) => {
      const { x, z } = hexToWorld(hex);
      this.board.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    });
    this.tintBoard();
    // Translucent, it is drawn first of what is, before faded units and the drop marker, which stand on it.
    this.board.renderOrder = -1;
    this.scene.add(this.board);
  }

  /**
   * Colours the half of the board nearest the camera in the near stone and the other half in the
   * far one, as units are coloured. The near side is always drawn there, team B's turned round, so
   * a person playing team B sees their blue units on the pale half.
   */
  private tintBoard(): void {
    const colour = new THREE.Color();
    BOARD_HEXES.forEach((hex, i) => {
      const { col, row } = toOffset(hex);
      const half: Team = row < TEAM_ROWS ? 'A' : 'B';
      this.board.setColorAt(i, colour.setHex(BOARD_COLOURS[half][col % 2]!));
    });
    this.board.instanceColor!.needsUpdate = true;
  }

  private buildBench(): void {
    const material = new THREE.MeshStandardMaterial({ color: BENCH_COLOUR, flatShading: true });
    // A square tile is a four-sided one with its corners on the diagonals.
    const shape = tile((BENCH_TILE / 2) * Math.SQRT2, 4, Math.PI / 4);
    for (let slot = 0; slot < PLAYER.benchSize; slot++) {
      const mesh = new THREE.Mesh(shape, material);
      const { x, z } = benchToWorld(slot);
      mesh.position.set(x, 0, z);
      this.bench.add(mesh);
    }
    this.bench.visible = false;
    this.scene.add(this.bench);
  }

  /** The note over the middle of the bench, its bottom edge on a point above it. */
  private buildBenchNote(): void {
    const note = this.benchNote;
    note.className = 'bench-note';
    note.setAttribute('role', 'status');
    const object = new CSS2DObject(note);
    object.center.set(0.5, 1);
    const { z } = benchToWorld(0);
    object.position.set(0, BENCH_NOTE_HEIGHT, z);
    this.scene.add(object);
  }

  /** A buy found the bench full: a note over it says so for a moment. Another one while it shows starts it again. */
  showBenchFull(): void {
    const note = this.benchNote;
    note.classList.remove('shown');
    note.textContent = '';
    // Laying the page out again lets the note's animation start over.
    void note.offsetWidth;
    note.textContent = 'Your bench is full';
    note.classList.add('shown');
    // The note is placed as a frame is drawn.
    this.redraws.change();
  }

  private buildMarker(): void {
    const flat = (shape: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 1;
      return mesh;
    };
    this.hexMarker.add(flat(geometry.hexFill, this.markerFill), flat(geometry.hexOutline, this.markerOutline));
    this.tileMarker.add(flat(geometry.tileFill, this.markerFill), flat(geometry.tileOutline, this.markerOutline));
    this.marker.add(this.hexMarker, this.tileMarker);
    this.marker.visible = false;
    this.scene.add(this.marker);
  }

  private updateUnits(playback: Playback, effects: Effects): void {
    const units = playback.combat.state.units;
    // Summons appear during the fight.
    while (this.units.length < units.length) this.units.push(this.createUnit(units[this.units.length]!));
    const still = this.reducedMotion.matches;
    for (let id = 0; id < units.length; id++) {
      const unit = units[id]!;
      const view = this.units[id]!;
      const { body } = view;
      const { animator } = body;
      // A unit with a death clip breaks into shards halfway through it, where it stands (fx.ts). An
      // executed unit's label stays a moment longer, its bar's chunk draining (section 5, Execute).
      const broken = effects.shardsShare(id, sinkDelay(animator?.lengths ?? null)) >= 0;
      const executed = unit.alive ? -1 : effects.executeDrain(id);
      view.group.visible = !broken || executed >= 0;
      view.squash.visible = !broken;
      if (!view.group.visible) continue;

      const position = playback.positionInto(this.at, id);
      const lunge = playback.lungeInto(this.lunge, id);
      // A hit pushes it away from the source and squashes it (effects.ts).
      const hit = effects.hitInto(this.hit, id);
      this.ripples[id] = hit.ripple;
      // A thrown unit flies the lob's arc, tumbling about its chest (section 5, Travel, Throw).
      const thrown = effects.thrownInto(this.flying, id);
      view.group.position.set(position.x + lunge.x + hit.x, thrown ? this.flying.lift : 0, position.z + lunge.z + hit.z);
      const squash = EFFECTS.hit.squash * hit.squash;
      view.squash.scale.set(1 + squash / 2, 1 - squash, 1 + squash / 2);
      if (thrown) {
        const { way, tumble } = this.flying;
        // About the level line across its flight, so it turns head over heels the way it flies.
        view.squash.quaternion.setFromAxisAngle(this.tumbleAxis.set(Math.cos(way), 0, -Math.sin(way)), tumble);
        const chest = body.chest;
        this.tumbleUp.set(0, chest, 0).applyQuaternion(view.squash.quaternion);
        view.squash.position.set(-this.tumbleUp.x, chest - this.tumbleUp.y, -this.tumbleUp.z);
      } else if (view.squash.position.y !== 0 || view.squash.quaternion.w !== 1) {
        view.squash.quaternion.identity();
        view.squash.position.set(0, 0, 0);
      }
      // The way it goes while it steps or dashes, otherwise towards its target; with nowhere to face,
      // and once dead, the way it last faced.
      const angle = fightFacing(playback, id, unit.target, body.aim, body.bow?.line ?? 0);
      if (angle !== null) body.turn.rotation.y = angle;
      body.fade(unit.statuses.has('untargetable') ? UNTARGETABLE_OPACITY : 1);
      let labelHeight = body.labelHeight;
      if (animator !== null) {
        // A big moment's hit-stop holds its pose, then catches it up. After the fight, the clips run on.
        const pose = fightPoseInto(this.pose, playback, id, animator.lengths, effects.poseTime(id), still);
        animator.pose(pose);
        // A thrower's boulder is hidden as a unit flies in its place.
        animator.hide(BOULDER_BONE, effects.boulderHidden(id));
        // A winner's label rises as `victory` fades in, ahead of the weapon it raises, if it doesn't
        // clear it already, and comes down as idle fades in over it.
        labelHeight += labelLift(pose, body.labelRise);
      }
      view.label.position.y = labelHeight;

      view.label.visible = unit.alive || executed >= 0;
      if (!unit.alive && executed >= 0) view.overlay.executed(executed);
      if (unit.alive) {
        // The prey's mark in the colour of the side hunting it, as drawn.
        const marks = this.marks;
        const hunter = effects.preyHunter(id);
        marks.prey = hunter === null ? null : hunter === this.side ? 'A' : 'B';
        marks.shrugs = effects.shrugsLeft(id);
        marks.istari = effects.stacks(id, 'istari');
        marks.rohan = effects.stacks(id, 'rohan');
        view.overlay.update(unit, effects.drain(id), marks);
      }
    }
  }

  /**
   * Planning units idle in real time, each further on by its id; a star-up's hit-stop holds its
   * unit's idle, and its shell follows its pose. Counts the ones that idle, which hold still under
   * reduced motion, so planning is drawn every frame only while one moves.
   */
  private updatePlanning(seconds: number): void {
    const still = this.reducedMotion.matches;
    let idlers = 0;
    for (const view of this.planning.values()) {
      const parts = view.starUp;
      const time = parts === null ? seconds : seconds - parts.held;
      const { animator } = view.body;
      if (animator !== null) {
        animator.pose(planningPoseInto(this.pose, animator.lengths, time, view.key, still));
        idlers++;
      }
      if (parts === null) continue;
      const old = parts.old?.animator;
      if (old != null) old.pose(planningPoseInto(this.pose, old.lengths, time, view.key, still));
      parts.shell?.follow();
    }
    this.idlers = idlers;
  }

  /**
   * Plays the star-ups (section 4, Star-up; starup.ts) on the views of their kept copies: each drawn
   * at its old star level until its swap, then its new one, squashed, glowing, in its shell at 3★,
   * its medallion turning; and where fx.ts draws their pieces. A view whose star-up is over or ended
   * is put back as its unit is.
   */
  private updateStarUps(seconds: number): void {
    const list = this.starUpList;
    // Views can only be showing one if the last frame drew one.
    const showing = this.starUpShown;
    list.length = 0;
    for (const starUp of this.starUps.list) {
      let pieces = this.starUpPieces.get(starUp);
      if (pieces === undefined) {
        pieces = { starUp, frame: newStarUpFrame(), shown: false, placed: false, x: 0, z: 0, chest: 0, sources: new Float32Array(3 * starUp.spent.length) };
        this.starUpPieces.set(starUp, pieces);
      }
      list.push(pieces);
      starUpInto(pieces.frame, starUp, seconds);
      const view = this.planning.get(starUp.id);
      pieces.shown = view !== undefined;
      if (view !== undefined) this.showStarUp(view, pieces);
    }
    if (this.starUpPieces.size > list.length) {
      for (const starUp of this.starUpPieces.keys()) if (this.starUps.of(starUp.id) !== starUp) this.starUpPieces.delete(starUp);
    }
    if (!showing) return;
    for (const view of this.planning.values()) if (view.starUp !== null && this.starUps.of(view.key) === undefined) this.endStarUp(view);
  }

  /** Shows a kept copy's star-up at the moment its pieces' frame gives, and says where its pieces go. */
  private showStarUp(view: UnitView, pieces: StarUpPieces): void {
    const { starUp, frame: f } = pieces;
    const parts = (view.starUp ??= { old: null, shell: null, shellMaterial: null, held: 0 });
    parts.held = f.held;
    if (f.star !== view.star) this.restar(view, f.star);
    // Under reduced motion, the old model fades out as the new one fades in.
    if (f.oldFade >= 0) {
      if (parts.old === null) {
        parts.old = this.bodyFor(view.unitId, starUp.from, view.minor);
        parts.old.turn.rotation.y = facingOf(view.body) - parts.old.aim;
        view.squash.add(parts.old.object);
      }
      parts.old.fade(f.oldFade);
    } else {
      this.dropOld(view);
    }
    view.body.fade(f.newFade);
    const q = f.squash;
    view.squash.scale.set(1 + q / 2, 1 - q, 1 + q / 2);
    view.body.glow(STAR_UP.colours[starUp.to === 3 ? 3 : 2], f.glow);
    if (f.shell >= 0) {
      if (parts.shell === null) {
        parts.shellMaterial = this.shellMaterial.clone();
        parts.shell = view.body.shell(parts.shellMaterial);
        // Drawn after the model, which it closes round.
        parts.shell.object.traverse((node) => (node.renderOrder = 1));
        view.squash.add(parts.shell.object);
      }
      const { object } = parts.shell;
      object.rotation.y = view.body.turn.rotation.y;
      object.scale.setScalar(view.body.turn.scale.x * f.shell);
      parts.shellMaterial!.opacity = f.shellOpacity;
      parts.shellMaterial!.emissiveIntensity = f.shellGlow;
    } else {
      this.dropShell(view);
    }
    view.overlay.setStar(f.badge);
    view.overlay.turn(f.medalTurn, f.medalPop, f.rays, f.raysScale, f.raysTurn);
    view.group.getWorldPosition(this.worldAt);
    pieces.x = this.worldAt.x;
    pieces.z = this.worldAt.z;
    pieces.chest = view.body.chest;
    if (!pieces.placed) this.placeSources(pieces);
  }

  /**
   * Where a star-up's shards set off from: where each spent copy stood, on the board or bench, or for
   * one from outside them, below the screen's bottom edge, under the shop, in line with the kept copy.
   */
  private placeSources(pieces: StarUpPieces): void {
    pieces.placed = true;
    const { spent } = pieces.starUp;
    const { shards } = STAR_UP;
    for (let c = 0; c < spent.length; c++) {
      const place = spent[c]!.place;
      let x: number;
      let y: number = shards.rise;
      let z: number;
      if (place === null) {
        // From the point on the ground under the bottom edge, in line with the kept copy, and further on towards the camera.
        const ndc = this.worldAt.set(pieces.x, 0, pieces.z).project(this.camera);
        this.raycaster.setFromCamera(new THREE.Vector2(ndc.x, -1), this.camera);
        const hit = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3()) ?? new THREE.Vector3(pieces.x, 0, pieces.z + 6);
        const towards = new THREE.Vector3(this.camera.position.x - hit.x, 0, this.camera.position.z - hit.z).normalize();
        x = hit.x + towards.x * shards.below;
        z = hit.z + towards.z * shards.below;
        y = 0;
      } else {
        ({ x, z } = 'bench' in place ? benchToWorld(place.bench) : hexToWorld(fromPlacement('A', place)));
      }
      pieces.sources[3 * c] = x;
      pieces.sources[3 * c + 1] = y;
      pieces.sources[3 * c + 2] = z;
    }
  }

  /** Puts a view whose star-up is over, or ended, back as its unit is. */
  private endStarUp(view: UnitView): void {
    this.dropStarUp(view);
    if (view.star !== view.owned) this.restar(view, view.owned);
    view.body.fade(1);
    view.body.glow(0, 0);
    view.squash.scale.set(1, 1, 1);
    view.overlay.setStar(view.owned);
    view.overlay.turn(0, 1, 0);
    this.redraws.change();
  }

  /** Takes off what a star-up added to a view: the old model fading out, and the shell. */
  private dropStarUp(view: UnitView): void {
    if (view.starUp === null) return;
    this.dropOld(view);
    this.dropShell(view);
    view.starUp = null;
  }

  private dropOld(view: UnitView): void {
    const parts = view.starUp;
    if (parts?.old == null) return;
    view.squash.remove(parts.old.object);
    this.retired.push(parts.old);
    parts.old = null;
  }

  private dropShell(view: UnitView): void {
    const parts = view.starUp;
    if (parts?.shell == null) return;
    view.squash.remove(parts.shell.object);
    parts.shell.dispose();
    parts.shellMaterial?.dispose();
    parts.shell = null;
    parts.shellMaterial = null;
  }

  /** Draws a view at another star level: its model for it, or a pawn until that is ready, and its label's height. */
  private restar(view: UnitView, star: Star): void {
    const facing = facingOf(view.body);
    view.squash.remove(view.body.object);
    this.retired.push(view.body);
    view.body = this.bodyFor(view.unitId, star, view.minor);
    view.body.turn.rotation.y = facing - view.body.aim;
    view.squash.add(view.body.object);
    view.label.position.y = view.body.labelHeight;
    view.star = star;
    this.redraws.change();
  }

  /**
   * Swaps pawns for their models once their shader is ready (`compileShaders`), a few a frame: the
   * pawns of units whose models have loaded since, and of units added while it compiled.
   */
  private swapInModels(): void {
    this.compileShaders();
    // Pawns are tried again when more models have loaded or another shader is ready.
    const progress = modelsLoaded() + this.shadersReady;
    if (!this.swaps.due(this.shadersReady > 0, progress)) return;
    if (this.swaps.swapIn(progress, this.shownViews(), this.swapInModel) > 0) this.redraws.change();
  }

  /**
   * Starts setting up each shader the models loaded so far need, once, from a copy of the first model
   * to need it, so that models can be drawn without a frame stalling to compile it. Every
   * unit whose model needs it is a pawn until it is done: in the background where the browser can
   * (KHR_parallel_shader_compile), for up to COMPILE_WAIT_MS, and otherwise a frame ahead, which gives
   * the GPU a start on it. One shader serves every rigged model and one every static one (models.ts).
   */
  private compileShaders(): void {
    const needed = modelShaders();
    if (needed.length === this.shaders.size) return;
    for (const shader of needed) {
      if (this.shaders.has(shader)) continue;
      this.shaders.set(shader, 'compiling');
      const ready = () => {
        if (this.shaders.get(shader) === 'ready') return;
        this.shaders.set(shader, 'ready');
        this.shadersReady++;
      };
      // The copy is never drawn, nor disposed of, so the renderer keeps the shader even while no model
      // that needs it is on screen. A shader that fails shows when a model is drawn, as it would anyway.
      const copy = shaderSample(shader);
      // With a star-up's shell of it, so the first shell compiles nothing either.
      const sample = new THREE.Group().add(copy.object, copy.shell(this.shellMaterial).object);
      // Compiled for what the scene is drawn into (post.ts), not the canvas, or the first real draw
      // would need another program and compile it then. Both calls choose the program at once.
      this.renderer.setRenderTarget(this.post.target);
      if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
        this.renderer.compileAsync(sample, this.camera, this.scene).then(ready, ready);
        // In case it never says so, as when the WebGL context is lost meanwhile.
        setTimeout(ready, COMPILE_WAIT_MS);
      } else {
        this.renderer.compile(sample, this.camera, this.scene);
        // Ready once this frame is over, so units added later in it are pawns as well.
        queueMicrotask(ready);
      }
      this.renderer.setRenderTarget(null);
    }
  }

  /** Whether the model for a unit at a star level has loaded and its shader is ready, so it can be drawn. */
  private modelReady(unitId: UnitState['unitId'], star: Star): boolean {
    const shader = modelShader(unitId, star);
    return shader !== null && this.shaders.get(shader) === 'ready';
  }

  /**
   * Swaps a unit's pawn for its model, if it has loaded and its shader is ready. Whether it did. A
   * unit that has died keeps the body it died as, so it breaks up once: a model swapped in then
   * would start again, after its death clip.
   */
  private readonly swapInModel = (view: UnitView): boolean => {
    if (view.body.model) return false;
    if (this.playback !== null && this.playback.history(view.key).death !== null) return false;
    if (!this.modelReady(view.unitId, view.star)) return false;
    const copy = copyModel(view.unitId, view.star);
    if (copy === null) return false;
    const facing = facingOf(view.body);
    view.squash.remove(view.body.object);
    this.retired.push(view.body);
    view.body = modelBody(copy, view.unitId, modelStar(view.unitId, view.star));
    view.body.turn.rotation.y = facing - view.body.aim;
    view.squash.add(view.body.object);
    view.label.position.y = view.body.labelHeight;
    return true;
  };

  /**
   * A body for a unit at a star level: the model of one just taken off the scene if there is one,
   * from either side, since units look the same on both, else a copy of its model, or a pawn until that has loaded and its shader is ready, which
   * `swapInModels` then swaps for the model. Monsters and summons are drawn with their 1★ model, at
   * the size it is built, as Large units are; only their pawns are scaled.
   */
  private bodyFor(unitId: UnitState['unitId'], given: Star, minor: boolean): Body {
    const star = modelStar(unitId, given);
    const i = this.retired.findIndex((body) => body.model && body.unitId === unitId && body.star === star);
    if (i >= 0) {
      const body = this.retired.splice(i, 1)[0]!;
      body.reset();
      return body;
    }
    const copy = this.modelReady(unitId, star) ? copyModel(unitId, star) : null;
    if (copy !== null) return modelBody(copy, unitId, star);
    return pawnBody(isLarge(unitId) ? LARGE_PAWN_SCALE : minor ? MINOR_PAWN_SCALE : 1);
  }

  private createUnit(unit: UnitState): UnitView {
    const look = unit.team === this.side ? 'A' : 'B';
    const view = this.createView(unit.id, unit.unitId, unit.star, unit.team, look, unit.summon, unit.items, unit.ring, true, unit.base.maxMana > 0);
    // The part of its mana bar a Gift gave stays tinted until its first cast (section 5, Effects, Gifts).
    const giftMana = this.giftMana.get(unit.id);
    if (giftMana !== undefined) view.overlay.tintGiftMana(giftMana);
    this.fightLayer.add(view.group);
    return view;
  }

  /**
   * A unit's model for its star level, or a pawn until it has loaded, with its label
   * above it, facing the other team, its health bar coloured as the near (`look` A) or far team's. Summons have no
   * medallion, and those other than the Eye's Nazgûl are smaller pawns until their models load. `bars` adds health, mana and
   * statuses for fights.
   */
  private createView(
    key: number,
    unitId: UnitState['unitId'],
    star: Star,
    team: Team,
    look: Team,
    summon: boolean,
    items: readonly ItemId[],
    ring: number | null,
    bars = false,
    mana = false,
    owned: Star = star,
  ): UnitView {
    const minor = summon && unitId !== 'eye-nazgul';
    const body = this.bodyFor(unitId, star, minor);

    const overlay = new UnitLabel({
      star: summon ? null : star,
      look,
      items,
      ring,
      bars,
      mana,
    });
    const label = new CSS2DObject(overlay.element);
    // Its bottom edge on the point, rather than its middle.
    label.center.set(0.5, 1);
    label.position.set(0, body.labelHeight, 0);
    if (bars) this.labelSizes.observe(overlay.element);

    const group = new THREE.Group();
    const squash = new THREE.Group();
    squash.add(body.object);
    group.add(squash, label);
    stand(body, team);
    const view: UnitView = { group, squash, unitId, star, owned, team, look, summon, minor, key, body, label, overlay, starUp: null };
    this.viewOf.set(group, view);
    return view;
  }

  private updateTexts(playback: Playback, effects: Effects): void {
    const { texts } = playback;
    sync(this.texts, texts, this.frame, this.addText, this.removeText);
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i]!;
      const view = this.texts.get(text)!;
      const { object } = view;
      const progress = playback.progress(text.startTick, EFFECT_TICKS.floatingText);
      const { x, z } = playback.positionInto(this.at, text.unit);
      // They rise from the bottom of their unit's label, lifted by its height: above the label.
      const unit = this.units[text.unit];
      const base = unit === undefined ? LABEL.height : unit.label.position.y;
      // Numbers that start close together stack upwards (playback.ts, textOffset), so each reads.
      object.position.set(x, base + text.offset + FLOATING_TEXT.rise * progress, z);
      // Never lower again, so the killing blow's number stays put as its unit's label goes.
      const lift = unit === undefined ? 0 : (this.labelHeights.get(unit.label.element) ?? 0) + TEXT_GAP;
      if (lift > view.lift) {
        view.lift = lift;
        view.float.lift(lift);
      }
      view.float.opacity(1 - progress * progress);
      // Numbers pop in. On the inner element: scaling the one CSS2DRenderer positions would scale its
      // offset on screen too (ui/float.ts).
      view.float.scale(effects.numberScale(text.startTick));
    }
  }

  private readonly addText = (text: FloatingText): TextView => {
    const float = FloatView.create(`float ${text.kind}${text.big ? ' big' : ''}`, text.text);
    const object = new CSS2DObject(float.outer);
    // Its bottom edge on the point, which is moved up to clear its unit's label.
    object.center.set(0.5, 1);
    this.fightLayer.add(object);
    return { object, float, lift: 0, seen: 0 };
  };

  private readonly removeText = ({ object }: TextView): void => {
    this.fightLayer.remove(object);
  };
}

/**
 * Turns a body to face the other team's half from `team`'s. Team A's half is at +z, so it faces −z.
 */
function stand(body: Body, team: Team): void {
  body.turn.rotation.y = (team === 'A' ? Math.PI : 0) - body.aim;
}

/**
 * Where a body's shot leaves its bow, turned the way it faces: across the ground from where it stands,
 * and the height. Whether it has one.
 */
function bowInto(out: Vec3Out, body: Body | undefined): boolean {
  const bow = body?.bow;
  if (!bow) return false;
  const turn = body!.turn.rotation.y;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  out.x = bow.x * cos + bow.z * sin;
  out.y = bow.y;
  out.z = bow.z * cos - bow.x * sin;
  return true;
}

/**
 * Where a body's ranged shot leaves, turned the way it faces: across the ground from where it stands,
 * and the height. From its model's muzzle (models.ts), or else an archer's bow. Whether it has one;
 * if not, the shot leaves from ahead of its chest.
 */
function muzzleInto(out: Vec3Out, body: Body | undefined): boolean {
  const muzzle = body?.muzzle;
  if (!muzzle) return bowInto(out, body);
  const turn = body!.turn.rotation.y;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  out.x = muzzle[0] * cos + muzzle[2] * sin;
  out.y = muzzle[1];
  out.z = muzzle[2] * cos - muzzle[0] * sin;
  return true;
}

/** Where a unit faces, which its shot goes: the way its body turns, and as far left as its model shoots. */
function facingOf(body: Body | undefined): number {
  return body === undefined ? 0 : body.turn.rotation.y + body.aim;
}

/** A low-poly pawn, the same on both sides, `scale` times its usual size, with a nose where it faces. */
function pawnBody(scale: number): Body {
  const material = new THREE.MeshStandardMaterial({ color: PAWN_COLOUR, flatShading: true, transparent: true });
  const body = new THREE.Mesh(geometry.body, material);
  body.position.y = 0.45;
  const head = new THREE.Mesh(geometry.head, material);
  head.position.y = 1.1;
  // Points where the unit faces.
  const nose = new THREE.Mesh(geometry.nose, noseMaterial);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.1, 0.3);
  const object = new THREE.Group();
  object.add(body, head, nose);
  object.scale.setScalar(scale);
  return {
    object,
    turn: object,
    model: false,
    unitId: null,
    star: null,
    // Where a model's label would be, so it hardly moves when the model takes the pawn's place.
    labelHeight: LABEL.height * scale,
    labelRise: 0,
    chest: PAWN_CHEST * scale,
    aim: 0,
    bow: null,
    muzzle: null,
    animator: null,
    fade: (opacity) => (material.opacity = opacity),
    glow: (colour, strength) => {
      material.emissive.setHex(colour).multiplyScalar(strength);
    },
    shell: (shellMaterial) => {
      const copy = object.clone();
      copy.traverse((node) => {
        if (node instanceof THREE.Mesh) node.material = shellMaterial;
      });
      return { object: copy, follow: () => {}, dispose: () => {} };
    },
    reset: () => {
      material.opacity = 1;
      material.emissive.setHex(0);
    },
    dispose: () => material.dispose(),
  };
}

/**
 * A unit's own copy of its model for its star level, playing its clips if it is
 * rigged. Its label holds still above it, and rises in `victory` if it has to, so it doesn't cover
 * the weapon the unit raises.
 */
function modelBody(copy: ModelCopy, unitId: UnitState['unitId'], star: Star): Body {
  const animator = copy.clips === null || copy.lengths === null ? null : new Animator(copy.model, copy.clips, copy.lengths);
  return {
    object: copy.object,
    turn: copy.model,
    model: true,
    unitId,
    star,
    labelHeight: copy.labelHeight,
    labelRise: copy.labelRise,
    chest: copy.chest,
    aim: copy.aim,
    bow: copy.bow,
    muzzle: copy.muzzle,
    animator,
    fade: (opacity) => copy.fade(opacity),
    glow: (colour, strength) => copy.glow(colour, strength),
    shell: (material) => copy.shell(material),
    reset: () => {
      copy.fade(1);
      copy.glow(0, 0);
      animator?.reset();
    },
    dispose: () => {
      animator?.dispose();
      copy.dispose();
    },
  };
}

/** Treebeard's boulder, on a bone of its own (art/units/treebeard.py), hidden as he throws a unit instead. */
const BOULDER_BONE = 'boulder';

/** How small a hidden bone is drawn: next to nothing, so its skinned vertices meet at its joint. */
const HIDDEN_SCALE = 1e-4;

/**
 * A rigged copy's clips on a mixer of its own, one action per clip. Each frame the scene sets it to
 * a pose: every action's time and weight, with display time deciding both, so the mixer's own clock
 * never runs.
 */
class Animator {
  private readonly mixer: THREE.AnimationMixer;
  /** In the order of CLIPS; null for a clip the model hasn't, `cast` for a fighter with no ability. */
  private readonly actions: readonly (THREE.AnimationAction | null)[];
  /** The pose last applied, so a paused fight doesn't pose its units again. */
  private readonly shown = newPose();
  /** Bones hidden by `hide`, by name, looked up once: null for one the model hasn't. */
  private readonly bones = new Map<string, { readonly bone: THREE.Object3D | null; hidden: boolean }>();

  constructor(
    private readonly root: THREE.Object3D,
    clips: ClipSet<THREE.AnimationClip>,
    readonly lengths: ClipLengths,
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = CLIPS.map((name) => {
      const clip = clips[name];
      if (clip === undefined) return null;
      const action = this.mixer.clipAction(clip);
      action.weight = 0;
      action.play();
      return action;
    });
    this.shown.weight = -1;
  }

  /** Poses it afresh next time, whatever it was last set to. */
  reset(): void {
    this.shown.weight = -1;
  }

  pose(pose: PoseBuffer): void {
    const shown = this.shown;
    if (
      pose.clip === shown.clip &&
      pose.time === shown.time &&
      pose.fromClip === shown.fromClip &&
      pose.fromTime === shown.fromTime &&
      pose.weight === shown.weight
    ) {
      return;
    }
    shown.clip = pose.clip;
    shown.time = pose.time;
    shown.fromClip = pose.fromClip;
    shown.fromTime = pose.fromTime;
    shown.weight = pose.weight;
    for (let i = 0; i < CLIPS.length; i++) {
      const clip = CLIPS[i];
      const action = this.actions[i];
      // animation.ts never plays a clip the model hasn't (ClipLengths).
      if (action === null || action === undefined) continue;
      if (clip === pose.clip) {
        action.time = pose.time;
        action.weight = pose.weight;
      } else if (clip === pose.fromClip) {
        action.time = pose.fromTime;
        action.weight = 1 - pose.weight;
      } else {
        action.weight = 0;
      }
    }
    // With no time passing, the mixer only blends the clips at the times just set.
    this.mixer.update(0);
    // A hidden bone stays hidden, though a clip that keys its scale has just set it.
    for (const entry of this.bones.values()) if (entry.hidden) entry.bone?.scale.setScalar(HIDDEN_SCALE);
  }

  /**
   * Hides a bone of the model, and what is skinned to it, by shrinking it to nothing after the
   * clips are posed; or shows it again. Nothing for a model without one.
   */
  hide(name: string, hidden: boolean): void {
    let entry = this.bones.get(name);
    if (entry === undefined) {
      if (!hidden) return;
      entry = { bone: this.root.getObjectByName(name) ?? null, hidden: false };
      this.bones.set(name, entry);
    }
    if (entry.bone === null || entry.hidden === hidden) return;
    entry.hidden = hidden;
    entry.bone.scale.setScalar(hidden ? HIDDEN_SCALE : 1);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }
}

/**
 * Removes the views of items that are gone, then adds a view for each new item. Views are marked
 * with the frame their item was last seen in, so a frame in which nothing comes or goes, as most
 * don't, allocates nothing.
 */
function sync<K, V extends EffectView>(views: Map<K, V>, items: readonly K[], frame: number, create: (item: K) => V, remove: (view: V) => void): void {
  let kept = 0;
  for (let i = 0; i < items.length; i++) {
    const view = views.get(items[i]!);
    if (view === undefined) continue;
    view.seen = frame;
    kept++;
  }
  if (kept < views.size) {
    for (const [item, view] of views) {
      if (view.seen === frame) continue;
      remove(view);
      views.delete(item);
    }
  }
  if (kept === items.length) return;
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (views.has(item)) continue;
    const view = create(item);
    view.seen = frame;
    views.set(item, view);
  }
}
