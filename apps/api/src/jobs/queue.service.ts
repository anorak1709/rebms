import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { env } from '../config/env';
import { QUEUES, type QueueName } from './queues';

/**
 * Owns the pg-boss lifecycle. Both the API (which enqueues) and the worker
 * (which consumes) hold one of these — see ADR-0005 for why the queue lives in
 * Postgres rather than in a second datastore.
 */
@Injectable()
export class QueueService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(QueueService.name);

  readonly boss = new PgBoss({
    connectionString: env.QUEUE_DATABASE_URL ?? env.DATABASE_URL,
    schema: env.QUEUE_SCHEMA,
    // The schema is provisioned by the pgboss_schema migration, and the
    // application role deliberately has no CREATE privilege on the database.
    //
    // This flag is load-bearing, not tidiness: `CREATE SCHEMA IF NOT EXISTS`
    // checks that privilege *before* it checks whether the schema exists, so
    // pg-boss fails at boot without it even though the schema is already there
    // and it can freely create its own tables inside it.
    createSchema: false,
  });

  async onModuleInit(): Promise<void> {
    this.boss.on('error', (error: Error) => this.logger.error('pg-boss error', error));
    await this.boss.start();

    for (const name of Object.values(QUEUES)) {
      // Idempotent in principle, but two instances booting together race.
      try {
        await this.boss.createQueue(name);
      } catch (error) {
        this.logger.debug(
          `Queue ${name} already present: ${error instanceof Error ? error.message : error}`,
        );
      }
    }

    this.logger.log(`Queue ready on schema "${env.QUEUE_SCHEMA}"`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.boss.stop({ graceful: true });
  }

  /**
   * A job the clock enqueues rather than a user action. pg-boss keeps the
   * schedule in Postgres, so it survives a restart and does not fire twice
   * when a second worker is running — which a bare setInterval in each
   * container would.
   */
  async schedule(name: QueueName, cron: string): Promise<void> {
    await this.boss.schedule(name, cron, {}, { tz: 'Asia/Kolkata' });
    this.logger.log(`Scheduled ${name} at "${cron}" (Asia/Kolkata)`);
  }

  publish(name: QueueName, data: object): Promise<string | null> {
    return this.boss.send(name, data, {
      retryLimit: 5,
      retryDelay: 5,
      retryBackoff: true,
    });
  }
}
