import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import type { Effects } from './effects.js';
import { NOISE_GLSL } from './fx-parts.js';
import type { Shell } from './models.js';
import { unseenInto, type UnseenState } from './unseen.js';
import { UNSEEN_LOOKS } from './unseen-looks.js';

type Kind = 'burn' | 'rim';

export interface GhostBody {
  readonly model: boolean;
  readonly turn: THREE.Object3D;
  readonly labelHeight: number;
  shell(material: THREE.Material): Shell;
}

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
    vertexShader: `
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
    fragmentShader: `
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

interface Ghost {
  readonly shell: Shell;
  readonly material: THREE.ShaderMaterial;
}

interface Entry {
  readonly body: GhostBody;
  readonly ghosts: Record<Kind, Ghost | null>;
}

export class UnseenSkins {
  private readonly materials = { burn: ghostMaterial('burn'), rim: ghostMaterial('rim') };
  private readonly entries: (Entry | undefined)[] = [];
  private readonly state: UnseenState = { going: -1, coming: -1, body: 1, outline: 0, shadow: 0, age: 0, left: 0 };
  private readonly feet = new THREE.Vector3();

  samples(body: Pick<GhostBody, 'shell'>): THREE.Object3D[] {
    return [body.shell(this.materials.burn).object, body.shell(this.materials.rim).object];
  }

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
