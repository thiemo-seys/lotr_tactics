// The curves effects ease along (docs/viewer-spec.md section 5, Effects), and a hash to scatter
// sparks and shards the same way every time. No Three.js and no DOM.

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function easeOut(x: number): number {
  return 1 - (1 - clamp01(x)) ** 3;
}

export function easeIn(x: number): number {
  return clamp01(x) ** 2;
}

export function smooth(x: number): number {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

/** Up fast, then back down, over `span`: a hit's push. Rises over the first `rise` of it, then falls; 0 outside it. */
export function kick(age: number, span: number, rise = 0.18): number {
  const x = age / span;
  if (x < 0 || x >= 1) return 0;
  return x < rise ? easeOut(x / rise) : 1 - smooth((x - rise) / (1 - rise));
}

/** A hash of two numbers to [0, 1), for scattering sparks and shards the same way every time. */
export function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
