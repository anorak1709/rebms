import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NotificationDispatcher } from './notifications/notification.dispatcher';
import { SearchSyncWorker } from './search/search-sync.worker';

/**
 * The worker entrypoint. Same image and same modules as the API, different
 * process — see ADR-0005. It serves no HTTP; it consumes queues.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  app.enableShutdownHooks();

  await app.get(NotificationDispatcher).startWorking();
  await app.get(SearchSyncWorker).startWorking();
  Logger.log('REBMS worker running', 'Bootstrap');
}

void bootstrap();
