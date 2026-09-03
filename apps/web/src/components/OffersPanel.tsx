import type { AuthUser, Deal, Offer } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { fetchDeals, fetchOffers } from '../lib/deals';
import { OfferThreads } from './OfferThreads';
import { ErrorNote } from './ui';

/** Every negotiation the caller is a party to, newest movement first. */
export function OffersPanel({ user }: { user: AuthUser }) {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [liveOnly, setLiveOnly] = useState(true);

  const load = useCallback(async () => {
    try {
      const [nextOffers, nextDeals] = await Promise.all([fetchOffers(), fetchDeals()]);
      setOffers(nextOffers);
      setDeals(nextDeals);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load offers');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // A thread is live while its newest offer is still answerable; filtering the
  // offers themselves would tear a thread in half, so filter by property.
  const liveProperties = new Set(
    offers?.filter((offer) => offer.availableActions.length > 0).map((offer) => offer.propertyId),
  );
  const shown =
    liveOnly && offers ? offers.filter((offer) => liveProperties.has(offer.propertyId)) : offers;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Negotiations
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={liveOnly}
            onChange={(event) => setLiveOnly(event.target.checked)}
          />
          Needing a reply only
        </label>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {shown && (
        <div className="mt-2">
          <OfferThreads
            offers={shown}
            user={user}
            onChanged={() => void load()}
            showProperty
            bookedOfferIds={new Set(deals.map((deal) => deal.offerId))}
          />
        </div>
      )}
    </div>
  );
}
