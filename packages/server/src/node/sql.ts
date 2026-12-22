import pg from 'pg';

export type SqlValue = string | number | boolean | null | Date;

export interface Sql {
  query<Row>(text: string, values?: readonly SqlValue[]): Promise<Row[]>;
}

export interface Database extends Sql {
  transaction<T>(run: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const CONNECTIONS = 5;
const CONNECT_MS = 5000;
const STATEMENT_MS = 10_000;

export function postgres(url: string, onIdleError: (error: Error) => void): Database {
  const pool = new pg.Pool({ connectionString: url, max: CONNECTIONS, connectionTimeoutMillis: CONNECT_MS, statement_timeout: STATEMENT_MS, query_timeout: STATEMENT_MS });
  pool.on('error', onIdleError);
  const on = (client: { query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }> }): Sql => ({
    query: async <Row>(text: string, values: readonly SqlValue[] = []) => (await client.query(text, [...values])).rows as Row[],
  });
  return {
    ...on(pool),
    transaction: async (run) => {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query('begin');
        const result = await run(on(client));
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch(() => (broken = true));
        throw error;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}

const PASSING_CLASSES = ['08', '25', '40', '53', '55', '57', '58'];

export function willNeverWork(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) && !PASSING_CLASSES.includes(code.slice(0, 2));
}
