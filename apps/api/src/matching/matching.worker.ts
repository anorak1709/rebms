import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'pg-boss';
import { z } from 'zod';
import { env } from '../config/env';
import { QueueService } from '../jobs/queue.service';
import { QUEUES } from '../jobs/queues';
import { MatchingService } from './matching.service';

/** One of the two, never both. */
export const MatchingJob = z.union([
  z.object({ requirementId: z.string().uuid() }),
  z.object({ propertyId: z.string().uuid() }),
]);
export type MatchingJob = z.infer<typeof MatchingJob>;

@Injectable()
export class MatchingWorker {
  private readonly logger = new Logger(MatchingWorker.name);

  constructor(
    private readonly queue: QueueService,
    private readonly matching: MatchingService,
  ) {}

  async startWorking(): Promise<void> {
    await this.queue.boss.work<unknown>(
      QUEUES.matching,
      { batchSize: env.WORKER_BATCH_SIZE },
      async (jobs: Job<unknown>[]) => {
        for (const job of jobs) {
          const parsed = MatchingJob.safeParse(job.data);
          if (!parsed.success) {
            this.logger.error(`Discarding malformed matching job ${job.id}`);
            continue;
          }
          if ('requirementId' in parsed.data) {
            await this.matching.refresh(parsed.data.requirementId);
          } else {
            await this.matching.refreshForProperty(parsed.data.propertyId);
          }
        }
      },
    );
    this.logger.log(`Working queue "${QUEUES.matching}"`);
  }
}
