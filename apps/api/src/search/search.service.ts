import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type { SearchFacets, SearchHit, SearchQuery, SearchResponse } from '@rebms/shared';
import { buildSearchFilters, PUBLIC_STATUSES, SORT_EXPRESSIONS } from '../domain/search-filters';
import { PrismaService } from '../prisma/prisma.service';
import type { PropertyDocument } from './search-document';
import { SearchIndexService } from './search-index.service';

const FACET_FIELDS = ['city', 'propertyType', 'bhk', 'furnishing', 'possessionStatus'];

const EMPTY_FACETS: SearchFacets = {
  city: {},
  propertyType: {},
  bhk: {},
  furnishing: {},
  possessionStatus: {},
};

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly index: SearchIndexService,
  ) {}

  /**
   * Meilisearch answers, and Postgres answers when it cannot.
   *
   * ADR-0004 makes the index derived and disposable, so losing it degrades the
   * experience — no typo tolerance, no facets — rather than breaking search.
   * The response says which engine ran, so a silent degradation is visible.
   */
  async search(query: SearchQuery): Promise<SearchResponse> {
    const startedAt = performance.now();
    try {
      const result = await this.viaMeilisearch(query);
      return { ...result, tookMs: Math.round(performance.now() - startedAt) };
    } catch (error) {
      this.logger.warn(
        `Search index unavailable, falling back to Postgres: ${
          error instanceof Error ? error.message : error
        }`,
      );
      const result = await this.viaPostgres(query);
      return { ...result, tookMs: Math.round(performance.now() - startedAt) };
    }
  }

  private async viaMeilisearch(query: SearchQuery): Promise<Omit<SearchResponse, 'tookMs'>> {
    const result = await this.index.index.search<PropertyDocument>(query.q ?? '', {
      filter: buildSearchFilters(query),
      facets: FACET_FIELDS,
      sort: SORT_EXPRESSIONS[query.sort],
      // page/hitsPerPage puts Meilisearch in exhaustive pagination mode, which
      // returns an exact totalHits rather than an estimate.
      page: query.page,
      hitsPerPage: query.pageSize,
    });

    // Passing page/hitsPerPage puts Meilisearch into finite pagination, which
    // returns an exact `totalHits` instead of an estimate. The client's return
    // type is a union across both modes and does not narrow on those arguments.
    const paginated = result as typeof result & { totalHits?: number };

    const distribution = result.facetDistribution ?? {};
    return {
      hits: result.hits.map(fromDocument),
      total: paginated.totalHits ?? result.hits.length,
      page: query.page,
      pageSize: query.pageSize,
      facets: {
        city: distribution.city ?? {},
        propertyType: distribution.propertyType ?? {},
        bhk: distribution.bhk ?? {},
        furnishing: distribution.furnishing ?? {},
        possessionStatus: distribution.possessionStatus ?? {},
      },
      engine: 'meilisearch',
    };
  }

  private async viaPostgres(query: SearchQuery): Promise<Omit<SearchResponse, 'tookMs'>> {
    // Radius is resolved first, through the GiST index on the geography column.
    //
    // Deliberately unbounded. An earlier version capped this at 5,000 ids and
    // silently returned fewer results than the index did for the same query —
    // a fallback that quietly disagrees with the primary engine is worse than
    // one that is merely slower. Materialising the id set costs memory on a
    // path that only runs while the index is down.
    let withinRadius: string[] | undefined;
    if (query.lat !== undefined && query.lng !== undefined && query.radiusMetres !== undefined) {
      const rows = await this.prisma.client.$queryRaw<{ id: string }[]>`
        SELECT id FROM properties
        WHERE coordinates IS NOT NULL
          AND status IN ('AVAILABLE', 'UNDER_NEGOTIATION')
          AND ST_DWithin(
            coordinates,
            ST_SetSRID(ST_MakePoint(${query.lng}::float8, ${query.lat}::float8), 4326)::geography,
            ${query.radiusMetres}::float8
          )`;
      withinRadius = rows.map((row) => row.id);
    }

    const where: Prisma.PropertyWhereInput = {
      status: { in: [...PUBLIC_STATUSES] },
      ...(withinRadius ? { id: { in: withinRadius } } : {}),
      // Each word must appear somewhere, rather than the whole phrase appearing
      // verbatim in the title. Without this, "sunlit villa" matched nothing at
      // all while the index returned ten thousand hits — the fallback looked
      // like an empty catalogue.
      ...(query.q
        ? {
            AND: query.q
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 6)
              .map((term) => ({
                OR: [
                  { title: { contains: term, mode: 'insensitive' as const } },
                  { description: { contains: term, mode: 'insensitive' as const } },
                  { locality: { name: { contains: term, mode: 'insensitive' as const } } },
                ],
              })),
          }
        : {}),
      ...(query.localityId ? { localityId: query.localityId } : {}),
      ...(query.city ? { locality: { city: query.city } } : {}),
      ...(query.listingType ? { listingType: query.listingType } : {}),
      ...(query.propertyType ? { propertyType: query.propertyType } : {}),
      ...(query.furnishing ? { furnishing: query.furnishing } : {}),
      ...(query.possessionStatus ? { possessionStatus: query.possessionStatus } : {}),
      ...(query.bhk !== undefined ? { bhk: query.bhk } : {}),
      ...(query.minArea !== undefined ? { carpetAreaSqft: { gte: query.minArea } } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            expectedPrice: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
    };

    const orderBy: Prisma.PropertyOrderByWithRelationInput =
      query.sort === 'price_asc'
        ? { expectedPrice: 'asc' }
        : query.sort === 'price_desc'
          ? { expectedPrice: 'desc' }
          : query.sort === 'area_desc'
            ? { carpetAreaSqft: 'desc' }
            : { publishedAt: 'desc' };

    const [total, rows] = await this.prisma.client.$transaction([
      this.prisma.client.property.count({ where }),
      this.prisma.client.property.findMany({
        where,
        include: { locality: true },
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      hits: rows.map((row) => ({
        id: row.id,
        title: row.title,
        listingType: row.listingType,
        propertyType: row.propertyType,
        bhk: row.bhk,
        carpetAreaSqft: row.carpetAreaSqft,
        expectedPrice: row.expectedPrice.toString(),
        furnishing: row.furnishing,
        possessionStatus: row.possessionStatus,
        localityName: row.locality.name,
        city: row.locality.city,
        status: row.status,
        latitude: row.latitude ? Number(row.latitude) : null,
        longitude: row.longitude ? Number(row.longitude) : null,
        publishedAt: row.publishedAt?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      // The fallback does not compute facets: five extra grouped counts on the
      // hot path is the wrong trade when the index is already down.
      facets: EMPTY_FACETS,
      engine: 'postgres',
    };
  }
}

function fromDocument(document: PropertyDocument): SearchHit {
  return {
    id: document.id,
    title: document.title,
    listingType: document.listingType as SearchHit['listingType'],
    propertyType: document.propertyType as SearchHit['propertyType'],
    bhk: document.bhk,
    carpetAreaSqft: document.carpetAreaSqft,
    expectedPrice: document.expectedPrice,
    furnishing: document.furnishing as SearchHit['furnishing'],
    possessionStatus: document.possessionStatus as SearchHit['possessionStatus'],
    localityName: document.localityName,
    city: document.city,
    status: document.status as SearchHit['status'],
    latitude: document._geo?.lat ?? null,
    longitude: document._geo?.lng ?? null,
    publishedAt: document.publishedAt,
  };
}
