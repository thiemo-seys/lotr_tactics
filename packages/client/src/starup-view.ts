import { fromPlacement, type Star } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { facingOf, type Bodies, type UnitView } from './bodies.js';
import type { Vec3Out } from './effects.js';
import type { StarUpPieces } from './fx-types.js';
import { benchToWorld, hexToWorld } from './layout.js';
import { STAR_UP } from './look.js';
import type { Picker } from './picking.js';
import { StarUps, drawnStar, newStarUpFrame, starUpInto, type PlayerUnits, type Seeing, type StarUp } from './starup.js';

export class StarUpView {
  readonly shellMaterial = new THREE.MeshStandardMaterial({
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
  onBell: ((star: Star) => void) | null = null;
  private readonly starUps = new StarUps();
  private readonly pieces = new Map<StarUp, StarUpPieces>();
  private readonly list: StarUpPieces[] = [];
  private readonly scratch = newStarUpFrame();
  private readonly bells: Star[] = [];
  private shown = false;
  private readonly worldAt = new THREE.Vector3();

  constructor(
    private readonly bodies: Bodies,
    private readonly picker: Picker,
    private readonly camera: THREE.Camera,
    private readonly redraw: () => void,
  ) {}

  get busy(): boolean {
    return this.starUps.list.length > 0 || this.shown;
  }

  get drawn(): readonly StarUpPieces[] {
    return this.list;
  }

  see(player: PlayerUnits, seeing: Seeing): void {
    this.starUps.see(player, performance.now() / 1000, seeing);
  }

  hear(player: PlayerUnits): void {
    this.starUps.hear(player);
  }

  end(id: number): void {
    this.starUps.end(id);
  }

  forget(): void {
    this.starUps.forget();
  }

  starOf(id: number, star: Star, seconds: number): Star {
    return drawnStar(this.starUps.of(id), star, seconds, this.scratch);
  }

  tick(seconds: number): void {
    for (const star of this.starUps.bellsInto(this.bells, seconds)) this.onBell?.(star);
    this.starUps.update(seconds);
  }

  update(seconds: number, planning: ReadonlyMap<number, UnitView>): void {
    const list = this.list;
    const showing = this.shown;
    list.length = 0;
    for (const starUp of this.starUps.list) {
      let pieces = this.pieces.get(starUp);
      if (pieces === undefined) {
        pieces = { starUp, frame: newStarUpFrame(), shown: false, placed: false, x: 0, z: 0, chest: 0, sources: new Float32Array(3 * starUp.spent.length) };
        this.pieces.set(starUp, pieces);
      }
      list.push(pieces);
      starUpInto(pieces.frame, starUp, seconds);
      const view = planning.get(starUp.id);
      pieces.shown = view !== undefined;
      if (view !== undefined) this.show(view, pieces);
    }
    if (this.pieces.size > list.length) {
      for (const starUp of this.pieces.keys()) if (this.starUps.of(starUp.id) !== starUp) this.pieces.delete(starUp);
    }
    this.shown = list.length > 0;
    if (!showing) return;
    for (const view of planning.values()) if (view.starUp !== null && this.starUps.of(view.key) === undefined) this.stop(view);
  }

  addShake(out: Vec3Out, seconds: number): void {
    let shake = 0;
    for (const pieces of this.list) if (pieces.shown && pieces.frame.shake > shake) shake = pieces.frame.shake;
    if (shake === 0) return;
    out.x += shake * Math.sin(seconds * 97);
    out.y += shake * 0.7 * Math.sin(seconds * 131 + 1.3);
    out.z += shake * 0.4 * Math.sin(seconds * 71 + 2.1);
  }

  drop(view: UnitView): void {
    if (view.starUp === null) return;
    this.dropOld(view);
    this.dropShell(view);
    view.starUp = null;
  }

  private show(view: UnitView, pieces: StarUpPieces): void {
    const { starUp, frame: f } = pieces;
    const parts = (view.starUp ??= { old: null, shell: null, shellMaterial: null, held: 0 });
    parts.held = f.held;
    if (f.star !== view.star) this.restar(view, f.star);
    if (f.oldFade >= 0) {
      if (parts.old === null) {
        parts.old = this.bodies.bodyFor(view.unitId, starUp.from, view.minor);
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
        const hit = this.picker.groundAtScreen(ndc.x, -1) ?? new THREE.Vector3(pieces.x, 0, pieces.z + 6);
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

  private stop(view: UnitView): void {
    this.drop(view);
    if (view.star !== view.owned) this.bodies.restar(view, view.owned);
    view.body.fade(1);
    view.body.glow(0, 0);
    view.squash.scale.set(1, 1, 1);
    view.overlay.setStar(view.owned);
    view.overlay.turn(0, 1, 0);
    this.redraw();
  }

  private restar(view: UnitView, star: Star): void {
    this.bodies.restar(view, star);
    this.redraw();
  }

  private dropOld(view: UnitView): void {
    const parts = view.starUp;
    if (parts?.old == null) return;
    view.squash.remove(parts.old.object);
    this.bodies.retire(parts.old);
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
}
