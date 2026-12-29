import { touchDevice } from './device.js';

const thisVisit = () => sessionStorage;
const everyVisit = () => localStorage;
const storages = touchDevice ? [thisVisit, everyVisit] : [thisVisit];

export function keptThisVisit(key: string): string | null {
  return read(thisVisit, key);
}

export function keptWithSeat(key: string): string[] {
  return storages.map((storage) => read(storage, key)).filter((text) => text !== null);
}

export function keepWithSeat(key: string, text: string | null): void {
  for (const storage of storages) {
    try {
      if (text === null) storage().removeItem(key);
      else storage().setItem(key, text);
    } catch {}
  }
}

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}
