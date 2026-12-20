import { describe, expect, it } from 'vitest';
import {
  isDnsResponse,
  isIpInfo,
  isPtrResponse,
  isRdapResponse,
  isStatsResponse,
} from './guards';

const dnsResponse = {
  name: 'example.com',
  records: {
    a: ['192.0.2.1'],
    aaaa: [],
    cname: [],
    mx: ['[10] mail.example.com'],
    ns: [],
    soa: [],
    srv: [],
    txt: ['v=spf1 -all'],
    caa: [],
  },
  dnssec: {
    status: 'secure',
    validated: true,
    ds: ['20326 8 2 E06D44B80B8F1D39A95C0B0D7C65D08458E880409BBC683457104237C7F8EC8D'],
    dnskey: [],
  },
};

const ptrResponse = {
  ip: '8.8.8.8',
  hostnames: ['dns.google'],
  cache: 'miss',
  resolvedAt: '2026-12-20T10:00:00.000Z',
  durationMs: 12,
};

const rdapResponse = {
  ip: {
    handle: 'NET-EXAMPLE',
    name: 'Example Network',
    startAddress: '192.0.2.0',
    endAddress: '192.0.2.255',
    country: 'US',
    cidr: '192.0.2.0/24',
    organization: 'Example Org',
    registrant: 'Example Org',
    abuse: { email: 'abuse@example.com', phone: null },
  },
  asn: {
    handle: 'AS64500',
    name: 'Example ASN',
    startAutnum: 64500,
    endAutnum: 64500,
    country: 'US',
    organization: 'Example Org',
    abuse: { email: 'abuse@example.com', phone: null },
  },
};

const statsResponse = {
  total: 12,
  last24h: 4,
  topCountries: [{ iso: 'US', count: 3 }],
  topIps: [{ ip: '192.0.2.1', count: 2 }],
  daily: [{ day: '2026-08-19', count: 4 }],
};

const ipInfo = {
  ip: '192.0.2.1',
  city: null,
  region: null,
  country: 'US',
  countryCode: 'US',
  countryName: 'United States',
  flag: '🇺🇸',
  org: 'Example Org',
  asn: 'AS64500',
  timezone: 'UTC',
  utcOffset: '+00:00',
  latitude: 0,
  longitude: 0,
  hostname: null,
  isPrivate: false,
};

describe('runtime response guards', () => {
  it('accepts valid payloads and ignores extra fields', () => {
    expect(isDnsResponse({ ...dnsResponse, extra: true })).toBe(true);
    expect(isRdapResponse({ ...rdapResponse, extra: true })).toBe(true);
    expect(isStatsResponse({ ...statsResponse, extra: true })).toBe(true);
    expect(isIpInfo({ ...ipInfo, extra: true })).toBe(true);
    expect(isRdapResponse({ ip: null, asn: null })).toBe(true);
  });
  it('rejects DNS payloads with missing arrays or wrong scalar types', () => {
    expect(isDnsResponse({ ...dnsResponse, name: 42 })).toBe(false);
    expect(isDnsResponse({ ...dnsResponse, records: { ...dnsResponse.records, a: '192.0.2.1' } })).toBe(
      false,
    );
    expect(isDnsResponse({ ...dnsResponse, records: { ...dnsResponse.records, txt: undefined } })).toBe(
      false,
    );
    expect(isDnsResponse({ ...dnsResponse, dnssec: undefined })).toBe(false);
    expect(isDnsResponse({ ...dnsResponse, dnssec: { ...dnsResponse.dnssec, status: 'bogus' } })).toBe(false);
    expect(isDnsResponse({ ...dnsResponse, dnssec: { ...dnsResponse.dnssec, validated: 'yes' } })).toBe(false);
    expect(isDnsResponse({ ...dnsResponse, dnssec: { ...dnsResponse.dnssec, ds: '20326' } })).toBe(false);
  });

  it('accepts and rejects PTR payloads', () => {
    expect(isPtrResponse({ ...ptrResponse, extra: true })).toBe(true);
    expect(isPtrResponse({ ...ptrResponse, ip: 8 })).toBe(false);
    expect(isPtrResponse({ ...ptrResponse, hostnames: 'dns.google' })).toBe(false);
    expect(isPtrResponse({ ...ptrResponse, cache: 'stale' })).toBe(false);
    expect(isPtrResponse({ ...ptrResponse, resolvedAt: 'not-a-date' })).toBe(false);
    expect(isPtrResponse({ ...ptrResponse, durationMs: -1 })).toBe(false);
  });

  it('rejects RDAP payloads with malformed optional fields', () => {
    expect(isRdapResponse({ ...rdapResponse, ip: { ...rdapResponse.ip, organization: 42 } })).toBe(false);
    expect(isRdapResponse({ ...rdapResponse, ip: { ...rdapResponse.ip, abuse: { email: 'abuse@example.com' } } })).toBe(false);
    expect(isRdapResponse({ ...rdapResponse, asn: { ...rdapResponse.asn, abuse: 'abuse@example.com' } })).toBe(false);
  });

  it('rejects ASN ranges that are negative, fractional, or unsafe integers', () => {
    expect(isRdapResponse({ ...rdapResponse, asn: { ...rdapResponse.asn, startAutnum: -1 } })).toBe(false);
    expect(isRdapResponse({ ...rdapResponse, asn: { ...rdapResponse.asn, startAutnum: 1.5 } })).toBe(false);
    expect(isRdapResponse({
      ...rdapResponse,
      asn: { ...rdapResponse.asn, endAutnum: Number.MAX_SAFE_INTEGER + 1 },
    })).toBe(false);
  });

  it('rejects stats payloads with missing arrays or wrong scalar types', () => {
    expect(isStatsResponse({ ...statsResponse, total: '12' })).toBe(false);
    expect(isStatsResponse({ ...statsResponse, topIps: undefined })).toBe(false);
    expect(isStatsResponse({ ...statsResponse, daily: [{ day: 'today', count: '4' }] })).toBe(false);
  });

  it('rejects IP info payloads with wrong nullable and scalar types', () => {
    expect(isIpInfo({ ...ipInfo, city: 42 })).toBe(false);
    expect(isIpInfo({ ...ipInfo, latitude: '0' })).toBe(false);
    expect(isIpInfo({ ...ipInfo, isPrivate: 'false' })).toBe(false);
  });
});
