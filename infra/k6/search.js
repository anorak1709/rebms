import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

/**
 * The performance NFR, made measurable:
 *
 *   "A filtered search over 1,00,000 listings should return the first page
 *    within 2 seconds; the system should support 500 concurrent users."
 *
 * Run:  ./dev.sh bench           (see dev.sh)
 *
 * The scenario is a mix of the query shapes a real user produces, not a single
 * cached query repeated — a benchmark that only measures one hot query measures
 * the cache, not the system.
 */
const BASE = __ENV.BASE_URL || 'http://api:3000';
const VUS = Number(__ENV.VUS || 50);
const DURATION = __ENV.DURATION || '30s';

const byShape = {
  freeText: new Trend('q_free_text', true),
  filtered: new Trend('q_filtered', true),
  faceted: new Trend('q_faceted', true),
  geo: new Trend('q_geo', true),
  deepPage: new Trend('q_deep_page', true),
};

export const options = {
  scenarios: {
    search: {
      executor: 'constant-vus',
      vus: VUS,
      duration: DURATION,
    },
  },
  thresholds: {
    // The NFR itself.
    'http_req_duration{expected_response:true}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};

const CITIES = ['Pune', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Chennai', 'Jaipur'];
const TERMS = ['apartment', 'sunlit villa', 'corner shop', 'sea facing', 'park facing', 'office'];
const TYPES = ['APARTMENT', 'VILLA', 'PLOT', 'OFFICE', 'SHOP'];

function pick(values) {
  return values[Math.floor(Math.random() * values.length)];
}

const SHAPES = [
  // Free text, the least cacheable path.
  () => ['freeText', `/api/search/properties?q=${encodeURIComponent(pick(TERMS))}`],
  // The shape the NFR actually names: a filtered search.
  () => [
    'filtered',
    `/api/search/properties?city=${pick(CITIES)}&propertyType=${pick(TYPES)}` +
      `&bhk=${1 + Math.floor(Math.random() * 4)}&minPrice=2500000&maxPrice=90000000&sort=price_asc`,
  ],
  // Filters plus facet counts, which is what a real results page renders.
  () => ['faceted', `/api/search/properties?city=${pick(CITIES)}&minArea=800&sort=newest`],
  // Radius search around a city centre.
  () => ['geo', `/api/search/properties?lat=18.5204&lng=73.8567&radiusMetres=8000&sort=price_desc`],
  // Deep pagination, where naive offset paging falls over.
  () => ['deepPage', `/api/search/properties?city=Mumbai&page=${20 + Math.floor(Math.random() * 30)}`],
];

export default function () {
  const [shape, path] = pick(SHAPES)();
  const response = http.get(`${BASE}${path}`, { tags: { shape } });

  byShape[shape].add(response.timings.duration);

  check(response, {
    'status 200': (r) => r.status === 200,
    'served by meilisearch': (r) => {
      try {
        return r.json('engine') === 'meilisearch';
      } catch {
        return false;
      }
    },
    'first page within 2s': (r) => r.timings.duration < 2000,
  });
}
