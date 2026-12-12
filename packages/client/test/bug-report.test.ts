import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import BRAND from '../src/brand.json';
import { BUG_TEMPLATE, BUG_TITLE_LENGTH, BUG_URL_LIMIT, TOO_LONG, bugReportUrl, errorTitle, type BugField } from '../src/bug-report.js';

const SOURCE = 'https://github.com/owner/game';
const BASE = { version: '0.2.0', protocol: 3, browser: 'Mozilla/5.0 Firefox/150.0' };
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const fields = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe('bug reports (game-spec.md section 12, Bug reports)', () => {
  it("open the repository's issue form with the version, the protocol and the browser filled in", () => {
    const url = bugReportUrl(SOURCE, BASE);
    expect(url.startsWith(`${SOURCE}/issues/new?`)).toBe(true);
    expect(fields(url)).toEqual({ template: BUG_TEMPLATE, version: 'v0.2.0 · protocol 3', browser: BASE.browser });
  });

  it('fill in the fight link, the error report and a title on one line', () => {
    const report = JSON.stringify({ error: { name: 'TypeError', message: 'x is undefined' } });
    const url = bugReportUrl(SOURCE, { ...BASE, title: 'TypeError:\n  x is undefined', fight: 'https://game.example/index.html#fight=abc&v=0.2.0', report });
    expect(fields(url)).toMatchObject({ title: 'TypeError: x is undefined', fight: 'https://game.example/index.html#fight=abc&v=0.2.0', report });
  });

  it('cut a long title short', () => {
    const title = fields(bugReportUrl(SOURCE, { ...BASE, title: 'a'.repeat(BUG_TITLE_LENGTH * 2) })).title!;
    expect(title).toBe(`${'a'.repeat(BUG_TITLE_LENGTH - 1)}…`);
  });

  it('name an error by its name and message', () => {
    expect(errorTitle({ name: 'RangeError', message: 'bad hex' })).toBe('RangeError: bad hex');
  });

  it('ask for the error report to be pasted when the link would be too long, then the fight link', () => {
    const fight = `https://game.example/index.html#fight=${'f'.repeat(BUG_URL_LIMIT / 2)}`;
    const report = 'r'.repeat(BUG_URL_LIMIT / 2);
    const both = bugReportUrl(SOURCE, { ...BASE, fight, report });
    expect(both.length).toBeLessThanOrEqual(BUG_URL_LIMIT);
    expect(fields(both)).toMatchObject({ fight, report: TOO_LONG.report });

    const huge = 'f'.repeat(BUG_URL_LIMIT);
    const neither = bugReportUrl(SOURCE, { ...BASE, fight: huge, report });
    expect(fields(neither)).toMatchObject({ fight: TOO_LONG.fight, report: TOO_LONG.report });
  });

  it("fill in only fields the issue form has, and the form is the repository's", () => {
    const form = read('../../../.github/ISSUE_TEMPLATE/bug_report.yml');
    const ids = [...form.matchAll(/^\s+id: ([\w-]+)$/gm)].map((match) => match[1]);
    const filled: readonly BugField[] = ['version', 'browser', 'fight', 'report'];
    for (const field of filled) expect(ids).toContain(field);
    expect(form).toMatch(/^labels: \[bug\]$/m);
    expect(BRAND.source).toMatch(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/);
  });

  it('are linked from both pages', () => {
    for (const page of ['../index.html', '../play.html']) expect(read(page), page).toContain(`href="%GAME_SOURCE%/issues/new?template=${BUG_TEMPLATE}"`);
  });
});
