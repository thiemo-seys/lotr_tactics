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
import { fightFacing, fightPoseInto, labelLift, newPose, planningPoseInto, sinkDelay } from './animation.js';
import { HEX_RADIUS, benchToWorld, hexToWorld, placeAtPoint, type Point } from './layout.js';
import type { Box } from './tip-place.js';
import { fileOf, isCaptain } from './captain-file.js';
import { Redraws } from './drawing.js';
import type { PlanningRing } from './flow.js';
import { loadModels, modelsLoaded, openingModelsSettled } from './models.js';
import type { Progress } from './loading.js';
import { AuraSkins } from './aura-skins.js';
import { IronSkins } from './iron-skins.js';
import { ERUPTION_LOOKS } from './eruption-looks.js';
import type { EruptionBody } from './eruptions.js';
import { UnseenSkins } from './unseen-skins.js';
import { Effects, shotLook, type HitState, type ScreenState, type ThrownState, type Vec3Out } from './effects.js';
import { FxView, type FxUnits } from './fx.js';
import { giftManaOf, type GiftMana } from './callouts.js';
import type { GiftRow } from './gifts.js';
import { liveryOf } from './livery.js';
import { icon } from './ui/dom.js';
import { EFFECT_TICKS, FLOATING_TEXT, type FloatingText, type MutablePoint, type Playback } from './playback.js';
import { BENCH_NOTE_HEIGHT, GIFT_ROWS, CAMERA, CAMERA_FOV, CAMERA_LIMITS, DEFAULT_ARENA, EFFECTS, MAX_PIXEL_RATIO, PAWN_COLOUR, type ArenaId, type CameraView, type Framing } from './look.js';
import { CANVAS, Post } from './post.js';
import { WarmUp } from './warm-up.js';
import { GroundShadows } from './ground-shadows.js';
import { playFov } from './framing.js';
import { Battlefield } from './terrain.js';
import { dressBench } from './bench.js';
import { gridMaterial, gridColour } from './grid.js';
import { LABEL } from './stars.js';
import type { PlayerUnits } from './starup.js';
import { StarUpView } from './starup-view.js';
import { FloatView } from './ui/float.js';
import { CalloutView } from './ui/callouts.js';
import { UnitLabel } from './ui/labels.js';
import { labelMarksInto, noMarks } from './label-marks.js';
import { sync, type EffectView } from './view-sync.js';
import { Sigils } from './sigils.js';
import { CameraHold } from './camera-hold.js';
import { Bodies, PAWN_CHEST, bowInto, facingOf, muzzleInto, pawnBody, stand, type UnitView } from './bodies.js';
import { Picker, type UnitPick } from './picking.js';

export type { UnitPick } from './picking.js';

const HEX_TILE_RADIUS = HEX_RADIUS;

const TEXT_GAP = 2;

const NO_GIFT_MANA: ReadonlyMap<number, GiftMana> = new Map();

const MARKER_COLOURS = { ok: 0x97ffbd, no: 0xe35d5b } as const;

export type PlanningBoard = PlayerUnits;

interface TextView extends EffectView {
  readonly object: CSS2DObject;
  readonly float: FloatView<HTMLElement>;
  lift: number;
}

const geometry = {
  hex: new THREE.CircleGeometry(1, 6, Math.PI / 2).rotateX(-Math.PI / 2),
  hexOutline: new THREE.RingGeometry(0.78, HEX_TILE_RADIUS, 6, 1, Math.PI / 2),
  hexFill: new THREE.CircleGeometry(0.78, 6, Math.PI / 2),
  tileOutline: new THREE.RingGeometry(0.84, 0.99, 4, 1, Math.PI / 4),
  tileFill: new THREE.CircleGeometry(0.84, 4, Math.PI / 4),
};


export class FightScene {
  readonly renderer = new THREE.WebGLRenderer(CANVAS);
  private readonly labels = new CSS2DRenderer();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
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
  private planningKey = '';
  readonly arena: ArenaStage;
  readonly highlight = new Sigils(() => this.redraws.change());
  private readonly shadows = new GroundShadows();
  private readonly redraws = new Redraws();
  private idlers = 0;
  private readonly skins = [new AuraSkins(), new IronSkins(), new UnseenSkins()] as const;
  private readonly picker = new Picker(this.renderer.domElement, this.camera, {
    shownViews: () => this.shownViews(),
    isOwn: (view) => this.isOwn(view),
    aliveInFight: (key) => this.playback?.combat.state.units[key]?.alive === true,
  });
  private readonly bodies: Bodies = new Bodies(this.renderer, this.post.target, this.camera, this.scene, (copy): THREE.Object3D[] => [
    copy.object,
    copy.shell(this.starUps.shellMaterial).object,
    ...this.skins.flatMap((skins) => skins.samples(copy)),
  ]);
  private readonly starUps: StarUpView = new StarUpView(this.bodies, this.picker, this.camera, () => this.redraws.change());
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
  private readonly benchNote = document.createElement('div');
  private readonly giftRowTags: { readonly object: CSS2DObject; readonly element: HTMLElement }[] = [];
  private giftRowsShown = '';
  private readonly callouts: CalloutView;
  private giftMana: ReadonlyMap<number, GiftMana> = NO_GIFT_MANA;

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
    this.scene.add(this.fightLayer, this.benchLayer, this.highlight.group, this.shadows.mesh);
    this.warmUp = new WarmUp(this.renderer, this.post.target, [this.fx.group, pawnBody(1).shell(this.starUps.shellMaterial).object], this.camera, this.scene, () => this.redraws.change());
    this.resize();
    new ResizeObserver(() => this.resize()).observe(container);
  }

  set onStarUpBell(bell: ((star: Star) => void) | null) {
    this.starUps.onBell = bell;
  }

  setArena(id: ArenaId): void {
    this.arena.choose(id);
    this.dress(id);
  }
  loadProgress(): Progress {
    const models = openingModelsSettled();
    const settled = models.done >= models.total;
    const shaders = settled && this.bodies.shadersSettled;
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
      this.starUps.see(player, seeing);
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
    this.starUps.see(player, { benchOnly: false, calm: false, still: this.reducedMotion.matches });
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
    const star = this.starUps.starOf(unit.id, unit.star, performance.now() / 1000);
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
    out.left = Infinity;
    out.top = Infinity;
    out.right = -Infinity;
    out.bottom = -Infinity;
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
    return this.picker.unitAt(clientX, clientY, target);
  }

  groundPoint(clientX: number, clientY: number): Point | null {
    return this.picker.groundPoint(clientX, clientY);
  }

  planningUnitAt(clientX: number, clientY: number): number | null {
    return this.picker.planningUnitAt(clientX, clientY);
  }

  private shownViews(): UnitView[] {
    return [...this.units, ...this.planning.values()];
  }

  private isOwn(view: UnitView): boolean {
    return this.planning.get(view.key) === view;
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
      this.starUps.drop(view);
      this.bodies.retire(view.body);
      this.planning.delete(id);
      if (this.marked === id) this.marked = null;
    }
    this.benchLayer = this.replaceLayer(this.benchLayer);
  }

  private clear(): void {
    for (const view of this.units) this.bodies.retire(view.body);
    for (const skins of this.skins) skins.clear();
    for (const view of this.planning.values()) {
      this.starUps.drop(view);
      this.bodies.retire(view.body);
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
    if (this.bodies.swapIn(modelsLoaded(), this.shownViews(), (view) => this.playback !== null && this.playback.history(view.key).death !== null)) this.redraws.change();
    const now = performance.now();
    const seconds = now / 1000;
    this.starUps.tick(seconds);
    const still = this.reducedMotion.matches;
    const strength = this.grid.strength;
    const target = this.playback !== null ? 0.14 : this.cameraHold.dragging ? 2 : 1;
    const step = still ? 2 : (seconds - this.gridTime) * 6;
    this.gridTime = seconds;
    if (strength.value !== target) {
      const delta = target - strength.value;
      strength.value = Math.abs(delta) <= step ? target : strength.value + Math.sign(delta) * step;
      this.redraws.change();
    }
    if (!this.redraws.due(this.playback, this.idlers, still, this.starUps.busy, this.arena.ambience !== null)) return;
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
    this.starUps.update(seconds, this.planning);
    this.updatePlanning(seconds);
    this.shadows.end();
    this.highlight.update(this.planning.values(), this.units, seconds, still);
    const starUps = this.starUps.drawn;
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
    if (!still && !(fight && !playback.combat.isOver())) this.starUps.addShake(this.shake, seconds);
    const { position } = this.camera;
    position.add(this.shake);
    this.arena.backdrop(this.field.backdrop(!this.cameraHold.free, this.camera.aspect));
    this.arena.update(seconds, still, this.camera, this.renderer);
    this.warmUp.begin();
    this.post.render(this.renderer, this.scene, this.camera, this.controls.target, this.arena.ambience?.heat ?? null);
    this.warmUp.end();
    this.scene.matrixWorldAutoUpdate = false;
    this.labels.render(this.scene, this.camera);
    this.scene.matrixWorldAutoUpdate = true;
    position.sub(this.shake);
    this.camera.updateMatrixWorld();
    this.bodies.disposeRetired();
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
        labelHeight += labelLift(pose, body.labelRise);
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
    const body = this.bodies.bodyFor(unitId, star, minor);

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
    this.picker.register(view);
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

const BOULDER_BONE = 'boulder';
