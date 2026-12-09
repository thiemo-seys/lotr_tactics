// Pieces the marks, stun-immunity and summon decisions share: the game's moves as their scenes need
// them (a cast's wind-up, a strike, a blow), today's thin status ring, and a few small helpers for
// marks that last a while. Each is a pure function of the scene's time, as the kit's pieces are.

import * as THREE from 'three';
import { Burst, Glow, NOISE_GLSL, easeOut, kick, smooth } from '../kit.js';
import { NUMBER_COLOURS, type Actor, type Ctx } from '../stage.js';

/** The game's spark colour for physical damage (look.ts, EFFECTS.sparks). */
export const PHYSICAL_SPARKS = 0xffd27a;

/** How strong a mark is at `t`: growing in over `grow` from `start`, and away over `shrink` before `end`. */
export function lasting(t: number, start: number, end: number, grow = 0.15, shrink = grow): number {
  if (t < start || t >= end) return 0;
  return easeOut((t - start) / grow) * (1 - smooth((t - (end - shrink)) / shrink));
}

/** The caster's `cast` clip and the glow gathering at it, as the game draws them. Returns the release. */
export function windUp(ctx: Ctx, by: Actor, t: number, windup: number, colour: number): number {
  const release = t + windup;
  by.play(t, 'cast');
  by.play(t + Math.max(windup + 0.3, by.copy.lengths?.cast ?? 0.8), 'idle');
  ctx.add(new Glow(ctx.root, (x) => by.hand(x), (x) => (x >= t && x < release + 0.1 ? Math.min(1, (x - t) / windup) * (x < release ? 1 : 1 - (x - release) / 0.1) : 0), 1.4, colour));
  return release;
}

/** An ability's blow landing: the push, the sparks and glow in the damage's colour, the bar and the number. */
export function strike(ctx: Ctx, by: Actor, on: Actor, t: number, amount: number, seed = 1): void {
  on.hit(t, by.position(t), 1);
  on.damage(t, amount);
  ctx.number(on, t, String(Math.round(amount * 1000)), NUMBER_COLOURS.physical);
  ctx.add(new Burst(ctx.root, { count: 8, at: on.chest(t), start: t, colour: PHYSICAL_SPARKS, size: [0.03, 0.06], speed: [3, 6], life: [0.15, 0.3], up: 0.4, glow: true, shard: true, seed }));
  ctx.add(new Glow(ctx.root, () => on.chest(t), (x) => kick(x - t, 0.18, 0.15), 1, PHYSICAL_SPARKS));
}

/** A basic attack from `t`, its blow landing 0.22 s in (later at a slower `speed`). Returns when it lands. */
export function swing(ctx: Ctx, by: Actor, on: Actor, t: number, amount: number, speed = 1): number {
  const lands = t + 0.22 / speed;
  by.play(t, 'attack', speed);
  by.play(t + (by.copy.lengths?.attack ?? 0.7) / speed, 'idle');
  on.hit(lands, by.position(lands), 0.7);
  on.damage(lands, amount);
  ctx.number(on, lands, String(Math.round(amount * 1000)), NUMBER_COLOURS.physical);
  return lands;
}

/** The game's hex ring under a unit while a status lasts (look.ts, EFFECTS.buff and EFFECTS.rings). */
export function todayRing(ctx: Ctx, on: Actor, start: number, end: number, colour: number, size: number): void {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.76, 0.88, 6, 1, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  ctx.root.add(mesh);
  ctx.each((t) => {
    const g = lasting(t, start, end);
    mesh.visible = g > 0.001;
    if (!mesh.visible) return;
    const p = on.position(t);
    mesh.position.set(p.x, 0.04, p.z);
    mesh.scale.setScalar(size * (0.7 + 0.3 * g));
    mesh.material.opacity = 0.8 * g;
  });
}

/** A flat mesh that turns to face the camera each frame, for badges and sigils standing in the air. */
export function facing(mesh: THREE.Object3D, camera: THREE.Camera): void {
  mesh.quaternion.copy(camera.quaternion);
}

/** A hex's outline as a path on a canvas, its corners at the top and bottom as the board's are. */
export function hexPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

/** A point along a hex's outline (corners at the top and bottom), `s` from 0 to 1 round it. */
export function hexPoint(cx: number, cy: number, r: number, s: number): [number, number] {
  const k = ((s % 1) + 1) % 1;
  const side = Math.floor(k * 6);
  const f = k * 6 - side;
  const a0 = -Math.PI / 2 + (side / 6) * Math.PI * 2;
  const a1 = a0 + Math.PI / 3;
  return [cx + Math.cos(a0) * r * (1 - f) + Math.cos(a1) * r * f, cy + Math.sin(a0) * r * (1 - f) + Math.sin(a1) * r * f];
}

// ---------------------------------------------------------------------------------------------
// A skin: a copy of a unit's model, posed as it is, drawn in a shader of light over it

export interface SkinUniforms {
  [name: string]: THREE.IUniform;
  time: { value: number };
  colour: { value: THREE.Color };
  opacity: { value: number };
  /** How strong the pattern in its body is, against the rim alone. */
  fill: { value: number };
  /** Where a band of light running up it is, in the model's own height; far off for none. */
  sweep: { value: number };
}

/**
 * A skin's material, drawn additively over the model: a fresnel rim, and `pattern` in its body:
 * `frost` patches with crystal lines, `plates` of riveted iron, `cracks` glowing in its armour, or `molten`
 * fire flowing up it. It follows the rig, as the star-up's shell does (models.ts, ModelCopy.shell).
 */
export function skinMaterial(o: { colour: number; pattern: 'frost' | 'plates' | 'cracks' | 'molten'; rim?: number; inflate?: number }): THREE.ShaderMaterial & { uniforms: SkinUniforms } {
  const uniforms: SkinUniforms = {
    time: { value: 0 },
    colour: { value: new THREE.Color(o.colour) },
    opacity: { value: 0 },
    fill: { value: 1 },
    sweep: { value: -9 },
  };
  const patterns = {
    frost: `float n = fbm3(vP * 7.0);
            float lines = smoothstep(0.05, 0.0, abs(noise3(vP * 16.0) - 0.5));
            body = smoothstep(0.5, 0.7, n) * 0.7 + lines * smoothstep(0.4, 0.6, n) * 0.9;`,
    plates: `vec2 q = vec2(atan(vP.z, vP.x) * 1.6, vP.y * 7.0);
             vec2 e = abs(fract(q) - 0.5);
             float seam = smoothstep(0.06, 0.0, 0.5 - max(e.x, e.y));
             float rivet = smoothstep(0.1, 0.05, length(e - 0.36));
             body = seam * 0.8 + rivet * 0.9 + 0.12;`,
    cracks: `float c = abs(noise3(vP * 9.0) - 0.5);
             body = smoothstep(0.045, 0.0, c) * (0.7 + 0.3 * sin(time * 9.0 + vP.y * 12.0));`,
    molten: `float n = fbm3(vP * 6.0 + vec3(0.0, -time * 1.2, 0.0));
             body = smoothstep(0.45, 0.75, n);`,
  };
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vP = position;
        transformed += normalize(objectNormal) * ${(o.inflate ?? 0.012).toFixed(3)};
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalize(normalMatrix * objectNormal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 colour; uniform float opacity; uniform float fill; uniform float sweep;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      ${NOISE_GLSL}
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(1.0 - facing, ${(o.rim ?? 2.0).toFixed(2)});
        float body = 0.0;
        ${patterns[o.pattern]}
        float band = exp(-pow((vP.y - sweep) * 7.0, 2.0));
        float k = rim * 1.1 + body * fill + band * 1.4;
        gl_FragColor = vec4(colour * k * opacity, 1.0);
      }`,
  }) as THREE.ShaderMaterial & { uniforms: SkinUniforms };
}

/** A skin over `actor`'s model in `material`; call `pose` each frame, after the actor is drawn. */
export function skin(actor: Actor, material: THREE.Material): { pose(): void; object: THREE.Object3D } {
  const shell = actor.copy.shell(material);
  shell.object.traverse((node) => (node.renderOrder = 4));
  actor.copy.object.add(shell.object);
  return {
    object: shell.object,
    pose() {
      shell.follow();
    },
  };
}
