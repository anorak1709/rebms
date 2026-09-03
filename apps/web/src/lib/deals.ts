import { Deal, Offer, type DealStatus, type OfferAction, type OfferStatus } from '@rebms/shared';
import { z } from 'zod';
import { apiBlob, apiGet, apiSend } from './api';

const OfferList = z.array(Offer);
const DealList = z.array(Deal);

export const fetchOffers = (propertyId?: string) =>
  apiGet(`/offers${propertyId ? `?propertyId=${propertyId}` : ''}`, OfferList);

export const placeOffer = (body: {
  propertyId: string;
  requirementId?: string;
  amount: number;
  message?: string;
}) => apiSend('/offers', Offer, { method: 'POST', body });

export const respondToOffer = (
  id: string,
  action: OfferAction,
  extra?: { amount?: number; message?: string },
) => apiSend(`/offers/${id}/respond`, Offer, { method: 'POST', body: { action, ...extra } });

export const fetchDeals = () => apiGet('/deals', DealList);

export const recordDeal = (offerId: string, tokenAmount: number) =>
  apiSend('/deals', Deal, { method: 'POST', body: { offerId, tokenAmount } });

export const generateAgreement = (id: string) =>
  apiSend(`/deals/${id}/agreement`, Deal, { method: 'POST', body: {} });

export const acknowledgeDeal = (id: string) =>
  apiSend(`/deals/${id}/acknowledge`, Deal, { method: 'POST', body: {} });

export const completeDeal = (id: string) =>
  apiSend(`/deals/${id}/complete`, Deal, { method: 'POST', body: {} });

/**
 * The agreement is HTML behind a bearer token, so it cannot be a plain link.
 *
 * The tab is opened *before* the await: a window.open() that runs after one is
 * no longer attributable to the click that started it, and browsers block it.
 */
export async function openAgreement(dealId: string): Promise<void> {
  const tab = window.open('', '_blank');
  const url = URL.createObjectURL(await apiBlob(`/deals/${dealId}/agreement`));
  if (tab) tab.location.href = url;
  else window.location.href = url;
}

export const OFFER_LABELS: Record<OfferStatus, string> = {
  PENDING: 'Awaiting reply',
  COUNTERED: 'Countered',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

export const OFFER_STYLES: Record<OfferStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  COUNTERED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  ACCEPTED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  REJECTED: 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  WITHDRAWN: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

export const OFFER_ACTION_LABELS: Record<OfferAction, string> = {
  ACCEPT: 'Accept',
  REJECT: 'Reject',
  COUNTER: 'Counter',
  WITHDRAW: 'Withdraw',
};

export const DEAL_LABELS: Record<DealStatus, string> = {
  TOKEN_RECEIVED: 'Token received',
  AGREEMENT_GENERATED: 'Agreement issued',
  ACKNOWLEDGED: 'Acknowledged',
  COMPLETED: 'Closed',
  CANCELLED: 'Cancelled',
};

export const DEAL_STYLES: Record<DealStatus, string> = {
  TOKEN_RECEIVED: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  AGREEMENT_GENERATED: 'bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  ACKNOWLEDGED: 'bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  COMPLETED: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
  CANCELLED: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};
