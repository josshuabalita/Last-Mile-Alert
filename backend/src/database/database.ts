import { Logger, OnApplicationShutdown } from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool, QueryResultRow } from 'pg';
import { SCHEMA } from './schema';

const ATTEMPTS = 5;
const RETRY_MS = 2_000;
const ID_FORMAT = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** PostgreSQL rejects other text in an id column. */
export function isId(value: string): boolean {
  return ID_FORMAT.test(value);
}

export class Database implements OnApplicationShutdown {
  private readonly logger = new Logger(Database.name);
  private readonly pool: Pool;

  constructor(url: string) {
    this.pool = new Pool({
      connectionString: url,
      connectionTimeoutMillis: 5_000,
      query_timeout: 10_000,
    });
    // A dropped connection must not crash the app.
    this.pool.on('error', (error) =>
      this.logger.warn(`Database connection lost: ${error.message}`),
    );
  }

  /** Creates the tables, waiting for PostgreSQL to start. */
  async setUp(attempts = ATTEMPTS): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.pool.query(SCHEMA);
        return;
      } catch (error) {
        const { code, message } = error as { code?: string; message: string };
        const reason = message || code;
        if (attempt >= attempts) {
          await this.pool.end();
          throw new Error(
            `Cannot use PostgreSQL (${reason}). Run "docker compose up -d" ` +
              'or leave DATABASE_URL empty.',
          );
        }
        this.logger.warn(`Waiting for PostgreSQL: ${reason}`);
        await delay(RETRY_MS);
      }
    }
  }

  async query<Row extends QueryResultRow>(
    sql: string,
    values: unknown[] = [],
  ): Promise<Row[]> {
    return (await this.pool.query<Row>(sql, values)).rows;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
