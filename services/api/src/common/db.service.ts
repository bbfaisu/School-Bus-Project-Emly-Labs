import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private pool!: Pool;

  onModuleInit() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 20,
    });
  }

  async onModuleDestroy() {
    if (this.pool) await this.pool.end();
  }

  get client() {
    return this.pool;
  }

  async query<T = any>(text: string, params?: any[]): Promise<T[]> {
    const res = await this.pool.query(text, params);
    return res.rows as T[];
  }

  async tx<T>(fn: (q: (t: string, p?: any[]) => Promise<any>) => Promise<T>): Promise<T> {
    const conn = await this.pool.connect();
    try {
      await conn.query('BEGIN');
      const q = (t: string, p?: any[]) => conn.query(t, p).then((r) => r.rows);
      const out = await fn(q);
      await conn.query('COMMIT');
      return out;
    } catch (e) {
      await conn.query('ROLLBACK');
      throw e;
    } finally {
      conn.release();
    }
  }
}
