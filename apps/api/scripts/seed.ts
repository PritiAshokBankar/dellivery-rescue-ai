/** Creates roles, and the three console users if they do not exist. Never overwrites a password. */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

export async function seed(url = process.env.DATABASE_URL!, password = process.env.SEED_PASSWORD) {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    for (const [id, label] of [['ADMIN', 'Admin'], ['SUPERVISOR', 'Supervisor'], ['AGENT', 'Operations agent']]) await db.role.upsert({ where: { id }, create: { id, label }, update: {} });
    if (!password || password.length < 10) { console.log('SEED_PASSWORD not set (10+ characters): no users created'); return; }
    const passwordHash = await hash(password, 11);
    for (const [email, name, roleId] of [['admin@rescue.demo', 'Demo Admin', 'ADMIN'], ['supervisor@rescue.demo', 'Demo Supervisor', 'SUPERVISOR'], ['agent@rescue.demo', 'Demo Agent', 'AGENT']])
      await db.user.upsert({ where: { email }, create: { email, name, roleId, passwordHash }, update: {} });
    console.log('seeded roles and demo users');
  } finally { await db.$disconnect(); }
}
if (require.main === module) seed().catch((e) => { console.error(e.message); process.exit(1); });
