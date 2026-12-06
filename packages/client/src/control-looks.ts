// How the viewer draws control effects and the units abilities move (docs/viewer-spec.md section 5):
// part of EFFECTS in look.ts.

export const CONTROL_LOOKS = {
  /**
   * A Hobbit shrugging off a control effect (section 5, Shrugs): a brief gold flare, `size` across,
   * over `seconds`, with `count` motes thrown out: at its head, where a stun's stars or a silence's or
   * taunt's mark would have shown; or for a knockback or throw at its feet, `side` towards the unit
   * it came from, the motes thrown out along the ground on that side.
   */
  shrug: { colour: 0xffe08a, seconds: 0.3, size: 1.1, count: 6, speed: 2.4, side: 0.35 },
  /**
   * A knockback (section 5, Knockback): dust kicked up at the unit's feet as it sets off, `kick` puffs
   * `kickSize` across, and trailing behind it along its path, a puff every `every` seconds `size`
   * across, each fading over `seconds`; all of it gone `fade` seconds after it arrives.
   */
  knockback: { fade: 0.3, kick: 6, kickSize: 0.26, every: 0.05, size: 0.17, seconds: 0.3 },
  /** A swap's faint ribbon after each unit (section 5, Swap): `width` of a charge's, at `strength` of its brightness. */
  swap: { width: 0.45, strength: 0.45 },
  /**
   * A unit thrown in the lob's arc (section 5, Travel, Throw): it tumbles `tumble` whole turns over
   * its flight, about its chest, with the lob's trail of glows behind it. The thrower's own boulder
   * (Treebeard's `boulder` bone) is hidden for `hideBoulder` seconds from the release, as his cast
   * clip shows it leaving his hand, until he tears up another.
   */
  throw: { tumble: 1, trail: 12, hideBoulder: 0.3 },
  /**
   * An execute (section 5, Execute): a slash `length` long and `width` wide across the unit, cutting
   * across in its first `cut` of `seconds` and fading over the rest; and `count` dark-red sparks
   * (`sparks`), flying out at up to `speed`, over `sparkSeconds`.
   */
  execute: { seconds: 0.4, cut: 0.25, length: 1.8, width: 0.1, tilt: 0.6, sparks: 0x9a1410, count: 18, speed: 5, sparkSeconds: 0.45 },
  /**
   * A silenced unit's seal over its head (section 5, Statuses, Silence): an eight-sided ring of cold
   * grey `size` across, `above` its head, painted at `opacity`, turning `turnsPerSecond`, with `motes`
   * puffs of dark mist circling it; it grows in and out over `grow` seconds.
   */
  silence: { colour: 0x6f7a86, mist: 0x2a3038, size: 0.42, above: 0.38, opacity: 0.85, turnsPerSecond: 0.2, motes: 5, moteSize: 0.075, grow: 0.15 },
  /**
   * A taunt's line from the taunted unit's chest to its taunter's (section 5, Statuses, Taunt), in
   * the taunter's side's colour, `width` thick at `strength`, pulsing down by `pulse` `rate` times a second.
   */
  taunt: { width: 0.03, strength: 0.8, pulse: 0.45, rate: 1.2 },
} as const;
