import type { AuthUser, PropertySummary } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { ListingDetail } from '../components/ListingDetail';
import { Card, ErrorNote } from '../components/ui';
import { fetchProperties, formatPrice } from '../lib/properties';

/**
 * FR-03. The queue of listings awaiting an administrator's decision — the
 * document review happens inside the detail view.
 */
export function VerificationPage({ user }: { user: AuthUser }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [items, setItems] = useState<PropertySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const page = await fetchProperties({ status: 'PENDING_VERIFICATION' });
      setItems(page.items);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the queue');
    }
  }, []);

  useEffect(() => {
    if (!selected) void load();
  }, [load, selected]);

  if (selected) {
    return (
      <ListingDetail
        propertyId={selected}
        user={user}
        onBack={() => setSelected(null)}
        onChanged={() => void load()}
      />
    );
  }

  return (
    <Card>
      <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Awaiting verification{items && ` · ${items.length}`}
      </h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Open a listing to review its ownership document, then approve it or reject it with remarks.
      </p>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {items && items.length === 0 && (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          The queue is empty. Nothing is waiting on a decision.
        </p>
      )}

      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {items?.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setSelected(item.id)}
              className="flex w-full flex-wrap items-center justify-between gap-3 py-4 text-left hover:opacity-80"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{item.title}</span>
                <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
                  {item.locality.name}, {item.locality.city} · submitted{' '}
                  {new Date(item.updatedAt).toLocaleDateString()}
                </span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {formatPrice(item.expectedPrice)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
