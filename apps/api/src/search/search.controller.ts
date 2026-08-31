import { Controller, Get, Query } from '@nestjs/common';
import { SearchQuery, type SearchResponse } from '@rebms/shared';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /**
   * Public by design: FR-03 makes verified listings publicly searchable, and
   * this endpoint can only ever return those. No caller identity is consulted,
   * which is exactly why the index must never contain a non-public listing.
   */
  @Public()
  @Get('properties')
  properties(
    @Query(new ZodValidationPipe(SearchQuery)) query: SearchQuery,
  ): Promise<SearchResponse> {
    return this.search.search(query);
  }
}
