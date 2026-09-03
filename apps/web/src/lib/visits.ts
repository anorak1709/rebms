import { SiteVisit, type InterestLevel, type VisitStatus } from '@rebms/shared';
import { z } from 'zod';
import { apiGet, apiSend } from './api';

const VisitList = z.array(SiteVisit);

export const fetchVisits = () => apiGet('/visits', VisitList);

export const proposeVisit = (body: {
  propertyId: string;
  requirementId?: string;
  scheduledAt: string;
  notes?: string;
}) => apiSend('/visits', SiteVisit, { method: 'POST', body });

export const transitionVisit = (
  id: string,
  to: VisitStatus,
  extra?: { interestLevel?: InterestLevel; feedback?: string },
) => apiSend(`/visits/${id}/transition`, SiteVisit, { method: 'POST', body: { to, ...extra } });

export const rescheduleVisit = (id: string, scheduledAt: string, reason?: string) =>
  apiSend(`/visits/${id}/reschedule`, SiteVisit, {
    method: 'POST',
    body: { scheduledAt, ...(reason ? { reason } : {}) },
  });

export const VISIT_LABELS: Record<VisitStatus, string> = {
  PROPOSED: 'Proposed',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
};

/** `datetime-local` has no timezone; the API wants ISO with one. */
export const toIso = (local: string) => new Date(local).toISOString();

/** Two hours out, rounded to the hour — a sane default for a new proposal. */
export function defaultSlot(): string {
  const when = new Date(Date.now() + 2 * 60 * 60 * 1000);
  when.setMinutes(0, 0, 0);
  return new Date(when.getTime() - when.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Buttons say what they do; badges say what happened. */
export const VISIT_ACTIONS: Record<VisitStatus, string> = {
  PROPOSED: 'Propose',
  CONFIRMED: 'Confirm',
  COMPLETED: 'Record outcome',
  CANCELLED: 'Cancel',
  NO_SHOW: 'Mark no-show',
};
