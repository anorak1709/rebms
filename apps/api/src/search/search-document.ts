import type { Prisma } from '@rebms/db';
import { isPubliclySearchable } from '../domain/property-status';

export const PROPERTY_INDEX = 'properties';

export type IndexedProperty = Prisma.PropertyGetPayload<{ include: { locality: true } }>;

/**
 * The shape stored in Meilisearch.
 *
 * `expectedPriceValue` is numeric so ranges and sorting work; `expectedPrice`
 * keeps the exact decimal string for display. Carrying both avoids ever
 * formatting money back out of a float.
 */
export interface PropertyDocument {
  id: string;
  title: string;
  description: string | null;
  listingType: string;
  propertyType: string;
  bhk: number | null;
  carpetAreaSqft: number | null;
  expectedPrice: string;
  expectedPriceValue: number;
  furnishing: string;
  possessionStatus: string;
  localityId: string;
  localityName: string;
  city: string;
  state: string;
  addressLine: string;
  pincode: string;
  status: string;
  publishedAt: string | null;
  publishedAtTs: number;
  _geo?: { lat: number; lng: number };
}

export function toDocument(property: IndexedProperty): PropertyDocument {
  const lat = property.latitude ? Number(property.latitude) : null;
  const lng = property.longitude ? Number(property.longitude) : null;

  return {
    id: property.id,
    title: property.title,
    description: property.description,
    listingType: property.listingType,
    propertyType: property.propertyType,
    bhk: property.bhk,
    carpetAreaSqft: property.carpetAreaSqft,
    expectedPrice: property.expectedPrice.toString(),
    expectedPriceValue: Number(property.expectedPrice),
    furnishing: property.furnishing,
    possessionStatus: property.possessionStatus,
    localityId: property.localityId,
    localityName: property.locality.name,
    city: property.locality.city,
    state: property.locality.state,
    addressLine: property.addressLine,
    pincode: property.pincode,
    status: property.status,
    publishedAt: property.publishedAt?.toISOString() ?? null,
    // Meilisearch sorts on numbers, not on ISO strings.
    publishedAtTs: property.publishedAt?.getTime() ?? 0,
    ...(lat !== null && lng !== null ? { _geo: { lat, lng } } : {}),
  };
}

/**
 * The index holds public inventory only.
 *
 * A draft or rejected listing must never reach it — the index is queried
 * without the caller's identity, so anything inside it is effectively public.
 * This predicate is the one gate, and it defers to the same domain rule the
 * rest of the application uses.
 */
export function isIndexable(property: { status: string }): boolean {
  return isPubliclySearchable(property.status as Parameters<typeof isPubliclySearchable>[0]);
}
