// Errors on a page (docs/game-spec.md section 12, Errors; docs/viewer-spec.md section 6): any error
// the page doesn't catch becomes a report, logged to the console, sent to the game server's
// `POST /report`, and kept for a small panel that offers to copy it. The report itself is built
// without the DOM, in report.ts.

import { errorInfo } from '@lotr-tactics/server';
import { ReportGate, canSend, type PageInfo, type PageReport, type Sending } from '../report.js';
import { el, icon, setText } from './dom.js';

/** Builds a page's report on an error, from what the page knows now. */
export type BuildReport = (error: unknown, page: PageInfo) => PageReport;

const SENDING_TEXT: Readonly<Record<Sending, string>> = {
  sending: 'Sending a report to the server…',
  sent: 'A report was sent to the server.',
  unsent: "The report couldn't be sent.",
};

/** Listens for errors the page doesn't catch. Each different error is reported once, up to a few. */
export function installErrorReports(build: BuildReport): void {
  const gate = new ReportGate();
  let panel: ErrorPanel | null = null;
  let busy = false;
  const report = (error: unknown) => {
    // An error while reporting one isn't reported again, so a broken panel can't loop.
    if (busy) return;
    busy = true;
    try {
      if (!gate.take(errorInfo(error))) return;
      let made: PageReport | { readonly error: unknown };
      try {
        made = build(error, pageInfo());
      } catch (buildError) {
        // Too broken to say more: what was thrown, and what broke the report.
        made = { error: errorInfo(error), page: pageInfo(), reportError: errorInfo(buildError) } as unknown as PageReport;
      }
      const text = JSON.stringify(made);
      console.error('LOTR Tactics error report:', made);
      // The panel has the first report, which is most likely the cause of any after it.
      const first = panel === null;
      if (first) panel = new ErrorPanel(text, canSend(location.protocol) ? 'sending' : 'unsent');
      void send(text).then((sending) => {
        if (first) panel?.sending(sending);
      });
    } finally {
      busy = false;
    }
  };
  window.addEventListener('error', (event) => report(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => report(event.reason));
}

function pageInfo(): PageInfo {
  return {
    url: location.href,
    userAgent: navigator.userAgent,
    width: window.innerWidth,
    height: window.innerHeight,
    time: new Date().toISOString(),
  };
}

/** Sends a report to the game server that served the page, if one did. */
async function send(text: string): Promise<Sending> {
  if (!canSend(location.protocol)) return 'unsent';
  try {
    const response = await fetch('/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: text });
    return response.ok ? 'sent' : 'unsent';
  } catch {
    return 'unsent';
  }
}

/** The small panel that says something went wrong, whether the report reached the server, and copies it. */
class ErrorPanel {
  private readonly root: HTMLElement;
  private readonly line: HTMLElement;
  private readonly copy: HTMLButtonElement;
  private readonly field: HTMLTextAreaElement;
  constructor(
    private readonly text: string,
    sending: Sending,
  ) {
    this.line = el('p', 'error-line');
    this.copy = el('button', 'btn btn-secondary btn-sm', icon('log'), el('span', 'label', 'Copy report'));
    this.copy.type = 'button';
    this.copy.addEventListener('click', () => void this.copyReport());
    const close = el('button', 'btn btn-ghost btn-sm btn-icon', icon('cross'));
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => (this.root.hidden = true));
    // Where the report shows to copy by hand, when the page may not use the clipboard.
    this.field = el('textarea', 'error-text');
    this.field.readOnly = true;
    this.field.hidden = true;
    this.field.setAttribute('aria-label', 'Error report');
    this.root = el(
      'section',
      'panel error-panel',
      el('div', 'panel-head', el('h2', '', icon('alert'), 'Something went wrong'), close),
      this.line,
      this.field,
      el('div', 'actions', this.copy),
    );
    this.root.setAttribute('role', 'alert');
    this.sending(sending);
    document.body.append(this.root);
  }

  sending(sending: Sending): void {
    setText(this.line, SENDING_TEXT[sending]);
  }

  private async copyReport(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.text);
      setText(this.copy.querySelector('.label')!, 'Copied');
    } catch {
      // The clipboard needs a secure page, such as localhost: the report is shown to copy by hand.
      this.field.value = this.text;
      this.field.hidden = false;
      this.field.select();
    }
  }
}
