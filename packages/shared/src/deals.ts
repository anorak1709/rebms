import { z } from 'zod';

// FR-09
export const OfferStatus = z.enum(['PENDING', 'COUNTERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']);
export type OfferStatus = z.infer<typeof OfferStatus>;

export const OfferParty = z.enum(['CLIENT', 'OWNER']);
export type OfferParty = z.infer<typeof OfferParty>;

export const OfferAction = z.enum(['ACCEPT', 'REJECT', 'COUNTER', 'WITHDRAW']);
export type OfferAction = z.infer<typeof OfferAction>;

export const Offer = z.object({
  id: z.string().uuid(),
  propertyId: z.string().uuid(),
  propertyTitle: z.string(),
  requirementId: z.string().uuid().nullable(),
  clientId: z.string().uuid(),
  clientName: z.string(),
  brokerName: z.string(),
  amount: z.string(),
  party: OfferParty,
  status: OfferStatus,
  message: z.string().nullable(),
  parentOfferId: z.string().uuid().nullable(),
  placedByName: z.string(),
  createdAt: z.string(),
  respondedAt: z.string().nullable(),
  /** What the caller may do with it right now. */
  availableActions: z.array(OfferAction),
});
export type Offer = z.infer<typeof Offer>;

const money = z.number().positive().max(1e12);

export const PlaceOfferRequest = z.object({
  propertyId: z.string().uuid(),
  requirementId: z.string().uuid().optional(),
  amount: money,
  message: z.string().max(1000).optional(),
});
export type PlaceOfferRequest = z.infer<typeof PlaceOfferRequest>;

export const RespondToOfferRequest = z.object({
  action: OfferAction,
  /** Required when countering; ignored otherwise. */
  amount: money.optional(),
  message: z.string().max(1000).optional(),
});
export type RespondToOfferRequest = z.infer<typeof RespondToOfferRequest>;

// FR-10
export const DealStatus = z.enum([
  'TOKEN_RECEIVED',
  'AGREEMENT_GENERATED',
  'ACKNOWLEDGED',
  'COMPLETED',
  'CANCELLED',
]);
export type DealStatus = z.infer<typeof DealStatus>;

export const Deal = z.object({
  id: z.string().uuid(),
  propertyId: z.string().uuid(),
  propertyTitle: z.string(),
  offerId: z.string().uuid(),
  clientId: z.string().uuid(),
  clientName: z.string(),
  brokerName: z.string(),
  agreedAmount: z.string(),
  tokenAmount: z.string(),
  tokenPaidAt: z.string(),
  status: DealStatus,
  templateName: z.string().nullable(),
  agreementGeneratedAt: z.string().nullable(),
  clientAcknowledgedAt: z.string().nullable(),
  ownerAcknowledgedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type Deal = z.infer<typeof Deal>;

export const RecordDealRequest = z.object({
  offerId: z.string().uuid(),
  tokenAmount: money,
});
export type RecordDealRequest = z.infer<typeof RecordDealRequest>;

export const GenerateAgreementRequest = z.object({
  templateId: z.string().uuid().optional(),
});
export type GenerateAgreementRequest = z.infer<typeof GenerateAgreementRequest>;

export const AgreementTemplate = z.object({
  id: z.string().uuid(),
  name: z.string(),
  listingType: z.enum(['SALE', 'RENT']),
  isActive: z.boolean(),
  placeholders: z.array(z.string()),
});
export type AgreementTemplate = z.infer<typeof AgreementTemplate>;
