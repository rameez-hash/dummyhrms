import dummyUs from '@/data/dummy-us.json';
import { createStaticPrisma } from './static-prisma';
import type { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  (createStaticPrisma(dummyUs as Record<string, unknown>) as unknown as PrismaClient);

globalForPrisma.prisma = prisma;

export default prisma;
