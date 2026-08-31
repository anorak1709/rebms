import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { MeiliSearch, type Index } from 'meilisearch';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { isIndexable, PROPERTY_INDEX, toDocument, type PropertyDocument } from './search-document';

/** Batch size for a full rebuild; large enough to be fast, small enough to stream. */
const REINDEX_BATCH = 2_000;

@Injectable()
export class SearchIndexService implements OnModuleInit {
  private readonly logger = new Logger(SearchIndexService.name);

  constructor(private readonly prisma: PrismaService) {}

  readonly client = new MeiliSearch({
    host: env.MEILI_HOST,
    apiKey: env.MEILI_MASTER_KEY,
  });

  get index(): Index<PropertyDocument> {
    return this.client.index<PropertyDocument>(PROPERTY_INDEX);
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureIndex();
    } catch (error) {
      // A missing index degrades search to the Postgres fallback; it must not
      // stop the API from booting.
      this.logger.warn(
        `Could not configure the search index: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  async ensureIndex(): Promise<void> {
    await this.client.createIndex(PROPERTY_INDEX, { primaryKey: 'id' }).catch(() => undefined);

    await this.index.updateSettings({
      searchableAttributes: ['title', 'localityName', 'city', 'addressLine', 'description'],
      filterableAttributes: [
        'status',
        'listingType',
        'propertyType',
        'bhk',
        'localityId',
        'city',
        'state',
        'furnishing',
        'possessionStatus',
        'expectedPriceValue',
        'carpetAreaSqft',
        '_geo',
      ],
      sortableAttributes: ['expectedPriceValue', 'carpetAreaSqft', 'publishedAtTs', '_geo'],
      // Exact totals are wanted for pagination over the full catalogue rather
      // than Meilisearch's default 1,000-hit ceiling.
      pagination: { maxTotalHits: 100_000 },
    });

    this.logger.log(`Search index "${PROPERTY_INDEX}" configured`);
  }

  /**
   * Brings one listing's index entry in line with the database — adding it,
   * updating it, or removing it when it is no longer public.
   */
  async sync(propertyId: string): Promise<'indexed' | 'removed' | 'missing'> {
    const property = await this.prisma.client.property.findUnique({
      where: { id: propertyId },
      include: { locality: true },
    });

    if (!property) {
      await this.index.deleteDocument(propertyId);
      return 'missing';
    }

    if (!isIndexable(property)) {
      await this.index.deleteDocument(propertyId);
      return 'removed';
    }

    await this.index.addDocuments([toDocument(property)], { primaryKey: 'id' });
    return 'indexed';
  }

  /** Full rebuild. The index is derived, so this is always safe to run. */
  async reindexAll(): Promise<number> {
    await this.ensureIndex();

    let cursor: string | undefined;
    let indexed = 0;

    for (;;) {
      const batch = await this.prisma.client.property.findMany({
        where: { status: { in: ['AVAILABLE', 'UNDER_NEGOTIATION'] } },
        include: { locality: true },
        orderBy: { id: 'asc' },
        take: REINDEX_BATCH,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });
      if (batch.length === 0) break;

      await this.index.addDocuments(batch.map(toDocument), { primaryKey: 'id' });
      indexed += batch.length;
      cursor = batch[batch.length - 1]?.id;
      this.logger.log(`Reindexed ${indexed} listings…`);
    }

    return indexed;
  }
}
