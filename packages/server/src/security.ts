const HOST = /^(?:[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.?|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;

export function parseAllowedOrigins(value: string | undefined): string[] {
  const origins: string[] = [];
  for (const entry of (value ?? '').split(',')) {
    const text = entry.trim();
    if (text === '') continue;
    const url = parseUrl(text);
    if (url === null || !isHttp(url) || url.username !== '' || url.password !== '' || url.pathname !== '/' || url.search !== '' || url.hash !== '') {
      throw new Error(`ALLOWED_ORIGINS: "${text}" is not an origin such as https://tactics.example.com`);
    }
    origins.push(url.origin);
  }
  return origins;
}

/**
 * Whether a WebSocket upgrade may go ahead, against cross-site WebSocket hijacking: a page on another
 * site opening a socket to the game server from a player's browser.
 *
 * - Without an `Origin` header, it may. Browsers always send one on a WebSocket upgrade, so the request
 *   comes from a program, such as the server's tests, which could send any `Origin` it liked; refusing
 *   it would protect nothing.
 * - An origin whose host and port match the request's `Host` header is the page's own, which holds
 *   behind a proxy that keeps `Host`, such as Caddy and the Vite dev server.
 * - So is any origin in the allowed list (`parseAllowedOrigins`).
 * - Anything else is refused, `null` (a sandboxed frame or a file) included.
 */
export function originAllowed(origin: string | undefined, host: string | undefined, allowed: readonly string[]): boolean {
  if (origin === undefined) return true;
  const url = parseUrl(origin);
  if (url === null || !isHttp(url)) return false;
  if (allowed.includes(url.origin)) return true;
  if (host === undefined || !HOST.test(host)) return false;
  // Read the Host with the origin's scheme, so a default port written out (`example.com:443`) or left
  const page = parseUrl(`${url.protocol}//${host}`);
  return page !== null && page.host === url.host;
}

function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

function isHttp(url: URL): boolean {
  return url.protocol === 'http:' || url.protocol === 'https:';
}

export function securityHeaders(host?: string, inlineStyles = false): Record<string, string> {
  const sockets = host !== undefined && HOST.test(host) ? ` ws://${host} wss://${host}` : '';
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    `style-src 'self'${inlineStyles ? " 'unsafe-inline'" : ''}`,
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    `connect-src 'self'${sockets}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    'Content-Security-Policy': policy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=(), display-capture=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}
