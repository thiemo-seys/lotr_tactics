// Structured logs from the browser-safe server code (docs/server-spec.md section 13.2). The owner
// passes in a `Logger`: the Node server writes each entry as one line of JSON, with the time.

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  readonly level: LogLevel;
  readonly event: string;
  readonly [field: string]: unknown;
}

export type Logger = (entry: LogEntry) => void;

export const SILENT: Logger = () => {};

export interface ErrorInfo {
  readonly name: string;
  readonly message: string;
  readonly stack: string | null;
}

const MESSAGE_LENGTH = 1000;
const STACK_LENGTH = 8000;

export function errorInfo(error: unknown): ErrorInfo {
  if (error instanceof Error) {
    return {
      name: error.name.slice(0, 100),
      message: error.message.slice(0, MESSAGE_LENGTH),
      stack: typeof error.stack === 'string' ? error.stack.slice(0, STACK_LENGTH) : null,
    };
  }
  let text: string;
  try {
    text = typeof error === 'string' ? error : (JSON.stringify(error) ?? String(error));
  } catch {
    text = String(error);
  }
  return { name: 'Thrown', message: text.slice(0, MESSAGE_LENGTH), stack: null };
}
