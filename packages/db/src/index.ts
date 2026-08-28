import { PrismaClient } from '@prisma/client';
import { auditExtension, type AuditWriter } from './audit';

export * from '@prisma/client';
export * from './audit';
export * from './request-context';

/**
 * The base client is kept unextended and used by the audit extension to append
 * rows. Routing audit writes through it is what stops the extension from
 * recursing into itself. `$extends` reuses the same engine and connection pool,
 * so this is one client, not two.
 */
const base = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

function createClient() {
  return base.$extends(auditExtension(base as unknown as AuditWriter));
}

export type ExtendedPrismaClient = ReturnType<typeof createClient>;

const globalForPrisma = globalThis as unknown as { prisma?: ExtendedPrismaClient };

/**
 * Single client per process, cached on globalThis so watch-mode restarts do not
 * open a new connection pool on every reload.
 */
export const prisma: ExtendedPrismaClient = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
