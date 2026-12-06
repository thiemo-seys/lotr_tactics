import { describe, expect, it } from 'vitest';
import { originAllowed, parseAllowedOrigins, securityHeaders } from '../src/security.js';

describe('originAllowed', () => {
  it('lets a page open a WebSocket on its own origin', () => {
    expect(originAllowed('http://localhost:8080', 'localhost:8080', [])).toBe(true);
    expect(originAllowed('https://tactics.example.com', 'tactics.example.com', [])).toBe(true);
    // The Vite dev server's page, through its proxy, which keeps the Host.
    expect(originAllowed('http://localhost:5173', 'localhost:5173', [])).toBe(true);
    expect(originAllowed('http://192.168.1.20:5173', '192.168.1.20:5173', [])).toBe(true);
    expect(originAllowed('http://[::1]:8080', '[::1]:8080', [])).toBe(true);
    // Docker's and some LAN names have underscores.
    expect(originAllowed('http://lotr_box:8080', 'lotr_box:8080', [])).toBe(true);
  });

  it('ignores case and a default port written out or left out', () => {
    expect(originAllowed('https://Tactics.Example.com', 'tactics.example.COM', [])).toBe(true);
    expect(originAllowed('https://tactics.example.com', 'tactics.example.com:443', [])).toBe(true);
    expect(originAllowed('https://tactics.example.com:443', 'tactics.example.com', [])).toBe(true);
    expect(originAllowed('http://localhost', 'localhost:80', [])).toBe(true);
  });

  it('refuses a page on another site, port or host', () => {
    expect(originAllowed('https://evil.example', 'tactics.example.com', [])).toBe(false);
    expect(originAllowed('http://localhost:5173', 'localhost:8080', [])).toBe(false);
    expect(originAllowed('https://tactics.example.com.evil.example', 'tactics.example.com', [])).toBe(false);
    expect(originAllowed('https://evil.example', undefined, [])).toBe(false);
    // http and https on the same host differ only in their default ports.
    expect(originAllowed('http://tactics.example.com', 'tactics.example.com:443', [])).toBe(false);
  });

  it('refuses the null origin, other schemes and nonsense', () => {
    expect(originAllowed('null', 'localhost:8080', [])).toBe(false);
    expect(originAllowed('file://', 'localhost:8080', [])).toBe(false);
    expect(originAllowed('chrome-extension://abc', 'abc', [])).toBe(false);
    expect(originAllowed('', 'localhost:8080', [])).toBe(false);
    expect(originAllowed('not a url', 'localhost:8080', [])).toBe(false);
  });

  it('refuses a Host that is not a host and port', () => {
    expect(originAllowed('http://localhost:8080', 'localhost:8080/ws', [])).toBe(false);
    expect(originAllowed('http://localhost:8080', 'evil@localhost:8080', [])).toBe(false);
    expect(originAllowed('http://localhost:8080', '', [])).toBe(false);
  });

  it('lets in the allowed origins, whatever the Host', () => {
    const allowed = parseAllowedOrigins('https://tactics.example.com, http://localhost:5173');
    expect(originAllowed('https://tactics.example.com', 'game:8080', allowed)).toBe(true);
    expect(originAllowed('https://TACTICS.example.com:443', 'game:8080', allowed)).toBe(true);
    expect(originAllowed('http://localhost:5173', 'localhost:8080', allowed)).toBe(true);
    expect(originAllowed('http://tactics.example.com', 'game:8080', allowed)).toBe(false);
    expect(originAllowed('https://evil.example', 'game:8080', allowed)).toBe(false);
  });

  it('lets in a request without an Origin, which no browser sends', () => {
    expect(originAllowed(undefined, 'localhost:8080', [])).toBe(true);
    expect(originAllowed(undefined, undefined, [])).toBe(true);
  });
});

describe('parseAllowedOrigins', () => {
  it('reads a comma-separated list into origins as browsers send them', () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins('')).toEqual([]);
    expect(parseAllowedOrigins(' https://Tactics.Example.com/ , http://localhost:5173,,https://a.example:443')).toEqual([
      'https://tactics.example.com',
      'http://localhost:5173',
      'https://a.example',
    ]);
  });

  it('throws on an entry that is not an http or https origin', () => {
    for (const value of ['tactics.example.com', 'https://a.example/play.html', 'ftp://a.example', '*', 'https://a.example?x', 'https://user@a.example']) {
      expect(() => parseAllowedOrigins(value)).toThrow(/ALLOWED_ORIGINS/);
    }
  });
});

describe('securityHeaders', () => {
  /** The Content-Security-Policy's directives, by name. */
  const policy = (host?: string, inline = false) => {
    const csp = securityHeaders(host, inline)['Content-Security-Policy']!;
    return new Map(csp.split('; ').map((directive) => [directive.split(' ')[0]!, directive.split(' ').slice(1)] as const));
  };

  it('allow scripts and styles from the page itself only, and no framing', () => {
    const csp = policy('localhost:8080');
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('script-src')).toEqual(["'self'"]);
    expect(csp.get('style-src')).toEqual(["'self'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    expect(csp.get('base-uri')).toEqual(["'self'"]);
    expect(csp.get('form-action')).toEqual(["'self'"]);
  });

  it('allow images from data: URLs too, for the select chevron, and fonts and media from the page itself only', () => {
    const csp = policy('localhost:8080');
    expect(csp.get('img-src')).toEqual(["'self'", 'data:']);
    expect(csp.get('font-src')).toEqual(["'self'"]);
    expect(csp.get('media-src')).toEqual(["'self'"]);
  });

  it("name the page's own WebSocket for browsers whose 'self' leaves it out", () => {
    expect(policy('tactics.example.com').get('connect-src')).toEqual(["'self'", 'ws://tactics.example.com', 'wss://tactics.example.com']);
    expect(policy('[::1]:8080').get('connect-src')).toEqual(["'self'", 'ws://[::1]:8080', 'wss://[::1]:8080']);
    expect(policy('lotr_box:8080').get('connect-src')).toEqual(["'self'", 'ws://lotr_box:8080', 'wss://lotr_box:8080']);
    // A Host that could carry another directive is left out.
    expect(policy("a.example; script-src 'unsafe-inline'").get('connect-src')).toEqual(["'self'"]);
    expect(policy("a.example; script-src 'unsafe-inline'").get('script-src')).toEqual(["'self'"]);
    expect(policy(undefined).get('connect-src')).toEqual(["'self'"]);
  });

  it('allow inline styles only when asked, for the dev server', () => {
    expect(policy(undefined, true).get('style-src')).toEqual(["'self'", "'unsafe-inline'"]);
    expect(policy(undefined, true).get('script-src')).toEqual(["'self'"]);
  });

  it('turn off sniffing, the referrer, unused features and shared windows', () => {
    const headers = securityHeaders('localhost:8080');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    for (const feature of ['camera', 'microphone', 'geolocation']) expect(headers['Permissions-Policy']).toContain(`${feature}=()`);
    expect(headers['Permissions-Policy']).not.toContain('fullscreen');
  });
});
