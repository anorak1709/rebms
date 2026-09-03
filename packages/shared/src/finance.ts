import { z } from 'zod';

// FR-11
export const InvoiceStatus = z.enum(['ISSUED', 'PAID', 'OVERDUE', 'DISPUTED', 'CANCELLED']);
export type InvoiceStatus = z.infer<typeof InvoiceStatus>;

export const Invoice = z.object({
  id: z.string().uuid(),
  number: z.string(),
  dealId: z.string().uuid(),
  propertyTitle: z.string(),
  clientName: z.string(),
  brokerName: z.string(),
  slabName: z.string().nullable(),
  /** Basis points: 250 is 2.5%. */
  rateBasisPoints: z.number().int(),
  dealValue: z.string(),
  totalCommission: z.string(),
  firmShare: z.string(),
  brokerShare: z.string(),
  status: InvoiceStatus,
  issuedAt: z.string(),
  dueAt: z.string(),
  paidAt: z.string().nullable(),
  paymentReference: z.string().nullable(),
  disputeReason: z.string().nullable(),
});
export type Invoice = z.infer<typeof Invoice>;

export const RaiseInvoiceRequest = z.object({
  dealId: z.string().uuid(),
  /** Days until payment is due. */
  dueInDays: z.number().int().min(0).max(365).default(15),
});
export type RaiseInvoiceRequest = z.infer<typeof RaiseInvoiceRequest>;

export const MarkInvoicePaidRequest = z.object({
  paymentReference: z.string().min(1).max(120),
});
export type MarkInvoicePaidRequest = z.infer<typeof MarkInvoicePaidRequest>;

export const DisputeInvoiceRequest = z.object({
  reason: z.string().min(3).max(1000),
});
export type DisputeInvoiceRequest = z.infer<typeof DisputeInvoiceRequest>;

// FR-13
export const ReportRange = z.object({
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type ReportRange = z.infer<typeof ReportRange>;

export const PipelineSummary = z.object({
  leads: z.number().int(),
  leadsAssigned: z.number().int(),
  visitsScheduled: z.number().int(),
  visitsCompleted: z.number().int(),
  offers: z.number().int(),
  dealsClosed: z.number().int(),
  grossDealValue: z.string(),
  commissionBilled: z.string(),
  commissionCollected: z.string(),
  /** The ratios FR-13 names. Null when the denominator is zero. */
  leadToVisitRatio: z.number().nullable(),
  visitToDealRatio: z.number().nullable(),
  averageDaysToClose: z.number().nullable(),
});
export type PipelineSummary = z.infer<typeof PipelineSummary>;

export const BrokerPerformanceRow = z.object({
  brokerProfileId: z.string().uuid(),
  brokerName: z.string(),
  leads: z.number().int(),
  visitsCompleted: z.number().int(),
  dealsClosed: z.number().int(),
  grossDealValue: z.string(),
  brokerEarnings: z.string(),
  leadToVisitRatio: z.number().nullable(),
  visitToDealRatio: z.number().nullable(),
});
export type BrokerPerformanceRow = z.infer<typeof BrokerPerformanceRow>;

export const LocalityPerformanceRow = z.object({
  localityId: z.string().uuid(),
  localityName: z.string(),
  city: z.string(),
  listings: z.number().int(),
  dealsClosed: z.number().int(),
  grossDealValue: z.string(),
});
export type LocalityPerformanceRow = z.infer<typeof LocalityPerformanceRow>;
