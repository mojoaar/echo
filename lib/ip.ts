import { isIP } from 'node:net';
import { ipv6Hextets, isValidIp, isValidIpv4 } from './validate';

export type IpKind = 'public' | 'private' | 'loopback' | 'linklocal' | 'reserved';

const IPV4_MAPPED_RE = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/;

export function normalizeIp(ip: string): string {
  const trimmed = ip.trim().toLowerCase();
  const mapped = IPV4_MAPPED_RE.exec(trimmed);
  if (mapped && isValidIpv4(mapped[1])) return mapped[1];
  return trimmed;
}

export function trustProxyHeaders(): boolean {
  const value = process.env.TRUST_PROXY?.trim().toLowerCase();
  return value === '1' || value === 'true';
}

export function extractVisitorIp(headers: Headers): string | null {
  if (!trustProxyHeaders()) return null;
  const xri = headers.get('x-real-ip');
  if (xri) {
    const normalized = normalizeIp(xri);
    if (isValidIp(normalized)) return normalized;
  }
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const normalized = normalizeIp(xff.split(',')[0]);
    if (isValidIp(normalized)) return normalized;
  }
  return null;
}

export function classifyIp(ip: string): IpKind {
  const normalized = normalizeIp(ip);
  if (normalized === '::1' || normalized.startsWith('127.')) return 'loopback';
  if (normalized === '::' || normalized === '0.0.0.0') return 'reserved';
  if (normalized.includes(':')) {
    const hextets = ipv6Hextets(normalized);
    if (!hextets) return 'reserved';
    if (hextets.every((h) => h === 0)) return 'reserved';
    if (hextets.slice(0, 7).every((h) => h === 0) && hextets[7] === 1) return 'loopback';
    if (hextets.slice(0, 5).every((h) => h === 0) && hextets[5] === 0xffff) {
      const mapped = `${hextets[6] >> 8}.${hextets[6] & 255}.${hextets[7] >> 8}.${hextets[7] & 255}`;
      return classifyIp(mapped);
    }
    if (hextets.slice(0, 6).every((h) => h === 0)) return 'reserved';
    if (hextets[0] === 0x2001 && hextets[1] === 0x0db8) return 'reserved';
    if (hextets[0] === 0x0100 && hextets.slice(1, 4).every((h) => h === 0)) return 'reserved';
    const first = hextets[0];
    if ((first & 0xfe00) === 0xfc00) return 'private';
    if ((first & 0xffc0) === 0xfe80) return 'linklocal';
    if ((first & 0xff00) === 0xfe00) return 'reserved';
    if ((first & 0xff00) === 0xff00) return 'reserved';
    return 'public';
  }
  const parts = normalized.split('.').map((p) => Number(p));
  if (parts[0] === 0) return 'reserved';
  if (parts[0] === 10) return 'private';
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return 'private';
  if (parts[0] === 192 && parts[1] === 168) return 'private';
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return 'private';
  if (parts[0] === 169 && parts[1] === 254) return 'linklocal';
  if (parts[0] === 192 && parts[1] === 0 && parts[2] === 0) return 'reserved';
  if (parts[0] === 192 && parts[1] === 0 && parts[2] === 2) return 'reserved';
  if (parts[0] === 192 && parts[1] === 88 && parts[2] === 99) return 'reserved';
  if (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) return 'reserved';
  if (parts[0] === 198 && parts[1] === 51 && parts[2] === 100) return 'reserved';
  if (parts[0] === 203 && parts[1] === 0 && parts[2] === 113) return 'reserved';
  if (parts[0] >= 224) return 'reserved';
  return 'public';
}

export function isPublicIp(ip: string): boolean {
  return isIP(normalizeIp(ip)) !== 0 && classifyIp(ip) === 'public';
}