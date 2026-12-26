/** Creates roles, and the three console users if they do not exist. Never overwrites a password. */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

export async function seed(url = process.env.DATABASE_URL!, password = process.env.SEED_PASSWORD) {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    for (const [id, label] of [['ADMIN', 'Admin'], ['SUPERVISOR', 'Supervisor'], ['AGENT', 'Operations agent']]) await db.role.upsert({ where: { id }, create: { id, label }, update: {} });
    // Publish the recorded evaluation runs so Analytics shows measured numbers, with their conditions.
    const dir = [join(__dirname, '../eval'), join(__dirname, '../../eval')].find(existsSync);
    for (const f of dir ? readdirSync(dir).filter((x) => x.endsWith('.json')) : []) {
      const r = JSON.parse(readFileSync(join(dir!, f), 'utf8')), createdAt = new Date(r.ranAt);
      if (!(await db.evaluationResult.findFirst({ where: { dataset: r.summary.dataset, createdAt } }))) await db.evaluationResult.create({ data: { dataset: r.summary.dataset, summary: r.summary, failures: r.failures, createdAt } });
    }
    if (!password || password.length < 10) { console.log('SEED_PASSWORD not set (10+ characters): no users created'); return; }
    const passwordHash = await hash(password, 10);
    for (const [email, name, roleId] of [['admin@rescue.demo', 'Demo Admin', 'ADMIN'], ['supervisor@rescue.demo', 'Demo Supervisor', 'SUPERVISOR'], ['agent@rescue.demo', 'Demo Agent', 'AGENT']])
      await db.user.upsert({ where: { email }, create: { email, name, roleId, passwordHash }, update: {} });
    console.log('seeded roles and demo users');
  } finally { await db.$disconnect(); }
}
if (require.main === module) seed().catch((e) => { console.error(e.message); process.exit(1); });
