import type { AuthUser } from '@rebms/shared';
import { useState } from 'react';
import { DealsPanel } from '../components/DealsPanel';
import { InvoicesPanel } from '../components/InvoicesPanel';
import { OffersPanel } from '../components/OffersPanel';
import { Card } from '../components/ui';

type Tab = 'offers' | 'deals' | 'invoices';

/**
 * Offers, bookings and invoices are one story told in three acts, so they sit
 * behind one tab rather than three — the top nav is already nine wide.
 */
export function DealsPage({ user }: { user: AuthUser }) {
  const [tab, setTab] = useState<Tab>('offers');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'offers', label: 'Offers' },
    { id: 'deals', label: 'Bookings' },
    // A client has no commission to see; the API says so too.
    ...(user.role === 'ADMIN' || user.role === 'BROKER'
      ? [{ id: 'invoices' as const, label: 'Invoices' }]
      : []),
  ];

  return (
    <Card>
      <div className="-mt-2 mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 pb-2 text-sm transition-colors ${
              tab === item.id
                ? 'border-slate-900 font-medium dark:border-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'offers' && <OffersPanel user={user} />}
      {tab === 'deals' && <DealsPanel user={user} />}
      {tab === 'invoices' && <InvoicesPanel user={user} />}
    </Card>
  );
}
