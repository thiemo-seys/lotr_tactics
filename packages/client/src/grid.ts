import { TEAM_ROWS, fromOffset } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { hexToWorld } from './layout.js';
import type { ArenaId } from './look.js';

export const gridColour = {
  mordor: 0xffb871, lothlorien: 0xe1ffff, moria: 0xbedaff,
  edoras: 0xfff2c8, ruins: 0xfff1d5, osgiliath: 0xc3e6ee,
} satisfies Record<ArenaId, number>;

export const GRID_STRENGTH = { fight: 0.14, planning: 1, dragging: 2 } as const;

const FAR_SHADE = { planning: 0.5, dragging: 0.68 } as const;

export const FRONT_ROW_Z = hexToWorld(fromOffset({ col: 0, row: TEAM_ROWS - 1 })).z;

export function farShade(strength: number): number {
  const { fight, planning, dragging } = GRID_STRENGTH;
  if (strength <= planning) return FAR_SHADE.planning * Math.max(0, (strength - fight) / (planning - fight));
  return FAR_SHADE.planning + (FAR_SHADE.dragging - FAR_SHADE.planning) * Math.min(1, (strength - planning) / (dragging - planning));
}

export function gridMaterial() {
  const strength = { value: GRID_STRENGTH.planning as number };
  const shade = { get value() { return farShade(strength.value); } };
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.strength = strength;
    shader.uniforms.shade = shade;
    shader.vertexShader = 'varying vec2 tilePoint; varying vec2 boardPoint; varying float nearSide; varying float frontRow;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      tilePoint = position.xz;
      boardPoint = position.xz + instanceMatrix[3].xz;
      nearSide = step(0.0, instanceMatrix[3].z);
      frontRow = 1.0 - step(0.01, abs(instanceMatrix[3].z - ${FRONT_ROW_Z.toFixed(4)}));`,
    );
    shader.fragmentShader = 'varying vec2 tilePoint; varying vec2 boardPoint; varying float nearSide; varying float frontRow; uniform float strength; uniform float shade;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 p = abs(tilePoint);
      float slanted = dot(p, vec2(0.5, 0.8660254));
      float edge = 0.8660254 - max(p.x, slanted);
      float line = 1.0 - smoothstep(0.0, max(0.014, fwidth(edge)), edge);
      float gift = 1.0 - step(0.999, min(vColor.r, min(vColor.g, vColor.b)));
      float planned = smoothstep(${GRID_STRENGTH.fight.toFixed(2)}, 1.0, strength);
      float weight = mix(0.17 * min(1.0, strength), 0.34 * strength, nearSide);
      float frontEdge = 0.8660254 - slanted;
      float front = frontRow * planned * step(tilePoint.y, 0.0) * (1.0 - smoothstep(0.05, 0.05 + fwidth(frontEdge), frontEdge));
      float light = max(mix(0.20 * gift, weight, line), 0.8 * front);
      float across = abs(fract((boardPoint.x + boardPoint.y) * 1.6) - 0.5);
      float hatch = 1.0 - smoothstep(0.1, 0.1 + 1.5 * fwidth((boardPoint.x + boardPoint.y) * 1.6), across);
      float dark = (1.0 - nearSide) * shade * mix(0.8, 1.25, hatch);
      diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb, gift * (1.0 - front));
      diffuseColor.a = light + dark * (1.0 - light);
      diffuseColor.rgb *= light / max(diffuseColor.a, 0.0001);`,
    );
  };
  return { material, strength };
}
