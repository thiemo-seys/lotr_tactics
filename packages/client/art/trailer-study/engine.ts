// The trailer study's engine (README.md): plays shots of real fights in the game's own FightScene,
// with a camera of its own and titles laid over the view, one frame at a time on a clock it sets, so
// art/trailer-study/capture.mjs can screenshot each frame and make a video of them. Nothing here
// changes the game: it only drives the scene the fight viewer draws with.

import * as THREE from 'three';
import { createCombat, type CombatInput, type Team, type UnitState } from '@lotr-tactics/sim';
import { loadArena } from '../../src/arena.js';
import type { ArenaId } from '../../src/look.js';
import { modelsLoaded } from '../../src/models.js';
import { Playback } from '../../src/playback.js';
import { FightScene } from '../../src/scene.js';

// The page's clock is the trailer's: each frame sets it, so effects, ambience and idles move on
// frame time however long a frame takes to draw.
const realNow = performance.now.bind(performance);
let virtualMs: number | null = null;
performance.now = () => virtualMs ?? realNow();

export type Vec3 = readonly [number, number, number];

/** Where the camera is and looks, with its field of view in degrees. */
export interface View {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov?: number;
}

/** What a shot's camera and overlay can read. */
export interface ShotContext {
  readonly playback: Playback | null;
  /** Where a unit stands, on the ground, by unit id and team (the first such unit). */
  at(unitId: UnitState['unitId'], team?: Team): Vec3;
  /** The middle of the living units, on the ground; the board's centre with no fight. */
  centre(): Vec3;
}

export interface Fight {
  readonly input: CombatInput;
  /** Fight seconds already played when the shot starts. */
  readonly from?: number;
  /** Fight seconds per shot second, at shot second t: 1 is real time, below it slow motion. */
  readonly rate?: number | ((t: number) => number);
}

export interface Shot {
  readonly seconds: number;
  readonly arena: ArenaId;
  readonly fight?: Fight;
  readonly camera: (t: number, context: ShotContext) => View;
  /** Whether units' labels (health, mana, names) and the fight's DOM callouts show. */
  readonly labels?: boolean;
  /** The overlay's HTML at shot second t, or '' for none. */
  readonly overlay?: (t: number, context: ShotContext) => string;
  /** A CSS filter on the 3D view, such as a grade. */
  readonly filter?: string | ((t: number) => string);
}

export interface Clip {
  readonly id: string;
  readonly title: string;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly shots: readonly Shot[];
  /** CSS added to the page for this clip's overlays. */
  readonly css?: string;
  /** HTML laid over every frame at clip second t, above the shot's own, such as bars, grain or a fade. */
  readonly frame?: (t: number, frame: number) => string;
}

/** A clip's frames, and where each shot starts, in seconds. */
export function timeline(clip: Clip): { readonly frames: number; readonly starts: readonly number[]; readonly seconds: number } {
  const starts: number[] = [];
  let at = 0;
  for (const shot of clip.shots) {
    starts.push(at);
    at += shot.seconds;
  }
  return { frames: Math.round(at * clip.fps), starts, seconds: at };
}

interface Internals {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: { target: THREE.Vector3; enabled: boolean; minDistance: number; maxDistance: number; maxPolarAngle: number; minPolarAngle: number; maxTargetRadius: number; enableDamping: boolean };
  readonly redraws: { change(): void };
  readonly units: readonly { readonly body: { readonly model: boolean } }[];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class Director {
  private readonly scene: FightScene;
  private readonly inside: Internals;
  private readonly view: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly over: HTMLElement;
  private shotIndex = -1;
  private playback: Playback | null = null;
  /** Fight seconds played in the current shot, and the shot second it was last advanced to. */
  private shotTime = 0;
  private lastOverlay = '';
  private lastFrame = '';

  constructor(private readonly clip: Clip) {
    document.documentElement.style.setProperty('--w', `${clip.width}px`);
    document.documentElement.style.setProperty('--h', `${clip.height}px`);
    if (clip.css) document.head.append(Object.assign(document.createElement('style'), { textContent: clip.css }));
    this.view = document.getElementById('view')!;
    this.overlay = document.getElementById('overlay')!;
    this.over = document.getElementById('frame')!;
    this.scene = new FightScene(this.view, 'board', clip.shots[0]!.arena);
    this.inside = this.scene as unknown as Internals;
    const controls = this.inside.controls;
    // The trailer's camera goes where its shots say, low and close too.
    Object.assign(controls, { enabled: false, enableDamping: false, minDistance: 0, maxDistance: 1e4, minPolarAngle: 0, maxPolarAngle: Math.PI, maxTargetRadius: Infinity });
  }

  /** Waits for every arena the clip uses, and the 1★ models. */
  async load(): Promise<void> {
    await document.fonts.ready;
    const arenas = [...new Set(this.clip.shots.map((shot) => shot.arena))];
    await Promise.all(arenas.map((id) => loadArena(id)));
    let last = -1;
    for (let i = 0; i < 600; i++) {
      const now = modelsLoaded();
      if (now === last && now > 0) break;
      last = now;
      await wait(250);
    }
  }

  private readonly context: ShotContext = {
    playback: null,
    at: (unitId, team) => {
      const playback = this.playback;
      if (playback === null) return [0, 0, 0];
      const unit = playback.combat.state.units.find((u) => u.unitId === unitId && (team === undefined || u.team === team));
      if (unit === undefined) return [0, 0, 0];
      const point = playback.position(unit.id);
      return [point.x, 0, point.z];
    },
    centre: () => {
      const playback = this.playback;
      if (playback === null) return [0, 0, 0];
      let [x, z, n] = [0, 0, 0];
      for (const unit of playback.combat.state.units) {
        if (!unit.alive) continue;
        const point = playback.position(unit.id);
        x += point.x;
        z += point.z;
        n++;
      }
      return n === 0 ? [0, 0, 0] : [x / n, 0, z / n];
    },
  };

  /** Draws frame `frame` of the clip. */
  async frame(frame: number): Promise<void> {
    const { clip } = this;
    const { starts } = timeline(clip);
    const t = frame / clip.fps;
    let index = starts.length - 1;
    while (index > 0 && starts[index]! > t) index--;
    const shot = clip.shots[index]!;
    const local = t - starts[index]!;
    if (index !== this.shotIndex) await this.begin(index);
    // Fight time moves on by the shot's rate, from the last frame to this one.
    const playback = this.playback;
    if (playback !== null && shot.fight !== undefined) {
      const rate = shot.fight.rate ?? 1;
      const steps = 4;
      let fightSeconds = 0;
      const from = this.shotTime;
      for (let i = 0; i < steps; i++) {
        const at = from + ((local - from) * (i + 0.5)) / steps;
        fightSeconds += ((local - from) / steps) * (typeof rate === 'number' ? rate : rate(at));
      }
      if (fightSeconds > 0) playback.advance(fightSeconds);
    }
    this.shotTime = local;
    virtualMs = 100_000 + t * 1000;
    this.aim(shot.camera(local, { ...this.context, playback }));
    const filter = typeof shot.filter === 'function' ? shot.filter(local) : (shot.filter ?? '');
    this.view.style.filter = filter;
    this.view.classList.toggle('no-labels', !shot.labels);
    const overlay = shot.overlay?.(local, { ...this.context, playback }) ?? '';
    if (overlay !== this.lastOverlay) this.overlay.innerHTML = this.lastOverlay = overlay;
    const over = clip.frame?.(t, frame) ?? '';
    if (over !== this.lastFrame) this.over.innerHTML = this.lastFrame = over;
    this.inside.redraws.change();
    this.scene.render();
  }

  private aim(view: View): void {
    const { camera, controls } = this.inside;
    camera.position.set(...view.position);
    controls.target.set(...view.target);
    const fov = view.fov ?? 45;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(controls.target);
  }

  /** Sets up a shot: its arena and its fight, played up to where it starts, with every unit's model in. */
  private async begin(index: number): Promise<void> {
    this.shotIndex = index;
    this.shotTime = 0;
    const shot = this.clip.shots[index]!;
    this.scene.setArena(shot.arena);
    if (shot.fight !== undefined) {
      const playback = new Playback(createCombat(shot.fight.input));
      // Played up to where the shot starts, a tick's worth at a time.
      let left = shot.fight.from ?? 0;
      while (left > 0) {
        playback.advance(Math.min(left, 0.05));
        left -= 0.05;
      }
      this.playback = playback;
      this.scene.show(playback);
    } else {
      this.playback = null;
    }
    // A few frames on the real clock, so models (2★ and 3★ ones load when first drawn) and shaders come in.
    virtualMs = null;
    for (let i = 0; i < 200; i++) {
      this.inside.redraws.change();
      this.scene.render();
      await wait(50);
      if (i > 4 && this.inside.units.every((view) => view.body.model)) break;
    }
  }
}
