import type { Prisma } from '@rebms/db';
import { isPubliclySearchable } from '../domain/property-status';
import type {
  PropertyDetail,
  PropertyDocumentSummary,
  PropertyStatusHistoryEntry,
  PropertySummary,
} from '@rebms/shared';

/** Decimal never becomes a JS number on the way out — see the Money contract. */
const money = (value: Prisma.Decimal | null): string | null => value?.toString() ?? null;

export type PropertyWithSummaryRelations = Prisma.PropertyGetPayload<{
  include: { locality: true; images: true };
}>;

export type PropertyWithDetailRelations = Prisma.PropertyGetPayload<{
  include: {
    locality: true;
    images: true;
    documents: true;
    statusHistory: true;
  };
}>;

export function toSummary(property: PropertyWithSummaryRelations): PropertySummary {
  const primary =
    property.images.find((image) => image.isPrimary) ??
    [...property.images].sort((a, b) => a.sortOrder - b.sortOrder)[0];

  return {
    id: property.id,
    title: property.title,
    status: property.status,
    listingType: property.listingType,
    propertyType: property.propertyType,
    bhk: property.bhk,
    carpetAreaSqft: property.carpetAreaSqft,
    expectedPrice: money(property.expectedPrice) ?? '0',
    locality: {
      id: property.locality.id,
      name: property.locality.name,
      city: property.locality.city,
      state: property.locality.state,
    },
    // The cover shot, addressed by id rather than by bucket key: the URL has
    // to survive a bucket migration, and a storage key is not something a
    // browser can load. Only for listings the public may see — a draft's
    // photographs are as private as its documents, and the card falls back to
    // its placeholder rather than pointing at an image nobody may fetch.
    primaryImageUrl:
      primary && isPubliclySearchable(property.status)
        ? `/api/properties/${property.id}/images/${primary.id}/raw`
        : null,
    updatedAt: property.updatedAt.toISOString(),
  };
}

export function toDocumentSummary(
  document: PropertyWithDetailRelations['documents'][number],
): PropertyDocumentSummary {
  return {
    id: document.id,
    type: document.type,
    originalName: document.originalName,
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    createdAt: document.createdAt.toISOString(),
  };
}

export function toHistoryEntry(
  entry: PropertyWithDetailRelations['statusHistory'][number],
): PropertyStatusHistoryEntry {
  return {
    id: entry.id,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    remarks: entry.remarks,
    changedById: entry.changedById,
    occurredAt: entry.occurredAt.toISOString(),
  };
}

export function toDetail(
  property: PropertyWithDetailRelations,
  allowedTransitions: PropertyDetail['allowedTransitions'],
): PropertyDetail {
  return {
    ...toSummary(property),
    description: property.description,
    builtUpAreaSqft: property.builtUpAreaSqft,
    furnishing: property.furnishing,
    possessionStatus: property.possessionStatus,
    securityDeposit: money(property.securityDeposit),
    priceNegotiable: property.priceNegotiable,
    addressLine: property.addressLine,
    pincode: property.pincode,
    latitude: money(property.latitude),
    longitude: money(property.longitude),
    reraNumber: property.reraNumber,
    reraState: property.reraState,
    mandateType: property.mandateType,
    ownerId: property.ownerId,
    verifiedAt: property.verifiedAt?.toISOString() ?? null,
    rejectionRemarks: property.rejectionRemarks,
    publishedAt: property.publishedAt?.toISOString() ?? null,
    createdAt: property.createdAt.toISOString(),
    documents: property.documents.map(toDocumentSummary),
    statusHistory: [...property.statusHistory]
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .map(toHistoryEntry),
    allowedTransitions,
  };
}
