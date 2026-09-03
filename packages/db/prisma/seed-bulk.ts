import { Prisma, PrismaClient, type Locality } from '@prisma/client';

/**
 * Generates a realistic catalogue so the performance NFR can be measured
 * rather than asserted: "a filtered search over 1,00,000 listings returns the
 * first page within 2 seconds".
 *
 * Usage: pnpm --filter @rebms/db run seed:bulk [count]
 */
const prisma = new PrismaClient();

const COUNT = Number(process.argv[2] ?? 100_000);
const BATCH = 5_000;

/** Rough city centres, so generated coordinates fall somewhere plausible. */
const CITIES: { city: string; state: string; lat: number; lng: number; localities: string[] }[] = [
  {
    city: 'Pune',
    state: 'MH',
    lat: 18.5204,
    lng: 73.8567,
    localities: ['Kothrud', 'Baner', 'Viman Nagar', 'Hinjewadi', 'Kharadi', 'Wakad'],
  },
  {
    city: 'Mumbai',
    state: 'MH',
    lat: 19.076,
    lng: 72.8777,
    localities: ['Andheri West', 'Powai', 'Bandra East', 'Malad West', 'Chembur', 'Thane West'],
  },
  {
    city: 'Bengaluru',
    state: 'KA',
    lat: 12.9716,
    lng: 77.5946,
    localities: ['Indiranagar', 'Whitefield', 'Koramangala', 'HSR Layout', 'Jayanagar', 'Hebbal'],
  },
  {
    city: 'Hyderabad',
    state: 'TG',
    lat: 17.385,
    lng: 78.4867,
    localities: ['Gachibowli', 'Madhapur', 'Kondapur', 'Banjara Hills'],
  },
  {
    city: 'Chennai',
    state: 'TN',
    lat: 13.0827,
    lng: 80.2707,
    localities: ['Adyar', 'Velachery', 'Anna Nagar', 'OMR'],
  },
  {
    city: 'Ahmedabad',
    state: 'GJ',
    lat: 23.0225,
    lng: 72.5714,
    localities: ['Satellite', 'Bopal', 'Prahlad Nagar'],
  },
  {
    city: 'Jaipur',
    state: 'RJ',
    lat: 26.9124,
    lng: 75.7873,
    localities: ['Vaishali Nagar', 'Malviya Nagar', 'Mansarovar'],
  },
  {
    city: 'Kolkata',
    state: 'WB',
    lat: 22.5726,
    lng: 88.3639,
    localities: ['Salt Lake', 'New Town', 'Ballygunge'],
  },
  {
    city: 'Delhi',
    state: 'DL',
    lat: 28.6139,
    lng: 77.209,
    localities: ['Dwarka', 'Saket', 'Vasant Kunj', 'Rohini', 'Hauz Khas', 'Karol Bagh'],
  },
  // Gurugram and Noida are separate cities in separate states, not Delhi
  // localities — the RERA rules FR-04 configures are per state, so folding NCR
  // into one "Delhi" city would file a Haryana listing under Delhi's regulator.
  {
    city: 'Gurugram',
    state: 'HR',
    lat: 28.4595,
    lng: 77.0266,
    localities: ['DLF Phase 3', 'Golf Course Road', 'Sohna Road', 'Sector 56'],
  },
  {
    city: 'Noida',
    state: 'UP',
    lat: 28.5355,
    lng: 77.391,
    localities: ['Sector 62', 'Sector 137', 'Sector 150'],
  },
];

const PROPERTY_TYPES = [
  'APARTMENT',
  'VILLA',
  'INDEPENDENT_HOUSE',
  'PLOT',
  'OFFICE',
  'SHOP',
] as const;
const FURNISHINGS = ['UNFURNISHED', 'SEMI_FURNISHED', 'FULLY_FURNISHED'] as const;
const POSSESSION = ['READY_TO_MOVE', 'UNDER_CONSTRUCTION'] as const;
const ADJECTIVES = [
  'Spacious',
  'Sunlit',
  'Corner',
  'Newly built',
  'Quiet',
  'Well-ventilated',
  'Sea-facing',
  'Park-facing',
];

// Deterministic PRNG, so a benchmark is reproducible rather than a new dataset
// every run.
//
// mulberry32 rather than a classic LCG: successive LCG draws are correlated,
// and because locality and price are drawn back to back, that correlation
// clustered whole price bands into particular localities — most localities had
// no listing at all under 90 lakh while a couple had hundreds. The generated
// catalogue has to be uniform or every filtered query benchmarks a skew.
let seed = 42;
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}
const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)]!;
const between = (min: number, max: number) => Math.floor(min + random() * (max - min));

async function ensureLocalities(): Promise<Locality[]> {
  for (const city of CITIES) {
    for (const name of city.localities) {
      await prisma.locality.upsert({
        where: { city_name: { city: city.city, name } },
        update: {},
        create: { name, city: city.city, state: city.state },
      });
    }
  }
  return prisma.locality.findMany();
}

async function main(): Promise<void> {
  const owner = await prisma.user.findFirstOrThrow({ where: { role: 'OWNER' } });
  const localities = await ensureLocalities();
  const byCity = new Map(CITIES.map((city) => [city.city, city]));

  const existing = await prisma.property.count();
  console.log(`Generating ${COUNT.toLocaleString()} listings (${existing} already present)…`);

  const startedAt = Date.now();
  let created = 0;

  while (created < COUNT) {
    const size = Math.min(BATCH, COUNT - created);
    const rows: Prisma.PropertyCreateManyInput[] = [];

    for (let i = 0; i < size; i += 1) {
      const locality = localities[Math.floor(random() * localities.length)]!;
      const centre = byCity.get(locality.city)!;
      const propertyType = pick(PROPERTY_TYPES);
      const listingType = random() < 0.75 ? 'SALE' : 'RENT';
      const bhk = propertyType === 'PLOT' || propertyType === 'SHOP' ? null : between(1, 6);
      const carpet = between(350, 3200);

      const price =
        listingType === 'SALE' ? between(2_500_000, 180_000_000) : between(9_000, 350_000);

      rows.push({
        ownerId: owner.id,
        title: `${pick(ADJECTIVES)} ${bhk ? `${bhk} BHK ` : ''}${propertyType
          .toLowerCase()
          .replace(/_/g, ' ')} in ${locality.name}`,
        description: `${carpet} sqft ${propertyType.toLowerCase().replace(/_/g, ' ')} in ${locality.name}, ${locality.city}.`,
        listingType,
        propertyType,
        bhk,
        carpetAreaSqft: carpet,
        builtUpAreaSqft: Math.round(carpet * 1.2),
        furnishing: pick(FURNISHINGS),
        possessionStatus: pick(POSSESSION),
        expectedPrice: new Prisma.Decimal(price),
        priceNegotiable: random() < 0.7,
        localityId: locality.id,
        addressLine: `${between(1, 40)}/${between(100, 999)}, ${locality.name}`,
        pincode: String(between(110001, 799999)),
        // Scattered within roughly 12 km of the city centre.
        latitude: new Prisma.Decimal((centre.lat + (random() - 0.5) * 0.22).toFixed(6)),
        longitude: new Prisma.Decimal((centre.lng + (random() - 0.5) * 0.22).toFixed(6)),
        // The catalogue is mostly live inventory, with some of everything else
        // so that filters and the index-exclusion rule are exercised.
        status: random() < 0.88 ? 'AVAILABLE' : random() < 0.5 ? 'UNDER_NEGOTIATION' : 'DRAFT',
        publishedAt: new Date(Date.now() - between(0, 240) * 86_400_000),
        // Inside the 90-day idle window for most of the catalogue, with a
        // realistic minority past it — a seed that makes half the inventory
        // stale would have the re-verification sweep empty the search index on
        // its first night, which says nothing true about the rule.
        lastActivityAt: new Date(Date.now() - between(0, 95) * 86_400_000),
        updatedAt: new Date(),
      });
    }

    await prisma.property.createMany({ data: rows });
    created += size;
    process.stdout.write(`\r  ${created.toLocaleString()} / ${COUNT.toLocaleString()}`);
  }

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  const total = await prisma.property.count();
  console.log(
    `\nCreated ${created.toLocaleString()} in ${seconds}s. Table now holds ${total.toLocaleString()}.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
