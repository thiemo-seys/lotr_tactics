import * as THREE from 'three';
import { BACK_LIGHT, type ArenaLook } from './look.js';

const uniforms = {
  backColour: { value: new THREE.Color(0, 0, 0) },
};

const DECLARE = 'uniform vec3 backColour;';

const RIM = `
  float backEdge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${BACK_LIGHT.edge.toFixed(2)});
  float backTop = mix(1.0 - ${BACK_LIGHT.top.toFixed(2)}, 1.0, saturate(normal.y));
  outgoingLight += backColour * backEdge * backTop * mix(vec3(1.0), diffuseColor.rgb, ${BACK_LIGHT.tint.toFixed(2)});
`;

export function setBackLight({ back, backStrength }: ArenaLook['lights']): void {
  uniforms.backColour.value.setHex(back).multiplyScalar(backStrength);
}

export function unitMaterial(material: THREE.Material): void {
  material.transparent = true;
  material.forceSinglePass = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECLARE}`)
      .replace('#include <opaque_fragment>', `${RIM}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'unit-back-light';
}
