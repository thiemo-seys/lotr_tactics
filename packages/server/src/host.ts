export interface Host {
  now(): number;
  random(): number;
  token(): string;
}
