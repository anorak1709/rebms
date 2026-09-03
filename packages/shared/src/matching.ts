import { z } from 'zod';
import { PropertySummary } from './property';

// FR-07
export const RequirementMatch = z.object({
  id: z.string().uuid(),
  score: z.number().int(),
  reasons: z.array(z.string()),
  notifiedAt: z.string().nullable(),
  dismissedAt: z.string().nullable(),
  createdAt: z.string(),
  property: PropertySummary,
});
export type RequirementMatch = z.infer<typeof RequirementMatch>;

// FR-08
export const VisitStatus = z.enum(['PROPOSED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']);
export type VisitStatus = z.infer<typeof VisitStatus>;

export const InterestLevel = z.enum(['HOT', 'WARM', 'COLD']);
export type InterestLevel = z.infer<typeof InterestLevel>;

export const SiteVisit = z.object({
  id: z.string().uuid(),
  propertyId: z.string().uuid(),
  propertyTitle: z.string(),
  requirementId: z.string().uuid().nullable(),
  clientId: z.string().uuid(),
  clientName: z.string(),
  brokerProfileId: z.string().uuid(),
  brokerName: z.string(),
  scheduledAt: z.string(),
  status: VisitStatus,
  confirmedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  interestLevel: InterestLevel.nullable(),
  feedback: z.string().nullable(),
  notes: z.string().nullable(),
  allowedTransitions: z.array(VisitStatus),
  createdAt: z.string(),
});
export type SiteVisit = z.infer<typeof SiteVisit>;

export const ProposeVisitRequest = z.object({
  propertyId: z.string().uuid(),
  clientId: z.string().uuid().optional(),
  requirementId: z.string().uuid().optional(),
  scheduledAt: z.string().datetime(),
  notes: z.string().max(1000).optional(),
});
export type ProposeVisitRequest = z.infer<typeof ProposeVisitRequest>;

export const TransitionVisitRequest = z.object({
  to: VisitStatus,
  /** FR-08 captures interest level and feedback when a visit completes. */
  interestLevel: InterestLevel.optional(),
  feedback: z.string().max(2000).optional(),
});
export type TransitionVisitRequest = z.infer<typeof TransitionVisitRequest>;

export const RescheduleVisitRequest = z.object({
  scheduledAt: z.string().datetime(),
  reason: z.string().max(500).optional(),
});
export type RescheduleVisitRequest = z.infer<typeof RescheduleVisitRequest>;
