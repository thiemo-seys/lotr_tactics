// Pieces of the untargetable decision: a copy of a unit's body in a shader of its own (a ghost),
// which follows its clips, and the label's untargetable icon.

import * as THREE from 'three';
import { NOISE_GLSL, canvasTexture } from '../kit.js';
import type { Actor } from '../stage.js';

/** How a ghost is drawn: a shimmering rim, diagonal hatching, or burning away along a line. */
export type GhostMode = 'rim' | 'hatch' | 'dissolve';

export interface GhostUniforms {
  [name: string]: THREE.IUniform;
  time: { value: number };
  opacity: { value: number };
  colour: { value: THREE.Color };
  edge: { value: THREE.Color };
  /** For `hatch`, the stripes show above this height; for `dissolve`, the line it burns along. */
  cut: { value: number };
  /** For `dissolve`: 1 keeps what is above the line, -1 what is below it. */
  keep: { value: number };
}

/**
 * A material for a ghost of a rigged body, additive so it never hides what is behind it. It works
 * on skinned meshes (it runs the skinning chunks), so a ghost follows the unit's clips.
 */
export function ghostMaterial(mode: GhostMode, colour: number, edge = 0xffffff): THREE.ShaderMaterial & { uniforms: GhostUniforms } {
  const uniforms: GhostUniforms = {
    time: { value: 0 },
    opacity: { value: 0 },
    colour: { value: new THREE.Color(colour) },
    edge: { value: new THREE.Color(edge) },
    cut: { value: 0 },
    keep: { value: 1 },
  };
  const body =
    mode === 'rim'
      ? `float n = noise3(vWorld * 7.0 + vec3(0.0, -time * 1.6, time * 0.4));
         float k = rim * (0.55 + 0.9 * n) + 0.06;
         vec3 c = mix(colour, edge, rim * n);`
      : mode === 'hatch'
        ? `if (vWorld.y < cut) discard;
           float s = fract((gl_FragCoord.x + gl_FragCoord.y) / 10.0 - time * 1.2);
           float stripe = smoothstep(0.38, 0.46, s) * (1.0 - smoothstep(0.84, 0.92, s));
           float band = smoothstep(0.06, 0.0, vWorld.y - cut);
           float k = stripe * 0.75 + rim * 0.9 + band * 1.5;
           vec3 c = mix(colour, edge, band + rim * 0.4);`
        : `float n = fbm3(vWorld * 6.0);
           float d = (vWorld.y + (n - 0.5) * 0.35 - cut) * keep;
           if (d < 0.0) discard;
           float burn = smoothstep(0.09, 0.0, d);
           float k = 0.22 + rim * 0.7 + burn * 2.2;
           vec3 c = mix(colour, edge, burn);`;
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vWorld;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 world = modelMatrix * vec4(transformed, 1.0);
        vWorld = world.xyz;
        vec4 mv = viewMatrix * world;
        vNormalV = normalize(normalMatrix * objectNormal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float opacity; uniform vec3 colour; uniform vec3 edge; uniform float cut; uniform float keep;
      varying vec3 vNormalV; varying vec3 vViewDir; varying vec3 vWorld;
      ${NOISE_GLSL}
      void main() {
        float facing = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float rim = pow(1.0 - facing, 2.0);
        ${body}
        gl_FragColor = vec4(c * k * opacity, 1.0);
      }`,
  }) as THREE.ShaderMaterial & { uniforms: GhostUniforms };
}

/**
 * A ghost of `actor`'s body in `material`, posed as its body is each frame (call `follow` in
 * `ctx.each`, which runs after the actors are posed). It hangs beside the body rather than in it, so
 * it still shows when the body has faded to nothing.
 */
export function ghost(actor: Actor, material: THREE.Material): { readonly object: THREE.Object3D; follow(): void } {
  const shell = actor.copy.shell(material);
  shell.object.traverse((o) => (o.renderOrder = 6));
  actor.copy.object.parent!.add(shell.object);
  shell.object.visible = false;
  return shell;
}

/** The label's untargetable icon (icons.ts): an eye struck through, in white with a dark outline. */
export function untargetableIcon(): THREE.Texture {
  return canvasTexture(128, (g) => {
    g.scale(128 / 24, 128 / 24);
    const eye = new Path2D('M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z');
    const pupil = new Path2D();
    pupil.arc(12, 12, 2.8, 0, Math.PI * 2);
    const slash = new Path2D('M4 20.5L20 3.5');
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [style, width] of [
      ['rgba(10,6,4,0.9)', 4.2],
      ['#fff', 1.8],
    ] as const) {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.stroke(eye);
      g.stroke(pupil);
      g.stroke(slash);
    }
  });
}

/** A glyph, such as "?", in a colour with a dark outline. */
export function glyphTexture(text: string, colour: string): THREE.Texture {
  return canvasTexture(128, (g) => {
    g.font = '900 104px "DejaVu Sans", "Liberation Sans", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(20,12,6,0.92)';
    g.strokeText(text, 64, 70);
    g.fillStyle = colour;
    g.fillText(text, 64, 70);
  });
}

/** A hexagon's outline in dashes, for the ground under a unit that can't be targeted. */
export function dashedHexTexture(): THREE.Texture {
  return canvasTexture(256, (g) => {
    g.translate(128, 128);
    g.strokeStyle = '#fff';
    g.lineWidth = 9;
    g.setLineDash([22, 16]);
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * 112;
      const y = Math.sin(a) * 112;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  });
}

/** A soft dark spot, for a shadow on the ground. */
export function shadowTexture(): THREE.Texture {
  return canvasTexture(128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(0,0,0,1)');
    r.addColorStop(0.55, 'rgba(0,0,0,0.6)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}
