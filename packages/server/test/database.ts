import { PGlite } from '@electric-sql/pglite';
import type { Database, Sql, SqlValue } from '../src/node/sql.js';

export interface TestDatabase extends Database {
  down: boolean;
}

let shared: PGlite | undefined;

export async function testDatabase(): Promise<TestDatabase> {
  const lite = (shared ??= new PGlite());
  await lite.exec('drop schema public cascade; create schema public;');
  const refuse = () => {
    if (test.down) throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
  };
  const on = (client: Pick<PGlite, 'query'>): Sql => ({
    query: async <Row>(text: string, values: readonly SqlValue[] = []) => {
      refuse();
      return (await client.query<Row>(text, [...values])).rows;
    },
  });
  const test: TestDatabase = {
    down: false,
    ...on(lite),
    transaction: async (run) => {
      refuse();
      return (await lite.transaction((tx) => run(on(tx as unknown as PGlite)))) as Awaited<ReturnType<typeof run>>;
    },
    close: () => Promise.resolve(),
  };
  return test;
}

export function unusedDatabase(): Database {
  const fail = () => Promise.reject(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));
  return { query: fail, transaction: fail, close: () => Promise.resolve() };
}
