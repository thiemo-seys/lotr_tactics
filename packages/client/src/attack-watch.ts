import { TICKS_PER_SECOND, type CombatEvent, type Team, type UnitState } from '@lotr-tactics/sim';
import { isLarge } from './ability-looks.js';
import { attackFamily, type AttackFamily } from './attack-families.js';
import { BOARD_EXTENT, hexToWorld } from './layout.js';
import { SHOT_DELAY_TICKS } from './playback.js';
import { cueLength, type Tone } from './sound.js';

export type AttackCue = 'crit' | 'block' | 'dodge';

export type AttackKind = AttackCue | 'impact' | 'release';

export const ATTACK_KINDS: readonly AttackKind[] = ['crit', 'block', 'dodge', 'impact', 'release'];

export interface AttackTake {
  readonly release?: (k: number) => readonly Tone[];
  readonly impact: (k: number) => readonly Tone[];
}

export interface AttackSounds {
  readonly families: Readonly<Record<AttackFamily, AttackTake>>;
  readonly crit: (k: number, impact: readonly Tone[]) => readonly Tone[];
  readonly block: (k: number, impact: readonly Tone[]) => readonly Tone[];
  readonly dodge: (k: number) => readonly Tone[];
}

export interface AttackRules {
  readonly voices: number;
  readonly enemyPct: number;
  readonly largePitchPct: number;
  readonly panPct: number;
  readonly mergeStepPct: number;
  readonly mergeMaxPct: number;
}

export const ATTACK_RULES: AttackRules = {
  voices: 4,
  enemyPct: 60,
  largePitchPct: 82,
  panPct: 60,
  mergeStepPct: 20,
  mergeMaxPct: 160,
};

export interface AttackPart {
  readonly kind: AttackKind;
  readonly family: AttackFamily;
  readonly tones: readonly Tone[];
  readonly gain: number;
  readonly pitch: number;
  readonly pan: number;
  readonly delay: number;
}

type Seen = Pick<UnitState, 'unitId' | 'team' | 'hex'>;

export interface AttackFight {
  readonly combat: { readonly state: { readonly units: readonly Seen[] } };
  readonly time: number;
  readonly speed: number;
}

interface Heard {
  readonly kind: AttackKind;
  readonly tick: number;
  readonly source: Seen;
  readonly at: Seen;
  count: number;
}

const NOTHING: readonly AttackPart[] = [];

export class AttackWatch {
  private fight: AttackFight | null = null;
  private busy: number[] = [];
  private readonly turns = new Map<string, number>();

  constructor(
    public sounds: AttackSounds,
    public rules: AttackRules = ATTACK_RULES,
  ) {}

  hear(fight: AttackFight | null, events: readonly CombatEvent[], side: Team): readonly AttackPart[] {
    if (fight !== this.fight) {
      this.fight = fight;
      this.busy = [];
      this.turns.clear();
    }
    if (fight === null) return NOTHING;
    const heard = this.gather(fight, events, side);
    if (heard.length === 0) return NOTHING;
    this.busy = this.busy.filter((end) => end > fight.time);
    const parts: AttackPart[] = [];
    for (const h of heard) {
      if (this.busy.length >= this.rules.voices) break;
      const part = this.part(fight, h, side);
      parts.push(part);
      this.busy.push(Math.max(h.tick, fight.time) + cueLength({ tones: part.tones }) * TICKS_PER_SECOND * fight.speed);
    }
    return parts;
  }

  get sounding(): number {
    return this.busy.length;
  }

  private gather(fight: AttackFight, events: readonly CombatEvent[], side: Team): Heard[] {
    const units = fight.combat.state.units;
    const merged = new Map<string, Heard>();
    const add = (kind: AttackKind, tick: number, source: number, at: number) => {
      const s = units[source];
      const a = units[at];
      if (s === undefined || a === undefined) return;
      if (s.team !== side && this.rules.enemyPct <= 0) return;
      if (kind === 'release' && this.sounds.families[attackFamily(s.unitId)].release === undefined) return;
      const key = `${tick}|${kind}|${attackFamily(s.unitId)}|${s.team}|${isLarge(s.unitId)}`;
      const old = merged.get(key);
      if (old === undefined) merged.set(key, { kind, tick, source: s, at: a, count: 1 });
      else old.count++;
    };
    for (const e of events) {
      if (e.type === 'attack' && e.ranged) add('release', Math.min(e.tick + SHOT_DELAY_TICKS, e.hitTick - 1), e.unit, e.unit);
      else if (e.type === 'dodge') add('dodge', e.tick, e.source, e.unit);
      else if (e.type === 'damage' && e.kind === 'attack' && !e.poison) add(e.absorbed > 0 && e.absorbed >= e.amount ? 'block' : e.crit ? 'crit' : 'impact', e.tick, e.source, e.target);
    }
    const rank = (h: Heard) => ATTACK_KINDS.indexOf(h.kind) * 2 + (h.source.team === side ? 0 : 1);
    return [...merged.values()].sort((a, b) => rank(a) - rank(b) || a.tick - b.tick);
  }

  private part(fight: AttackFight, h: Heard, side: Team): AttackPart {
    const family = attackFamily(h.source.unitId);
    const take = this.sounds.families[family];
    const k = this.turn(h.kind === 'impact' || h.kind === 'release' ? family : `${h.kind}|${family}`);
    const tones =
      h.kind === 'release'
        ? (take.release?.(k) ?? [])
        : h.kind === 'dodge'
          ? this.sounds.dodge(k)
          : h.kind === 'crit'
            ? this.sounds.crit(k, take.impact(k))
            : h.kind === 'block'
              ? this.sounds.block(k, take.impact(k))
              : take.impact(k);
    const { enemyPct, mergeStepPct, mergeMaxPct, largePitchPct, panPct } = this.rules;
    const level = h.source.team === side ? 100 : enemyPct;
    const x = hexToWorld(h.at.hex).x / BOARD_EXTENT.x;
    return {
      kind: h.kind,
      family,
      tones,
      gain: Math.round((level * Math.min(mergeMaxPct, 100 + mergeStepPct * (h.count - 1))) / 100),
      pitch: isLarge(h.source.unitId) ? largePitchPct : 100,
      pan: Math.round(Math.max(-1, Math.min(1, side === 'B' ? -x : x)) * panPct),
      delay: Math.max(0, h.tick - fight.time) / TICKS_PER_SECOND / fight.speed,
    };
  }

  private turn(key: string): number {
    const k = this.turns.get(key) ?? 0;
    this.turns.set(key, k + 1);
    return k;
  }
}
