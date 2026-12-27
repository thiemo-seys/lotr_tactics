import * as THREE from 'three';
import { assetUrl } from './assets.js';

interface Clock {
  readonly uTime: { value: number };
  readonly uOn: { value: number };
}

async function load(name: string): Promise<THREE.Texture> {
  const texture = await new THREE.TextureLoader().loadAsync(assetUrl('arenaSkins', name));
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  return texture;
}

type Layer = 'land' | 'far' | 'crags' | 'thin' | 'tower';

const PAINTER = `
  const vec3 PAINTER = vec3(0.0, 16.8, 17.4);
  const vec3 AHEAD = vec3(0.0, -0.71771, -0.69635);
  const vec3 OVERHEAD = vec3(0.0, 0.69635, -0.71771);
  const float FOCAL = 1482.5;
  const float REACH = 128.0;
`;

const GLOW = `
  float ember = smoothstep(0.25, 0.7, diffuseColor.r) * smoothstep(0.12, 0.45, diffuseColor.r - diffuseColor.b);
  float slow = sin(uTime * 0.9 + vPlace.x * 0.55 + vPlace.z * 0.4) * 0.6 + sin(uTime * 1.7 - vPlace.x * 0.35 + vPlace.z * 0.8) * 0.4;
  diffuseColor.rgb *= 1.0 + uOn * ember * 0.16 * slow;
`;

const FROM_PAINTER = `
  vec2 spotOf(vec3 place) {
    vec3 away = place - PAINTER;
    vec2 spot = vec2(away.x, -dot(away, OVERHEAD)) / max(dot(away, AHEAD), 0.01) * FOCAL;
    return vec2(((spot.x + 1000.0) / 2000.0 * 1585.0 + 512.0) / 2608.0, ((spot.y + 488.0) / 976.0 * 745.5 + 256.0) / 1440.0);
  }
  vec2 borderOf(vec2 spot) { return smoothstep(vec2(0.0), vec2(0.035), min(spot, 1.0 - spot)); }
  vec4 painting(vec3 place, out float inside) {
    vec2 spot = spotOf(place), border = borderOf(spot);
    inside = border.x * border.y * step(0.02, dot(place - PAINTER, AHEAD));
    return texture2D(tLand, spot);
  }
`;

const TURNED = `
  vec3 turned(vec3 offset, vec2 facing, float yaw, float lift) {
    vec2 aside = vec2(-facing.y, facing.x);
    float near = dot(offset.xz, facing), left = dot(offset.xz, aside);
    float toward = near * cos(lift) - offset.y * sin(lift);
    vec2 level = facing * toward + aside * left;
    return vec3(level.x * cos(yaw) - level.y * sin(yaw), near * sin(lift) + offset.y * cos(lift), level.x * sin(yaw) + level.y * cos(yaw));
  }
  vec3 upright(vec3 up, vec3 sight) { return normalize(up - dot(up, sight) * sight); }
`;

const STANDING = `
  vec3 eye = vEye, pivot = _pivot.xyz * REACH, homeward = normalize(PAINTER - pivot);
  float wide = _pivot.w * REACH, tall = _size.x * REACH, kind = _size.y * REACH;
  vec2 home = normalize(homeward.xz), here = eye.xz - pivot.xz, painter = PAINTER.xz - pivot.xz;
  float moved = acos(clamp(dot(normalize(painter), normalize(here)), -1.0, 1.0));
  float aside = atan(home.x * here.y - home.y * here.x, dot(home, here));
  float turns = min(kind, 1.0);
  float yaw = (aside - 0.4 * tanh(aside / 0.4) * (1.0 - aside * aside / 9.8696)) * turns;
  float lift = (atan(eye.y - pivot.y, length(here)) - asin(homeward.y)) * 0.85 * turns;
  vec3 sight = normalize(pivot - eye);
  vec3 above = upright(transpose(mat3(modelMatrix)) * vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y), sight);
  vec3 painted = turned(upright(OVERHEAD, homeward), home, yaw, lift);
  float roll = -atan(dot(painted, cross(sight, above)), dot(painted, above)) * turns;
  vec3 offset = turned(transformed - pivot, home, yaw, lift);
  transformed = pivot + offset * cos(roll) + cross(sight, offset) * sin(roll) + sight * dot(sight, offset) * (1.0 - cos(roll));
  vec3 foot = (modelMatrix * vec4(pivot, 1.0)).xyz;
  vec2 across = normalize(vec2(cameraPosition.z - foot.z, foot.x - cameraPosition.x));
  float blocks = 0.0;
  for (int i = 0; i < 9; i++) {
    vec3 spot = foot + vec3(across.x, 0.0, across.y) * wide * float(i % 3 - 1) * 0.85;
    spot.y += tall * (0.35 + 0.325 * float(i / 3));
    float below = max(cameraPosition.y - spot.y, 0.01);
    vec2 ground = cameraPosition.xz + (spot.xz - cameraPosition.xz) * cameraPosition.y / below;
    float board = max(abs(ground.x) / 9.8, abs(ground.y - 1.0) / 9.2);
    blocks = max(blocks, (1.0 - smoothstep(0.95, 1.1, board)) * smoothstep(0.3, 0.6, spot.y));
  }
  float close = 1.0 - smoothstep(2.0, 4.0, distance(cameraPosition, foot + vec3(0.0, tall * 0.5, 0.0)) - wide);
  vShown = 1.0 - max(blocks, close) * smoothstep(0.08, 0.25, moved);
  if (kind > 1.5) vShown *= smoothstep(0.35, 0.75, moved);
`;

const ORDERED = `
  vec4 sorted = projectionMatrix * modelViewMatrix * vec4(mix(transformed, vEye, -_size.z * (1.0 - smoothstep(0.06, 0.25, moved))), 1.0);
  gl_Position.z = sorted.z / max(sorted.w, 0.01) * gl_Position.w;
`;

const SWAY = `
  float wave = uOn * (sin(uTime * 1.3 + position.y * 1.5 + position.x * 2.0) * 0.6 + sin(uTime * 2.1 + position.y * 2.6) * 0.4);
  transformed.z += uv1.y * 0.22 * wave;
  transformed.x += uOn * uv1.y * 0.05 * sin(uTime * 0.9 + position.y);
`;

const PLACE: Readonly<Record<Layer, string>> = { land: '', far: '', crags: STANDING, tower: STANDING, thin: `${SWAY}${STANDING}` };

const PAINT: Readonly<Record<Layer, string>> = {
  land: `
    float inside;
    vec4 painted = painting(vPlace, inside);
    vec3 up = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
    vec3 share = pow(abs(up), vec3(3.0));
    share /= share.x + share.y + share.z;
    vec3 p = vPlace / 17.0 + 0.13;
    vec3 plain = texture2D(map, p.zy * 2.6).rgb * share.x + texture2D(map, p.xz).rgb * share.y + texture2D(map, p.xy * 2.6).rgb * share.z;
    plain *= 1.0 - 0.45 * smoothstep(0.1, 0.5, plain.r);
    plain = mix(plain, vec3(0.030, 0.011, 0.012), smoothstep(24.0, 72.0, length(vPlace.xz)) * 0.85);
    float valley = smoothstep(-2.5, -11.0, vPlace.y) * smoothstep(-6.0, -30.0, vPlace.z);
    plain = mix(plain, vec3(0.075, 0.016, 0.012), valley * 0.45);
    float aside = smoothstep(0.02, 0.12, 1.0 - dot(normalize(PAINTER - vPlace), normalize(vEye - vPlace)));
    diffuseColor.rgb = mix(plain, painted.rgb, smoothstep(0.4, 0.8, vFlag.x) * inside * smoothstep(0.5, 0.92, painted.a) * mix(1.0, vFlag.y, aside));
    ${GLOW}`,
  far: `
    float inside;
    vec4 painted = painting(vPlace, inside);
    diffuseColor.rgb = mix(diffuseColor.rgb, painted.rgb, inside);`,
  crags: `${GLOW} shown = clamp((diffuseColor.a - 0.5) / max(fwidth(diffuseColor.a), 0.004) + 0.5, 0.0, 1.0) * vShown * borderOf(spotOf(vPlace)).x;`,
  tower: `
    float flame = smoothstep(0.35, 0.9, diffuseColor.r) * smoothstep(0.12, 0.5, diffuseColor.r - diffuseColor.b);
    diffuseColor.rgb *= 1.0 + uOn * flame * (0.22 * sin(uTime * 1.1) + 0.1 * sin(uTime * 4.3 + 1.0));
    shown = diffuseColor.a;`,
  thin: `${GLOW} diffuseColor.rgb *= 1.0 - vFlag.x; shown = clamp((diffuseColor.a - 0.5) / max(fwidth(diffuseColor.a), 0.004) + 0.5, 0.0, 1.0) * vShown;`,
};

function surface(layer: Layer, map: THREE.Texture, land: THREE.Texture, clock: Clock): THREE.Material {
  const upright = layer !== 'land' && layer !== 'far';
  const material = new THREE.MeshBasicMaterial({ map, fog: false, side: THREE.DoubleSide, alphaToCoverage: layer === 'crags' || layer === 'thin', transparent: layer === 'tower' });
  material.name = layer;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock.uTime;
    shader.uniforms.uOn = clock.uOn;
    shader.uniforms.tLand = { value: land };
    shader.vertexShader = `${PAINTER}
      ${upright ? TURNED : ''}
      ${upright ? 'attribute vec4 _pivot;\nattribute vec4 _size;' : ''}
      ${layer === 'thin' ? 'attribute vec2 uv1;' : ''}
      varying vec2 vFlag;
      varying vec3 vPlace;
      varying float vShown;
      varying vec3 vEye;
      uniform float uTime;
      uniform float uOn;
      ${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      `vPlace = transformed;
      vShown = 1.0;
      vEye = transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);
      vFlag = ${layer === 'thin' ? 'uv1' : 'uv'};
      ${PLACE[layer]}
      #include <project_vertex>
      ${upright ? ORDERED : ''}`,
    );
    shader.fragmentShader = `${PAINTER}
      varying vec2 vFlag;
      varying vec3 vPlace;
      varying float vShown;
      varying vec3 vEye;
      uniform float uTime;
      uniform float uOn;
      uniform sampler2D tLand;
      ${FROM_PAINTER}
      ${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float shown = 1.0;
      ${PAINT[layer]}
      if (shown < 0.004) discard;
      diffuseColor.a = shown;`,
    );
  };
  material.customProgramCacheKey = () => `painted-${layer}`;
  return material;
}

export async function paint(arena: THREE.Object3D, id: string): Promise<void> {
  if (!arena.getObjectByName('crags')) return;
  const clock: Clock = { uTime: { value: 0 }, uOn: { value: 1 } };
  const names = ['land', 'basin', 'far', 'crags'] as const;
  const [land, plain, far, crags] = await Promise.all(names.map((name) => load(`${id}-${name}`))) as [THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture];
  const maps: Readonly<Record<Layer, THREE.Texture>> = { land: plain, far, crags, thin: crags, tower: crags };
  const layers = new Map(Object.entries(maps).map(([name, map]) => [name, surface(name as Layer, map, land, clock)]));
  arena.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const layer = layers.get((object.material as THREE.Material).name);
    object.frustumCulled = false;
    if (layer) object.material = layer;
    else object.visible = false;
  });
  arena.userData.clock = clock;
}

export function movePainted(arena: THREE.Object3D, seconds: number, on: boolean): void {
  const clock = arena.userData.clock as Clock | undefined;
  if (!clock) return;
  clock.uTime.value = seconds;
  clock.uOn.value = on ? 1 : 0;
}
