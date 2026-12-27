import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ambienceOf } from './ambient-looks.js';
import { ambienceFor, type Ambience } from './ambient.js';
import { assetUrl } from './assets.js';
import { setBackLight } from './back-light.js';
import { movePainted, paint } from './painted-arena.js';
import { OPENING, loads } from './load-queue.js';
import { ARENAS, type ArenaId, type ArenaLook } from './look.js';
import type { Post } from './post.js';

const loading = new Map<ArenaId, Promise<THREE.Object3D | null>>();
let tries = 0;

export function loadArena(id: ArenaId): Promise<THREE.Object3D | null> {
  let arena = loading.get(id);
  if (arena === undefined) {
    arena = load(id).then((loaded) => {
      if (loaded === null) loading.delete(id);
      return loaded;
    });
    loading.set(id, arena);
  }
  return arena;
}

async function load(id: ArenaId): Promise<THREE.Object3D | null> {
  try {
    const url = assetUrl('arenas', id);
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => loads.add(`${url}#${++tries}`, OPENING, () => new GLTFLoader().loadAsync(url).then(async (file) => (await paint(file.scene, id), file)).then(resolve, reject)));
    const arena = gltf.scene;
    arena.name = `arena:${id}`;
    arena.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof THREE.MeshStandardMaterial) material.flatShading = true;
      }
    });
    arena.updateMatrixWorld(true);
    arena.traverse((object) => {
      object.matrixAutoUpdate = false;
    });
    return arena;
  } catch (error: unknown) {
    console.warn(`The arena ${id} didn't load, so the board keeps its own ground.`, error);
    return null;
  }
}

export class ArenaStage {
  settled = false;
  ambience: Ambience | null = null;
  private readonly skyColour = new THREE.Color();
  private chosen: ArenaId;
  private drawn: { id: ArenaId; arena: THREE.Object3D | null } | null = null;
  private moves = true;
  private readonly sky = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  private clock = 0;
  private last: number | null = null;
  private readonly size = new THREE.Vector2();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly post: Post,
    private readonly changed: () => void,
    id: ArenaId,
  ) {
    scene.background = this.skyColour;
    scene.fog = new THREE.Fog(0, 1, 2);
    scene.add(this.sky, this.sun);
    this.chosen = id;
    this.light(ARENAS[id]);
    this.choose(id);
  }

  choose(id: ArenaId): void {
    this.chosen = id;
    void loadArena(id).then((arena) => {
      if (this.chosen !== id) return;
      this.settled = true;
      if (this.drawn?.arena) this.scene.remove(this.drawn.arena);
      this.drawn = { id, arena };
      if (arena !== null) this.scene.add(arena);
      this.place();
      this.light(ARENAS[id]);
      this.changed();
    });
  }

  get painted(): boolean {
    return this.drawn !== null && this.drawn.arena !== null && (ARENAS[this.drawn.id] as ArenaLook).painted === true;
  }

  get missing(): boolean {
    return this.drawn !== null && this.drawn.id === this.chosen && this.drawn.arena === null;
  }

  backdrop(art: THREE.Texture | null): void {
    this.scene.background = art ?? this.skyColour;
    if (this.drawn?.arena) this.drawn.arena.visible = !art;
  }

  setMoving(moves: boolean): void {
    if (moves === this.moves) return;
    this.moves = moves;
    this.place();
    this.changed();
  }

  private place(): void {
    if (this.ambience !== null) {
      this.scene.remove(this.ambience.group);
      this.ambience.on = false;
    }
    const { id, arena } = this.drawn ?? { id: this.chosen, arena: null };
    this.ambience = this.moves && arena !== null ? ambienceFor(arena, ambienceOf(id), ARENAS[id]) : null;
    if (this.ambience !== null) {
      this.ambience.on = true;
      this.scene.add(this.ambience.group);
    }
  }

  update(now: number, still: boolean, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void {
    if (this.last !== null && !still) this.clock += Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    if (this.drawn?.arena) movePainted(this.drawn.arena, this.clock, this.moves);
    this.ambience?.update(this.clock, camera, renderer.getDrawingBufferSize(this.size).y);
  }

  private light({ atmosphere, lights, grade, painted }: ArenaLook): void {
    this.skyColour.setHex(atmosphere.colour);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(atmosphere.colour);
    fog.near = atmosphere.fogNear;
    fog.far = atmosphere.fogFar;
    this.sky.color.setHex(lights.sky);
    this.sky.groundColor.setHex(lights.ground);
    this.sun.color.setHex(lights.sun);
    this.sun.position.set(...lights.sunFrom);
    this.sky.intensity = lights.ambient;
    this.sun.intensity = lights.sunIntensity;
    setBackLight(lights);
    this.post.setGrade(grade, painted === true);
  }
}
