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
    email: 'broker2@rebms.dev',
    fullName: 'Meera Nair',
    role: UserRole.BROKER,
    phone: '+919000000005',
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

  // Master data for FR-02: a listing must reference a known locality rather
  // than a free-text city, so search facets stay clean.
  const localities = [
    { name: 'Kothrud', city: 'Pune', state: 'MH' },
    { name: 'Baner', city: 'Pune', state: 'MH' },
    { name: 'Viman Nagar', city: 'Pune', state: 'MH' },
    { name: 'Andheri West', city: 'Mumbai', state: 'MH' },
    { name: 'Powai', city: 'Mumbai', state: 'MH' },
    { name: 'Indiranagar', city: 'Bengaluru', state: 'KA' },
    { name: 'Whitefield', city: 'Bengaluru', state: 'KA' },
  ];
  for (const locality of localities) {
    await prisma.locality.upsert({
      where: { city_name: { city: locality.city, name: locality.name } },
      update: {},
      create: locality,
    });
  }

  // FR-11 input. Two bands, so tiered brokerage is exercised rather than assumed.
  const slab = await prisma.commissionSlab.upsert({
    where: { name: 'Standard sale' },
    update: {},
    create: {
      name: 'Standard sale',
      listingType: 'SALE',
      firmSharePercent: 60,
      brokerSharePercent: 40,
      bands: {
        create: [
          { minValue: 0, maxValue: 10_000_000, ratePercent: 2 },
          { minValue: 10_000_000, maxValue: null, ratePercent: 1.5 },
        ],
      },
    },
  });

  /**
   * FR-04. Two brokers with different capacities, so lead routing has a real
   * choice to make and the load-balancing rule is visible in the demo.
   */
  const brokerSetup = [
    {
      email: 'broker@rebms.dev',
      licenceNumber: 'A52100000000001',
      firmName: 'Kulkarni Realty',
      maxActiveLeads: 8,
      localities: ['Kothrud', 'Baner'],
      categories: ['APARTMENT', 'VILLA'] as const,
    },
    {
      email: 'broker2@rebms.dev',
      licenceNumber: 'A52100000000002',
      firmName: 'Nair Properties',
      maxActiveLeads: 20,
      localities: ['Kothrud', 'Viman Nagar'],
      categories: [] as const, // no restriction — handles every category
    },
  ];

  for (const setup of brokerSetup) {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: setup.email } });
    const profile = await prisma.brokerProfile.upsert({
      where: { userId: user.id },
      update: { maxActiveLeads: setup.maxActiveLeads, commissionSlabId: slab.id },
      create: {
        userId: user.id,
        licenceNumber: setup.licenceNumber,
        licenceState: 'MH',
        licenceVerifiedAt: now,
        firmName: setup.firmName,
        maxActiveLeads: setup.maxActiveLeads,
        commissionSlabId: slab.id,
      },
    });

    const localities = await prisma.locality.findMany({
      where: { city: 'Pune', name: { in: setup.localities } },
    });
    await prisma.brokerTerritory.deleteMany({ where: { brokerProfileId: profile.id } });
    await prisma.brokerTerritory.createMany({
      data: localities.map((locality) => ({
        brokerProfileId: profile.id,
        localityId: locality.id,
      })),
    });

    await prisma.brokerCategory.deleteMany({ where: { brokerProfileId: profile.id } });
    if (setup.categories.length > 0) {
      await prisma.brokerCategory.createMany({
        data: setup.categories.map((propertyType) => ({
          brokerProfileId: profile.id,
          propertyType,
        })),
      });
    }
  }

  const client = await prisma.user.findUniqueOrThrow({ where: { email: 'client@rebms.dev' } });
  await prisma.clientProfile.upsert({
    where: { userId: client.id },
    update: {},
    create: { userId: client.id, loanRequired: true },
  });

  // FR-10 templates. Placeholders are {{dotted.paths}} filled at generation
  // time; the rendered result is snapshotted onto the deal.
  const clauses = (kind: 'sale' | 'rent') => `
<h1>Agreement to ${kind === 'sale' ? 'Sell' : 'Let'}</h1>
<p>Executed on {{today}}.</p>
<h2>Parties</h2>
<p><strong>${kind === 'sale' ? 'Seller' : 'Landlord'}:</strong> {{owner.name}} ({{owner.email}})</p>
<p><strong>${kind === 'sale' ? 'Purchaser' : 'Tenant'}:</strong> {{client.name}} ({{client.email}})</p>
<p><strong>Broker:</strong> {{broker.name}}, RERA {{broker.licence}}</p>
<h2>Property</h2>
<p>{{property.title}}, {{property.address}}. RERA registration: {{property.rera}}.</p>
<h2>Consideration</h2>
<p>${kind === 'sale' ? 'Total consideration' : 'Monthly rent'}: <strong>{{deal.amount}}</strong></p>
<p>Token received: {{deal.token}}. Balance payable: {{deal.balance}}.</p>
<h2>Acknowledgement</h2>
<p>Both parties acknowledge this agreement digitally within REBMS. This document
records the transaction; it does not replace registration with the sub-registrar,
which remains the parties' responsibility.</p>`;

  for (const [name, listingType, body] of [
    ['Standard sale agreement', 'SALE', clauses('sale')],
    ['Standard rent agreement', 'RENT', clauses('rent')],
  ] as const) {
    await prisma.agreementTemplate.upsert({
      where: { name },
      update: { body, listingType },
      create: { name, listingType, body },
    });
  }

  console.log(
    `Seeded ${users.length} users, 2 broker profiles with territories, 1 client profile, ` +
      `${localities.length} localities, 1 commission slab.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
