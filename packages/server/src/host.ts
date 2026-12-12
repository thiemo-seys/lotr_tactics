// Time and randomness for the browser-safe server code (docs/server-spec.md section 4).

export interface Host {
  now(): number;
  random(): number;
  token(): string;
}
