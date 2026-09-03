import { z } from 'zod';
import { UserRole } from './enums';
import { Furnishing, ListingType, Locality, PossessionStatus, PropertyType } from './property';

// ---------------------------------------------------------------------------
// FR-04 — broker configuration
// ---------------------------------------------------------------------------

export const CommissionBand = z.object({
  id: z.string().uuid(),
  minValue: z.string(),
  maxValue: z.string().nullable(),
  ratePercent: z.string(),
});
export type CommissionBand = z.infer<typeof CommissionBand>;

export const CommissionSlab = z.object({
  id: z.string().uuid(),
  name: z.string(),
  listingType: ListingType,
  firmSharePercent: z.string(),
  brokerSharePercent: z.string(),
  isActive: z.boolean(),
  bands: z.array(CommissionBand),
});
export type CommissionSlab = z.infer<typeof CommissionSlab>;

export const BrokerProfileDetail = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  licenceNumber: z.string(),
  licenceState: z.string(),
  licenceVerifiedAt: z.string().nullable(),
  firmName: z.string().nullable(),
  isAcceptingLeads: z.boolean(),
  maxActiveLeads: z.number().int(),
  activeLeadCount: z.number().int(),
  territories: z.array(Locality),
  categories: z.array(PropertyType),
  commissionSlab: CommissionSlab.nullable(),
});
export type BrokerProfileDetail = z.infer<typeof BrokerProfileDetail>;

export const UpdateBrokerConfigRequest = z.object({
  licenceNumber: z.string().min(3).max(60).optional(),
  licenceState: z.string().length(2).optional(),
  firmName: z.string().max(160).nullable().optional(),
  isAcceptingLeads: z.boolean().optional(),
  maxActiveLeads: z.number().int().min(0).max(500).optional(),
  /** Replaces the territory set wholesale; an empty array clears it. */
  localityIds: z.array(z.string().uuid()).max(200).optional(),
  /** Replaces the category set. Empty means "no restriction". */
  categories: z.array(PropertyType).max(20).optional(),
  commissionSlabId: z.string().uuid().nullable().optional(),
});
export type UpdateBrokerConfigRequest = z.infer<typeof UpdateBrokerConfigRequest>;

/** FR-04: an administrator confirms the RERA licence before leads can flow. */
export const VerifyLicenceRequest = z.object({
  verified: z.boolean(),
  remarks: z.string().max(500).optional(),
});
export type VerifyLicenceRequest = z.infer<typeof VerifyLicenceRequest>;

// ---------------------------------------------------------------------------
// FR-05 — requirements and lead assignment
// ---------------------------------------------------------------------------

export const RequirementStatus = z.enum([
  'NEW',
  'ASSIGNED',
  'IN_PROGRESS',
  'CLOSED_WON',
  'CLOSED_LOST',
  'CANCELLED',
]);
export type RequirementStatus = z.infer<typeof RequirementStatus>;

export const LeadAssignmentEntry = z.object({
  id: z.string().uuid(),
  brokerProfileId: z.string().uuid(),
  brokerName: z.string(),
  assignedBy: z.enum(['AUTO', 'MANUAL']),
  reason: z.string().nullable(),
  assignedAt: z.string(),
  unassignedAt: z.string().nullable(),
});
export type LeadAssignmentEntry = z.infer<typeof LeadAssignmentEntry>;

export const RequirementDetail = z.object({
  id: z.string().uuid(),
  clientId: z.string().uuid(),
  clientName: z.string(),
  /**
   * Masked until a lead is formally assigned — the security NFR asks for
   * exactly this. Null means the caller may not see it.
   */
  clientPhone: z.string().nullable(),
  clientEmail: z.string().nullable(),
  listingType: ListingType,
  propertyType: PropertyType.nullable(),
  bhkMin: z.number().int().nullable(),
  bhkMax: z.number().int().nullable(),
  budgetMin: z.string().nullable(),
  budgetMax: z.string(),
  minAreaSqft: z.number().int().nullable(),
  furnishing: Furnishing.nullable(),
  possessionStatus: PossessionStatus.nullable(),
  loanRequired: z.boolean(),
  notes: z.string().nullable(),
  status: RequirementStatus,
  localities: z.array(Locality),
  assignedBrokerProfileId: z.string().uuid().nullable(),
  assignedBrokerName: z.string().nullable(),
  assignedAt: z.string().nullable(),
  /** Populated when routing could not find anybody, so it can be shown. */
  routingNote: z.string().nullable(),
  assignments: z.array(LeadAssignmentEntry),
  createdAt: z.string(),
});
export type RequirementDetail = z.infer<typeof RequirementDetail>;

export const CreateRequirementRequest = z.object({
  listingType: ListingType,
  propertyType: PropertyType.optional(),
  bhkMin: z.number().int().min(0).max(20).optional(),
  bhkMax: z.number().int().min(0).max(20).optional(),
  budgetMin: z.number().positive().max(1e12).optional(),
  budgetMax: z.number().positive().max(1e12),
  minAreaSqft: z.number().int().positive().max(1_000_000).optional(),
  furnishing: Furnishing.optional(),
  possessionStatus: PossessionStatus.optional(),
  loanRequired: z.boolean().default(false),
  notes: z.string().max(2000).optional(),
  localityIds: z.array(z.string().uuid()).min(1).max(20),
});
export type CreateRequirementRequest = z.infer<typeof CreateRequirementRequest>;

/** FR-05 requires manual re-assignment by an administrator. */
export const AssignRequirementRequest = z.object({
  brokerProfileId: z.string().uuid(),
  reason: z.string().min(3).max(500),
});
export type AssignRequirementRequest = z.infer<typeof AssignRequirementRequest>;

export const RequirementListQuery = z.object({
  status: RequirementStatus.optional(),
  unassignedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});
export type RequirementListQuery = z.infer<typeof RequirementListQuery>;

export const RequirementPage = z.object({
  items: z.array(RequirementDetail),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type RequirementPage = z.infer<typeof RequirementPage>;

export const BrokerSummaryForAdmin = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  licenceNumber: z.string(),
  licenceVerifiedAt: z.string().nullable(),
  isAcceptingLeads: z.boolean(),
  activeLeadCount: z.number().int(),
  maxActiveLeads: z.number().int(),
  territoryCount: z.number().int(),
  role: UserRole,
});
export type BrokerSummaryForAdmin = z.infer<typeof BrokerSummaryForAdmin>;
