import { prisma, requestContext } from '@rebms/db';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * Exercises the two halves of FR-14 that only exist against a real database:
 * the extension records who acted, and the table refuses to be rewritten.
 */
const created: string[] = [];

async function makeUser(actorId?: string) {
  const email = `int-${randomUUID()}@rebms.test`;
  const run = async () =>
    prisma.user.create({
      data: { email, fullName: 'Integration Fixture', role: 'CLIENT' },
    });

  const user = actorId
    ? await requestContext.run({ requestId: randomUUID(), actorId }, run)
    : await run();

  created.push(user.id);
  return user;
}

afterAll(async () => {
  if (created.length) {
    await prisma.user.deleteMany({ where: { id: { in: created } } });
  }
  await prisma.$disconnect();
});

describe('audit trail', () => {
  it('records a CREATE with the acting user from the request context', async () => {
    const actor = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const user = await makeUser(actor.id);

    const entries = await prisma.auditLog.findMany({
      where: { entityType: 'User', entityId: user.id },
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]?.action).toBe('CREATE');
    expect(entries[0]?.actorId).toBe(actor.id);
    expect((entries[0]?.after as { email?: string })?.email).toBe(user.email);
  });

  it('records an UPDATE with both the previous and the new value', async () => {
    const user = await makeUser();
    await prisma.user.update({ where: { id: user.id }, data: { fullName: 'Renamed' } });

    const update = await prisma.auditLog.findFirstOrThrow({
      where: { entityType: 'User', entityId: user.id, action: 'UPDATE' },
    });

    expect((update.before as { fullName?: string })?.fullName).toBe('Integration Fixture');
    expect((update.after as { fullName?: string })?.fullName).toBe('Renamed');
  });

  it('leaves actorId null for writes made outside a request', async () => {
    const user = await makeUser();
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { entityType: 'User', entityId: user.id, action: 'CREATE' },
    });
    expect(entry.actorId).toBeNull();
  });

  it('refuses UPDATE on audit_log — the application role has no such privilege', async () => {
    await expect(
      prisma.$executeRawUnsafe(`UPDATE audit_log SET action = 'TAMPERED'`),
    ).rejects.toThrow(/permission denied/i);
  });

  it('refuses DELETE on audit_log', async () => {
    await expect(prisma.$executeRawUnsafe(`DELETE FROM audit_log`)).rejects.toThrow(
      /permission denied/i,
    );
  });

  it('refuses TRUNCATE on audit_log', async () => {
    await expect(prisma.$executeRawUnsafe(`TRUNCATE audit_log`)).rejects.toThrow(
      /permission denied/i,
    );
  });
});
