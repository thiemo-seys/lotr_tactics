import { errorInfo } from '@lotr-tactics/server';
import { ReportGate, canSend, type PageInfo, type PageReport, type Sending } from '../report.js';
import { errorTitle } from '../bug-report.js';
import { bugUrl } from './bug-link.js';
import { el, icon, setText } from './dom.js';

export type BuildReport = (error: unknown, page: PageInfo) => PageReport;

const SENDING_TEXT: Readonly<Record<Sending, string>> = {
  sending: 'Sending a report to the server…',
  sent: 'A report was sent to the server.',
  unsent: "The report couldn't be sent.",
};

export function installErrorReports(build: BuildReport): void {
  const gate = new ReportGate();
  let panel: ErrorPanel | null = null;
  let busy = false;
  const report = (error: unknown) => {
    if (busy) return;
    busy = true;
    try {
      const info = errorInfo(error);
      if (!gate.take(info)) return;
      let made: PageReport | { readonly error: unknown };
      try {
        made = build(error, pageInfo());
      } catch (buildError) {
        made = { error: errorInfo(error), page: pageInfo(), reportError: errorInfo(buildError) } as unknown as PageReport;
      }
      const text = JSON.stringify(made);
      console.error('LOTR Tactics error report:', made);
      const first = panel === null;
      if (first) panel = new ErrorPanel(text, bugUrl({ title: errorTitle(info), report: text }), canSend(location.protocol) ? 'sending' : 'unsent');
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

async function send(text: string): Promise<Sending> {
  if (!canSend(location.protocol)) return 'unsent';
  try {
    const response = await fetch('/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: text });
    return response.ok ? 'sent' : 'unsent';
  } catch {
    return 'unsent';
  }
}

class ErrorPanel {
  private readonly root: HTMLElement;
  private readonly line: HTMLElement;
  private readonly copy: HTMLButtonElement;
  private readonly field: HTMLTextAreaElement;
  constructor(
    private readonly text: string,
    bugUrl: string,
    sending: Sending,
  ) {
    this.line = el('p', 'error-line');
    this.copy = el('button', 'btn btn-secondary btn-sm', icon('log'), el('span', 'label', 'Copy report'));
    this.copy.type = 'button';
    this.copy.addEventListener('click', () => void this.copyReport());
    const github = el('a', 'btn btn-secondary btn-sm', icon('bug'), el('span', 'label', 'Report on GitHub'));
    github.href = bugUrl;
    github.target = '_blank';
    github.rel = 'noopener';
    const close = el('button', 'btn btn-ghost btn-sm btn-icon', icon('cross'));
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => (this.root.hidden = true));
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
      el('div', 'actions', this.copy, github),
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
      this.field.value = this.text;
      this.field.hidden = false;
      this.field.select();
    }
  }
}
