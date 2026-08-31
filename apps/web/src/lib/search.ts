import { SearchResponse, type SearchQuery } from '@rebms/shared';
import { apiGet } from './api';

export type SearchParams = Partial<SearchQuery>;

export function searchProperties(params: SearchParams) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || value === null) continue;
    search.set(key, String(value));
  }
  const suffix = search.toString();
  return apiGet(`/search/properties${suffix ? `?${suffix}` : ''}`, SearchResponse);
}

/** Facet keys the UI exposes, in the order they are rendered. */
export const FACET_ORDER = [
  { key: 'propertyType', label: 'Property type' },
  { key: 'bhk', label: 'Bedrooms' },
  { key: 'furnishing', label: 'Furnishing' },
  { key: 'possessionStatus', label: 'Possession' },
] as const;

export type FacetKey = (typeof FACET_ORDER)[number]['key'];

/** `SEMI_FURNISHED` reads badly in a filter list. */
export function humanise(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
