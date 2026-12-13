import type { CouncilState } from '@lotr-tactics/sim';

export interface OrderSeat {
  readonly seat: number;
  readonly name: string;
  readonly initials: string;
  readonly you: boolean;
  readonly option: number | null;
}

export interface OrderGroup {
  readonly seats: readonly OrderSeat[];
  readonly state: 'done' | 'now' | 'next';
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w !== '');
  if (words.length === 0) return '·';
  const letters = words.length === 1 ? [...words[0]!].slice(0, 2) : [[...words[0]!][0]!, [...words.at(-1)!][0]!];
  return letters.join('').toUpperCase();
}

export function councilKey(stage: number, round: number, yourTurn: boolean): string {
  return `${stage}-${round}${yourTurn ? ' your turn' : ''}`;
}

export function councilOrder(council: CouncilState, you: number, name: (seat: number) => string): OrderGroup[] {
  return council.groups.map((group, i) => ({
    state: i < council.group ? 'done' : i === council.group ? 'now' : 'next',
    seats: group.map((seat) => {
      const option = council.options.findIndex((o) => o.pickedBy === seat);
      const shown = name(seat);
      return { seat, name: shown, initials: initials(shown), you: seat === you, option: option < 0 ? null : option };
    }),
  }));
}

export function councilStatus(council: CouncilState, you: number, yourTurn: boolean, name: (seat: number) => string): string {
  if (yourTurn) return 'Your turn';
  const group = council.groups[council.group] ?? [];
  const waiting = group.filter((seat) => seat !== you && !council.options.some((o) => o.pickedBy === seat)).map(name);
  if (waiting.length === 0) return 'Waiting for the others';
  return group.includes(you) ? `Waiting for ${waiting.join(' and ')}` : `Pair ${council.group + 1} is choosing: ${waiting.join(' and ')}`;
}

export class FreshPicks {
  private council = '';
  private seen = new Set<number>();

  update(key: string, council: CouncilState): Set<number> {
    const taken = council.options.flatMap((o, i) => (o.pickedBy === null ? [] : [i]));
    const first = key !== this.council;
    const fresh = new Set(first ? [] : taken.filter((i) => !this.seen.has(i)));
    this.council = key;
    this.seen = new Set(taken);
    return fresh;
  }
}
