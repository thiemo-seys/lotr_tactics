export const BUG_TEMPLATE = 'bug_report.yml';
export const BUG_URL_LIMIT = 8000;
export const BUG_TITLE_LENGTH = 100;

export interface BugReport {
  readonly version: string;
  readonly protocol: number;
  readonly browser: string;
  readonly title?: string | null;
  readonly fight?: string | null;
  readonly report?: string | null;
}

export type BugField = 'title' | 'version' | 'browser' | 'fight' | 'report';

export const TOO_LONG: Readonly<Record<'fight' | 'report', string>> = {
  report: 'Too long to fill in from the game: Copy report in the error panel, and paste it here.',
  fight: "Too long to fill in from the game: Copy fight link in the top bar's menu, and paste it here.",
};

export function bugReportUrl(source: string, bug: BugReport): string {
  const fields: Partial<Record<BugField, string>> = {
    title: bug.title === null || bug.title === undefined ? undefined : clip(bug.title, BUG_TITLE_LENGTH),
    version: `v${bug.version} · protocol ${bug.protocol}`,
    browser: bug.browser,
    fight: bug.fight ?? undefined,
    report: bug.report ?? undefined,
  };
  let url = issueUrl(source, fields);
  for (const field of ['report', 'fight'] as const) {
    if (url.length <= BUG_URL_LIMIT) break;
    if (fields[field] === undefined) continue;
    fields[field] = TOO_LONG[field];
    url = issueUrl(source, fields);
  }
  return url;
}

export function errorTitle(error: { readonly name: string; readonly message: string }): string {
  return `${error.name}: ${error.message}`;
}

function issueUrl(source: string, fields: Partial<Record<BugField, string>>): string {
  const params = new URLSearchParams({ template: BUG_TEMPLATE });
  for (const [field, value] of Object.entries(fields)) if (value !== undefined && value !== '') params.set(field, value);
  return `${source}/issues/new?${params.toString()}`;
}

function clip(text: string, length: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= length ? line : `${line.slice(0, length - 1)}…`;
}
