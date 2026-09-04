import type { AuthUser, Deal } from '@rebms/shared';
import { motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import {
  acknowledgeDeal,
  completeDeal,
  fetchDeals,
  DEAL_LABELS,
  DEAL_TONES,
  generateAgreement,
  openAgreement,
} from '../lib/deals';
import { listContainer, listItem } from '../lib/motion';
import { formatPrice } from '../lib/properties';
import { Button, ErrorNote, StatusChip } from './ui';

function Ack({ label, at }: { label: string; at: string | null }) {
  return (
    <span className={at ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
      {at ? '✓' : '○'} {label}
      {at && ` · ${new Date(at).toLocaleDateString()}`}
    </span>
  );
}

function DealActions({
  deal,
  user,
  onChanged,
}: {
  deal: Deal;
  user: AuthUser;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  const isBrokerSide = user.role === 'BROKER' || user.role === 'ADMIN';
  const signed = user.role === 'OWNER' ? deal.ownerAcknowledgedAt : deal.clientAcknowledgedAt;
  const isSignatory = user.role === 'OWNER' || deal.clientId === user.id;
  // Regeneration is refused once either side has acknowledged, so the button
  // disappears at the same point the API stops allowing it.
  const canGenerate = isBrokerSide && !deal.clientAcknowledgedAt && !deal.ownerAcknowledgedAt;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {canGenerate && (
        <Button disabled={busy} onClick={() => void run(() => generateAgreement(deal.id))}>
          {deal.agreementGeneratedAt ? 'Regenerate agreement' : 'Generate agreement'}
        </Button>
      )}
      {deal.agreementGeneratedAt && (
        <Button variant="ghost" onClick={() => void openAgreement(deal.id)}>
          View agreement
        </Button>
      )}
      {deal.agreementGeneratedAt && isSignatory && !signed && (
        <Button disabled={busy} onClick={() => void run(() => acknowledgeDeal(deal.id))}>
          Acknowledge
        </Button>
      )}
      {isBrokerSide && deal.status === 'ACKNOWLEDGED' && (
        <Button disabled={busy} onClick={() => void run(() => completeDeal(deal.id))}>
          Close deal
        </Button>
      )}
      {error && <ErrorNote message={error} />}
    </div>
  );
}

export function DealsPanel({ user }: { user: AuthUser }) {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDeals(await fetchDeals());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load deals');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
        Bookings{deals && ` · ${deals.length}`}
      </h2>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {deals?.length === 0 && (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          Nothing booked yet. A booking starts from an accepted offer.
        </p>
      )}

      <motion.ul
        variants={listContainer}
        initial="hidden"
        animate="show"
        className="mt-2 divide-y divide-slate-100 dark:divide-slate-800"
      >
        {deals?.map((deal) => (
          <motion.li key={deal.id} variants={listItem} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold">{deal.propertyTitle}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {deal.clientName} · {deal.brokerName}
                </p>
              </div>
              <StatusChip label={DEAL_LABELS[deal.status]} tone={DEAL_TONES[deal.status]} />
            </div>

            <p className="mt-2.5 text-xs">
              <span className="tnum font-display text-2xl font-extrabold tracking-tight">
                {formatPrice(deal.agreedAmount)}
              </span>
              <span className="ml-2 text-slate-600 dark:text-slate-400">
                token {formatPrice(deal.tokenAmount)} paid{' '}
                {new Date(deal.tokenPaidAt).toLocaleDateString()}
              </span>
            </p>

            {deal.agreementGeneratedAt && (
              <p className="mt-1 flex flex-wrap gap-x-4 text-xs">
                <Ack label="Client" at={deal.clientAcknowledgedAt} />
                <Ack label="Owner" at={deal.ownerAcknowledgedAt} />
                {deal.templateName && (
                  <span className="text-slate-500 dark:text-slate-400">{deal.templateName}</span>
                )}
              </p>
            )}

            <DealActions deal={deal} user={user} onChanged={() => void load()} />
          </motion.li>
        ))}
      </motion.ul>
    </div>
  );
}
