import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'pg-boss';
import { z } from 'zod';
import { env } from '../config/env';
import { QueueService } from '../jobs/queue.service';
import { QUEUES } from '../jobs/queues';
import { SearchIndexService } from './search-index.service';

export const SearchSyncJob = z.object({ propertyId: z.string().uuid() });
export type SearchSyncJob = z.infer<typeof SearchSyncJob>;

/**
 * Keeps the derived index in step with Postgres.
 *
 * Running through the queue rather than inline means a slow or unreachable
 * Meilisearch delays indexing, not the request that changed the listing.
 */
@Injectable()
export class SearchSyncWorker {
  private readonly logger = new Logger(SearchSyncWorker.name);

  constructor(
    private readonly queue: QueueService,
    private readonly index: SearchIndexService,
  ) {}

  async startWorking(): Promise<void> {
    await this.queue.boss.work<unknown>(
      QUEUES.searchSync,
      { batchSize: env.WORKER_BATCH_SIZE },
      async (jobs: Job<unknown>[]) => {
        for (const job of jobs) {
          const parsed = SearchSyncJob.safeParse(job.data);
          if (!parsed.success) {
            this.logger.error(`Discarding malformed sync job ${job.id}`);
            continue;
          }
          // Errors propagate: a failed sync must retry, or the index silently
          // drifts from the database. That drift looks exactly like data loss.
          const outcome = await this.index.sync(parsed.data.propertyId);
          this.logger.debug(`Property ${parsed.data.propertyId}: ${outcome}`);
        }
      },
    );
    this.logger.log(`Working queue "${QUEUES.searchSync}"`);
  }
}
