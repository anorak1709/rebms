import {
  CreatePropertyRequest,
  Furnishing,
  ListingType,
  PropertyType,
  type Locality,
} from '@rebms/shared';
import { useEffect, useState } from 'react';
import { createProperty, fetchLocalities } from '../lib/properties';
import { Button, Card, ErrorNote } from './ui';

const numberOrUndefined = (value: string) => (value === '' ? undefined : Number(value));

export function NewListingForm({
  onCreated,
  onCancel,
}: {
  onCreated: (id: string) => void;
  onCancel: () => void;
}) {
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    void fetchLocalities()
      .then(setLocalities)
      .catch(() => setLocalities([]));
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const raw = {
      title: String(form.get('title') ?? ''),
      description: String(form.get('description') ?? '') || undefined,
      listingType: form.get('listingType'),
      propertyType: form.get('propertyType'),
      bhk: numberOrUndefined(String(form.get('bhk') ?? '')),
      carpetAreaSqft: numberOrUndefined(String(form.get('carpetAreaSqft') ?? '')),
      furnishing: form.get('furnishing'),
      expectedPrice: numberOrUndefined(String(form.get('expectedPrice') ?? '')),
      localityId: String(form.get('localityId') ?? ''),
      addressLine: String(form.get('addressLine') ?? ''),
      pincode: String(form.get('pincode') ?? ''),
      latitude: numberOrUndefined(String(form.get('latitude') ?? '')),
      longitude: numberOrUndefined(String(form.get('longitude') ?? '')),
      mandateType: form.get('mandateType'),
    };

    // Validated with the same schema the API uses, so the two cannot disagree
    // about what a valid listing is.
    const parsed = CreatePropertyRequest.safeParse(raw);
    if (!parsed.success) {
      setFieldErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
        ),
      );
      setError('Some fields need attention.');
      return;
    }

    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const created = await createProperty(parsed.data);
      onCreated(created.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the listing');
      setBusy(false);
    }
  }

  const err = (name: string) =>
    fieldErrors[name] ? (
      <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
        {fieldErrors[name]}
      </span>
    ) : null;

  const inputClass =
    'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900';

  return (
    <Card>
      <button
        type="button"
        onClick={onCancel}
        className="text-sm text-slate-500 underline-offset-4 hover:underline dark:text-slate-400"
      >
        ← Back to listings
      </button>
      <h2 className="mt-3 text-lg font-semibold tracking-tight">New listing</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Saved as a draft. Upload an ownership document, then submit it for verification.
      </p>

      <form className="mt-6 space-y-4" onSubmit={submit}>
        <label className="block">
          <span className="text-sm font-medium">Title</span>
          <input name="title" className={inputClass} placeholder="3 BHK with balcony in Baner" />
          {err('title')}
        </label>

        <label className="block">
          <span className="text-sm font-medium">Description</span>
          <textarea name="description" rows={3} className={inputClass} />
        </label>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm font-medium">Listing</span>
            <select name="listingType" className={inputClass} defaultValue="SALE">
              {ListingType.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Type</span>
            <select name="propertyType" className={inputClass} defaultValue="APARTMENT">
              {PropertyType.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Furnishing</span>
            <select name="furnishing" className={inputClass} defaultValue="UNFURNISHED">
              {Furnishing.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm font-medium">BHK</span>
            <input name="bhk" type="number" min="0" className={inputClass} />
            {err('bhk')}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Carpet area (sqft)</span>
            <input name="carpetAreaSqft" type="number" min="1" className={inputClass} />
            {err('carpetAreaSqft')}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Expected price (₹)</span>
            <input name="expectedPrice" type="number" min="1" className={inputClass} />
            {err('expectedPrice')}
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Locality</span>
            <select name="localityId" className={inputClass} defaultValue="">
              <option value="" disabled>
                Select a locality
              </option>
              {localities.map((locality) => (
                <option key={locality.id} value={locality.id}>
                  {locality.name}, {locality.city}
                </option>
              ))}
            </select>
            {err('localityId')}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Mandate</span>
            <select name="mandateType" className={inputClass} defaultValue="NON_EXCLUSIVE">
              <option value="NON_EXCLUSIVE">Non-exclusive</option>
              <option value="EXCLUSIVE">Exclusive</option>
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Address</span>
            <input
              name="addressLine"
              className={inputClass}
              placeholder="Flat 402, Sai Residency"
            />
            {err('addressLine')}
          </label>
          <label className="block">
            <span className="text-sm font-medium">PIN code</span>
            <input name="pincode" inputMode="numeric" className={inputClass} placeholder="411038" />
            {err('pincode')}
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Latitude</span>
            <input name="latitude" type="number" step="any" className={inputClass} />
            {err('latitude')}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Longitude</span>
            <input name="longitude" type="number" step="any" className={inputClass} />
            {err('longitude')}
          </label>
        </div>

        {error && <ErrorNote message={error} />}

        <div className="flex gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Create draft'}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
