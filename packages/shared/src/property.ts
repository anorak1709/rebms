import { z } from 'zod';
import { MandateType, PropertyStatus } from './enums';

export const ListingType = z.enum(['SALE', 'RENT']);
export type ListingType = z.infer<typeof ListingType>;

export const PropertyType = z.enum([
  'APARTMENT',
  'VILLA',
  'INDEPENDENT_HOUSE',
  'PLOT',
  'OFFICE',
  'SHOP',
]);
export type PropertyType = z.infer<typeof PropertyType>;

export const Furnishing = z.enum(['UNFURNISHED', 'SEMI_FURNISHED', 'FULLY_FURNISHED']);
export type Furnishing = z.infer<typeof Furnishing>;

export const PossessionStatus = z.enum(['READY_TO_MOVE', 'UNDER_CONSTRUCTION']);
export type PossessionStatus = z.infer<typeof PossessionStatus>;

export const PropertyDocumentType = z.enum([
  'OWNERSHIP_PROOF',
  'RERA_CERTIFICATE',
  'TAX_RECEIPT',
  'OTHER',
]);
export type PropertyDocumentType = z.infer<typeof PropertyDocumentType>;

export const Locality = z.object({
  id: z.string().uuid(),
  name: z.string(),
  city: z.string(),
  state: z.string(),
});
export type Locality = z.infer<typeof Locality>;

/**
 * Localities are reference data an administrator maintains, not a free-text
 * field: FR-02 requires a listing to reference a known one, and the RERA
 * fields FR-04 configures are per state.
 */
export const SaveLocalityRequest = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(120),
  /** The state code the RERA rules are keyed on — "MH", "DL", "HR". */
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,3}$/, 'must be a two or three letter state code'),
});
export type SaveLocalityRequest = z.infer<typeof SaveLocalityRequest>;

/**
 * Money crosses the wire as a decimal string, never as a JSON number.
 *
 * Commission is split and invoiced from these figures in week 7; doing that
 * arithmetic in binary floating point is how rounding disputes are created.
 */
const Money = z.string();

export const PropertySummary = z.object({
  id: z.string().uuid(),
  title: z.string(),
  status: PropertyStatus,
  listingType: ListingType,
  propertyType: PropertyType,
  bhk: z.number().int().nullable(),
  carpetAreaSqft: z.number().int().nullable(),
  expectedPrice: Money,
  locality: Locality,
  primaryImageUrl: z.string().nullable(),
  updatedAt: z.string(),
});
export type PropertySummary = z.infer<typeof PropertySummary>;

export const PropertyStatusHistoryEntry = z.object({
  id: z.string().uuid(),
  fromStatus: PropertyStatus.nullable(),
  toStatus: PropertyStatus,
  remarks: z.string().nullable(),
  changedById: z.string().nullable(),
  occurredAt: z.string(),
});
export type PropertyStatusHistoryEntry = z.infer<typeof PropertyStatusHistoryEntry>;

export const PropertyDocumentSummary = z.object({
  id: z.string().uuid(),
  type: PropertyDocumentType,
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  createdAt: z.string(),
});
export type PropertyDocumentSummary = z.infer<typeof PropertyDocumentSummary>;

export const PropertyDetail = PropertySummary.extend({
  description: z.string().nullable(),
  builtUpAreaSqft: z.number().int().nullable(),
  furnishing: Furnishing,
  possessionStatus: PossessionStatus,
  securityDeposit: Money.nullable(),
  priceNegotiable: z.boolean(),
  addressLine: z.string(),
  pincode: z.string(),
  latitude: z.string().nullable(),
  longitude: z.string().nullable(),
  reraNumber: z.string().nullable(),
  reraState: z.string().nullable(),
  mandateType: MandateType,
  ownerId: z.string().uuid(),
  verifiedAt: z.string().nullable(),
  rejectionRemarks: z.string().nullable(),
  publishedAt: z.string().nullable(),
  createdAt: z.string(),
  documents: z.array(PropertyDocumentSummary),
  statusHistory: z.array(PropertyStatusHistoryEntry),
  /** What the caller may do next — drives the buttons the UI renders. */
  allowedTransitions: z.array(PropertyStatus),
});
export type PropertyDetail = z.infer<typeof PropertyDetail>;

const priceInput = z.number().positive().max(1e12);

export const CreatePropertyRequest = z.object({
  title: z.string().min(5).max(160),
  description: z.string().max(4000).optional(),
  listingType: ListingType,
  propertyType: PropertyType,
  bhk: z.number().int().min(0).max(20).optional(),
  carpetAreaSqft: z.number().int().positive().max(1_000_000).optional(),
  builtUpAreaSqft: z.number().int().positive().max(1_000_000).optional(),
  furnishing: Furnishing.default('UNFURNISHED'),
  possessionStatus: PossessionStatus.default('READY_TO_MOVE'),
  expectedPrice: priceInput,
  securityDeposit: priceInput.optional(),
  priceNegotiable: z.boolean().default(true),
  localityId: z.string().uuid(),
  addressLine: z.string().min(3).max(300),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'must be a six-digit Indian PIN code'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  reraNumber: z.string().max(60).optional(),
  reraState: z.string().length(2).optional(),
  mandateType: MandateType.default('NON_EXCLUSIVE'),
});
export type CreatePropertyRequest = z.infer<typeof CreatePropertyRequest>;

/** Everything is optional on update; status is changed only via /transition. */
export const UpdatePropertyRequest = CreatePropertyRequest.partial();
export type UpdatePropertyRequest = z.infer<typeof UpdatePropertyRequest>;

export const TransitionPropertyRequest = z.object({
  to: PropertyStatus,
  /** FR-03 requires remarks on rejection; the API enforces that. */
  remarks: z.string().max(2000).optional(),
});
export type TransitionPropertyRequest = z.infer<typeof TransitionPropertyRequest>;

export const PropertyListQuery = z.object({
  status: PropertyStatus.optional(),
  localityId: z.string().uuid().optional(),
  listingType: ListingType.optional(),
  propertyType: PropertyType.optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().positive().optional(),
  bhk: z.coerce.number().int().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});
export type PropertyListQuery = z.infer<typeof PropertyListQuery>;

export const PropertyPage = z.object({
  items: z.array(PropertySummary),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type PropertyPage = z.infer<typeof PropertyPage>;

/** What may be uploaded as a supporting document, and how large. */
export const ALLOWED_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const RequestUploadUrlRequest = z.object({
  type: PropertyDocumentType,
  originalName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES),
});
export type RequestUploadUrlRequest = z.infer<typeof RequestUploadUrlRequest>;

export const UploadTicket = z.object({
  storageKey: z.string(),
  uploadUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
  maxBytes: z.number().int().positive(),
});
export type UploadTicket = z.infer<typeof UploadTicket>;

/**
 * Called after the browser has PUT the file. Only the key and the user's
 * intent are accepted — size and type are read back from the bucket.
 */
export const RegisterDocumentRequest = z.object({
  type: PropertyDocumentType,
  storageKey: z.string().min(1).max(400),
  originalName: z.string().min(1).max(255),
});
export type RegisterDocumentRequest = z.infer<typeof RegisterDocumentRequest>;

/** FR-02 photographs. Smaller and narrower than documents on purpose. */
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Enough for a listing gallery; past this the page is the problem, not the cap. */
export const MAX_IMAGES_PER_PROPERTY = 12;

export const RequestImageUploadRequest = z.object({
  originalName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
});
export type RequestImageUploadRequest = z.infer<typeof RequestImageUploadRequest>;

export const RegisterImageRequest = z.object({
  storageKey: z.string().min(1).max(400),
  caption: z.string().max(200).optional(),
});
export type RegisterImageRequest = z.infer<typeof RegisterImageRequest>;

export const PropertyImage = z.object({
  id: z.string().uuid(),
  /**
   * A signed URL, valid for minutes rather than forever. Photographs of a
   * listing that is not public yet are as private as its documents, so they
   * are not served from a guessable address.
   */
  url: z.string(),
  caption: z.string().nullable(),
  isPrimary: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.string(),
});
export type PropertyImage = z.infer<typeof PropertyImage>;

export const SignedUrlResponse = z.object({
  url: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
});
export type SignedUrlResponse = z.infer<typeof SignedUrlResponse>;

// ---------------------------------------------------------------------------
// FR-06 — search
// ---------------------------------------------------------------------------

export const PropertySort = z.enum(['relevance', 'price_asc', 'price_desc', 'newest', 'area_desc']);
export type PropertySort = z.infer<typeof PropertySort>;

export const SearchQuery = z.object({
  /** Free text; empty means "everything that matches the filters". */
  q: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  localityId: z.string().uuid().optional(),
  listingType: ListingType.optional(),
  propertyType: PropertyType.optional(),
  furnishing: Furnishing.optional(),
  possessionStatus: PossessionStatus.optional(),
  bhk: z.coerce.number().int().min(0).max(20).optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().positive().optional(),
  minArea: z.coerce.number().int().positive().optional(),
  /** Radius search around a point, in metres. Both are required together. */
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusMetres: z.coerce.number().int().positive().max(200_000).optional(),
  sort: PropertySort.default('relevance'),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(60).default(20),
});
export type SearchQuery = z.infer<typeof SearchQuery>;

export const SearchHit = z.object({
  id: z.string().uuid(),
  title: z.string(),
  listingType: ListingType,
  propertyType: PropertyType,
  bhk: z.number().int().nullable(),
  carpetAreaSqft: z.number().int().nullable(),
  /** The exact decimal, carried alongside the numeric one used for filtering. */
  expectedPrice: z.string(),
  furnishing: Furnishing,
  possessionStatus: PossessionStatus,
  localityName: z.string(),
  city: z.string(),
  status: PropertyStatus,
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  publishedAt: z.string().nullable(),
});
export type SearchHit = z.infer<typeof SearchHit>;

/** Facet counts for the filters a user has not applied yet. */
export const SearchFacets = z.object({
  city: z.record(z.string(), z.number()),
  propertyType: z.record(z.string(), z.number()),
  bhk: z.record(z.string(), z.number()),
  furnishing: z.record(z.string(), z.number()),
  possessionStatus: z.record(z.string(), z.number()),
});
export type SearchFacets = z.infer<typeof SearchFacets>;

export const SearchResponse = z.object({
  hits: z.array(SearchHit),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  facets: SearchFacets,
  /** Server-side time for the query itself, so the NFR is observable. */
  tookMs: z.number().nonnegative(),
  /**
   * Which engine answered. `postgres` means the index was unreachable and the
   * fallback ran — results are correct but without typo tolerance or facets.
   */
  engine: z.enum(['meilisearch', 'postgres']),
});
export type SearchResponse = z.infer<typeof SearchResponse>;
