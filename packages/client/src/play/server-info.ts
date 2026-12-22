import type { ServerInfo } from '@lotr-tactics/server';

let asked: Promise<ServerInfo | null> | null = null;

export function serverInfo(): Promise<ServerInfo | null> {
  return (asked ??= ask());
}

async function ask(): Promise<ServerInfo | null> {
  try {
    const response = await fetch('/api/info');
    return response.ok ? ((await response.json()) as ServerInfo) : null;
  } catch {
    return null;
  }
}
