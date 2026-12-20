'use client';
import { useEffect, useRef, useState } from 'react';
import type { PtrResponse } from '@/lib/guards';
import { isPtrResponse } from '@/lib/guards';
import { rateLimitMessage } from '@/lib/http-messages';

export default function PtrSection({ ip }: { ip: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PtrResponse | undefined>(undefined);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function load() {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ptr?ip=${encodeURIComponent(ip)}`, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (res.status === 429) {
        setError(rateLimitMessage(res.headers.get('retry-after')));
        setData(undefined);
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { code?: string } | null;
        setError(
          body?.code === 'upstream_timeout'
            ? 'PTR lookup timed out.'
            : body?.code === 'upstream_unavailable'
              ? 'DNS resolver unavailable.'
              : body?.code === 'invalid_input'
                ? 'PTR lookup is only available for public IP addresses.'
                : 'Could not load PTR records.',
        );
        setData(undefined);
        return;
      }
      const body = await res.json();
      if (!isPtrResponse(body)) {
        setError('Could not load PTR records.');
        setData(undefined);
        return;
      }
      setData(body);
    } catch {
      if (controller.signal.aborted) return;
      setError('Could not load PTR records.');
      setData(undefined);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <section className="ptr" aria-label="PTR records">
      <div className="ptr-head">
        <h2 className="section-title">PTR records</h2>
        <button className="btn" type="button" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : data ? 'Refresh PTR' : 'Load PTR records'}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button className="text-button" type="button" onClick={load}>Retry</button>
        </p>
      )}
      {data === undefined && !error && (
        <p className="whois-hint muted">Reverse-DNS hostnames for {ip}.</p>
      )}
      {data && (
        <>
          {data.hostnames.length > 0 ? (
            <div className="card whois-body">
              <ul className="dns-values ptr-values">
                {data.hostnames.map((hostname) => (
                  <li className="dns-value" key={hostname}>{hostname}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="dns-empty muted">No PTR records found for {ip}.</p>
          )}
          <div className="dns-meta" aria-live="polite">
            <span>{data.cache === 'hit' ? 'Cached result' : 'Fresh result'}</span>
            <span>{formatLocalIso(data.resolvedAt)}</span>
            <span>{data.durationMs} ms</span>
          </div>
        </>
      )}
    </section>
  );
}

function formatLocalIso(value: string): string {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absoluteOffset = Math.abs(offsetMinutes);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(Math.floor(absoluteOffset / 60))}:${pad(absoluteOffset % 60)}`;
}
