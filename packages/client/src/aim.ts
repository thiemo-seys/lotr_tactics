export const AIM_YAWS: Readonly<Record<string, number>> = {
  faramir: 52,
  'faramir-2': 52,
  'faramir-3': 52,
  'goblin-archer': 55,
  gorbag: 60,
  'gorbag-2': 60,
  'gorbag-3': 60,
  haldir: 50,
  'haldir-2': 50,
  'haldir-3': 50,
  legolas: 50,
  'legolas-2': 50,
  'legolas-3': 50,
  lurtz: 66,
  'lurtz-2': 66,
  'lurtz-3': 66,
  ugluk: 60,
  'ugluk-2': 60,
  'ugluk-3': 60,
};

export function aimOf(name: string): number {
  return ((AIM_YAWS[name] ?? 0) * Math.PI) / 180;
}
