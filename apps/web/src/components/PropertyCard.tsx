import type { PropertySummary } from '@rebms/shared';
import { formatPrice } from '../lib/properties';
import { StatusBadge } from './StatusBadge';
import { Chip } from './ui';

/**
 * Stands in for the photograph a listing does not have yet.
 *
 * Honest rather than decorative: it names the property type instead of
 * borrowing stock imagery, and the tint is derived from the type so a grid of
 * listings still reads as a grid of different things.
 */
const TYPE_TINTS: Record<string, string> = {
  APARTMENT: 'from-emerald-700 to-emerald-900',
  VILLA: 'from-teal-700 to-emerald-900',
  INDEPENDENT_HOUSE: 'from-amber-700 to-amber-900',
  PLOT: 'from-lime-700 to-emerald-900',
  OFFICE: 'from-sky-800 to-slate-900',
  SHOP: 'from-violet-800 to-slate-900',
};

function Thumbnail({ property }: { property: PropertySummary }) {
  if (property.primaryImageUrl) {
    return (
      <img
        src={property.primaryImageUrl}
        alt=""
        loading="lazy"
        className="h-40 w-full object-cover sm:h-full"
      />
    );
  }

  const tint = TYPE_TINTS[property.propertyType] ?? 'from-slate-700 to-slate-900';
  return (
    <div
      aria-hidden="true"
      className={`flex h-40 w-full items-end bg-gradient-to-br p-3 sm:h-full ${tint}`}
    >
      <span className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-white/80">
        {property.propertyType.replace(/_/g, ' ')}
      </span>
    </div>
  );
}

export function PropertyCard({
  property,
  onOpen,
}: {
  property: PropertySummary;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group grid overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-shadow hover:shadow-[0_6px_20px_rgb(13_18_16/0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:grid-cols-[11rem_minmax(0,1fr)] dark:border-slate-800 dark:bg-slate-900/50"
    >
      <Thumbnail property={property} />

      <div className="flex min-w-0 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 font-semibold group-hover:text-emerald-800 dark:group-hover:text-emerald-300">
            {property.title}
          </p>
          <StatusBadge status={property.status} />
        </div>

        <p className="truncate text-sm text-slate-500 dark:text-slate-400">
          {property.locality.name}, {property.locality.city}
        </p>

        <p className="tnum text-xl font-extrabold">
          {formatPrice(property.expectedPrice)}
          {property.listingType === 'RENT' && (
            <span className="ml-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              per month
            </span>
          )}
        </p>

        <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {property.bhk !== null && <Chip>{property.bhk} BHK</Chip>}
          {property.carpetAreaSqft !== null && (
            <Chip>
              <span className="tnum">{property.carpetAreaSqft.toLocaleString('en-IN')}</span> sqft
            </Chip>
          )}
          <Chip>{property.listingType === 'SALE' ? 'For sale' : 'For rent'}</Chip>
        </div>
      </div>
    </button>
  );
}
