import { createHash, timingSafeEqual } from 'node:crypto';

export const MIN_PASSWORD_LENGTH = 12;

export function parseStatsPassword(value: string | undefined): string | null {
  if (value === undefined || value === '') return null;
  if (value.length < MIN_PASSWORD_LENGTH) throw new Error(`STATS_PASSWORD needs at least ${MIN_PASSWORD_LENGTH} characters.`);
  return value;
}

export function passwordGiven(authorization: string | undefined, password: string): boolean {
  const encoded = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(authorization ?? '')?.[1];
  if (encoded === undefined) return false;
  const text = Buffer.from(encoded, 'base64').toString('utf8');
  const colon = text.indexOf(':');
  return colon >= 0 && timingSafeEqual(sha256(text.slice(colon + 1)), sha256(password));
}

function sha256(text: string): Buffer {
  return createHash('sha256').update(text, 'utf8').digest();
}
