import { promises as dns } from 'node:dns';
import { isIP } from 'node:net';
import { isPublicIp, normalizeIp } from './ip';

export interface DnsRecords {
  a: string[];
  aaaa: string[];
  cname: string[];
  mx: string[];
  ns: string[];
  soa: string[];
  srv: string[];
  txt: string[];
  caa: string[];
}

export interface DnsLookupResult {
  records: DnsRecords;
  cache: 'hit' | 'miss';
  resolvedAt: string;
  durationMs: number;
  partial: boolean;
}

export interface PtrLookupResult {
  hostnames: string[];
  cache: 'hit' | 'miss';
  resolvedAt: string;
  durationMs: number;
}

export interface DnssecInfo {
  status: 'secure' | 'insecure' | 'unknown';
  validated: boolean;
  ds: string[];
  dnskey: string[];
}

export interface DnsResolver {
  resolve(hostname: string, rrtype: string): Promise<unknown>;
  reverse?(ip: string): Promise<string[]>;
  cancel?: () => void;
}

export type DnsErrorCode = 'invalid_input' | 'upstream_timeout' | 'upstream_unavailable';

export class DnsError extends Error {
  readonly code: DnsErrorCode;

  constructor(code: DnsErrorCode) {
    super(code);
    this.name = 'DnsError';
    this.code = code;
  }
}

const DNS_TIMEOUT_MS = 6_000;
const DNS_MAX_CONCURRENCY = 2;
const DNS_CACHE_TTL_MS = 30_000;
const DNS_FAILURE_TTL_MS = 5_000;
const DNS_CACHE_MAX = 100;
const LABEL_RE = /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/;
const RECORD_TYPES = ['a', 'aaaa', 'cname', 'mx', 'ns', 'soa', 'srv', 'txt', 'caa'] as const;
const RRTYPES = {
  a: 'A',
  aaaa: 'AAAA',
  cname: 'CNAME',
  mx: 'MX',
  ns: 'NS',
  soa: 'SOA',
  srv: 'SRV',
  txt: 'TXT',
  caa: 'CAA',
} as const;
const DISALLOWED_SUFFIXES = [
  '.local',
  '.internal',
  '.localhost',
  '.home.arpa',
  '.test',
  '.invalid',
  '.example',
];

type RecordsKey = keyof DnsRecords;
type SettledCacheEntry = {
  result: DnsLookupResult;
  expiresAt: number;
};

const settledCache = new Map<string, SettledCacheEntry>();
const pendingCache = new Map<string, Promise<DnsLookupResult>>();
const ptrSettledCache = new Map<string, { result: PtrLookupResult; expiresAt: number }>();
const ptrPendingCache = new Map<string, Promise<PtrLookupResult>>();
const dnssecCache = new Map<string, { info: DnssecInfo; expiresAt: number }>();

export function clearDnsCache(): void {
  settledCache.clear();
  pendingCache.clear();
  ptrSettledCache.clear();
  ptrPendingCache.clear();
  dnssecCache.clear();
}

function envNumber(name: string, fallback: number, minimum: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= minimum ? value : fallback;
}

function config() {
  return {
    timeoutMs: envNumber('DNS_TIMEOUT_MS', DNS_TIMEOUT_MS, 1),
    maxConcurrency: Math.min(envNumber('DNS_MAX_CONCURRENCY', DNS_MAX_CONCURRENCY, 1), RECORD_TYPES.length),
    cacheTtlMs: envNumber('DNS_CACHE_TTL_MS', DNS_CACHE_TTL_MS, 0),
    failureTtlMs: envNumber('DNS_FAILURE_TTL_MS', DNS_FAILURE_TTL_MS, 0),
    cacheMax: envNumber('DNS_CACHE_MAX', DNS_CACHE_MAX, 1),
  };
}

export function isValidHostname(name: string): boolean {
  if (name.length === 0 || name.length > 253) return false;
  const labels = name.split('.');
  if (labels.some((label) => label.length === 0 || label.length > 63)) return false;
  return labels.every((label) => LABEL_RE.test(label));
}

export function isPublicHostname(name: string): boolean {
  const normalized = name.toLowerCase();
  if (isIP(name) !== 0) return false;
  if (!isValidHostname(normalized) || normalized.split('.').length < 2) return false;
  if (normalized === 'localhost' || normalized.split('.').some((label) => label === 'localhost')) {
    return false;
  }
  return !DISALLOWED_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

function normalize(rrtype: string, value: unknown): string[] {
  if (rrtype === 'MX' && Array.isArray(value)) {
    return (value as Array<{ exchange: string; priority: number }>).map(
      (m) => `[${m.priority}] ${m.exchange}`,
    );
  }
  if (rrtype === 'TXT' && Array.isArray(value)) {
    return (value as string[][]).map((chunks) => chunks.join(''));
  }
  if (rrtype === 'SOA' && value && typeof value === 'object') {
    const soa = value as { nsname?: string; hostmaster?: string };
    return [soa.nsname && soa.hostmaster ? `${soa.nsname} ${soa.hostmaster}` : ''].filter(Boolean);
  }
  if (rrtype === 'SRV' && Array.isArray(value)) {
    return (value as Array<{ name: string; port: number; priority: number; weight: number }>).map(
      (s) => `[${s.priority} ${s.weight}] ${s.name}:${s.port}`,
    );
  }
  if (rrtype === 'CAA' && Array.isArray(value)) {
    return (value as Array<{
      critical?: boolean;
      issue?: string;
      issuewild?: string;
      iodef?: string;
      contactemail?: string;
      contactphone?: string;
    }>)
      .map((record) => {
        const parts: string[] = [];
        if (record.issue) parts.push(record.issue);
        if (record.issuewild) parts.push(`issuewild=${record.issuewild}`);
        if (record.iodef) parts.push(`iodef=${record.iodef}`);
        if (record.contactemail) parts.push(`contactemail=${record.contactemail}`);
        if (record.contactphone) parts.push(`contactphone=${record.contactphone}`);
        if (parts.length === 0) return null;
        const text = parts.join(' ');
        return record.critical ? `[critical] ${text}` : text;
      })
      .filter((entry): entry is string => entry !== null);
  }
  return Array.isArray(value) ? (value as string[]) : [];
}

function isExpectedMissing(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return ['ENODATA', 'ENOTFOUND', 'NODATA'].includes(String(candidate.code ?? candidate.message ?? ''));
}

function isSafeAddress(value: string): boolean {
  const normalized = normalizeIp(value);
  if (!isPublicIp(normalized)) return false;
  if (isIP(normalized) === 4) {
    const parts = normalized.split('.').map(Number);
    const [first, second, third] = parts;
    if (first === 192 && second === 0 && third === 0) return false;
    if (first === 192 && second === 0 && third === 2) return false;
    if (first === 192 && second === 88 && third === 99) return false;
    if (first === 198 && second === 18) return false;
    if (first === 198 && second === 19) return false;
    if (first === 198 && second === 51 && third === 100) return false;
    if (first === 203 && second === 0 && third === 113) return false;
    return true;
  }
  const groups = parseIpv6(normalized);
  if (!groups) return false;
  if (groups.every((group) => group === 0)) return false;
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return false;
  if ((groups[0] & 0xfe00) === 0xfc00) return false;
  if ((groups[0] & 0xffc0) === 0xfe80) return false;
  if ((groups[0] & 0xff00) === 0xff00) return false;
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return false;
  if (groups[0] === 0x2001 && groups[1] === 0x0002 && groups[2] === 0) return false;
  if (groups[0] === 0x2001 && (groups[1] & 0xfff0) === 0x0010) return false;
  if (groups[0] === 0x2001 && (groups[1] & 0xfff0) === 0x0020) return false;
  if ((groups[0] & 0xfff0) === 0x3ff0) return false;
  if (groups[0] === 0x0100 && groups.slice(1, 4).every((group) => group === 0)) return false;
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) return false;
  return true;
}

function parseIpv6(value: string): number[] | null {
  let address = value.toLowerCase();
  if (address.includes('.')) {
    const separator = address.lastIndexOf(':');
    if (separator < 0) return null;
    const ipv4 = address.slice(separator + 1).split('.').map(Number);
    if (ipv4.length !== 4 || ipv4.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
      return null;
    }
    address = `${address.slice(0, separator)}:${((ipv4[0] << 8) | ipv4[1]).toString(16)}:${((ipv4[2] << 8) | ipv4[3]).toString(16)}`;
  }

  const halves = address.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  if (halves.length === 1 && left.length !== 8) return null;
  if (halves.length === 2 && left.length + right.length >= 8) return null;
  const groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

async function resolveUncached(
  name: string,
  injectedResolver: DnsResolver | undefined,
): Promise<DnsLookupResult> {
  const startedAt = Date.now();
  const settings = config();
  let resolver: DnsResolver;
  try {
    resolver = injectedResolver ?? new dns.Resolver();
  } catch {
    throw new DnsError('upstream_unavailable');
  }

  async function one(type: RecordsKey): Promise<{ values: string[]; partial: boolean }> {
    try {
      const values = normalize(RRTYPES[type], await resolver.resolve(name, RRTYPES[type]));
      if (type === 'a' || type === 'aaaa') {
        return { values: values.filter(isSafeAddress), partial: false };
      }
      return { values, partial: false };
    } catch (error) {
      return { values: [], partial: !isExpectedMissing(error) };
    }
  }

  const results: Array<{ values: string[]; partial: boolean }> = [];
  let next = 0;
  let cancelled = false;
  const worker = async () => {
    while (!cancelled && next < RECORD_TYPES.length) {
      const index = next;
      next += 1;
      const result = await one(RECORD_TYPES[index]);
      if (cancelled) throw new DnsError('upstream_timeout');
      results[index] = result;
    }
  };
  const work = Promise.all(
    Array.from({ length: settings.maxConcurrency }, () => worker()),
  ).then(() => results);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      cancelled = true;
      resolver.cancel?.();
      reject(new DnsError('upstream_timeout'));
    }, settings.timeoutMs);
  });
  const completed = await Promise.race([work, timeout]);
  if (timer) clearTimeout(timer);
  const values = completed.map((result) => result.values);
  return {
    records: {
      a: values[0],
      aaaa: values[1],
      cname: values[2],
      mx: values[3],
      ns: values[4],
      soa: values[5],
      srv: values[6],
      txt: values[7],
      caa: values[8],
    },
    cache: 'miss',
    resolvedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    partial: completed.some((result) => result.partial),
  };
}

export async function resolveRecords(
  name: string,
  resolver?: DnsResolver,
): Promise<DnsLookupResult> {
  const normalized = name.toLowerCase();
  if (!isPublicHostname(normalized)) throw new DnsError('invalid_input');
  const now = Date.now();
  const pending = pendingCache.get(normalized);
  if (pending) {
    return pending.then((result) => ({ ...result, cache: 'hit' }));
  }
  const existing = settledCache.get(normalized);
  if (existing && existing.expiresAt > now) {
    return Promise.resolve({ ...existing.result, cache: 'hit' });
  }
  if (existing) settledCache.delete(normalized);
  const settings = config();
  if (pendingCache.size >= settings.cacheMax) {
    throw new DnsError('upstream_unavailable');
  }
  const promise = resolveUncached(normalized, resolver).then(
    (result) => {
      if (pendingCache.get(normalized) === promise) pendingCache.delete(normalized);
      while (settledCache.size >= settings.cacheMax) {
        const oldest = settledCache.keys().next().value;
        if (oldest === undefined) break;
        settledCache.delete(oldest);
      }
      settledCache.set(normalized, {
        result,
        expiresAt: Date.now() + (result.partial ? settings.failureTtlMs : settings.cacheTtlMs),
      });
      return result;
    },
    (error) => {
      if (pendingCache.get(normalized) === promise) pendingCache.delete(normalized);
      throw error;
    },
  );
  pendingCache.set(normalized, promise);
  return promise;
}

async function resolvePtrUncached(
  ip: string,
  injectedResolver: DnsResolver | undefined,
): Promise<PtrLookupResult> {
  const startedAt = Date.now();
  const settings = config();
  let resolver: DnsResolver;
  try {
    resolver = injectedResolver ?? new dns.Resolver();
  } catch {
    throw new DnsError('upstream_unavailable');
  }
  if (!resolver.reverse) throw new DnsError('upstream_unavailable');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      resolver.cancel?.();
      reject(new DnsError('upstream_timeout'));
    }, settings.timeoutMs);
  });
  try {
    const lookup = Promise.resolve().then(() => resolver.reverse!(ip));
    const names = await Promise.race([lookup, timeout]);
    const hostnames = [...new Set(
      names
        .map((name) => name.trim().toLowerCase().replace(/\.$/, ''))
        .filter(Boolean),
    )];
    return {
      hostnames,
      cache: 'miss',
      resolvedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    if (error instanceof DnsError) throw error;
    if (isExpectedMissing(error)) {
      return {
        hostnames: [],
        cache: 'miss',
        resolvedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
      };
    }
    throw new DnsError('upstream_unavailable');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function resolvePtr(
  ip: string,
  resolver?: DnsResolver,
): Promise<PtrLookupResult> {
  const normalized = normalizeIp(ip);
  if (!isPublicIp(normalized)) throw new DnsError('invalid_input');
  const now = Date.now();
  const pending = ptrPendingCache.get(normalized);
  if (pending) {
    return pending.then((result) => ({ ...result, cache: 'hit' }));
  }
  const existing = ptrSettledCache.get(normalized);
  if (existing && existing.expiresAt > now) {
    return Promise.resolve({ ...existing.result, cache: 'hit' });
  }
  if (existing) ptrSettledCache.delete(normalized);
  const settings = config();
  if (ptrPendingCache.size >= settings.cacheMax) {
    throw new DnsError('upstream_unavailable');
  }
  const promise = resolvePtrUncached(normalized, resolver).then(
    (result) => {
      if (ptrPendingCache.get(normalized) === promise) ptrPendingCache.delete(normalized);
      while (ptrSettledCache.size >= settings.cacheMax) {
        const oldest = ptrSettledCache.keys().next().value;
        if (oldest === undefined) break;
        ptrSettledCache.delete(oldest);
      }
      ptrSettledCache.set(normalized, {
        result,
        expiresAt: Date.now() + settings.cacheTtlMs,
      });
      return result;
    },
    (error) => {
      if (ptrPendingCache.get(normalized) === promise) ptrPendingCache.delete(normalized);
      throw error;
    },
  );
  ptrPendingCache.set(normalized, promise);
  return promise;
}

interface DohAnswer {
  type?: unknown;
  data?: unknown;
}

async function queryDoh(
  name: string,
  type: 'DNSKEY' | 'DS',
  recordType: number,
  doFetch: typeof fetch,
  signal: AbortSignal,
): Promise<{ ad: boolean; records: string[] }> {
  const base = process.env.DNS_DOH_URL?.trim() || 'https://cloudflare-dns.com/dns-query';
  const url = new URL(base);
  url.searchParams.set('name', name);
  url.searchParams.set('type', type);
  url.searchParams.set('do', '1');
  const response = await doFetch(url.toString(), {
    headers: { accept: 'application/dns-json' },
    signal,
  });
  if (!response.ok) throw new Error(`DoH HTTP ${response.status}`);
  const data = await response.json() as { AD?: unknown; Answer?: unknown };
  const answers = Array.isArray(data.Answer) ? data.Answer as DohAnswer[] : [];
  const records = answers
    .filter((answer) => answer.type === recordType && typeof answer.data === 'string')
    .map((answer) => answer.data as string);
  return { ad: data.AD === true, records };
}

export async function resolveDnssec(
  name: string,
  doFetch: typeof fetch = fetch,
): Promise<DnssecInfo> {
  const normalized = name.toLowerCase();
  const now = Date.now();
  const cached = dnssecCache.get(normalized);
  if (cached && cached.expiresAt > now) return cached.info;
  const settings = config();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  let info: DnssecInfo;
  let failed = false;
  try {
    const [dnskeyResult, dsResult] = await Promise.all([
      queryDoh(normalized, 'DNSKEY', 48, doFetch, controller.signal),
      queryDoh(normalized, 'DS', 43, doFetch, controller.signal),
    ]);
    const validated = dnskeyResult.ad || dsResult.ad;
    const hasRecords = dnskeyResult.records.length > 0 || dsResult.records.length > 0;
    info = {
      status: validated && hasRecords ? 'secure' : 'insecure',
      validated,
      ds: dsResult.records,
      dnskey: dnskeyResult.records,
    };
  } catch {
    failed = true;
    info = { status: 'unknown', validated: false, ds: [], dnskey: [] };
  } finally {
    clearTimeout(timer);
  }
  while (dnssecCache.size >= settings.cacheMax) {
    const oldest = dnssecCache.keys().next().value;
    if (oldest === undefined) break;
    dnssecCache.delete(oldest);
  }
  dnssecCache.set(normalized, {
    info,
    expiresAt: Date.now() + (failed ? settings.failureTtlMs : settings.cacheTtlMs),
  });
  return info;
}
