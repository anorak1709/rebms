import type { PropertySummary } from '@rebms/shared';
import { motion } from 'framer-motion';
import { BedDouble, Building2, Ruler } from 'lucide-react';
import { SPRING, cardItem } from '../lib/motion';
import { formatPrice } from '../lib/properties';
import { StatusBadge } from './StatusBadge';
import { Chip } from './ui';

/**
 * Stands in for the photograph a listing does not have yet.
 *
 * A brand-tinted wash with the property type set over it, rather than an empty
 * grey box: a grid of listings with no imagery should still read as a grid of
 * distinct things.
 */
function Thumbnail({ property }: { property: PropertySummary }) {
  if (property.primaryImageUrl) {
    return (
      <div className="relative h-40 w-full overflow-hidden sm:h-full">
        <motion.img
          src={property.primaryImageUrl}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          whileHover={{ scale: 1.06 }}
          transition={SPRING}
        />
        {/* Keeps the status chip legible over a bright photograph. */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 to-transparent" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="relative flex h-40 w-full items-end overflow-hidden bg-gradient-to-br from-emerald-500/15 via-violet-500/10 to-cyan-500/15 p-4 sm:h-full dark:from-emerald-500/20 dark:via-violet-500/10 dark:to-cyan-500/15"
    >
      <Building2
        size={72}
        strokeWidth={1.25}
        className="absolute -right-3 -top-3 text-emerald-600/15 dark:text-emerald-400/15"
      />
      <span className="font-mono text-2xs font-medium uppercase tracking-wider text-emerald-800/70 dark:text-emerald-300/70">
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
    <motion.button
      variants={cardItem}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.99, y: -2 }}
      transition={SPRING}
      type="button"
      onClick={onOpen}
      className="group grid cursor-pointer overflow-hidden rounded-xl border border-slate-200/80 bg-white text-left shadow-soft transition-shadow hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:grid-cols-[11rem_minmax(0,1fr)] dark:border-slate-800 dark:bg-slate-900"
    >
      <Thumbnail property={property} />

      <div className="flex min-w-0 flex-col gap-2.5 p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-400">
            {property.title}
          </p>
          <StatusBadge status={property.status} />
        </div>

        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {property.locality.name}, {property.locality.city}
        </p>

        <p className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          <span className="tnum">{formatPrice(property.expectedPrice)}</span>
          {property.listingType === 'RENT' && (
            <span className="ml-1.5 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
              per month
            </span>
          )}
        </p>

        <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {property.bhk !== null && <Chip icon={BedDouble}>{property.bhk} BHK</Chip>}
          {property.carpetAreaSqft !== null && (
            <Chip icon={Ruler}>
              <span className="tnum">{property.carpetAreaSqft.toLocaleString('en-IN')}</span> sqft
            </Chip>
          )}
          <Chip>{property.listingType === 'SALE' ? 'For sale' : 'For rent'}</Chip>
        </div>
      </div>
    </motion.button>
  );
}
