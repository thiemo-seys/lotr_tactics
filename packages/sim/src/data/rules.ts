export const TICKS_PER_SECOND = 30;

export const TIMING = {
  fightSeconds: 30,
  overtimeSeconds: 15,
} as const;

export const OVERTIME = {
  damagePctPerSecond: 10,
  attackSpeedPctPerSecond: 10,
  healShieldCutPctPerSecond: 10,
  maxHealShieldCutPct: 70,
  crowdControlCutPctPerSecond: 10,
  maxCrowdControlCutPct: 70,
} as const;

export const MOVEMENT = {
  secondsPerHex: 0.5,
  dashHexesPerSecond: 6,
  dashRecoverySeconds: 0.1,
} as const;

export const ATTACKS = {
  projectileHexesPerSecond: 12,
  meleeHitSeconds: 0.22,
} as const;

export const MANA = {
  perAttack: 10,
  fromDamagePct: 6,
  fromDamageMaxPerHit: 15,
} as const;

export const ABILITIES = {
  recoverySeconds: 0.1,
  lobSeconds: 0.75,
  multiHitSeconds: 0.1,
  poisonTickSeconds: 1,
  shieldSeconds: 4,
  base: { D: 200, S: 250, H: 200 },
  costPctPerCost: 25,
  starPct: [100, 150, 225],
} as const;

export const STAT_LIMITS = {
  minAttackSpeed: 0.2,
  maxAttackSpeed: 5,
  maxCritChancePct: 100,
  maxDodgePct: 60,
} as const;
