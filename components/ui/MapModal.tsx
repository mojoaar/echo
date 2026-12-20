'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

let leafletPromise: Promise<void> | null = null;
const LEAFLET_BASE = '/vendor/leaflet/1.9.4';

type Leaflet = {
  map: (el: HTMLElement, opts: Record<string, unknown>) => { setView: (c: [number, number], z: number) => unknown; remove: () => void };
  tileLayer: (url: string, opts: Record<string, unknown>) => {
    addTo: (map: unknown) => unknown;
    on?: (event: string, fn: () => void) => unknown;
  };
  divIcon: (opts: Record<string, unknown>) => unknown;
  marker: (c: [number, number], opts?: { icon?: unknown }) => { addTo: (map: unknown) => { bindPopup: (t: string) => { openPopup: () => unknown } } };
};

declare global {
  interface Window {
    L?: Leaflet;
  }
}

function ensureLeaflet(): Promise<void> {
  if (window.L) return Promise.resolve();
  leafletPromise ??= new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${LEAFLET_BASE}/leaflet.css`;
    const script = document.createElement('script');
    script.src = `${LEAFLET_BASE}/leaflet.js`;
    let cssLoaded = false;
    let jsLoaded = false;
    const finish = () => {
      if (cssLoaded && jsLoaded) resolve();
    };
    link.onload = () => {
      cssLoaded = true;
      finish();
    };
    link.onerror = () => {
      leafletPromise = null;
      reject(new Error('leaflet css failed to load'));
    };
    script.onload = () => {
      jsLoaded = true;
      finish();
    };
    script.onerror = () => {
      leafletPromise = null;
      reject(new Error('leaflet failed to load'));
    };
    document.head.appendChild(link);
    document.head.appendChild(script);
  });
  return leafletPromise;
}

export function tileUrl(theme: 'dark' | 'light', apiKey?: string): string {
  const style = theme === 'dark' ? 'dark_all' : 'light_all';
  const url = `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png`;
  return apiKey ? `${url}?key=${encodeURIComponent(apiKey)}` : url;
}

export function MapTrigger({ lat, lon, apiKey }: { lat: number; lon: number; apiKey?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>Open map</button>
      {open && <MapModal lat={lat} lon={lon} apiKey={apiKey} onClose={() => setOpen(false)} />}
    </>
  );
}

export default function MapModal({ lat, lon, apiKey, onClose }: { lat: number; lon: number; apiKey?: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    let map: { remove: () => void; invalidateSize: () => void } | null = null;
    let cancelled = false;
    ensureLeaflet()
      .then(() => {
        if (cancelled || !ref.current || !window.L) return;
        const L = window.L;
        const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        map = L.map(ref.current, { scrollWheelZoom: false }).setView([lat, lon], 11) as unknown as { remove: () => void; invalidateSize: () => void };
        const layer = L.tileLayer(tileUrl(theme, apiKey), {
          attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
          subdomains: 'abcd',
          maxZoom: 19,
        });
        layer.on?.('tileerror', () => {
          if (!cancelled) setMapError(true);
        });
        layer.addTo(map);
        const icon = L.divIcon({
          className: 'map-pin-wrap',
          html: '<div class="map-pin"></div>',
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        L.marker([lat, lon], { icon }).addTo(map).bindPopup(`${lat.toFixed(4)}, ${lon.toFixed(4)}`).openPopup();
        requestAnimationFrame(() => {
          if (!cancelled && map) map.invalidateSize();
        });
      })
      .catch(() => {
        if (!cancelled) setMapError(true);
      });
    return () => {
      cancelled = true;
      if (map) map.remove();
    };
  }, [lat, lon, apiKey]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusables = node.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    node.addEventListener('keydown', onKeyDown);
    return () => {
      node.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus();
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="map-modal-title" onClick={onClose}>
      <div ref={dialogRef} className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span id="map-modal-title">{lat.toFixed(4)}, {lon.toFixed(4)}</span>
          <button ref={closeRef} className="btn" onClick={onClose}>Close</button>
        </div>
        {mapError ? (
          <div className="modal-map" style={{ display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>Failed to load map</div>
        ) : (
          <div ref={ref} className="modal-map" />
        )}
        <div className="modal-note">Approximate location based on IP address — city-level precision.</div>
      </div>
    </div>,
    document.body,
  );
}
