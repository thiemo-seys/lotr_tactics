import type { Actor, ActorSpec, Ctx, View } from './stage.js';

export type Cast<K extends string = string> = Readonly<Record<K, Actor>>;

export interface Option<B = unknown, K extends string = string> {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly aaa?: boolean;
  build(ctx: Ctx, cast: Cast<K>, beats: B): void;
}

export interface Decision<B = unknown, K extends string = string> {
  readonly id: string;
  readonly title: string;
  readonly today: string;
  readonly scene: string;
  readonly units: Readonly<Record<K, ActorSpec>>;
  readonly view?: View;
  readonly duration: number;
  base(ctx: Ctx, cast: Cast<K>): B;
  readonly current: Option<B, K>;
  readonly options: readonly Option<B, K>[];
}

export function decision<B, K extends string>(d: Decision<B, K>): Decision<unknown, string> {
  return d as unknown as Decision<unknown, string>;
}
