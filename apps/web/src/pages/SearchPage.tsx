import { PropertySort, type AuthUser, type SearchResponse } from '@rebms/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListingDetail } from '../components/ListingDetail';
import { PropertyMap } from '../components/PropertyMap';
import { SearchFilters } from '../components/SearchFilters';
import { StatusBadge } from '../components/StatusBadge';
import { Button, Card, ErrorNote } from '../components/ui';
import { formatPrice } from '../lib/properties';
import { searchProperties, type SearchParams } from '../lib/search';

const SORT_LABELS: Record<string, string> = {
  relevance: 'Best match',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  newest: 'Newest first',
  area_desc: 'Largest first',
};

const EMPTY: SearchParams = { page: 1, pageSize: 20, sort: 'relevance' };

export function SearchPage({ user }: { user: AuthUser }) {
  const [params, setParams] = useState<SearchParams>(EMPTY);
  /** The listing being read. Search state stays mounted underneath it. */
  const [detailId, setDetailId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(true);
  const [busy, setBusy] = useState(false);

  // Guards against an earlier request resolving after a later one and
  // overwriting fresher results.
  const requestId = useRef(0);

  const run = useCallback(async (next: SearchParams) => {
    const id = ++requestId.current;
    setBusy(true);
    try {
      const response = await searchProperties(next);
      if (id !== requestId.current) return;
      setResult(response);
      setError(null);
    } catch (caught) {
      if (id !== requestId.current) return;
      setError(caught instanceof Error ? caught.message : 'Search failed');
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run(params);
  }, [params, run]);

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setParams((current) =>
        (current.q ?? '') === text ? current : { ...current, q: text || undefined, page: 1 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  const activeFilters = useMemo(
    () =>
      Object.entries(params).filter(
        ([key, value]) => value !== undefined && !['page', 'pageSize', 'sort', 'q'].includes(key),
      ),
    [params],
  );

  const totalPages = result ? Math.max(1, Math.ceil(result.total / (params.pageSize ?? 20))) : 1;

  // Returning lands back on the same page of the same search: this component
  // stays mounted, so the query, filters and results are still in state.
  if (detailId) {
    return (
      <ListingDetail
        propertyId={detailId}
        user={user}
        onBack={() => setDetailId(null)}
        onChanged={() => void run(params)}
        backLabel="Back to results"
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search by locality, city or description…"
            aria-label="Search listings"
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <select
            value={params.sort ?? 'relevance'}
            onChange={(event) =>
              setParams({
                ...params,
                sort: event.target.value as SearchParams['sort'],
                page: 1,
              })
            }
            className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {PropertySort.options.map((option) => (
              <option key={option} value={option}>
                {SORT_LABELS[option]}
              </option>
            ))}
          </select>
          <Button variant="ghost" onClick={() => setShowMap((value) => !value)}>
            {showMap ? 'Hide map' : 'Show map'}
          </Button>
        </div>

        {result && (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {result.total.toLocaleString('en-IN')}
            </span>{' '}
            listings · {result.tookMs} ms
            {result.engine === 'postgres' && (
              <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                search index unavailable — showing fallback results
              </span>
            )}
            {activeFilters.length > 0 && (
              <button
                type="button"
                onClick={() => setParams({ ...EMPTY, q: params.q })}
                className="ml-3 underline underline-offset-4"
              >
                Clear {activeFilters.length} filter{activeFilters.length > 1 ? 's' : ''}
              </button>
            )}
          </p>
        )}

        {error && (
          <div className="mt-3">
            <ErrorNote message={error} />
          </div>
        )}
      </Card>

      {showMap && result && (
        <PropertyMap
          hits={result.hits}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onSearchArea={(area) => setParams({ ...params, ...area, page: 1 })}
          followResults={params.radiusMetres === undefined}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <Card className="h-fit">
          {result ? (
            <SearchFilters facets={result.facets} params={params} onChange={setParams} />
          ) : (
            <p className="text-sm text-slate-500">Loading filters…</p>
          )}
        </Card>

        <Card>
          {result && result.hits.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nothing matches those filters. Try clearing one.
            </p>
          )}

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {result?.hits.map((hit) => (
              <li key={hit.id}>
                <button
                  type="button"
                  onMouseEnter={() => setSelectedId(hit.id)}
                  onFocus={() => setSelectedId(hit.id)}
                  onClick={() => setDetailId(hit.id)}
                  aria-label={`Open ${hit.title}`}
                  className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-4 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800/50 ${
                    selectedId === hit.id ? 'bg-slate-50 dark:bg-slate-800/50' : ''
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{hit.title}</span>
                    <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
                      {hit.localityName}, {hit.city}
                      {hit.bhk !== null && ` · ${hit.bhk} BHK`}
                      {hit.carpetAreaSqft !== null && ` · ${hit.carpetAreaSqft} sqft`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="font-medium tabular-nums">
                      {formatPrice(hit.expectedPrice)}
                    </span>
                    <StatusBadge status={hit.status} />
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {result && result.total > 0 && (
            <div className="mt-4 flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                variant="ghost"
                disabled={busy || (params.page ?? 1) <= 1}
                onClick={() => setParams({ ...params, page: (params.page ?? 1) - 1 })}
              >
                Previous
              </Button>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                Page {params.page ?? 1} of {totalPages.toLocaleString('en-IN')}
              </span>
              <Button
                variant="ghost"
                disabled={busy || (params.page ?? 1) >= totalPages}
                onClick={() => setParams({ ...params, page: (params.page ?? 1) + 1 })}
              >
                Next
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
