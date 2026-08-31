import { Global, Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchIndexService } from './search-index.service';
import { SearchService } from './search.service';
import { SearchSyncWorker } from './search-sync.worker';

@Global()
@Module({
  controllers: [SearchController],
  providers: [SearchIndexService, SearchService, SearchSyncWorker],
  exports: [SearchIndexService, SearchService, SearchSyncWorker],
})
export class SearchModule {}
