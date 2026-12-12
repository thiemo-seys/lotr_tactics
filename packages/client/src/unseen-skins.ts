// The ghosts of a unit that can't be targeted (docs/viewer-spec.md section 5, Statuses, Into the
// Unseen): as it goes, a copy of its body burning away from the feet up along a ragged line of cold
// light, and forming again from the feet up as it comes back; while it is unseen, a faint outline of
// it, wavering. Each is a copy of the model, its bones following the model's as a star-up's shell does
// (models.ts, Shell), drawn additively so it never hides what is behind it. A part of the scene
// (scene.ts), which hands it each unit's body as it poses it and fades the body as it says; unseen.ts
// says how far through each is. A unit's ghosts are made the first time it needs them and kept,
// hidden, until its body goes, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import type { Effects } from './effects.js';
import { NOISE_GLSL } from './fx-parts.js';
import type { Shell } from './models.js';
import { unseenInto, type UnseenState } from './unseen.js';
import { UNSEEN_LOOKS } from './unseen-looks.js';

type Kind = 'burn' | 'rim';

/** What a ghost needs of a unit's body: whether it is a model, what turns, how tall it is, and copies of it in a material. */
export interface GhostBody {
  readonly model: boolean;
  readonly turn: THREE.Object3D;
  /** Where its label's bottom edge sits, just above its head. */
  readonly labelHeight: number;
  shell(material: THREE.Material): Shell;
}

/** What each kind draws: burning along a ragged line at `cut` above the ground, or a rim of light rippling with noise. */
const BODIES: Record<Kind, string> = {
  burn: `float d = (h + (fxFbm(vWorld * 6.0) - 0.5) * 0.35 - cut) * keep;
         if (d < 0.0) discard;
         float burn = smoothstep(0.09, 0.0, d);
         float k = 0.22 + rim * 0.7 + burn * 2.2;
         vec3 c = mix(colour, edge, burn);`,
  rim: `float n = fxNoise(vWorld * 7.0 + vec3(0.0, -time * 1.6, time * 0.4));
        float k = rim * (0.55 + 0.9 * n) + 0.06;
        vec3 c = mix(colour, edge, rim * n);`,
};

/** A ghost's material, following the rig: its `cut` and `keep` say where a burning one burns, and which side of it it keeps. */
function ghostMaterial(kind: Kind): THREE.ShaderMaterial {
  const burn = kind === 'burn';
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      opacity: { value: 0 },
      colour: { value: new THREE.Color(burn ? UNSEEN_LOOKS.ghost : UNSEEN_LOOKS.rim) },
      edge: { value: new THREE.Color(burn ? UNSEEN_LOOKS.edge : UNSEEN_LOOKS.rimEdge) },
      ground: { value: 0 },
      cut: { value: 0 },
      keep: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vWorld;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec4 world = modelMatrix * vec4(transformed, 1.0);
        vWorld = world.xyz;
        vec4 mv = viewMatrix * world;
        vN = normalize(normalMatrix * objectNormal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float opacity;
      uniform vec3 colour;
      uniform vec3 edge;
      uniform float ground;
      uniform float cut;
      uniform float keep;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vWorld;
      ${NOISE_GLSL}
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float h = vWorld.y - ground;
        ${BODIES[kind]}
        gl_FragColor = vec4(c * k * opacity, 1.0);
      }`,
  });
}

/** A unit's ghost of one kind: its copy of the model, and its own material, a clone of its kind's. */
interface Ghost {
  readonly shell: Shell;
  readonly material: THREE.ShaderMaterial;
}

/** A unit's ghosts, for the body they copy. */
interface Entry {
  readonly body: GhostBody;
  readonly ghosts: Record<Kind, Ghost | null>;
}

export class UnseenSkins {
  /** One material for each kind, which each ghost's is a clone of, so they share its shader. */
  private readonly materials = { burn: ghostMaterial('burn'), rim: ghostMaterial('rim') };
  private readonly entries: (Entry | undefined)[] = [];
  private readonly state: UnseenState = { going: -1, coming: -1, body: 1, outline: 0, shadow: 0, age: 0, left: 0 };
  private readonly feet = new THREE.Vector3();

  /** A ghost of each kind on `copy`, for the scene to compile with a model's shader, so the first ghost compiles nothing. */
  samples(body: Pick<GhostBody, 'shell'>): THREE.Object3D[] {
    return [body.shell(this.materials.burn).object, body.shell(this.materials.rim).object];
  }

  /**
   * Shows the ghosts of the unit `id`, whose body is `body` in `parent`, as it is at `time`, and gives
   * how opaque its body is: 1 unless it can't be targeted. A pawn, which has no ghosts, fades only to
   * UNSEEN_LOOKS.pawn. Call it after the body is posed.
   */
  update(id: number, parent: THREE.Object3D, body: GhostBody, effects: Effects, time: number): number {
    let entry = this.entries[id];
    if (entry !== undefined && entry.body !== body) entry = this.drop(id);
    const unseen = effects.unseen.at(id, time);
    const s = unseen === null ? null : unseenInto(this.state, unseen, time, effects.still);
    const burning = s !== null && (s.going >= 0 || s.coming >= 0);
    const outline = s === null ? 0 : s.outline;
    if (entry !== undefined) {
      if (entry.ghosts.burn !== null) entry.ghosts.burn.shell.object.visible = false;
      if (entry.ghosts.rim !== null) entry.ghosts.rim.shell.object.visible = false;
    }
    if (s === null) return 1;
    if (!body.model) return Math.max(UNSEEN_LOOKS.pawn, s.body);
    if (!burning && outline <= 0) return s.body;
    entry ??= this.entries[id] = { body, ghosts: { burn: null, rim: null } };
    const seconds = time / TICKS_PER_SECOND;
    const ground = parent.getWorldPosition(this.feet).y;
    if (burning) {
      const u = this.show(entry, 'burn', parent, body, seconds, ground).uniforms;
      const top = body.labelHeight + 0.4;
      u.opacity!.value = 1.3;
      u.keep!.value = s.going >= 0 ? 1 : -1;
      u.cut!.value = s.going >= 0 ? -0.2 + top * s.going * s.going : -0.2 + top * (1 - (1 - s.coming) ** 3);
    }
    if (outline > 0) {
      const { strength, waver } = UNSEEN_LOOKS.outline;
      const flicker = effects.still ? 1 : 1 - waver + waver * Math.sin(seconds * 11) * Math.sin(seconds * 4.3);
      this.show(entry, 'rim', parent, body, seconds, ground).uniforms.opacity!.value = strength * outline * flicker;
    }
    return s.body;
  }

  /** Removes and frees every ghost, as the scene clears its units. */
  clear(): void {
    for (let id = 0; id < this.entries.length; id++) this.drop(id);
    this.entries.length = 0;
  }

  private show(entry: Entry, kind: Kind, parent: THREE.Object3D, body: GhostBody, seconds: number, ground: number): THREE.ShaderMaterial {
    const ghost = (entry.ghosts[kind] ??= this.make(kind, parent, body));
    const { object } = ghost.shell;
    object.visible = true;
    object.rotation.y = body.turn.rotation.y;
    object.scale.setScalar(body.turn.scale.x);
    ghost.shell.follow();
    const u = ghost.material.uniforms;
    u.time!.value = seconds;
    u.ground!.value = ground;
    return ghost.material;
  }

  private make(kind: Kind, parent: THREE.Object3D, body: GhostBody): Ghost {
    const material = this.materials[kind].clone();
    const shell = body.shell(material);
    // Drawn after the model and the auras' skins.
    shell.object.traverse((node) => (node.renderOrder = 5));
    parent.add(shell.object);
    return { shell, material };
  }

  private drop(id: number): undefined {
    const entry = this.entries[id];
    if (entry === undefined) return undefined;
    for (const kind of ['burn', 'rim'] as const) {
      const ghost = entry.ghosts[kind];
      if (ghost === null) continue;
      ghost.shell.object.removeFromParent();
      ghost.shell.dispose();
      ghost.material.dispose();
    }
    this.entries[id] = undefined;
    return undefined;
  }
}
