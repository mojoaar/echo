'use client';
import { useEffect, useRef, useState } from 'react';
import type { DnsLookupResult, DnsRecords } from '@/lib/dns';
import type { DnsResponse, DnssecInfo } from '@/lib/guards';
import { isDnsResponse } from '@/lib/guards';
import { rateLimitMessage } from '@/lib/http-messages';

type Group = { type: string; values: string[] };
type DnsResult = DnsLookupResult & DnsResponse;

const GROUPS: Array<{ type: string; key: keyof DnsRecords }> = [
  { type: 'A', key: 'a' },
  { type: 'AAAA', key: 'aaaa' },
  { type: 'CNAME', key: 'cname' },
  { type: 'MX', key: 'mx' },
  { type: 'NS', key: 'ns' },
  { type: 'SOA', key: 'soa' },
  { type: 'SRV', key: 'srv' },
  { type: 'TXT', key: 'txt' },
  { type: 'CAA', key: 'caa' },
];

const DNSSEC_LABELS: Record<DnssecInfo['status'], string> = {
  secure: 'Secure',
  insecure: 'Insecure',
  unknown: 'Unknown',
};

export default function DnsSection() {
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DnsResult | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    const name = value.trim();
    if (!name) {
      setResult(null);
      setError('Enter a hostname.');
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/dns?name=${encodeURIComponent(name)}`, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (res.status === 429) {
        setError(rateLimitMessage(res.headers.get('retry-after')));
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { code?: string } | null;
        setError(
          body?.code === 'rate_limited'
            ? rateLimitMessage(res.headers.get('retry-after'))
            : body?.code === 'upstream_timeout'
              ? 'DNS lookup timed out.'
              : body?.code === 'upstream_unavailable'
                ? 'DNS resolver unavailable.'
                : 'Enter a valid public hostname.',
        );
        return;
      }
      const body = await res.json();
      if (
        !isDnsResponse(body) ||
        !isDnsLookupMetadata(body)
      ) {
        setError('Could not resolve DNS records.');
        return;
      }
      setResult(body);
    } catch {
      if (controller.signal.aborted) return;
      setError('Could not resolve DNS records.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function resetForInput() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setLoading(false);
    setResult(null);
  }

  const groups: Group[] = result
    ? GROUPS.map(({ type, key }) => ({ type, values: result.records[key] })).filter(
        (g) => g.values.length > 0,
      )
    : [];

  return (
    <section className="dns">
      <h2 className="section-title">DNS lookup</h2>
      <form className="form" id="dns-form" role="search" onSubmit={submit}>
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
            resetForInput();
          }}
          placeholder="Resolve DNS records for a hostname — e.g. johansen.foo"
          aria-label="Hostname to resolve"
          spellCheck={false}
          autoComplete="off"
        />
        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? 'Resolving…' : 'Resolve'}
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}{' '}
          <button className="text-button" type="submit" form="dns-form">Retry</button>
        </p>
      )}
      {result ? (
        <>
          {groups.length > 0 ? (
            <div className="card dns-body">
              {groups.map((group) => (
                <div className="dns-group" key={group.type}>
                  <div className="dns-type">{group.type}</div>
                  <ul className="dns-values">
                    {group.values.map((v, i) => (
                      <li className="dns-value" key={`${group.type}-${i}`}>
                        {v}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="dns-empty muted">No records found for {result.name}.</p>
          )}
          <DnssecBlock dnssec={result.dnssec} />
          <div className="dns-meta" aria-live="polite">
            <span>{result.cache === 'hit' ? 'Cached result' : 'Fresh result'}</span>
            <span>{formatLocalIso(result.resolvedAt)}</span>
            <span>{result.durationMs} ms</span>
          </div>
        </>
      ) : null}
      {result?.partial && (
        <p className="dns-warning" role="status">
          Some record types could not be resolved. <button className="text-button" type="submit" form="dns-form">Retry</button>
        </p>
      )}
    </section>
  );
}

function DnssecBlock({ dnssec }: { dnssec: DnssecInfo }) {
  return (
    <section className="card dnssec" aria-label="DNSSEC">
      <div className="dnssec-head">
        <span className="dns-type">DNSSEC</span>
        <strong className={`dnssec-status dnssec-${dnssec.status}`}>
          {DNSSEC_LABELS[dnssec.status]}
        </strong>
        {dnssec.validated && <span className="dnssec-validated">Validated</span>}
      </div>
      {dnssec.ds.length > 0 && (
        <details className="dnssec-details">
          <summary>DS records</summary>
          <ul className="dns-values">
            {dnssec.ds.map((record, i) => (
              <li className="dns-value" key={`ds-${i}`}>{record}</li>
            ))}
          </ul>
        </details>
      )}
      {dnssec.dnskey.length > 0 && (
        <details className="dnssec-details">
          <summary>DNSKEY records</summary>
          <ul className="dns-values">
            {dnssec.dnskey.map((record, i) => (
              <li className="dns-value" key={`dnskey-${i}`}>{record}</li>
            ))}
          </ul>
        </details>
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

function isDnsLookupMetadata(value: unknown): value is DnsLookupResult {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    (candidate.cache === 'hit' || candidate.cache === 'miss') &&
    typeof candidate.resolvedAt === 'string' &&
    Number.isFinite(Date.parse(candidate.resolvedAt)) &&
    typeof candidate.durationMs === 'number' &&
    Number.isFinite(candidate.durationMs) &&
    candidate.durationMs >= 0 &&
    typeof candidate.partial === 'boolean'
  );
}
