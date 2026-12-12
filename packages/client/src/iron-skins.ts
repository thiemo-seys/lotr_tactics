// The iron skin of a unit immune to stuns (docs/viewer-spec.md section 5, Statuses, Iron skin):
// riveted iron plates of cold steel light over its model, closing up it from the feet as it comes,
// flaring with a band of light running up them as a stun bounces off, and peeling away down it as it
// ends. A copy of the model, its bones following the model's as a star-up's shell does (models.ts,
// Shell), in the buff's skin shader (aura-skins.ts), drawn additively over it. A part of the scene
// (scene.ts), which hands it each unit's body as it poses it; irons.ts says how far through each is.
// A unit's skin is made the first time it needs one and kept, hidden, until its body goes, so a frame
// allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { skinMaterial, type SkinBody } from './aura-skins.js';
import type { Effects } from './effects.js';
import { IRON_LOOKS } from './iron-looks.js';
import type { IronState } from './irons.js';
import type { Shell } from './models.js';

/** A unit's skin: its copy of the model, its own material, and the body it copies. */
interface Skin {
  readonly body: SkinBody;
  readonly shell: Shell;
  readonly material: THREE.ShaderMaterial;
}

export class IronSkins {
  /** The material each skin's is a clone of, so they share its shader. */
  private readonly material = skinMaterial('buff');
  private readonly skins: (Skin | undefined)[] = [];
  private readonly state: IronState = { strength: 0, sweep: -9, flash: 0, age: 0, left: 0 };

  /** A skin on `copy`, for the scene to compile with a model's shader; it is the auras' buff skin's shader, compiled already. */
  samples(body: Pick<SkinBody, 'shell'>): THREE.Object3D[] {
    return [body.shell(this.material).object];
  }

  /** Shows the iron skin of the unit `id`, whose body is `body` in `parent`, as it is at `time`, and gives how opaque its body is: 1. Call it after the body is posed. */
  update(id: number, parent: THREE.Object3D, body: SkinBody, effects: Effects, time: number): number {
    let skin = this.skins[id];
    if (skin !== undefined && skin.body !== body) skin = this.drop(id);
    const iron = effects.irons.at(id, time);
    const s = iron === null ? null : effects.irons.ironInto(this.state, iron, time);
    if (s === null || !body.model || s.strength + s.flash <= 0.001) {
      if (skin !== undefined) skin.shell.object.visible = false;
      return 1;
    }
    skin ??= this.make(id, parent, body);
    const { object } = skin.shell;
    object.visible = true;
    object.rotation.y = body.turn.rotation.y;
    object.scale.setScalar(body.turn.scale.x);
    skin.shell.follow();
    const u = skin.material.uniforms;
    const seconds = time / TICKS_PER_SECOND;
    u.time!.value = effects.still ? 0 : seconds;
    u.sweep!.value = s.sweep;
    (u.colour!.value as THREE.Color).setHex(IRON_LOOKS.steel);
    const waver = effects.still ? 0 : IRON_LOOKS.waver * Math.sin(seconds * 3);
    u.opacity!.value = s.strength * (IRON_LOOKS.skin + waver) + IRON_LOOKS.bounce.flash * s.flash;
    return 1;
  }

  /** Removes and frees every skin, as the scene clears its units. */
  clear(): void {
    for (let id = 0; id < this.skins.length; id++) this.drop(id);
    this.skins.length = 0;
  }

  private make(id: number, parent: THREE.Object3D, body: SkinBody): Skin {
    const material = this.material.clone();
    const shell = body.shell(material);
    // Drawn after the model, which it lies over.
    shell.object.traverse((node) => (node.renderOrder = 4));
    parent.add(shell.object);
    return (this.skins[id] = { body, shell, material });
  }

  private drop(id: number): undefined {
    const skin = this.skins[id];
    if (skin === undefined) return undefined;
    skin.shell.object.removeFromParent();
    skin.shell.dispose();
    skin.material.dispose();
    this.skins[id] = undefined;
    return undefined;
  }
}
