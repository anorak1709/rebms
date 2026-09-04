import type { AuthUser, PropertyStatus, PropertySummary } from '@rebms/shared';
import { motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { ListingDetail } from '../components/ListingDetail';
import { NewListingForm } from '../components/NewListingForm';
import { PropertyCard } from '../components/PropertyCard';
import {
  Button,
  Card,
  EmptyState,
  ErrorNote,
  SectionHeading,
  Skeleton,
  fieldClass,
} from '../components/ui';
import { listContainer } from '../lib/motion';
import { fetchProperties, STATUS_LABELS } from '../lib/properties';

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
      <SectionHeading
        action={
          <div className="flex items-center gap-3">
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as PropertyStatus | '')}
              className={fieldClass}
              aria-label="Filter by status"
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
        }
      >
        {user.role === 'OWNER' ? 'My listings' : 'Listings'}
        {items && ` · ${total.toLocaleString('en-IN')}`}
      </SectionHeading>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {!items && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-40" />
          ))}
        </div>
      )}

      {items?.length === 0 && (
        <div className="mt-5">
          <EmptyState
            title={user.role === 'OWNER' ? 'No listings yet' : 'Nothing matches that filter'}
            action={
              user.role === 'OWNER' ? (
                <Button onClick={() => setView({ name: 'new' })}>Create your first listing</Button>
              ) : undefined
            }
          >
            {user.role === 'OWNER'
              ? 'Add a property, attach the ownership proof, and send it for verification.'
              : 'Try a different status, or clear the filter to see everything.'}
          </EmptyState>
        </div>
      )}

      {items && items.length > 0 && (
        <motion.div
          variants={listContainer}
          initial="hidden"
          animate="show"
          className="mt-5 grid gap-4 sm:grid-cols-2"
        >
          {items.map((item) => (
            <PropertyCard
              key={item.id}
              property={item}
              onOpen={() => setView({ name: 'detail', id: item.id })}
            />
          ))}
        </motion.div>
      )}
    </Card>
  );
}
