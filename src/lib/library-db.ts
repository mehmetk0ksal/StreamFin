import type { QueryResultRow } from 'pg';
import { pool, query } from './db';

export async function libraryQuery<Row extends QueryResultRow>(sql: string, params?: unknown[]): Promise<Row[]> {
  const result = await query<Row>(sql, params);
  return result.rows;
}

export async function libraryTransaction<T>(work: (run: typeof libraryQuery) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let discardClient = false;

  async function run<Row extends QueryResultRow>(sql: string, params?: unknown[]): Promise<Row[]> {
    const result = await client.query<Row>(sql, params);
    return result.rows;
  }

  try {
    await client.query('BEGIN');
    const result = await work(run);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // A failed rollback leaves the connection unsafe to reuse.
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}
