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
    await this.applySettings(this.index);
    this.logger.log(`Search index "${PROPERTY_INDEX}" configured`);
  }

  /** The same settings for the live index and for a rebuild about to replace it. */
  private async applySettings(index: Index<PropertyDocument>): Promise<void> {
    const task = await index.updateSettings({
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
      // than Meilisearch's default 1,000-hit ceiling. It has to stay ahead of
      // the catalogue: at 100,000 against 122,193 listings the result count
      // silently stopped at the cap and reported a smaller catalogue.
      pagination: { maxTotalHits: 500_000 },
    });
    await this.client.waitForTask(task.taskUid);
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

  /**
   * Full rebuild, into a scratch index that is then swapped in.
   *
   * Rebuilding in place looks simpler and is wrong: `addDocuments` upserts but
   * never deletes, so every listing that has since been withdrawn, unpublished
   * or removed from the database keeps its document. The index then reports
   * more listings than exist and links to some that do not — which is exactly
   * the drift this method is supposed to repair. Swapping makes the rebuild a
   * replacement, and search keeps serving the old index until it completes.
   */
  async reindexAll(): Promise<number> {
    await this.ensureIndex();

    const scratch = `${PROPERTY_INDEX}_rebuild`;
    await this.dropIndex(scratch);
    await this.client.waitForTask(
      (await this.client.createIndex(scratch, { primaryKey: 'id' })).taskUid,
    );

    const target = this.client.index<PropertyDocument>(scratch);
    await this.applySettings(target);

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

      // Waited on rather than fired off: the swap below must not happen while
      // documents are still being ingested, or it publishes a partial index.
      const task = await target.addDocuments(batch.map(toDocument), { primaryKey: 'id' });
      await this.client.waitForTask(task.taskUid, { timeOutMs: 120_000 });

      indexed += batch.length;
      cursor = batch[batch.length - 1]?.id;
      this.logger.log(`Reindexed ${indexed} listings…`);
    }

    const swap = await this.client.swapIndexes([{ indexes: [PROPERTY_INDEX, scratch] }]);
    await this.client.waitForTask(swap.taskUid);
    // The scratch name now holds what the live index used to.
    await this.dropIndex(scratch);

    return indexed;
  }

  private async dropIndex(uid: string): Promise<void> {
    try {
      await this.client.waitForTask((await this.client.deleteIndex(uid)).taskUid);
    } catch {
      // Nothing to drop, which is the normal case on a first run.
    }
  }
}
