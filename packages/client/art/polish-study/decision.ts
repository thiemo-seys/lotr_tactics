// What a decision of the polish study is: one effect the game draws as a placeholder, a short
// scripted scene that shows it, and five options for how it could look, one or more in a AAA style.
// Each decision lives in its own file under decisions/, and decisions/index.ts lists them.

import type { Actor, ActorSpec, Ctx, View } from './stage.js';

/** The actors of a scene, by the names its decision gives them. */
export type Cast<K extends string = string> = Readonly<Record<K, Actor>>;

export interface Option<B = unknown, K extends string = string> {
  /** Short and stable, for the saved picks: `facets`, `hex-ward`. */
  readonly id: string;
  readonly name: string;
  /** One or two sentences: what it looks like and why it might be the one. */
  readonly blurb: string;
  /** Drawn in a AAA style: layered shaders, light, particles, as a big-budget game would. */
  readonly aaa?: boolean;
  /** Adds its effects to the scene the decision's `base` set up. */
  build(ctx: Ctx, cast: Cast<K>, beats: B): void;
}

export interface Decision<B = unknown, K extends string = string> {
  /** Short and stable, for the page's hash and the saved picks: `shield`. */
  readonly id: string;
  /** What it is, in a word or two: "Shields". */
  readonly title: string;
  /** What the game draws today, and why it reads as a placeholder. */
  readonly today: string;
  /** Who does what in the scene. */
  readonly scene: string;
  readonly units: Readonly<Record<K, ActorSpec>>;
  /** The close-up camera, if the one framed round the units doesn't suit; the page can also show the game's own camera. */
  readonly view?: View;
  /** How long the scene runs before it loops, in seconds. */
  readonly duration: number;
  /** The scene everything shares: clips, moves, hits, the health bars and numbers. Returns its timing. */
  base(ctx: Ctx, cast: Cast<K>): B;
  /** The look the game has today, for comparison; not one of the options. */
  readonly current: Option<B, K>;
  /** The five options. */
  readonly options: readonly Option<B, K>[];
}

/** Lets a decision file keep its own types and still be listed with the others. */
export function decision<B, K extends string>(d: Decision<B, K>): Decision<unknown, string> {
  return d as unknown as Decision<unknown, string>;
}
