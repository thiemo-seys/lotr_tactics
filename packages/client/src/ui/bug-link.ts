import { PROTOCOL_VERSION } from '@lotr-tactics/server';
import BRAND from '../brand.json';
import { bugReportUrl, type BugReport } from '../bug-report.js';

export type BugDetails = Pick<BugReport, 'title' | 'fight' | 'report'>;

export function bugUrl(details: BugDetails): string {
  return bugReportUrl(BRAND.source, { version: __APP_VERSION__, protocol: PROTOCOL_VERSION, browser: navigator.userAgent, ...details });
}

export function bugLink(anchor: HTMLAnchorElement, details: () => BugDetails): void {
  const update = () => (anchor.href = bugUrl(details()));
  update();
  for (const type of ['pointerdown', 'focus', 'click']) anchor.addEventListener(type, update);
}
