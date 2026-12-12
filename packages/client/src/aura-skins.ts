// The living auras' skins over the units' models (docs/viewer-spec.md section 5, Statuses, Living
// auras): a buffed unit's armour lit in its stat's colour, riveted plates with a band of light running
// up them; a slowed unit frosted over; a weakened one's armour cracked, glowing and flickering. Each is
// a copy of the model, its bones following the model's as a star-up's shell does (models.ts, Shell),
// drawn additively over it in a shader of light. A part of the scene (scene.ts), which hands it each
// unit's body as it poses it; auras.ts says how strong each is. A unit's skin of a kind is made the
// first time it needs one and kept, hidden, until its body goes, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { AURA_LOOKS } from './aura-looks.js';
import { auraInto, sweepAt, type AuraState } from './auras.js';
import { hash } from './easing.js';
import type { StatusRing } from './effect-types.js';
import type { Effects } from './effects.js';
import { NOISE_GLSL } from './fx-parts.js';
import type { Shell } from './models.js';

type Kind = StatusRing['kind'];
const KINDS: readonly Kind[] = ['buff', 'slow', 'reduce'];

/** What a skin needs of a unit's body: whether it is a model, what turns, and copies of it in a material. */
export interface SkinBody {
  readonly model: boolean;
  readonly turn: THREE.Object3D;
  shell(material: THREE.Material): Shell;
}

/** The body's pattern for each kind: riveted plates, frost with crystal lines, or glowing cracks. */
const PATTERNS: Record<Kind, string> = {
  buff: `vec2 q = vec2(atan(vP.z, vP.x) * 1.6, vP.y * 7.0);
         vec2 e = abs(fract(q) - 0.5);
         body = smoothstep(0.06, 0.0, 0.5 - max(e.x, e.y)) * 0.8 + smoothstep(0.1, 0.05, length(e - 0.36)) * 0.9 + 0.12;`,
  slow: `float n = fxFbm(vP * 7.0);
         float lines = smoothstep(0.05, 0.0, abs(fxNoise(vP * 16.0) - 0.5));
         body = smoothstep(0.5, 0.7, n) * 0.7 + lines * smoothstep(0.4, 0.6, n) * 0.9;`,
  reduce: `body = smoothstep(0.045, 0.0, abs(fxNoise(vP * 9.0) - 0.5)) * (0.7 + 0.3 * sin(time * 9.0 + vP.y * 12.0));`,
};

/** How strong each kind's pattern is against its rim alone, and how sharp its rim is. */
const FILL: Record<Kind, number> = { buff: 0.25, slow: 1, reduce: 1 };
const RIM: Record<Kind, number> = { buff: 1.8, slow: 1.6, reduce: 3 };

/** A skin's material: a fresnel rim, its kind's pattern, and a band of light at `sweep`, following the rig. The buff's riveted plates are the iron skin's too (iron-skins.ts). */
export function skinMaterial(kind: Kind): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, colour: { value: new THREE.Color() }, opacity: { value: 0 }, sweep: { value: -9 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vP = position;
        transformed += normalize(objectNormal) * 0.012;
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalize(normalMatrix * objectNormal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 colour;
      uniform float opacity;
      uniform float sweep;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      ${NOISE_GLSL}
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), ${RIM[kind].toFixed(2)});
        float body = 0.0;
        ${PATTERNS[kind]}
        float band = exp(-pow((vP.y - sweep) * 7.0, 2.0));
        gl_FragColor = vec4(colour * (rim * 1.1 + body * ${FILL[kind].toFixed(2)} + band * 1.4) * opacity, 1.0);
      }`,
  });
}

/** A unit's skin of one kind: its copy of the model, and its own material, a clone of its kind's. */
interface Skin {
  readonly shell: Shell;
  readonly material: THREE.ShaderMaterial;
}

/** A unit's skins, for the body they copy. */
interface Entry {
  readonly body: SkinBody;
  readonly skins: Record<Kind, Skin | null>;
}

export class AuraSkins {
  /** One material for each kind, which each skin's is a clone of, so they share its shader. */
  private readonly materials = { buff: skinMaterial('buff'), slow: skinMaterial('slow'), reduce: skinMaterial('reduce') };
  private readonly entries: (Entry | undefined)[] = [];
  private readonly aura: AuraState = { strength: 0, landed: 0, age: 0, spread: 0, ending: 0 };

  /** A skin of each kind on `copy`, for the scene to compile with a model's shader, so the first skin compiles nothing. */
  samples(body: Pick<SkinBody, 'shell'>): THREE.Object3D[] {
    return KINDS.map((kind) => body.shell(this.materials[kind]).object);
  }

  /** Shows the skins of the unit `id`, whose body is `body` in `parent`, as its auras are at `time`, and gives how opaque its body is: 1. Call it after the body is posed. */
  update(id: number, parent: THREE.Object3D, body: SkinBody, effects: Effects, time: number): number {
    let entry = this.entries[id];
    if (entry !== undefined && entry.body !== body) entry = this.drop(id);
    const rings = effects.statusRings;
    for (let k = 0; k < KINDS.length; k++) {
      const kind = KINDS[k]!;
      let ring: StatusRing | null = null;
      for (let i = 0; i < rings.length && ring === null; i++) {
        const r = rings[i]!;
        if (r.unit === id && r.kind === kind && auraInto(this.aura, r, time)) ring = r;
      }
      const skin = entry?.skins[kind] ?? null;
      if (ring === null || !body.model) {
        if (skin !== null) skin.shell.object.visible = false;
        continue;
      }
      entry ??= this.entries[id] = { body, skins: { buff: null, slow: null, reduce: null } };
      this.show(entry.skins[kind] ?? (entry.skins[kind] = this.make(kind, parent, body)), ring, body, effects.still, time);
    }
    return 1;
  }

  /** Removes and frees every skin, as the scene clears its units. */
  clear(): void {
    for (let id = 0; id < this.entries.length; id++) this.drop(id);
    this.entries.length = 0;
  }

  private show(skin: Skin, ring: StatusRing, body: SkinBody, still: boolean, time: number): void {
    const { strength: k, landed } = this.aura;
    const { object } = skin.shell;
    object.visible = true;
    object.rotation.y = body.turn.rotation.y;
    object.scale.setScalar(body.turn.scale.x);
    skin.shell.follow();
    const u = skin.material.uniforms;
    const seconds = time / TICKS_PER_SECOND;
    u.time!.value = still ? 0 : seconds;
    u.sweep!.value = sweepAt(ring, time, still);
    if (ring.kind === 'buff') {
      (u.colour!.value as THREE.Color).setHex(ring.colour);
      u.opacity!.value = k * AURA_LOOKS.buff.skin + AURA_LOOKS.buff.skinFlare * landed;
    } else if (ring.kind === 'slow') {
      (u.colour!.value as THREE.Color).setHex(AURA_LOOKS.slow.colour);
      u.opacity!.value = k * AURA_LOOKS.slow.skin;
    } else {
      (u.colour!.value as THREE.Color).setHex(0xff5030);
      u.opacity!.value = k * AURA_LOOKS.reduce.skin * (still ? 1 : 0.75 + 0.25 * hash(Math.floor(seconds * 12), 3)) + landed;
    }
  }

  private make(kind: Kind, parent: THREE.Object3D, body: SkinBody): Skin {
    const material = this.materials[kind].clone();
    const shell = body.shell(material);
    // Drawn after the model, which it lies over.
    shell.object.traverse((node) => (node.renderOrder = 4));
    parent.add(shell.object);
    return { shell, material };
  }

  private drop(id: number): undefined {
    const entry = this.entries[id];
    if (entry === undefined) return undefined;
    for (const kind of KINDS) {
      const skin = entry.skins[kind];
      if (skin === null) continue;
      skin.shell.object.removeFromParent();
      skin.shell.dispose();
      skin.material.dispose();
    }
    this.entries[id] = undefined;
    return undefined;
  }
}
