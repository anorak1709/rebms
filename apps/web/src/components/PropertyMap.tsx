import type { SearchHit } from '@rebms/shared';
// maplibre-gl v6 exposes named exports only; there is no default export.
import {
  LngLat,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { formatPrice } from '../lib/properties';

/**
 * Raster OpenStreetMap tiles, deliberately keyless.
 *
 * MapTiler or Mapbox would look better, and both need an account and a token in
 * the client bundle. For a demo the tile server's usage policy is the only
 * constraint that matters, and swapping in a vector style later is a change to
 * this object alone.
 */
const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

/** Metres between two points; used to turn the viewport into a radius. */
function distanceMetres(a: LngLat, b: LngLat): number {
  const R = 6_371_000;
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function PropertyMap({
  hits,
  selectedId,
  onSelect,
  onSearchArea,
  followResults,
}: {
  hits: SearchHit[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSearchArea: (area: { lat: number; lng: number; radiusMetres: number }) => void;
  /**
   * Move the viewport to cover the results. Switched off while a radius search
   * is active, because then the viewport is the query — refitting it would
   * fight the user and could loop.
   */
  followResults: boolean;
}) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Map<string, Marker>>(new Map());
  // Kept in a ref so the map is created once; re-creating it on every result
  // change would reset the viewport the user just panned.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!container.current || map.current) return;
    const instance = new MapLibreMap({
      container: container.current,
      style: OSM_STYLE,
      center: [73.8567, 18.5204],
      zoom: 10,
      attributionControl: { compact: true },
    });
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.current = instance;

    return () => {
      instance.remove();
      map.current = null;
      markers.current.clear();
    };
  }, []);

  // Markers are diffed rather than cleared and rebuilt, so panning during a
  // background refresh does not make the pins flicker.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    const wanted = new Set<string>();
    for (const hit of hits) {
      if (hit.latitude === null || hit.longitude === null) continue;
      wanted.add(hit.id);

      const existing = markers.current.get(hit.id);
      if (existing) {
        existing.getElement().dataset.selected = String(hit.id === selectedId);
        continue;
      }

      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'rebms-pin';
      element.dataset.selected = String(hit.id === selectedId);
      element.textContent = formatPrice(hit.expectedPrice);
      element.setAttribute('aria-label', hit.title);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelectRef.current(hit.id);
      });

      markers.current.set(
        hit.id,
        new Marker({ element }).setLngLat([hit.longitude, hit.latitude]).addTo(instance),
      );
    }

    for (const [id, marker] of markers.current) {
      if (!wanted.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
  }, [hits, selectedId]);

  // Filtering to another city should take the map there. Without this the pins
  // simply sit off-screen and the map looks broken.
  useEffect(() => {
    const instance = map.current;
    if (!instance || !followResults) return;

    const located = hits.filter((hit) => hit.latitude !== null && hit.longitude !== null);
    if (located.length === 0) return;

    const bounds = located.reduce(
      (acc, hit) => acc.extend([hit.longitude!, hit.latitude!] as [number, number]),
      new LngLatBounds(
        [located[0]!.longitude!, located[0]!.latitude!],
        [located[0]!.longitude!, located[0]!.latitude!],
      ),
    );
    instance.fitBounds(bounds, { padding: 56, maxZoom: 14, duration: 600 });
  }, [hits, followResults]);

  return (
    <div className="relative">
      <div
        ref={container}
        className="h-[28rem] w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
      />
      <button
        type="button"
        onClick={() => {
          const instance = map.current;
          if (!instance) return;
          const centre = instance.getCenter();
          // Radius = centre to the north-east corner, so the circle covers what
          // is on screen rather than a fraction of it.
          const radius = Math.round(distanceMetres(centre, instance.getBounds().getNorthEast()));
          onSearchArea({
            lat: Number(centre.lat.toFixed(6)),
            lng: Number(centre.lng.toFixed(6)),
            radiusMetres: Math.min(Math.max(radius, 200), 200_000),
          });
        }}
        className="absolute left-1/2 top-3 -translate-x-1/2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-2xs font-medium text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        Search this area
      </button>
    </div>
  );
}
