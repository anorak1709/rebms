import { Injectable, Logger } from '@nestjs/common';
import { QueueService } from '../jobs/queue.service';
import { QUEUES } from '../jobs/queues';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { REVERIFICATION_IDLE_DAYS, needsReverification } from '../domain/property-status';
import { SearchIndexService } from '../search/search-index.service';

/**
 * FR-02's idle rule, finally on a clock: a listing that has sat untouched for
 * ninety days goes back into the verification queue rather than quietly
 * remaining public forever.
 *
 * The decision itself stays in `needsReverification`, which is pure and fully
 * tested; this only finds the candidates and applies the outcome.
 */
@Injectable()
export class ReverificationWorker {
  private readonly logger = new Logger(ReverificationWorker.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly notifications: NotificationsService,
    private readonly search: SearchIndexService,
  ) {}

  async startWorking(): Promise<void> {
    // 02:15 rather than midnight: every other nightly job in the world runs on
    // the hour, and this one competes with nothing for the database.
    await this.queue.schedule(QUEUES.reverification, '15 2 * * *');
    await this.queue.boss.work(QUEUES.reverification, async () => {
      await this.sweep();
    });
    this.logger.log('Re-verification sweep worker started');
  }

  /** Public so an administrator can trigger it, and so a test can call it. */
  async sweep(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - REVERIFICATION_IDLE_DAYS * 24 * 60 * 60 * 1000);

    // Filtered in SQL and then re-checked in the domain, so the query and the
    // rule cannot drift apart: the rule decides, the query only narrows.
    const candidates = await this.prisma.client.property.findMany({
      where: { status: 'AVAILABLE', lastActivityAt: { lte: cutoff } },
      select: { id: true, title: true, ownerId: true, status: true, lastActivityAt: true },
      take: 500,
    });

    let flagged = 0;
    for (const property of candidates) {
      if (!needsReverification(property.status, property.lastActivityAt, now)) continue;

      await this.prisma.client.property.update({
        where: { id: property.id },
        data: {
          status: 'PENDING_VERIFICATION',
          // Not touched: lastActivityAt is what made this listing a candidate,
          // and resetting it here would make the listing look freshly active.
          statusHistory: {
            create: {
              fromStatus: 'AVAILABLE',
              toStatus: 'PENDING_VERIFICATION',
              remarks: `Idle for ${REVERIFICATION_IDLE_DAYS} days — automatic re-verification`,
              // Null actor: the clock did this, not a person. The audit trail
              // reads better with an absent actor than with a fictional one.
              changedById: null,
            },
          },
        },
      });

      // It is no longer publicly searchable, so it leaves the index now rather
      // than at the next rebuild.
      await this.search.sync(property.id).catch((error: unknown) => {
        this.logger.warn(`Could not de-index ${property.id}: ${String(error)}`);
      });

      await this.notifications.notify({
        userId: property.ownerId,
        event: 'PROPERTY_STATUS_CHANGED',
        title: `"${property.title}" needs re-verification`,
        body: `It has had no activity for ${REVERIFICATION_IDLE_DAYS} days, so it has been taken out of search until an administrator reviews it again.`,
        data: { propertyId: property.id, reason: 'idle' },
      });

      flagged += 1;
    }

    if (flagged > 0) this.logger.log(`Flagged ${flagged} idle listing(s) for re-verification`);
    return flagged;
  }
}
