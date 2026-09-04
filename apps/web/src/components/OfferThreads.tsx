import type { AuthUser, Offer, OfferAction } from '@rebms/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import {
  OFFER_ACTION_LABELS,
  OFFER_LABELS,
  OFFER_TONES,
  recordDeal,
  respondToOffer,
} from '../lib/deals';
import { listContainer, listItem, panelVariants } from '../lib/motion';
import { formatPrice } from '../lib/properties';
import { Button, ErrorNote, StatusChip, fieldClass } from './ui';

/**
 * Offers form chains: a counter is a new offer pointing at the one it answers,
 * never an edit, so the whole negotiation is readable after the fact (FR-09).
 */
type Thread = { rootId: string; offers: Offer[]; last: Offer };

function threadsOf(offers: Offer[]): Thread[] {
  const byId = new Map(offers.map((offer) => [offer.id, offer]));
  const grouped = new Map<string, Offer[]>();

  for (const offer of offers) {
    let root = offer;
    while (root.parentOfferId && byId.has(root.parentOfferId)) {
      root = byId.get(root.parentOfferId)!;
    }
    grouped.set(root.id, [...(grouped.get(root.id) ?? []), offer]);
  }

  const at = (offer: Offer) => Date.parse(offer.createdAt);
  return [...grouped.entries()]
    .map(([rootId, thread]) => {
      const ordered = [...thread].sort((a, b) => at(a) - at(b));
      // Every group was created by pushing an offer into it.
      return { rootId, offers: ordered, last: ordered[ordered.length - 1]! };
    })
    .sort((a, b) => at(b.last) - at(a.last));
}

function StatusPill({ offer }: { offer: Offer }) {
  return <StatusChip label={OFFER_LABELS[offer.status]} tone={OFFER_TONES[offer.status]} />;
}

/** Accept, reject and withdraw fire straight away; a counter needs a number. */
function OfferActions({ offer, onChanged }: { offer: Offer; onChanged: () => void }) {
  const [countering, setCountering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setCountering(false);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  const variantFor = (action: OfferAction) =>
    action === 'REJECT' || action === 'WITHDRAW'
      ? 'danger'
      : action === 'ACCEPT'
        ? 'primary'
        : 'ghost';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {countering ? (
        <motion.form
          key="countering"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run(() =>
              respondToOffer(offer.id, 'COUNTER', {
                amount: Number(form.get('amount')),
                message: String(form.get('message') || '') || undefined,
              }),
            );
          }}
        >
          <label className="block">
            <span className="text-xs font-medium">Counter at (₹)</span>
            <input
              name="amount"
              type="number"
              min={1}
              required
              autoFocus
              defaultValue={offer.amount}
              className={`${fieldClass} mt-1 block w-40`}
            />
          </label>
          <input
            name="message"
            className={`${fieldClass} flex-1`}
            placeholder="Message (optional)"
          />
          <Button type="submit" disabled={busy}>
            Send counter
          </Button>
          <Button variant="ghost" onClick={() => setCountering(false)}>
            Cancel
          </Button>
          {error && <ErrorNote message={error} />}
        </motion.form>
      ) : (
        <motion.div
          key="actions"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-2 flex flex-wrap gap-2"
        >
          {offer.availableActions.map((action) =>
            action === 'COUNTER' ? (
              <Button
                key={action}
                variant="ghost"
                disabled={busy}
                onClick={() => setCountering(true)}
              >
                Counter
              </Button>
            ) : (
              <Button
                key={action}
                variant={variantFor(action)}
                disabled={busy}
                onClick={() => void run(() => respondToOffer(offer.id, action))}
              >
                {OFFER_ACTION_LABELS[action]}
              </Button>
            ),
          )}
          {error && <ErrorNote message={error} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** FR-10 starts where FR-09 ends: an accepted offer becomes a booking. */
function BookingForm({ offer, onChanged }: { offer: Offer; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {open ? (
        <motion.form
          key="open"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const amount = Number(new FormData(event.currentTarget).get('tokenAmount'));
            setBusy(true);
            setError(null);
            recordDeal(offer.id, amount)
              .then(() => {
                setOpen(false);
                onChanged();
              })
              .catch((caught: unknown) =>
                setError(caught instanceof Error ? caught.message : 'That booking was refused'),
              )
              .finally(() => setBusy(false));
          }}
        >
          <label className="block">
            <span className="text-xs font-medium">Token received (₹)</span>
            <input
              name="tokenAmount"
              type="number"
              min={1}
              max={Number(offer.amount)}
              required
              autoFocus
              className={`${fieldClass} mt-1 block w-40`}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? 'Recording…' : 'Confirm booking'}
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          {error && <ErrorNote message={error} />}
        </motion.form>
      ) : (
        <motion.div
          key="closed"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-2"
        >
          <Button onClick={() => setOpen(true)}>Record booking</Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function OfferThreads({
  offers,
  user,
  onChanged,
  showProperty = false,
  bookedOfferIds,
}: {
  offers: Offer[];
  user: AuthUser;
  onChanged: () => void;
  showProperty?: boolean;
  /** Offers that already became a deal; omit to hide the booking action. */
  bookedOfferIds?: Set<string>;
}) {
  if (offers.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No offers yet.</p>;
  }

  const canBook = user.role === 'BROKER' || user.role === 'ADMIN';

  return (
    <motion.ul
      variants={listContainer}
      initial="hidden"
      animate="show"
      className="divide-y divide-slate-100 dark:divide-slate-800"
    >
      {threadsOf(offers).map(({ rootId, offers: thread, last }) => {
        return (
          <motion.li key={rootId} variants={listItem} className="py-4">
            {showProperty && (
              <p className="mb-3 text-sm font-bold">
                {last.propertyTitle}
                <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
                  {last.clientName} · {last.brokerName}
                </span>
              </p>
            )}

            <div className="space-y-2.5">
              {thread.map((offer) => (
                <motion.div
                  key={offer.id}
                  variants={listItem}
                  className={`max-w-[85%] rounded-xl px-4 py-3 ring-1 ring-inset ${
                    offer.party === 'CLIENT'
                      ? 'bg-sky-50 ring-sky-500/15 dark:bg-sky-950/40'
                      : 'ml-auto bg-amber-50 ring-amber-500/15 dark:bg-amber-950/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tnum font-display text-xl font-extrabold tracking-tight">
                      {formatPrice(offer.amount)}
                    </span>
                    <StatusPill offer={offer} />
                  </div>
                  <p className="mt-1 text-2xs text-slate-600 dark:text-slate-400">
                    {offer.party === 'CLIENT' ? 'Client side' : 'Owner side'} · {offer.placedByName}{' '}
                    · {new Date(offer.createdAt).toLocaleString()}
                  </p>
                  {offer.message && <p className="mt-1.5 text-sm">{offer.message}</p>}
                </motion.div>
              ))}
            </div>

            {last.availableActions.length > 0 && (
              <OfferActions offer={last} onChanged={onChanged} />
            )}
            {canBook &&
              bookedOfferIds &&
              last.status === 'ACCEPTED' &&
              !bookedOfferIds.has(last.id) && <BookingForm offer={last} onChanged={onChanged} />}
          </motion.li>
        );
      })}
    </motion.ul>
  );
}
