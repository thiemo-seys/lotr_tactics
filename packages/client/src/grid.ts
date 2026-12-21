import * as THREE from 'three';
import type { ArenaId } from './look.js';

export const gridColour = {
  mordor: 0xffb871, lothlorien: 0xe1ffff, moria: 0xbedaff,
  edoras: 0xffdc92, ruins: 0xffe6bc, osgiliath: 0xc3e6ee,
} satisfies Record<ArenaId, number>;

export function gridMaterial() {
  const strength = { value: 1 };
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.strength = strength;
    shader.vertexShader = 'varying vec2 tilePoint; varying float nearSide;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      tilePoint = position.xz;
      nearSide = step(0.0, instanceMatrix[3].z);`,
    );
    shader.fragmentShader = 'varying vec2 tilePoint; varying float nearSide; uniform float strength;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 p = abs(tilePoint);
      float edge = 0.8660254 - max(p.x, dot(p, vec2(0.5, 0.8660254)));
      float line = 1.0 - smoothstep(0.0, max(0.014, fwidth(edge)), edge);
      float gift = 1.0 - step(0.999, min(vColor.r, min(vColor.g, vColor.b)));
      float weight = mix(0.17 * min(1.0, strength), 0.34 * strength, nearSide);
      diffuseColor.a = mix(0.20 * gift, weight, line);
      diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb, gift);`,
    );
  };
  return { material, strength };
}
