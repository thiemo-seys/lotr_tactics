import {
  BOARD_COLS,
  BOARD_HEXES,
  GIFTS,
  TICKS_PER_SECOND,
  boardIndex,
  boardPlace,
  fromPlacement,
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
import { ArenaStage } from './arena.js';
import { fightFacing, fightPoseInto, labelLift, newPose, planningPoseInto, sinkDelay, type PoseHeights } from './animation.js';
import { Animator } from './animator.js';
import { HEX_RADIUS, benchToWorld, hexToWorld, placeAtPoint, type Point } from './layout.js';
import type { Box } from './tip-place.js';
import { fileOf, isCaptain } from './captain-file.js';
import { ModelSwaps, Redraws } from './drawing.js';
import type { PlanningRing } from './flow.js';
import { copyModel, loadModels, modelShader, modelShaders, modelsLoaded, openingModelsSettled, shaderSample, type BowShot, type ModelCopy, type ModelShader, type Muzzle, type Shell } from './models.js';
import type { Progress } from './loading.js';
import { AuraSkins } from './aura-skins.js';
import { IronSkins } from './iron-skins.js';
import { ERUPTION_LOOKS } from './eruption-looks.js';
import type { EruptionBody } from './eruptions.js';
import { UnseenSkins } from './unseen-skins.js';
import { Effects, shotLook, type HitState, type ScreenState, type ThrownState, type Vec3Out } from './effects.js';
import { FxView, type FxUnits, type StarUpPieces } from './fx.js';
import { giftManaOf, type GiftMana } from './callouts.js';
import type { GiftRow } from './gifts.js';
import { liveryOf } from './livery.js';
import { icon } from './ui/dom.js';
import { EFFECT_TICKS, FLOATING_TEXT, type FloatingText, type MutablePoint, type Playback } from './playback.js';
import { BENCH_NOTE_HEIGHT, GIFT_ROWS, CAMERA, CAMERA_FOV, CAMERA_LIMITS, DEFAULT_ARENA, EFFECTS, MAX_PIXEL_RATIO, PAWN_COLOUR, STAR_UP, type ArenaId, type CameraView, type Framing } from './look.js';
import { CANVAS, Post } from './post.js';
import { WarmUp } from './warm-up.js';
import { GroundShadows } from './ground-shadows.js';
import { playFov } from './framing.js';
import { Battlefield } from './terrain.js';
import { dressBench } from './bench.js';
import { GRID_STRENGTH, gridMaterial, gridColour } from './grid.js';
import { LABEL, LARGE_PAWN_SCALE, MINOR_PAWN_SCALE } from './stars.js';
import { StarUps, drawnStar, newStarUpFrame, starUpInto, type PlayerUnits, type StarUp, type StarUpFrame } from './starup.js';
import { FloatView } from './ui/float.js';
import { CalloutView } from './ui/callouts.js';
import { UnitLabel } from './ui/labels.js';
import { labelMarksInto, noMarks } from './label-marks.js';
import { isLarge, modelStar } from './units.js';
import { sync, type EffectView } from './view-sync.js';
import { Sigils } from './sigils.js';
import { MentorRing } from './mentor-ring.js';
import { CameraHold } from './camera-hold.js';

const HEX_TILE_RADIUS = HEX_RADIUS;

const TEXT_GAP = 2;

const NO_GIFT_MANA: ReadonlyMap<number, GiftMana> = new Map();

const MARKER_COLOURS = { ok: 0x97ffbd, no: 0xe35d5b } as const;

const PAWN_CHEST = 0.9;

const COMPILE_WAIT_MS = 3000;

export type PlanningBoard = PlayerUnits;

interface UnitView {
  readonly group: THREE.Group;
  readonly squash: THREE.Group;
  readonly unitId: UnitState['unitId'];
  star: Star;
  readonly owned: Star;
  readonly team: Team;
  readonly look: Team;
  readonly summon: boolean;
  readonly minor: boolean;
  readonly key: number;
  body: Body;
  readonly label: CSS2DObject;
  readonly overlay: UnitLabel;
  starUp: StarUpParts | null;
}

interface StarUpParts {
  old: Body | null;
  shell: Shell | null;
  shellMaterial: THREE.MeshStandardMaterial | null;
  frame: StarUpFrame;
}

interface TextView extends EffectView {
  readonly object: CSS2DObject;
  readonly float: FloatView<HTMLElement>;
  lift: number;
}

interface Body {
  readonly object: THREE.Object3D;
  readonly turn: THREE.Object3D;
  readonly model: boolean;
  readonly unitId: UnitState['unitId'] | null;
  readonly star: Star | null;
  readonly labelHeight: number;
  readonly labelRises: PoseHeights;
  readonly chest: number;
  readonly aim: number;
  readonly bow: BowShot | null;
  readonly muzzle: Muzzle | null;
  readonly animator: Animator | null;
  fade(opacity: number): void;
  glow(colour: number, strength: number): void;
  shell(material: THREE.Material): Shell;
  reset(): void;
  dispose(): void;
}

export type UnitPick =
  | { readonly kind: 'fight'; readonly id: number; readonly label: HTMLElement }
  | { readonly kind: 'planning'; readonly id: number; readonly label: HTMLElement };

const geometry = {
  hex: new THREE.CircleGeometry(1, 6, Math.PI / 2).rotateX(-Math.PI / 2),
  body: new THREE.CylinderGeometry(0.3, 0.42, 0.9, 6),
  head: new THREE.IcosahedronGeometry(0.25, 0),
  nose: new THREE.ConeGeometry(0.09, 0.28, 4),
  hexOutline: new THREE.RingGeometry(0.78, HEX_TILE_RADIUS, 6, 1, Math.PI / 2),
  hexFill: new THREE.CircleGeometry(0.78, 6, Math.PI / 2),
  tileOutline: new THREE.RingGeometry(0.84, 0.99, 4, 1, Math.PI / 4),
  tileFill: new THREE.CircleGeometry(0.84, 4, Math.PI / 4),
};

const noseMaterial = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, flatShading: true });

export class FightScene {
  readonly renderer = new THREE.WebGLRenderer(CANVAS);
  private readonly labels = new CSS2DRenderer();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 260);
  private readonly controls: OrbitControls;
  readonly cameraHold = new CameraHold((enabled) => { this.controls.enabled = enabled; this.redraws.change(); }, () => this.resetCamera());
  private fightLayer = new THREE.Group();
  private benchLayer = new THREE.Group();
  private playback: Playback | null = null;
  private units: UnitView[] = [];
  private readonly texts = new Map<FloatingText, TextView>();
  private readonly labelHeights = new WeakMap<Element, number>();
  private readonly labelSizes = new ResizeObserver((entries) => {
    for (const entry of entries) this.labelHeights.set(entry.target, entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height);
  });
  private effects: Effects | null = null;
  private readonly fx = new FxView();
  private readonly warmUp: WarmUp;
  private readonly hit: HitState = { x: 0, z: 0, squash: 0 };
  private readonly shake: Vec3Out = { x: 0, y: 0, z: 0 };
  private readonly screen: ScreenState = { colour: 0xffffff, strength: 0 };
  private readonly flashOverlay = document.createElement('div');
  private readonly flashShown = { strength: -1, colour: -1 };
  private readonly fxUnits: FxUnits = {
    count: () => this.units.length,
    chest: (unit) => this.units[unit]?.body.chest ?? PAWN_CHEST,
    attackPoint: (unit, bone, point) => this.units[unit]?.body.animator?.attackPoint(bone, point, this.fightLayer) ?? null,
    bow: (unit, out) => bowInto(out, this.units[unit]?.body),
    muzzle: (unit, out) => muzzleInto(out, this.units[unit]?.body),
    shot: (unit) => shotLook(this.playback!.combat.state.units[unit]!.unitId),
    facing: (unit) => facingOf(this.units[unit]?.body),
    livery: (unit) => this.units[unit]?.body.model === true
      ? liveryOf(this.units[unit]!.unitId)
      : PAWN_COLOUR,
    team: (unit) => this.playback!.combat.state.units[unit]!.team,
    breakDelay: (unit) => sinkDelay(this.units[unit]?.body.animator?.lengths ?? null),
    shielded: (unit) => {
      const state = this.playback?.combat.state.units[unit];
      return state !== undefined && state.alive && state.statuses.shield > 0;
    },
  };
  private side: Team = 'A';
  private readonly grid = gridMaterial();
  private readonly board = new THREE.InstancedMesh(geometry.hex, this.grid.material, BOARD_HEXES.length);
  private readonly field = new Battlefield(() => this.redraws.change());
  private surfaceId?: ArenaId;
  private gridTime = 0;
  private readonly bench = new THREE.Group();
  private readonly post = new Post();
  private planning = new Map<number, UnitView>();
  private benchKey = '';
  private benchFor: PlanningBoard | null = null;
  private readonly starUps = new StarUps();
  private readonly starUpPieces = new Map<StarUp, StarUpPieces>();
  private readonly starUpList: StarUpPieces[] = [];
  private readonly starUpScratch = newStarUpFrame();
  private readonly bells: Star[] = [];
  private starUpShown = false;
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
  private readonly worldAt = new THREE.Vector3();
  onStarUpBell: ((star: Star) => void) | null = null;
  private readonly viewOf = new WeakMap<THREE.Object3D, UnitView>();
  private planningKey = '';
  private readonly shaders = new Map<ModelShader, 'compiling' | 'ready'>();
  private shadersReady = 0;
  readonly arena: ArenaStage;
  readonly highlight = new Sigils(() => this.redraws.change());
  private readonly shadows = new GroundShadows();
  readonly mentorRing = new MentorRing(() => this.redraws.change());
  private readonly swaps = new ModelSwaps();
  private readonly redraws = new Redraws();
  private idlers = 0;
  private readonly retired: Body[] = [];
  private readonly skins = [new AuraSkins(), new IronSkins(), new UnseenSkins()] as const;
  private planningFor: { readonly player: PlanningBoard; readonly bearer: number | null; readonly corruption: number | null; readonly look: Team } | null = null;
  private frame = 0;
  private readonly pose = newPose();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly lunge: MutablePoint = { x: 0, z: 0 };
  private readonly flying: ThrownState = { lift: 0, tumble: 0, way: 0 };
  private readonly rising: EruptionBody = { shown: true, label: true, depth: 0, heat: 0 };
  private readonly tumbleAxis = new THREE.Vector3();
  private readonly tumbleUp = new THREE.Vector3();
  private readonly marks = noMarks();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly marker = new THREE.Group();
  private readonly markerOutline = new THREE.MeshBasicMaterial({ color: MARKER_COLOURS.ok, transparent: true, opacity: 0.95, depthWrite: false });
  private readonly markerFill = new THREE.MeshBasicMaterial({ color: MARKER_COLOURS.ok, transparent: true, opacity: 0.22, depthWrite: false });
  private readonly hexMarker = new THREE.Group();
  private readonly tileMarker = new THREE.Group();
  private marked: number | null = null;
  private readonly fileFrom: { drag: BoardPlace | null; point: BoardPlace | null } = { drag: null, point: null };
  private filePoints: Point[] = [];
  private fileKey = '';
  private readonly fileCorner = new THREE.Vector3();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly benchNote = document.createElement('div');
  private readonly giftRowTags: { readonly object: CSS2DObject; readonly element: HTMLElement }[] = [];
  private giftRowsShown = '';
  private readonly callouts: CalloutView;
  private giftMana: ReadonlyMap<number, GiftMana> = NO_GIFT_MANA;
  private readonly raycaster = new THREE.Raycaster();

  constructor(
    private readonly container: HTMLElement,
    private readonly framing: Framing = 'board',
    arena: ArenaId = DEFAULT_ARENA,
  ) {
    loadModels();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.labels.domElement.className = 'labels';
    this.flashOverlay.className = 'screen-flash';
    container.append(this.renderer.domElement, this.flashOverlay, this.labels.domElement);

    this.controls = new OrbitControls(this.camera, this.labels.domElement);
    this.controls.maxPolarAngle = CAMERA_LIMITS.maxPolar;
    this.controls.minDistance = CAMERA_LIMITS.minDistance;
    this.controls.maxDistance = CAMERA_LIMITS.maxDistance;
    this.controls.maxTargetRadius = CAMERA_LIMITS.maxPan;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener('change', () => this.redraws.change());
    this.reducedMotion.addEventListener('change', () => this.redraws.change());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.redraws.change());
    this.aim(CAMERA[this.framing]);
    this.labels.domElement.addEventListener('dblclick', (event) => {
      if (this.unitAt(event.clientX, event.clientY, event.target) === null) this.resetCamera();
    });

    this.callouts = new CalloutView(container);
    this.scene.add(this.fx.group, ...this.fx.lights);
    this.arena = new ArenaStage(this.scene, this.post, () => this.redraws.change(), arena);
    this.buildBoard();
    this.dress(arena);
    this.buildBenchNote();
    this.buildMarker();
    this.scene.add(this.fightLayer, this.benchLayer, this.highlight.group, this.shadows.mesh, this.mentorRing.group);
    this.warmUp = new WarmUp(this.renderer, this.post.target, [this.fx.group, pawnBody(1).shell(this.shellMaterial).object], this.camera, this.scene, () => this.redraws.change());
    this.resize();
    new ResizeObserver(() => this.resize()).observe(container);
  }

  setArena(id: ArenaId): void {
    this.arena.choose(id);
    this.dress(id);
  }
  loadProgress(): Progress {
    const models = openingModelsSettled();
    const settled = models.done >= models.total;
    const shaders = settled && modelShaders().every((shader) => this.shaders.get(shader) === 'ready');
    return { done: models.done + (this.arena.settled ? 1 : 0) + (shaders ? 1 : 0), total: models.total + 2 };
  }

  get showsFight(): boolean {
    return this.playback !== null;
  }

  resetCamera(): void {
    this.aim(CAMERA[this.framing]);
    this.redraws.change();
  }

  show(playback: Playback, side: Team = 'A'): void {
    this.clear();
    this.playback = playback;
    this.effects = new Effects(playback);
    this.side = side;
    this.callouts.show(playback.combat.events, side, playback.opening);
    this.giftMana = giftManaOf(playback.combat.events, playback.combat.state.units);
    this.fightLayer.rotation.y = side === 'B' ? Math.PI : 0;
    this.fx.group.rotation.y = this.fightLayer.rotation.y;
    this.fx.side = side;
  }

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

  showPlanning(player: PlanningBoard, force = false, ring: PlanningRing | null = null, look: Team = 'A'): void {
    const last = this.planningFor;
    const bearer = ring?.bearer ?? null;
    const corruption = ring?.corruption ?? null;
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

  private addOwn(unit: OwnedUnit, at: Point, ring: PlanningRing | null, look: Team, layer: THREE.Group): void {
    const corruption = ring !== null && ring.bearer === unit.id ? ring.corruption : null;
    const star = drawnStar(this.starUps.of(unit.id), unit.star, performance.now() / 1000, this.starUpScratch);
    const view = this.createView(unit.id, unit.unitId, star, 'A', look, false, unit.items, corruption, false, false, unit.star);
    view.group.position.set(at.x, 0, at.z);
    layer.add(view.group);
    this.planning.set(unit.id, view);
  }

  showBoard(): void {
    this.starUps.forget();
    if (this.playback === null && this.planningKey === '') return;
    this.clear();
    this.planningFor = null;
    this.side = 'A';
  }

  hearOwn(player: PlanningBoard): void {
    this.starUps.hear(player);
  }

  drag(unitId: number, point: Point): void {
    this.starUps.end(unitId);
    this.planning.get(unitId)?.group.position.set(point.x, 0.4, point.z);
    this.redraws.change();
  }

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
      tag.object.center.set(1, 0.5);
      tag.object.position.set(left - GIFT_ROWS.tagGap, 0.05, z);
      tag.object.visible = true;
    });
    for (let i = rows.length; i < this.giftRowTags.length; i++) this.giftRowTags[i]!.object.visible = false;
    this.board.instanceColor!.needsUpdate = true;
    this.redraws.change();
  }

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

  placeOnScreen(place: Place): { x: number; y: number } {
    const { x, z } = 'bench' in place ? benchToWorld(place.bench) : hexToWorld(fromPlacement('A', place));
    const point = new THREE.Vector3(x, 0.6, z).project(this.camera);
    const rect = this.container.getBoundingClientRect();
    return { x: rect.left + ((point.x + 1) / 2) * rect.width, y: rect.top + ((1 - point.y) / 2) * rect.height };
  }

  markFile(place: BoardPlace | null): void {
    this.fileFrom.drag = place;
    this.showFile();
  }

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

  fileBoxInto(out: Box): boolean {
    if (this.filePoints.length === 0) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    out.left = out.top = Infinity;
    out.right = out.bottom = -Infinity;
    for (const point of this.filePoints) {
      for (let i = 0; i < 6; i++) {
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

  markUnit(unitId: number | null): void {
    if (unitId === this.marked) return;
    const label = (id: number | null) => (id === null ? null : (this.planning.get(id)?.label.element ?? null));
    label(this.marked)?.classList.remove('drop-target');
    label(unitId)?.classList.add('drop-target');
    this.marked = unitId;
  }

  unitAt(clientX: number, clientY: number, target: EventTarget | null = null): UnitPick | null {
    const label = target instanceof Element ? target.closest('.unit-label') : null;
    if (label !== null) {
      for (const view of this.shownViews()) if (view.overlay.element === label) return this.pickOf(view);
      return null;
    }
    return this.viewAt(clientX, clientY, this.pickOf);
  }

  groundPoint(clientX: number, clientY: number): Point | null {
    this.aimRay(clientX, clientY);
    const hit = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    return hit === null ? null : { x: hit.x, z: hit.z };
  }

  planningUnitAt(clientX: number, clientY: number): number | null {
    return this.viewAt(clientX, clientY, (view) => (this.isOwn(view) ? view.key : null));
  }

  private shownViews(): UnitView[] {
    return [...this.units, ...this.planning.values()];
  }

  private isOwn(view: UnitView): boolean {
    return this.planning.get(view.key) === view;
  }

  private readonly pickOf = (view: UnitView): UnitPick | null => {
    if (!view.group.visible) return null;
    const label = view.overlay.element;
    if (this.isOwn(view)) return { kind: 'planning', id: view.key, label };
    return this.playback?.combat.state.units[view.key]?.alive === true ? { kind: 'fight', id: view.key, label } : null;
  };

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

  private aim({ position, target }: CameraView): void {
    this.camera.position.set(position[0], position[1], position[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.update();
  }

  private replaceLayer(layer: THREE.Group): THREE.Group {
    layer.traverse((object) => {
      if (object instanceof CSS2DObject) object.element.remove();
    });
    this.scene.remove(layer);
    const fresh = new THREE.Group();
    this.scene.add(fresh);
    return fresh;
  }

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

  private clear(): void {
    for (const view of this.units) this.retired.push(view.body);
    for (const skins of this.skins) skins.clear();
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
    this.redraws.change();
    this.renderer.setSize(width, height);
    this.post.setSize(width, height, this.renderer.getPixelRatio());
    this.labels.setSize(width, height);
    if (!width || !height) return;
    if (this.framing === 'bench') this.camera.fov = playFov(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.swapInModels();
    const now = performance.now();
    const seconds = now / 1000;
    for (const star of this.starUps.bellsInto(this.bells, seconds)) this.onStarUpBell?.(star);
    this.starUps.update(seconds);
    const still = this.reducedMotion.matches;
    const strength = this.grid.strength;
    const target = GRID_STRENGTH[this.playback !== null ? 'fight' : this.cameraHold.dragging ? 'dragging' : 'planning'];
    const step = still ? 2 : (seconds - this.gridTime) * 6;
    this.gridTime = seconds;
    if (strength.value !== target) {
      const delta = target - strength.value;
      strength.value = Math.abs(delta) <= step ? target : strength.value + Math.sign(delta) * step;
      this.redraws.change();
    }
    if (!this.redraws.due(this.playback, this.idlers, still, this.starUps.list.length > 0 || this.starUpShown, this.arena.ambience !== null)) return;
    this.frame++;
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
    this.updateStarUps(seconds);
    this.updatePlanning(seconds);
    this.shadows.end();
    this.highlight.update(this.planning.values(), this.units, seconds, still);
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
    let shake = 0;
    for (let i = 0; i < starUps.length; i++) if (starUps[i]!.shown && starUps[i]!.frame.shake > shake) shake = starUps[i]!.frame.shake;
    if (shake > 0 && !still && !(fight && !playback.combat.isOver())) {
      this.shake.x += shake * Math.sin(seconds * 97);
      this.shake.y += shake * 0.7 * Math.sin(seconds * 131 + 1.3);
      this.shake.z += shake * 0.4 * Math.sin(seconds * 71 + 2.1);
    }
    const { position } = this.camera;
    position.add(this.shake);
    this.arena.backdrop(this.field.backdrop(!this.cameraHold.free, this.camera.aspect, this.arena));
    this.arena.update(seconds, still, this.camera, this.renderer);
    this.warmUp.begin();
    this.post.render(this.renderer, this.scene, this.camera, this.controls.target, this.arena.ambience?.heat ?? null);
    this.warmUp.end();
    this.scene.matrixWorldAutoUpdate = false;
    this.labels.render(this.scene, this.camera);
    this.scene.matrixWorldAutoUpdate = true;
    position.sub(this.shake);
    this.camera.updateMatrixWorld();
    for (const body of this.retired) body.dispose();
    this.retired.length = 0;
  }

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
    this.scene.add(this.field, this.bench);
    const matrix = new THREE.Matrix4();
    BOARD_HEXES.forEach((hex, i) => {
      const { x, z } = hexToWorld(hex);
      this.board.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    });
    this.tintBoard();
    this.board.renderOrder = -1;
    this.scene.add(this.board);
  }

  private tintBoard(): void {
    const white = new THREE.Color();
    BOARD_HEXES.forEach((_, i) => this.board.setColorAt(i, white));
    this.board.instanceColor!.needsUpdate = true;
  }

  private dress(id: ArenaId): void {
    if (this.surfaceId === id) return;
    if (!this.surfaceId) this.bench.visible = false;
    this.surfaceId = id;
    this.field.choose(id, this.framing === 'bench');
    this.grid.material.color.setHex(gridColour[id]);
    dressBench(this.bench, id);
    this.redraws.change();
  }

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

  showBenchFull(): void {
    const note = this.benchNote;
    note.classList.remove('shown');
    note.textContent = '';
    void note.offsetWidth;
    note.textContent = 'Your bench is full';
    note.classList.add('shown');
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
    while (this.units.length < units.length) this.units.push(this.createUnit(units[this.units.length]!));
    const still = this.reducedMotion.matches;
    for (let id = 0; id < units.length; id++) {
      const unit = units[id]!;
      const view = this.units[id]!;
      const { body } = view;
      const { animator } = body;
      const broken = effects.shardsShare(id, sinkDelay(animator?.lengths ?? null)) >= 0;
      const executed = unit.alive ? -1 : effects.executeDrain(id);
      const rising = effects.eruptions.bodyInto(this.rising, id, playback.time) ? this.rising : null;
      view.group.visible = (!broken || executed >= 0) && (rising?.shown ?? true);
      view.squash.visible = !broken;
      if (!view.group.visible) continue;
      const position = playback.positionInto(this.at, id);
      const lunge = playback.lungeInto(this.lunge, id);
      const hit = effects.hitInto(this.hit, id);
      const thrown = effects.thrownInto(this.flying, id);
      view.group.position.set(position.x + lunge.x + hit.x, thrown ? this.flying.lift : (rising?.depth ?? 0), position.z + lunge.z + hit.z);
      const squash = EFFECTS.hit.squash * hit.squash;
      view.squash.scale.set(1 + squash / 2, 1 - squash, 1 + squash / 2);
      if (thrown) {
        const { way, tumble } = this.flying;
        view.squash.quaternion.setFromAxisAngle(this.tumbleAxis.set(Math.cos(way), 0, -Math.sin(way)), tumble);
        const chest = body.chest;
        this.tumbleUp.set(0, chest, 0).applyQuaternion(view.squash.quaternion);
        view.squash.position.set(-this.tumbleUp.x, chest - this.tumbleUp.y, -this.tumbleUp.z);
      } else if (view.squash.position.y !== 0 || view.squash.quaternion.w !== 1) {
        view.squash.quaternion.identity();
        view.squash.position.set(0, 0, 0);
      }
      const angle = fightFacing(playback, id, unit.target, body.aim, body.bow?.line ?? 0);
      if (angle !== null) body.turn.rotation.y = angle;
      let labelHeight = body.labelHeight;
      if (animator !== null) {
        const pose = fightPoseInto(this.pose, playback, id, animator.lengths, effects.poseTime(id), still);
        animator.pose(pose);
        animator.hide(BOULDER_BONE, effects.boulderHidden(id));
        labelHeight += labelLift(pose, body.labelRises);
      }
      view.label.position.y = labelHeight;
      let opacity = 1;
      for (const skins of this.skins) opacity = Math.min(opacity, skins.update(id, view.squash, body, effects, playback.time));
      body.fade(opacity);
      this.shadows.cast(view, opacity);
      body.glow(rising === null ? 0 : ERUPTION_LOOKS.glow, rising?.heat ?? 0);
      view.label.visible = (unit.alive || executed >= 0) && (rising?.label ?? true);
      if (!unit.alive && executed >= 0) view.overlay.executed(executed);
      if (unit.alive) view.overlay.update(unit, effects.drain(id), labelMarksInto(this.marks, effects, id, this.side));
    }
  }

  private updatePlanning(seconds: number): void {
    const still = this.reducedMotion.matches;
    let idlers = 0;
    for (const view of this.planning.values()) {
      this.shadows.cast(view, 1);
      const parts = view.starUp;
      const time = parts === null ? seconds : seconds - parts.frame.held;
      const { animator } = view.body;
      if (animator !== null) {
        animator.pose(planningPoseInto(this.pose, animator.lengths, time, view.key, still, parts?.frame.moment));
        view.label.position.y = view.body.labelHeight + labelLift(this.pose, view.body.labelRises);
        idlers++;
      }
      if (parts === null) continue;
      parts.old?.animator?.pose(planningPoseInto(this.pose, parts.old.animator.lengths, time, view.key, still));
      parts.shell?.follow();
    }
    this.idlers = idlers;
  }

  private updateStarUps(seconds: number): void {
    const list = this.starUpList;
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
    for (const view of this.planning.values()) {
      if ((view.starUp !== null || view.star !== view.owned) && this.starUps.of(view.key) === undefined) this.endStarUp(view);
    }
  }

  private showStarUp(view: UnitView, pieces: StarUpPieces): void {
    const { starUp, frame: f } = pieces;
    const parts = (view.starUp ??= { old: null, shell: null, shellMaterial: null, frame: f });
    parts.frame = f;
    if (f.star !== view.star) this.restar(view, f.star);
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

  private swapInModels(): void {
    this.compileShaders();
    const progress = modelsLoaded() + this.shadersReady;
    if (!this.swaps.due(this.shadersReady > 0, progress)) return;
    if (this.swaps.swapIn(progress, this.shownViews(), this.swapInModel) > 0) this.redraws.change();
  }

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
      const copy = shaderSample(shader);
      const sample = new THREE.Group().add(copy.object, copy.shell(this.shellMaterial).object, ...this.skins.flatMap((skins) => skins.samples(copy)));
      this.renderer.setRenderTarget(this.post.target);
      if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
        this.renderer.compileAsync(sample, this.camera, this.scene).then(ready, ready);
        setTimeout(ready, COMPILE_WAIT_MS);
      } else {
        this.renderer.compile(sample, this.camera, this.scene);
        queueMicrotask(ready);
      }
      this.renderer.setRenderTarget(null);
    }
  }

  private modelReady(unitId: UnitState['unitId'], star: Star): boolean {
    const shader = modelShader(unitId, star);
    return shader !== null && this.shaders.get(shader) === 'ready';
  }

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
    const giftMana = this.giftMana.get(unit.id);
    if (giftMana !== undefined) view.overlay.tintGiftMana(giftMana);
    this.fightLayer.add(view.group);
    return view;
  }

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
      const unit = this.units[text.unit];
      const base = unit === undefined ? LABEL.height : unit.label.position.y;
      object.position.set(x, base + text.offset + FLOATING_TEXT.rise * progress, z);
      const lift = unit === undefined ? 0 : (this.labelHeights.get(unit.label.element) ?? 0) + TEXT_GAP;
      if (lift > view.lift) {
        view.lift = lift;
        view.float.lift(lift);
      }
      view.float.opacity(1 - progress * progress);
      view.float.scale(effects.numberScale(text.startTick));
    }
  }

  private readonly addText = (text: FloatingText): TextView => {
    const float = FloatView.create(`float ${text.kind}${text.big ? ' big' : ''}${text.poison === true ? ' poison' : ''}`, text.text);
    const object = new CSS2DObject(float.outer);
    object.center.set(0.5, 1);
    this.fightLayer.add(object);
    return { object, float, lift: 0, seen: 0 };
  };

  private readonly removeText = ({ object }: TextView): void => {
    this.fightLayer.remove(object);
  };
}

function stand(body: Body, team: Team): void {
  body.turn.rotation.y = (team === 'A' ? Math.PI : 0) - body.aim;
}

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

function facingOf(body: Body | undefined): number {
  return body === undefined ? 0 : body.turn.rotation.y + body.aim;
}

function pawnBody(scale: number): Body {
  const material = new THREE.MeshStandardMaterial({ color: PAWN_COLOUR, flatShading: true, transparent: true });
  const body = new THREE.Mesh(geometry.body, material);
  body.position.y = 0.45;
  const head = new THREE.Mesh(geometry.head, material);
  head.position.y = 1.1;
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
    labelHeight: LABEL.height * scale,
    labelRises: { victory: 0, moment: 0 },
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

function modelBody(copy: ModelCopy, unitId: UnitState['unitId'], star: Star): Body {
  const animator = copy.clips === null || copy.lengths === null ? null : new Animator(copy.model, copy.clips, copy.lengths);
  return {
    object: copy.object,
    turn: copy.model,
    model: true,
    unitId,
    star,
    labelHeight: copy.labelHeight,
    labelRises: copy.labelRises,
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

const BOULDER_BONE = 'boulder';
