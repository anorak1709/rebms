import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

const now = new Date();

/**
 * One user per role, so every screen has something to render and the demo
 * logins in the README exist from the first commit.
 *
 * Email is marked verified because that is the live verification channel in
 * this build; phone is left unverified, which is the honest state given the
 * OTP gateway is stubbed. See the README's Known limitations.
 */
const users = [
  {
    email: 'admin@rebms.dev',
    fullName: 'Aarti Deshmukh',
    role: UserRole.ADMIN,
    phone: '+919000000001',
  },
  {
    email: 'broker@rebms.dev',
    fullName: 'Rohit Kulkarni',
    role: UserRole.BROKER,
    phone: '+919000000002',
  },
  {
    email: 'owner@rebms.dev',
    fullName: 'Sunita Iyer',
    role: UserRole.OWNER,
    phone: '+919000000003',
  },
  {
    email: 'client@rebms.dev',
    fullName: 'Imran Sheikh',
    role: UserRole.CLIENT,
    phone: '+919000000004',
  },
];

async function main() {
  for (const user of users) {
    // Declarative rather than create-only: re-running the seed restores the
    // demo state instead of leaving rows from an earlier schema half-populated.
    await prisma.user.upsert({
      where: { email: user.email },
      update: { ...user, emailVerifiedAt: now, isActive: true },
      create: { ...user, emailVerifiedAt: now },
    });
  }

  const broker = await prisma.user.findUniqueOrThrow({ where: { email: 'broker@rebms.dev' } });
  await prisma.brokerProfile.upsert({
    where: { userId: broker.id },
    update: {},
    create: {
      userId: broker.id,
      licenceNumber: 'A52100000000001',
      licenceState: 'MH',
      licenceVerifiedAt: now,
      firmName: 'Kulkarni Realty',
    },
  });

  const client = await prisma.user.findUniqueOrThrow({ where: { email: 'client@rebms.dev' } });
  await prisma.clientProfile.upsert({
    where: { userId: client.id },
    update: {},
    create: { userId: client.id, loanRequired: true },
  });

  console.log(`Seeded ${users.length} users, 1 broker profile, 1 client profile.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
