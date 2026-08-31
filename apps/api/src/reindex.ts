import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SearchIndexService } from './search/search-index.service';

/**
 * Rebuilds the search index from Postgres.
 *
 * The index is derived and disposable (ADR-0004), so this is always safe to
 * run — after a schema change, after a Meilisearch wipe, or when the nightly
 * reconciliation finds a count mismatch.
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  const started = Date.now();
  const count = await app.get(SearchIndexService).reindexAll();
  Logger.log(
    `Reindexed ${count} listings in ${((Date.now() - started) / 1000).toFixed(1)}s`,
    'Reindex',
  );

  await app.close();
  process.exit(0);
}

void main();
