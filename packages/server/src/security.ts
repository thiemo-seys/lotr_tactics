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

export function originAllowed(origin: string | undefined, host: string | undefined, allowed: readonly string[]): boolean {
  if (origin === undefined) return true;
  const url = parseUrl(origin);
  if (url === null || !isHttp(url)) return false;
  if (allowed.includes(url.origin)) return true;
  if (host === undefined || !HOST.test(host)) return false;
  const page = parseUrl(`${url.protocol}//${host}`);
  return page !== null && page.host === url.host;
}

export function pageOrigin(headers: { readonly host?: string; readonly 'x-forwarded-proto'?: string | string[] }): string | null {
  const { host } = headers;
  if (host === undefined || !HOST.test(host)) return null;
  const [scheme] = String(headers['x-forwarded-proto'] ?? 'http').split(',');
  return `${scheme!.trim() === 'https' ? 'https' : 'http'}://${host}`;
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
