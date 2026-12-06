// Structured logs from the browser-safe server code (docs/server-spec.md section 13.2). The owner
// passes in a `Logger`: the Node server writes each entry as one line of JSON, with the time.

export type LogLevel = 'info' | 'warn' | 'error';

/** One thing that happened: its level, what it was, and any fields that say more. */
export interface LogEntry {
  readonly level: LogLevel;
  readonly event: string;
  readonly [field: string]: unknown;
}

export type Logger = (entry: LogEntry) => void;

/** Logs nothing: the default, for tests that don't ask. */
export const SILENT: Logger = () => {};

/** What an error says, as plain data that survives JSON. */
export interface ErrorInfo {
  readonly name: string;
  readonly message: string;
  /** Null when the value thrown wasn't an Error. */
  readonly stack: string | null;
}

/** Characters of a message and of a stack that are kept. */
const MESSAGE_LENGTH = 1000;
const STACK_LENGTH = 8000;

/** What was thrown, as plain data: an Error's name, message and stack, or another value as text. */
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
