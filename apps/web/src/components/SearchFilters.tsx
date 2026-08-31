import type { SearchFacets } from '@rebms/shared';
import { FACET_ORDER, humanise, type FacetKey, type SearchParams } from '../lib/search';

/**
 * Filters driven by the facet counts the search engine returned, rather than by
 * a hard-coded list. A value with no matches is not offered, so the UI cannot
 * lead someone into an empty result set.
 */
export function SearchFilters({
  facets,
  params,
  onChange,
}: {
  facets: SearchFacets;
  params: SearchParams;
  onChange: (next: SearchParams) => void;
}) {
  function toggle(key: FacetKey, value: string) {
    const current = params[key];
    const parsed = key === 'bhk' ? Number(value) : value;
    onChange({ ...params, [key]: current === parsed ? undefined : parsed, page: 1 });
  }

  const cityEntries = Object.entries(facets.city).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      {cityEntries.length > 0 && (
        <fieldset>
          <legend className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            City
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {cityEntries.slice(0, 8).map(([value, count]) => (
              <FacetChip
                key={value}
                label={value}
                count={count}
                active={params.city === value}
                onClick={() =>
                  onChange({
                    ...params,
                    city: params.city === value ? undefined : value,
                    page: 1,
                  })
                }
              />
            ))}
          </div>
        </fieldset>
      )}

      {FACET_ORDER.map(({ key, label }) => {
        const entries = Object.entries(facets[key]).sort((a, b) => {
          if (key === 'bhk') return Number(a[0]) - Number(b[0]);
          return b[1] - a[1];
        });
        if (entries.length === 0) return null;

        return (
          <fieldset key={key}>
            <legend className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {label}
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {entries.map(([value, count]) => (
                <FacetChip
                  key={value}
                  label={key === 'bhk' ? `${value} BHK` : humanise(value)}
                  count={count}
                  active={String(params[key] ?? '') === value}
                  onClick={() => toggle(key, value)}
                />
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function FacetChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
        active
          ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
          : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
    >
      {label}
      <span className={active ? 'ml-1.5 opacity-70' : 'ml-1.5 text-slate-400'}>
        {count.toLocaleString('en-IN')}
      </span>
    </button>
  );
}
