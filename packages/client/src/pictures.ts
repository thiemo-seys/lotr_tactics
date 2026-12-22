import { UNITS } from '@lotr-tactics/sim';
import { PICTURES, type Picture } from '@lotr-tactics/server';
import { portraitUrl } from './portraits.js';

interface Head {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

const head = (x: number, y: number, size: number): Head => ({ x, y, size });

export const HEADS: Readonly<Record<Picture, Head>> = {
  frodo: head(53, 32, 50),
  sam: head(50, 30, 50),
  merry: head(50, 31, 50),
  pippin: head(53, 31, 50),
  bilbo: head(50, 32, 48),
  gandalf: head(50, 30, 56),
  aragorn: head(50, 30, 46),
  legolas: head(57, 28, 42),
  gimli: head(52, 41, 50),
  boromir: head(51, 31, 46),
  eowyn: head(50, 31, 48),
  arwen: head(52, 28, 44),
  galadriel: head(52, 29, 42),
  elrond: head(52, 31, 40),
  faramir: head(60, 23, 44),
  theoden: head(53, 34, 42),
  eomer: head(53, 36, 46),
  treebeard: head(48, 29, 54),
  gollum: head(60, 26, 52),
  saruman: head(52, 42, 40),
  sauron: head(53, 35, 42),
  'witch-king': head(57, 30, 50),
  ringwraith: head(55, 29, 50),
  gothmog: head(52, 33, 44),
};

export interface PictureArt {
  readonly url: string;
  readonly size: string;
  readonly position: string;
}

const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;
const along = (centre: number, size: number) => Math.min(1, Math.max(0, (centre - size / 2) / (100 - size)));

export function isPicture(id: string | null): id is Picture {
  return PICTURES.some((picture) => picture === id);
}

export function pictureArt(id: string | null): PictureArt | null {
  if (!isPicture(id)) return null;
  const url = portraitUrl(id);
  const { x, y, size } = HEADS[id];
  return url === null ? null : { url, size: percent(100 / size), position: `${percent(along(x, size))} ${percent(along(y, size))}` };
}

export function pictureName(id: Picture): string {
  return UNITS[id].name;
}
