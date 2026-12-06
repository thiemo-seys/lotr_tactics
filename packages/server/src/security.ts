// Who may open a WebSocket, and the security headers on everything the Node server serves
// (docs/server-spec.md section 9). Pure, so it can be tested without a server; server.ts uses it,
// and the client's vite.config.ts mirrors the headers in the dev server.

/**
 * A `Host` header: a name or address, in brackets for IPv6, and an optional port. Names may hold
 * underscores, as Docker's and some LAN names do and browsers' `Origin` keeps; nothing that could end a
 * directive, such as `;`, a space or a line break, gets through.
 */
const HOST = /^(?:[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.?|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;

/**
 * The origins in `ALLOWED_ORIGINS`, a comma-separated list such as
 * `https://tactics.example.com,http://192.168.1.20:5173`, in the form a browser sends them.
 * Throws on an entry that isn't an http or https origin, so a typo stops the server at the start
 * rather than refusing players later.
 */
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
  // out (`example.com`) compares the same.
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

/**
 * The security headers on every response from the Node server, which `pnpm start`, the Docker image
 * and Caddy in front of it all serve. Strict-Transport-Security is Caddy's (`Caddyfile`), since only
 * Caddy serves HTTPS.
 *
 * `host` is the request's `Host` header. With a well-formed one, `connect-src` names the WebSocket's
 * own `ws:` and `wss:` URLs too, for older Safari, whose `'self'` doesn't cover WebSockets.
 * `inlineStyles` allows `<style>` elements and style attributes, for the Vite dev server only, which
 * puts each CSS file in a `<style>` element.
 */
export function securityHeaders(host?: string, inlineStyles = false): Record<string, string> {
  const sockets = host !== undefined && HOST.test(host) ? ` ws://${host} wss://${host}` : '';
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    `style-src 'self'${inlineStyles ? " 'unsafe-inline'" : ''}`,
    // A data: URL for the select's chevron in style.css. The models hold no images; a model with one
    // would need blob: here and in connect-src, since three.js loads them from blob URLs.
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
    // Features the game never uses. Fullscreen and the clipboard, which it does, keep their defaults.
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=(), display-capture=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}
