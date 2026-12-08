// The arena's moving particles (docs/viewer-spec.md section 3, Ambience): embers off its fire, ash
// falling through the scene and smoke drifting beyond the board, each one draw worked out on the GPU
// from the time alone, so a frame costs the CPU nothing per particle. Their numbers are in
// ambient-looks.ts; ambient.ts builds them for an arena.

import * as THREE from 'three';
import type { AshLook, EmbersLook, SmokeLook } from './ambient-looks.js';

/** Uniforms every layer of one arena's ambience reads, shared by reference, so setting one sets it for all. */
export interface Shared {
  readonly uTime: { value: number };
  readonly uCam: { value: THREE.Vector3 };
  /** Device pixels per world unit at a depth of 1: a point's size in pixels is size × uScale / depth. */
  readonly uScale: { value: number };
  readonly uFogNear: { value: number };
  readonly uFogFar: { value: number };
  /** The board and bench on the ground, as min x, min z, max x, max z. */
  readonly uBoard: { value: THREE.Vector4 };
  readonly uWind: { value: THREE.Vector2 };
  /** 1 while the ambience is on, 0 while the person has switched it off, when the arena's fire glows as it was built. */
  readonly uOn: { value: number };
}

export function sharedUniforms(): Shared {
  return {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uScale: { value: 1 },
    uFogNear: { value: 1 },
    uFogFar: { value: 2 },
    uBoard: { value: new THREE.Vector4() },
    uWind: { value: new THREE.Vector2() },
    uOn: { value: 1 },
  };
}

const COMMON = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCam;
  uniform float uScale;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec4 uBoard;
  uniform vec2 uWind;

  float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float fogAt(float depth) { return smoothstep(uFogNear, uFogFar, depth); }
  /** 1 where p is seen over the board or bench: where the ray from the camera through it meets the ground. */
  float overBoard(vec3 p) {
    if (p.y >= uCam.y - 0.01) return 0.0;
    vec2 g = uCam.xz + (p.xz - uCam.xz) * (uCam.y / (uCam.y - p.y));
    vec2 d = max(uBoard.xy - g, g - uBoard.zw);
    return 1.0 - smoothstep(0.0, 2.0, length(max(d, 0.0)));
  }
  /** 1 on the board or bench and within margin of them, for a point on the ground. */
  float onBoard(vec2 g, float margin) {
    vec2 d = max(uBoard.xy - g, g - uBoard.zw);
    return 1.0 - smoothstep(margin, margin + 1.0, length(max(d, 0.0)));
  }
`;

/** Four numbers from 0 to 1 for each of `count` particles, from `random`. */
function seeds(count: number, random: () => number): Float32Array {
  const out = new Float32Array(count * 4);
  for (let i = 0; i < out.length; i++) out[i] = random();
  return out;
}

const blend = { transparent: true, depthWrite: false } as const;

/** Sparks off the fire (`fire`) and the cracks (`cracks`), cooling from yellow to red as they rise and drift. */
export function embers(shared: Shared, look: EmbersLook, fire: readonly THREE.Vector3[], cracks: readonly THREE.Vector3[], random: () => number): THREE.Points {
  const count = Math.min(look.count, fire.length + cracks.length);
  const position = new Float32Array(count * 3);
  const kind = new Float32Array(count);
  for (let i = 0, f = 0, c = 0; i < count; i++) {
    const crack = (i % look.crackShare === look.crackShare - 1 && c < cracks.length) || f >= fire.length;
    (crack ? cracks[c++]! : fire[f++]!).toArray(position, i * 3);
    kind[i] = crack ? 1 : 0;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds(count, random), 4));
  const material = new THREE.ShaderMaterial({
    ...blend,
    blending: THREE.AdditiveBlending,
    uniforms: { ...shared, uRise: { value: look.rise }, uLife: { value: look.life }, uSize: { value: look.size }, uBright: { value: look.bright / 100 } },
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute vec4 aSeed;
      attribute float aKind;
      uniform float uRise;
      uniform float uLife;
      uniform float uSize;
      varying float vHeat;
      varying float vAlpha;
      void main() {
        float life = uLife * mix(0.6, 1.4, aSeed.y) * mix(1.0, 0.4, aKind);
        float t = uTime + aSeed.x * 37.0;
        float cycle = floor(t / life);
        float age = t - cycle * life;
        float x = age / life;
        vec3 p = position;
        // Each rise starts from a different spot near the one it was given.
        p.x += (hash11(cycle * 7.13 + aSeed.z * 91.0) - 0.5) * 1.4;
        p.z += (hash11(cycle * 3.71 + aSeed.w * 57.0) - 0.5) * 1.4;
        p.y += uRise * mix(0.6, 1.4, aSeed.z) * mix(1.0, 0.3, aKind) * age * (1.0 - 0.35 * x);
        p.xz += uWind * age * mix(0.4, 1.3, aSeed.w);
        p.x += sin(age * 2.7 + aSeed.x * 40.0) * 0.22 * x;
        p.z += cos(age * 2.1 + aSeed.y * 30.0) * 0.22 * x;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        float flicker = 0.65 + 0.35 * sin(uTime * (14.0 + 10.0 * aSeed.y) + aSeed.x * 50.0);
        vAlpha = smoothstep(0.0, 0.06, x) * (1.0 - smoothstep(0.5, 1.0, x)) * flicker * (1.0 - fogAt(depth)) * (1.0 - overBoard(p));
        vHeat = 1.0 - x;
        float s = uSize * mix(0.6, 1.5, aSeed.w) * (1.0 - 0.5 * x) * uScale / depth;
        vAlpha *= clamp(s / 1.5, 0.0, 1.0);
        gl_PointSize = max(s, 1.5);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBright;
      varying float vHeat;
      varying float vAlpha;
      void main() {
        float a = (1.0 - smoothstep(0.25, 1.0, length(gl_PointCoord - 0.5) * 2.0)) * vAlpha;
        if (a < 0.004) discard;
        vec3 hot = vec3(1.0, 0.82, 0.45);
        vec3 warm = vec3(1.0, 0.36, 0.07);
        vec3 cool = vec3(0.5, 0.06, 0.02);
        vec3 c = vHeat > 0.5 ? mix(warm, hot, (vHeat - 0.5) * 2.0) : mix(cool, warm, vHeat * 2.0);
        gl_FragColor = vec4(c * uBright, a);
      }
    `,
  });
  return points(geometry, material);
}

/** The room the ash falls through, round the board: it starts at `min` and is `size` across, wrapping. */
const ASH_ROOM = { min: new THREE.Vector3(-24, -1, -28), size: new THREE.Vector3(48, 17, 50) };

/** Faceted flakes falling through the scene round the board, turning as they fall; a few lit by the fire. */
export function ash(shared: Shared, look: AshLook, random: () => number): THREE.Points {
  const position = new Float32Array(look.count * 3);
  for (let i = 0; i < look.count; i++) {
    position[i * 3] = ASH_ROOM.min.x + random() * ASH_ROOM.size.x;
    position[i * 3 + 1] = ASH_ROOM.min.y + random() * ASH_ROOM.size.y;
    position[i * 3 + 2] = ASH_ROOM.min.z + random() * ASH_ROOM.size.z;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds(look.count, random), 4));
  const material = new THREE.ShaderMaterial({
    ...blend,
    uniforms: {
      ...shared,
      uFall: { value: look.fall },
      uSize: { value: look.size },
      uOpacity: { value: look.opacity / 100 },
      uClear: { value: 1 - look.overBoard / 100 },
      uRoomMin: { value: ASH_ROOM.min },
      uRoomSize: { value: ASH_ROOM.size },
    },
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute vec4 aSeed;
      uniform float uFall;
      uniform float uSize;
      uniform float uClear;
      uniform vec3 uRoomMin;
      uniform vec3 uRoomSize;
      varying float vAlpha;
      varying float vSpin;
      varying float vTilt;
      varying float vWarm;
      void main() {
        float speed = mix(0.6, 1.4, aSeed.x);
        vec3 p = position + vec3(uWind.x, -uFall, uWind.y) * uTime * speed;
        p.x += sin(uTime * mix(0.5, 1.3, aSeed.y) + aSeed.z * 30.0) * 0.6;
        p.z += cos(uTime * mix(0.4, 1.1, aSeed.z) + aSeed.y * 20.0) * 0.6;
        p = uRoomMin + mod(p - uRoomMin, uRoomSize);
        // Faded at the room's edges, so a flake wrapping round doesn't pop.
        vec3 h = (p - uRoomMin) / uRoomSize;
        float edge = smoothstep(0.0, 0.08, h.y) * (1.0 - smoothstep(0.85, 1.0, h.y))
          * smoothstep(0.0, 0.05, h.x) * (1.0 - smoothstep(0.95, 1.0, h.x))
          * smoothstep(0.0, 0.05, h.z) * (1.0 - smoothstep(0.95, 1.0, h.z));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        // Faded close to the camera, where a flake would loom over the view.
        vAlpha = edge * smoothstep(4.0, 8.0, depth) * (1.0 - fogAt(depth)) * (1.0 - uClear * overBoard(p));
        float s = uSize * mix(0.6, 1.5, aSeed.w) * uScale / depth;
        vAlpha *= clamp(s / 2.0, 0.0, 1.0);
        gl_PointSize = max(s, 2.0);
        vSpin = uTime * mix(-2.0, 2.0, aSeed.y) + aSeed.x * 6.28;
        vTilt = abs(sin(uTime * mix(1.0, 3.0, aSeed.z) + aSeed.w * 6.28));
        vWarm = step(0.88, aSeed.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      varying float vSpin;
      varying float vTilt;
      varying float vWarm;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float c = cos(vSpin);
        float s = sin(vSpin);
        q = mat2(c, -s, s, c) * q;
        q.y /= max(0.2, vTilt);
        // A faceted flake: a diamond, flattened as it turns edge on.
        if (abs(q.x) + abs(q.y) > 0.5) discard;
        vec3 col = mix(vec3(0.5, 0.47, 0.45), vec3(0.95, 0.42, 0.16), vWarm);
        col *= 0.55 + 0.45 * vTilt;
        gl_FragColor = vec4(col, vAlpha * uOpacity);
      }
    `,
  });
  return points(geometry, material);
}

/**
 * Smoke: banks drifting with the wind round `room` (min x, min z, size x, size z) and kept off the
 * board, and steam rising off the fire from `steam`; lit from below where `heat` (a texture over
 * `room`, 1 over the fire) says.
 */
export function smoke(shared: Shared, look: SmokeLook, room: THREE.Vector4, steam: readonly THREE.Vector3[], heat: THREE.Texture, random: () => number): THREE.Mesh {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('uv', quad.getAttribute('uv'));
  // Banks and steam in turn.
  const centre = new Float32Array(look.count * 4);
  let count = 0;
  for (let i = 0; i < look.count; i++) {
    const isSteam = i % 2 === 1 && steam.length > 0;
    const p = isSteam ? steam[Math.floor(i / 2) % steam.length]! : new THREE.Vector3(room.x + random() * room.z, 0, room.y + random() * room.w);
    p.toArray(centre, count * 4);
    centre[count * 4 + 3] = isSteam ? 1 : 0;
    count++;
  }
  geometry.setAttribute('aCentre', new THREE.InstancedBufferAttribute(centre, 4));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(count, random), 4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    ...blend,
    uniforms: { ...shared, uSize: { value: look.size }, uOpacity: { value: look.opacity / 100 }, uRoom: { value: room }, tHeat: { value: heat } },
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute vec4 aCentre;
      attribute vec4 aSeed;
      uniform float uSize;
      uniform vec4 uRoom;
      uniform sampler2D tHeat;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vHeat;
      varying float vSeed;
      void main() {
        vec3 c = aCentre.xyz;
        float size = uSize * mix(0.7, 1.4, aSeed.x);
        float a = 1.0;
        if (aCentre.w > 0.5) {
          // Steam off the fire: rises, grows, drifts with the wind and fades.
          float life = mix(7.0, 12.0, aSeed.y);
          float x = fract((uTime + aSeed.z * 50.0) / life);
          c += vec3(uWind.x, 0.0, uWind.y) * x * life * 0.7 + vec3(0.0, x * 5.5, 0.0);
          size *= mix(0.35, 1.2, x);
          a = smoothstep(0.0, 0.15, x) * (1.0 - smoothstep(0.45, 1.0, x)) * 0.8;
        } else {
          // A bank drifting with the wind, wrapped round the room, kept off the board.
          c.xz += uWind * uTime * mix(0.5, 1.0, aSeed.y);
          c.xz = uRoom.xy + mod(c.xz - uRoom.xy, uRoom.zw);
          vec2 h = (c.xz - uRoom.xy) / uRoom.zw;
          a = smoothstep(0.0, 0.1, h.x) * (1.0 - smoothstep(0.9, 1.0, h.x)) * smoothstep(0.0, 0.1, h.y) * (1.0 - smoothstep(0.9, 1.0, h.y));
          a *= 1.0 - onBoard(c.xz, size * 0.5 + 1.0);
          c.y += size * 0.28 + sin(uTime * 0.3 + aSeed.z * 9.0) * 0.3;
        }
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float turn = uTime * mix(-0.06, 0.06, aSeed.y) + aSeed.x * 6.28;
        vec2 corner = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xy;
        vec4 mv = viewMatrix * vec4(c + (right * corner.x + up * corner.y) * size, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        vAlpha = a * (1.0 - fogAt(depth)) * smoothstep(3.0, 8.0, depth) * (1.0 - overBoard(c));
        vHeat = texture2D(tHeat, (c.xz - uRoom.xy) / uRoom.zw).r;
        vUv = uv;
        vSeed = aSeed.z;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vHeat;
      varying float vSeed;
      float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float n = vnoise(vUv * 3.0 + vSeed * 17.0 + uTime * 0.05) * 0.6 + vnoise(vUv * 6.5 - vSeed * 11.0 - uTime * 0.08) * 0.4;
        float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.8) * vAlpha * uOpacity;
        if (a < 0.003) discard;
        vec3 col = mix(vec3(0.05, 0.028, 0.022), vec3(0.5, 0.13, 0.04), vHeat * (1.0 - vUv.y) * 0.9 + 0.08 * n);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function points(geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial): THREE.Points {
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return object;
}
