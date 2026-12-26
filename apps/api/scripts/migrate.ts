/** Applies prisma/migrations in order, one transaction each. Uses Prisma's own _prisma_migrations layout, so the Prisma CLI can take over later. */
import { createHash, randomUUID } from 'crypto';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';

export async function migrate(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is not set');
  const dir = [join(__dirname, '../prisma/migrations'), join(__dirname, '../../prisma/migrations')].find(existsSync)!;
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('SELECT pg_advisory_lock(727274)');
    await db.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" ("id" VARCHAR(36) PRIMARY KEY, "checksum" VARCHAR(64) NOT NULL, "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL, "logs" TEXT, "rolled_back_at" TIMESTAMPTZ, "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(), "applied_steps_count" INTEGER NOT NULL DEFAULT 0)`);
    const done = new Set((await db.query('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL')).rows.map((r) => r.migration_name));
    for (const name of readdirSync(dir).filter((d) => /^\d+_/.test(d)).sort()) {
      if (done.has(name)) continue;
      const sql = readFileSync(join(dir, name, 'migration.sql'), 'utf8');
      await db.query('BEGIN');
      try {
        await db.query(sql);
        await db.query('INSERT INTO "_prisma_migrations"(id,checksum,migration_name,finished_at,applied_steps_count) VALUES($1,$2,$3,now(),1)', [
          randomUUID(), createHash('sha256').update(sql).digest('hex'), name,
        ]);
        await db.query('COMMIT');
        console.log(`applied ${name}`);
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }
    }
    console.log('migrations up to date');
  } finally {
    await db.end();
  }
}
if (require.main === module) migrate().catch((e) => { console.error(e.message); process.exit(1); });
