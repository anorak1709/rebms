import {
  Locality,
  PropertyDetail,
  PropertyDocumentSummary,
  PropertyImage,
  PropertyPage,
  SignedUrlResponse,
  UploadTicket,
  type CreatePropertyRequest,
  type PropertyDocumentType,
  type PropertyListQuery,
  type PropertyStatus,
  type SaveLocalityRequest,
} from '@rebms/shared';
import { z } from 'zod';
import type { Tone } from '../components/ui';
import { apiGet, apiSend, apiVoid } from './api';

const LocalityList = z.array(Locality);
const DocumentList = z.array(PropertyDocumentSummary);

export function fetchLocalities() {
  return apiGet('/localities', LocalityList);
}

export function fetchProperties(query: Partial<PropertyListQuery> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const suffix = params.toString();
  return apiGet(`/properties${suffix ? `?${suffix}` : ''}`, PropertyPage);
}

export function fetchProperty(id: string) {
  return apiGet(`/properties/${id}`, PropertyDetail);
}

export function createProperty(body: CreatePropertyRequest) {
  return apiSend('/properties', PropertyDetail, { method: 'POST', body });
}

export function transitionProperty(id: string, to: PropertyStatus, remarks?: string) {
  return apiSend(`/properties/${id}/transition`, PropertyDetail, {
    method: 'POST',
    body: { to, ...(remarks ? { remarks } : {}) },
  });
}

export function fetchDocuments(propertyId: string) {
  return apiGet(`/properties/${propertyId}/documents`, DocumentList);
}

export function fetchDocumentUrl(propertyId: string, documentId: string) {
  return apiGet(`/properties/${propertyId}/documents/${documentId}/url`, SignedUrlResponse);
}

/**
 * Three steps, and the middle one does not touch the API: the file goes
 * straight from the browser to the bucket using a short-lived signed URL, and
 * the API then verifies what actually landed there. See ADR-0008.
 */
export async function uploadDocument(
  propertyId: string,
  file: File,
  type: PropertyDocumentType,
): Promise<PropertyDocumentSummary> {
  const ticket = await apiSend(`/properties/${propertyId}/documents/upload-url`, UploadTicket, {
    method: 'POST',
    body: { type, originalName: file.name, mimeType: file.type },
  });

  if (file.size > ticket.maxBytes) {
    throw new Error(
      `That file is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${
        ticket.maxBytes / 1024 / 1024
      } MB.`,
    );
  }

  const put = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: { 'content-type': file.type },
    body: file,
  });
  if (!put.ok) {
    throw new Error(`The upload was rejected by storage (${put.status}).`);
  }

  return apiSend(`/properties/${propertyId}/documents`, PropertyDocumentSummary, {
    method: 'POST',
    body: { type, storageKey: ticket.storageKey, originalName: file.name },
  });
}

export const STATUS_LABELS: Record<PropertyStatus, string> = {
  DRAFT: 'Draft',
  PENDING_VERIFICATION: 'Awaiting verification',
  REJECTED: 'Rejected',
  AVAILABLE: 'Available',
  UNDER_NEGOTIATION: 'Under negotiation',
  BOOKED: 'Booked',
  SOLD: 'Sold',
  RENTED: 'Rented',
  WITHDRAWN: 'Withdrawn',
};

export const STATUS_TONES: Record<PropertyStatus, Tone> = {
  DRAFT: 'neutral',
  PENDING_VERIFICATION: 'pending',
  REJECTED: 'negative',
  AVAILABLE: 'positive',
  UNDER_NEGOTIATION: 'active',
  BOOKED: 'active',
  SOLD: 'positive',
  RENTED: 'positive',
  WITHDRAWN: 'neutral',
};

/** ₹ with Indian digit grouping, from the decimal string the API returns. */
export function formatPrice(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)} Cr`;
  if (amount >= 100_000) return `₹${(amount / 100_000).toFixed(2)} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function createLocality(body: SaveLocalityRequest) {
  return apiSend('/localities', Locality, { method: 'POST', body });
}

export function updateLocality(id: string, body: SaveLocalityRequest) {
  return apiSend(`/localities/${id}`, Locality, { method: 'PATCH', body });
}

const ImageList = z.array(PropertyImage);

export const fetchImages = (propertyId: string) =>
  apiGet(`/properties/${propertyId}/images`, ImageList);

export const setPrimaryImage = (propertyId: string, imageId: string) =>
  apiSend(`/properties/${propertyId}/images/${imageId}/primary`, ImageList, {
    method: 'POST',
    body: {},
  });

export const deleteImage = (propertyId: string, imageId: string) =>
  apiVoid(`/properties/${propertyId}/images/${imageId}`, { method: 'DELETE' });

/** Same three steps as a document: ticket, straight-to-bucket PUT, then record. */
export async function uploadImage(
  propertyId: string,
  file: File,
  caption?: string,
): Promise<PropertyImage> {
  const ticket = await apiSend(`/properties/${propertyId}/images/upload-url`, UploadTicket, {
    method: 'POST',
    body: { originalName: file.name, mimeType: file.type },
  });

  if (file.size > ticket.maxBytes) {
    throw new Error(
      `That image is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${
        ticket.maxBytes / 1024 / 1024
      } MB.`,
    );
  }

  const put = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: { 'content-type': file.type },
    body: file,
  });
  if (!put.ok) throw new Error(`The upload was rejected by storage (${put.status}).`);

  return apiSend(`/properties/${propertyId}/images`, PropertyImage, {
    method: 'POST',
    body: { storageKey: ticket.storageKey, ...(caption ? { caption } : {}) },
  });
}
