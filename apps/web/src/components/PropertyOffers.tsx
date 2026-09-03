import type { AuthUser, Offer, PropertyDetail, RequirementDetail } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { fetchRequirements } from '../lib/brokers';
import { fetchOffers, placeOffer } from '../lib/deals';
import { formatPrice } from '../lib/properties';
import { OfferThreads } from './OfferThreads';
import { Button, ErrorNote, fieldClass } from './ui';

/**
 * An offer needs a broker of record, and that comes from the requirement it is
 * placed against (FR-11). So the requirement is a required field, not a
 * convenience — without one the API cannot say whose introduction it was.
 */
function PlaceOfferForm({
  property,
  requirements,
  onPlaced,
}: {
  property: PropertyDetail;
  requirements: RequirementDetail[];
  onPlaced: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (requirements.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        No assigned {property.listingType.toLowerCase()} requirement to offer against — and that is
        what carries the broker of record.
      </p>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        setError(null);
        placeOffer({
          propertyId: property.id,
          requirementId: String(form.get('requirementId')),
          amount: Number(form.get('amount')),
          message: String(form.get('message') || '') || undefined,
        })
          .then(onPlaced)
          .catch((caught: unknown) =>
            setError(caught instanceof Error ? caught.message : 'That offer was refused'),
          )
          .finally(() => setBusy(false));
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="text-xs font-medium">Offer (₹)</span>
          <input
            name="amount"
            type="number"
            min={1}
            required
            defaultValue={property.expectedPrice}
            className={`${fieldClass} mt-1 block w-40`}
          />
        </label>
        <label className="block flex-1">
          <span className="text-xs font-medium">Against requirement</span>
          <select name="requirementId" className={`${fieldClass} mt-1 block w-full`}>
            {requirements.map((requirement) => (
              <option key={requirement.id} value={requirement.id}>
                {requirement.clientName} · up to {formatPrice(requirement.budgetMax)} ·{' '}
                {requirement.assignedBrokerName}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <input
          name="message"
          className={`${fieldClass} flex-1`}
          placeholder="Message to the owner (optional)"
        />
        <Button type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Make an offer'}
        </Button>
      </div>
      {error && <ErrorNote message={error} />}
    </form>
  );
}

/** FR-09 on the listing itself, where the price and the photos already are. */
export function PropertyOffers({
  property,
  user,
  onChanged,
}: {
  property: PropertyDetail;
  user: AuthUser;
  /** A first offer moves the listing to UNDER_NEGOTIATION behind our back. */
  onChanged: () => void;
}) {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [requirements, setRequirements] = useState<RequirementDetail[]>([]);
  const [error, setError] = useState<string | null>(null);

  const takingOffers = property.status === 'AVAILABLE' || property.status === 'UNDER_NEGOTIATION';
  const canPlace =
    takingOffers && (user.role === 'CLIENT' || user.role === 'BROKER' || user.role === 'ADMIN');

  const load = useCallback(async () => {
    try {
      setOffers(await fetchOffers(property.id));
      if (canPlace) {
        const page = await fetchRequirements();
        // A sale requirement against a rental listing is not an offer anyone
        // could act on, so it is not offered as a choice.
        setRequirements(
          page.items.filter(
            (item) =>
              item.assignedBrokerProfileId !== null && item.listingType === property.listingType,
          ),
        );
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load offers');
    }
  }, [property.id, property.listingType, canPlace]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    void load();
    onChanged();
  };

  return (
    <div>
      <h3 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Offers
      </h3>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {offers && (
        <div className="mt-2">
          <OfferThreads offers={offers} user={user} onChanged={refresh} />
        </div>
      )}

      {canPlace && (
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <PlaceOfferForm property={property} requirements={requirements} onPlaced={refresh} />
        </div>
      )}
    </div>
  );
}
