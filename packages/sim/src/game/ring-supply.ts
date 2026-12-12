import { RING_OF_POWER_IDS, isBoundToTheOne } from '../combat/items.js';
import { ITEMS, type RingOfPowerId } from '../data/items.js';
import { randomInt, type Rng } from '../rng.js';

export interface RingSupplyView {
  count(id: RingOfPowerId): number;
}

export class RingSupply implements RingSupplyView {
  private readonly copies = new Map<RingOfPowerId, number>(RING_OF_POWER_IDS.map((id) => [id, ITEMS[id].ringOfPower!.copies]));

  count(id: RingOfPowerId): number {
    return this.copies.get(id)!;
  }

  take(id: RingOfPowerId): void {
    if (this.count(id) === 0) throw new Error(`The supply has no ${id} left.`);
    this.copies.set(id, this.count(id) - 1);
  }

  draw(rng: Rng): RingOfPowerId | null {
    const total = RING_OF_POWER_IDS.reduce((sum, id) => sum + this.count(id), 0);
    if (total === 0) return null;
    let roll = randomInt(rng, total);
    const drawn = RING_OF_POWER_IDS.find((id) => (roll -= this.count(id)) < 0)!;
    this.take(drawn);
    return drawn;
  }

  putBack(id: RingOfPowerId): void {
    this.copies.set(id, this.count(id) + 1);
  }

  retireBound(): void {
    for (const id of RING_OF_POWER_IDS) if (isBoundToTheOne(id)) this.copies.set(id, 0);
  }
}
