const { PrismaClient } = require('@prisma/client');
const { requireDatabaseUrl } = require('./load-env');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: requireDatabaseUrl(),
    },
  },
});

async function main() {
  const users = await prisma.user.findMany({
    select: { id: true, employeeId: true, email: true, role: true, isActive: true },
  });
  console.log('=== USERS TABLE ===');
  console.table(users);

  const roles = await prisma.$queryRaw`SELECT unnest(enum_range(NULL::"Role"))::text as role`;
  console.log('\n=== ROLE ENUM VALUES ===');
  console.table(roles);
}

main().catch(console.error).finally(() => prisma.$disconnect());
