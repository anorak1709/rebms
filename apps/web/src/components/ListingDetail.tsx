import type { AuthUser, PropertyDetail, PropertyStatus } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { fetchProperty, formatPrice, STATUS_LABELS, transitionProperty } from '../lib/properties';
import { DocumentsPanel } from './DocumentsPanel';
import { ImagesPanel } from './ImagesPanel';
import { PropertyOffers } from './PropertyOffers';
import { StatusBadge } from './StatusBadge';
import { Button, Card, ErrorNote } from './ui';

/** Transitions that must carry an explanation before they are sent. */
const REQUIRES_REMARKS: PropertyStatus[] = ['REJECTED'];

function Field({ label, value }: { label: string; value: string | number | null }) {
  if (value === null || value === '') return null;
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm">{value}</dd>
    </div>
  );
}

export function ListingDetail({
  propertyId,
  user,
  onBack,
  onChanged,
  backLabel = 'Back to listings',
}: {
  propertyId: string;
  user: AuthUser;
  onBack: () => void;
  onChanged?: () => void;
  /** Says where back actually goes — search and the listings tab both open this. */
  backLabel?: string;
}) {
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PropertyStatus | null>(null);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setProperty(await fetchProperty(propertyId));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the listing');
    }
  }, [propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function applyTransition(to: PropertyStatus, note?: string) {
    setBusy(true);
    setError(null);
    try {
      setProperty(await transitionProperty(propertyId, to, note));
      setPending(null);
      setRemarks('');
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That change was refused');
    } finally {
      setBusy(false);
    }
  }

  if (error && !property) {
    return (
      <Card>
        <ErrorNote message={error} />
        <div className="mt-4">
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        </div>
      </Card>
    );
  }
  if (!property) {
    return <Card>Loading…</Card>;
  }

  const isOwner = property.ownerId === user.id;
  const canUpload = isOwner || user.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <Card>
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-slate-500 underline-offset-4 hover:underline dark:text-slate-400"
        >
          ← {backLabel}
        </button>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">{property.title}</h2>
          <StatusBadge status={property.status} />
        </div>

        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {property.locality.name}, {property.locality.city} · {property.addressLine} ·{' '}
          {property.pincode}
        </p>

        <p className="mt-4 text-2xl font-semibold">{formatPrice(property.expectedPrice)}</p>
        {property.description && (
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">{property.description}</p>
        )}

        {property.status === 'REJECTED' && property.rejectionRemarks && (
          <div className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            <span className="font-medium">Rejected:</span> {property.rejectionRemarks}
          </div>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <Field label="Listing" value={property.listingType} />
          <Field label="Type" value={property.propertyType.replace(/_/g, ' ')} />
          <Field label="BHK" value={property.bhk} />
          <Field
            label="Carpet area"
            value={property.carpetAreaSqft && `${property.carpetAreaSqft} sqft`}
          />
          <Field label="Furnishing" value={property.furnishing.replace(/_/g, ' ')} />
          <Field label="Possession" value={property.possessionStatus.replace(/_/g, ' ')} />
          <Field label="Mandate" value={property.mandateType.replace(/_/g, ' ')} />
          <Field label="RERA" value={property.reraNumber} />
          <Field
            label="Coordinates"
            value={property.latitude && `${property.latitude}, ${property.longitude}`}
          />
        </dl>
      </Card>

      <Card>
        <ImagesPanel propertyId={property.id} canEdit={canUpload} onChanged={() => void load()} />
      </Card>

      <Card>
        <DocumentsPanel
          propertyId={property.id}
          documents={property.documents}
          canUpload={canUpload}
          onChanged={() => void load()}
        />
      </Card>

      <Card>
        <PropertyOffers property={property} user={user} onChanged={() => void load()} />
      </Card>

      {property.allowedTransitions.length > 0 && (
        <Card>
          <h3 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Actions
          </h3>

          {pending && REQUIRES_REMARKS.includes(pending) ? (
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-sm font-medium">
                  Why is this listing being {STATUS_LABELS[pending].toLowerCase()}?
                </span>
                <textarea
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  rows={3}
                  autoFocus
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900"
                  placeholder="The owner sees this, so be specific."
                />
              </label>
              <div className="flex gap-3">
                <Button
                  disabled={busy || remarks.trim().length === 0}
                  onClick={() => void applyTransition(pending, remarks)}
                >
                  {busy ? 'Saving…' : 'Confirm'}
                </Button>
                <Button variant="ghost" onClick={() => setPending(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap gap-3">
              {property.allowedTransitions.map((to) => (
                <Button
                  key={to}
                  variant={to === 'REJECTED' || to === 'WITHDRAWN' ? 'danger' : 'primary'}
                  disabled={busy}
                  onClick={() =>
                    REQUIRES_REMARKS.includes(to) ? setPending(to) : void applyTransition(to)
                  }
                >
                  {STATUS_LABELS[to]}
                </Button>
              ))}
            </div>
          )}

          {error && (
            <div className="mt-4">
              <ErrorNote message={error} />
            </div>
          )}
        </Card>
      )}

      {/* Empty for anyone who is not an insider on this listing — the API
          withholds review history the same way it withholds documents. */}
      {property.statusHistory.length > 0 && (
        <Card>
          <h3 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            History
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {property.statusHistory.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-xs text-slate-400">
                  {new Date(entry.occurredAt).toLocaleString()}
                </span>
                <span>
                  {entry.fromStatus ? `${STATUS_LABELS[entry.fromStatus]} → ` : ''}
                  <span className="font-medium">{STATUS_LABELS[entry.toStatus]}</span>
                </span>
                {entry.remarks && (
                  <span className="text-slate-600 dark:text-slate-400">— {entry.remarks}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
