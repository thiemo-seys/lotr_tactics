const CATCH_UP_SECONDS = 0.5;

export function fightSeconds(last: number, now: number, roundAt: number): number {
  return Math.max(0, now - Math.max(last, roundAt)) / 1000;
}

export function catchingUp(seconds: number): boolean {
  return seconds > CATCH_UP_SECONDS;
}
