import type { AuthUser, PropertyStatus, PropertySummary } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { ListingDetail } from '../components/ListingDetail';
import { NewListingForm } from '../components/NewListingForm';
import { StatusBadge } from '../components/StatusBadge';
import { Button, Card, ErrorNote } from '../components/ui';
import { fetchProperties, formatPrice, STATUS_LABELS } from '../lib/properties';

type View = { name: 'list' } | { name: 'new' } | { name: 'detail'; id: string };

const STATUS_FILTERS: (PropertyStatus | '')[] = [
  '',
  'DRAFT',
  'PENDING_VERIFICATION',
  'REJECTED',
  'AVAILABLE',
  'UNDER_NEGOTIATION',
  'BOOKED',
  'SOLD',
  'RENTED',
  'WITHDRAWN',
];

export function ListingsPage({ user }: { user: AuthUser }) {
  const [view, setView] = useState<View>({ name: 'list' });
  const [items, setItems] = useState<PropertySummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<PropertyStatus | ''>('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const page = await fetchProperties(status ? { status } : {});
      setItems(page.items);
      setTotal(page.total);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load listings');
    }
  }, [status]);

  useEffect(() => {
    if (view.name === 'list') void load();
  }, [load, view]);

  if (view.name === 'new') {
    return (
      <NewListingForm
        onCreated={(id) => setView({ name: 'detail', id })}
        onCancel={() => setView({ name: 'list' })}
      />
    );
  }

  if (view.name === 'detail') {
    return (
      <ListingDetail propertyId={view.id} user={user} onBack={() => setView({ name: 'list' })} />
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {user.role === 'OWNER' ? 'My listings' : 'Listings'}
          {items && ` · ${total}`}
        </h2>
        <div className="flex items-center gap-3">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as PropertyStatus | '')}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {STATUS_FILTERS.map((value) => (
              <option key={value || 'all'} value={value}>
                {value ? STATUS_LABELS[value] : 'All statuses'}
              </option>
            ))}
          </select>
          {user.role === 'OWNER' && (
            <Button onClick={() => setView({ name: 'new' })}>New listing</Button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {items && items.length === 0 && (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          {user.role === 'OWNER'
            ? 'No listings yet. Create one to get started.'
            : 'Nothing matches that filter.'}
        </p>
      )}

      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {items?.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setView({ name: 'detail', id: item.id })}
              className="flex w-full flex-wrap items-center justify-between gap-3 py-4 text-left hover:opacity-80"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{item.title}</span>
                <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
                  {item.locality.name}, {item.locality.city}
                  {item.bhk !== null && ` · ${item.bhk} BHK`}
                  {item.carpetAreaSqft !== null && ` · ${item.carpetAreaSqft} sqft`}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-4">
                <span className="font-medium tabular-nums">{formatPrice(item.expectedPrice)}</span>
                <StatusBadge status={item.status} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
