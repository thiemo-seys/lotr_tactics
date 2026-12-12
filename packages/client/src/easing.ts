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

export function kick(age: number, span: number, rise = 0.18): number {
  const x = age / span;
  if (x < 0 || x >= 1) return 0;
  return x < rise ? easeOut(x / rise) : 1 - smooth((x - rise) / (1 - rise));
}

export function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
