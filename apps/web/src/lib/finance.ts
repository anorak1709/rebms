import {
  BrokerPerformanceRow,
  Invoice,
  LocalityPerformanceRow,
  PipelineSummary,
  type InvoiceStatus,
  type ReportRange,
} from '@rebms/shared';
import { z } from 'zod';
import type { Tone } from '../components/ui';
import { apiBlob, apiGet, apiSend } from './api';

const InvoiceList = z.array(Invoice);
const BrokerRows = z.array(BrokerPerformanceRow);
const LocalityRows = z.array(LocalityPerformanceRow);

export const fetchInvoices = () => apiGet('/invoices', InvoiceList);

export const raiseInvoice = (dealId: string, dueInDays: number) =>
  apiSend('/invoices', Invoice, { method: 'POST', body: { dealId, dueInDays } });

export const markInvoicePaid = (id: string, paymentReference: string) =>
  apiSend(`/invoices/${id}/paid`, Invoice, { method: 'POST', body: { paymentReference } });

export const disputeInvoice = (id: string, reason: string) =>
  apiSend(`/invoices/${id}/dispute`, Invoice, { method: 'POST', body: { reason } });

function rangeQuery(range: ReportRange): string {
  const params = new URLSearchParams();
  if (range.from) params.set('from', range.from);
  if (range.to) params.set('to', range.to);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export const fetchPipelineSummary = (range: ReportRange) =>
  apiGet(`/reports/summary${rangeQuery(range)}`, PipelineSummary);

export const fetchBrokerReport = (range: ReportRange) =>
  apiGet(`/reports/brokers${rangeQuery(range)}`, BrokerRows);

export const fetchLocalityReport = (range: ReportRange) =>
  apiGet(`/reports/localities${rangeQuery(range)}`, LocalityRows);

export async function downloadReportCsv(
  report: 'brokers' | 'localities',
  range: ReportRange,
): Promise<void> {
  const url = URL.createObjectURL(await apiBlob(`/reports/${report}.csv${rangeQuery(range)}`));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${report}-performance.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Exact rupees, not the L/Cr shorthand `formatPrice` uses.
 *
 * A listing price rounded to two decimal places of a crore is fine; an invoice
 * that says "₹0.94 L" instead of "₹94,000" is not a document anyone can pay.
 */
export function formatRupees(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/** Basis points are what the API stores; percent is what people read. */
export const formatRate = (basisPoints: number) => `${(basisPoints / 100).toFixed(2)}%`;

export const INVOICE_LABELS: Record<InvoiceStatus, string> = {
  ISSUED: 'Issued',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  DISPUTED: 'Disputed',
  CANCELLED: 'Cancelled',
};

export const INVOICE_TONES: Record<InvoiceStatus, Tone> = {
  ISSUED: 'active',
  PAID: 'positive',
  OVERDUE: 'pending',
  DISPUTED: 'negative',
  CANCELLED: 'neutral',
};
