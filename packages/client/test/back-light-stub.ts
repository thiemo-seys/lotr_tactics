import * as THREE from 'three';
import { unitMaterial } from '../src/back-light.js';

export interface CompiledStub {
  readonly uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}

export function compiled(material: THREE.Material): CompiledStub {
  const shader: CompiledStub = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\nvoid main() {\n#include <opaque_fragment>\n}' };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
}

export function backLightOf(): THREE.Color {
  const material = new THREE.MeshStandardMaterial();
  unitMaterial(material);
  return compiled(material).uniforms.backColour!.value as THREE.Color;
}
