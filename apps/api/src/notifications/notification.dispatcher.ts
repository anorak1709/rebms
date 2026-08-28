import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Job } from 'pg-boss';
import { env } from '../config/env';
import { resolveChannels } from '../domain/notification-policy';
import { QUEUES } from '../jobs/queues';
import { QueueService } from '../jobs/queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { NOTIFICATION_SENDERS, NotificationSender } from './channels/channel';
import { NotificationJob } from './notification-job';

/**
 * Consumes the notification queue. Runs in the worker process, not the API —
 * `startWorking` is called from worker.ts only.
 */
@Injectable()
export class NotificationDispatcher {
  private readonly logger = new Logger(NotificationDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    @Inject(NOTIFICATION_SENDERS) private readonly senders: NotificationSender[],
  ) {}

  async startWorking(): Promise<void> {
    await this.queue.boss.work<unknown>(
      QUEUES.notifications,
      { batchSize: env.WORKER_BATCH_SIZE },
      async (jobs: Job<unknown>[]) => {
        for (const job of jobs) {
          await this.handle(job);
        }
      },
    );
    this.logger.log(`Working queue "${QUEUES.notifications}"`);
  }

  private async handle(job: Job<unknown>): Promise<void> {
    const parsed = NotificationJob.safeParse(job.data);
    if (!parsed.success) {
      // Malformed payloads are dropped, not retried: replaying them forever
      // would block the queue behind a message that can never succeed.
      this.logger.error(`Discarding malformed job ${job.id}: ${parsed.error.message}`);
      return;
    }
    const payload = parsed.data;

    const user = await this.prisma.client.user.findUnique({
      where: { id: payload.userId },
      include: { notificationPreferences: true },
    });
    if (!user) {
      this.logger.warn(`Recipient ${payload.userId} no longer exists; dropping notification`);
      return;
    }

    const outbound = {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      event: payload.event,
      title: payload.title,
      body: payload.body,
      data: payload.data,
    };

    for (const channel of resolveChannels(payload.event, user.notificationPreferences)) {
      const sender = this.senders.find((candidate) => candidate.channel === channel);
      if (!sender) {
        this.logger.error(`No sender registered for channel ${channel}`);
        continue;
      }

      if (channel === 'IN_APP') {
        // The inbox row is the notification. If it cannot be written the job
        // must be retried, so this failure is allowed to propagate.
        await sender.deliver(outbound);
        continue;
      }

      // Outbound channels are logged-and-swallowed rather than retried.
      //
      // Retrying the job would re-run the IN_APP write and duplicate the user's
      // inbox entry. Per-channel retry needs a delivery-attempt table to make
      // each channel independently idempotent; that is a deliberate omission
      // here, recorded in the README rather than pretended away.
      try {
        await sender.deliver(outbound);
      } catch (error) {
        this.logger.error(
          `Delivery on ${channel} failed for user ${user.id}: ` +
            (error instanceof Error ? error.message : String(error)),
        );
      }
    }
  }
}
