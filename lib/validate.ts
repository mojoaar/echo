export const IPV4_RE = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

const HEXTET_RE = /^[0-9a-fA-F]{1,4}$/;

export function isValidIpv4(ip: string): boolean {
  return IPV4_RE.test(ip);
}

export function ipv6Hextets(ip: string): number[] | null {
  let address = ip.toLowerCase();
  if (address.includes('.')) {
    const separator = address.lastIndexOf(':');
    if (separator < 0) return null;
    const ipv4 = address.slice(separator + 1);
    if (!isValidIpv4(ipv4)) return null;
    const [a, b, c, d] = ipv4.split('.').map(Number);
    address = `${address.slice(0, separator)}:${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  if (address.includes(':::')) return null;
  const hasDouble = address.includes('::');
  const sides = address.split('::');
  if (sides.length > 2) return null;
  const chunks = (s: string) => (s.length ? s.split(':') : []);
  const all = chunks(sides[0]).concat(sides.length === 2 ? chunks(sides[1]) : []);
  if (!all.every((h) => HEXTET_RE.test(h))) return null;
  const total = all.length;
  if (!hasDouble && total !== 8) return null;
  if (hasDouble && total > 7) return null;
  const left = chunks(sides[0]);
  const right = sides.length === 2 ? chunks(sides[1]) : [];
  const groups = hasDouble ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : all;
  return groups.map((group) => Number.parseInt(group, 16));
}

export function isValidIpv6(ip: string): boolean {
  return ipv6Hextets(ip) !== null;
}

export function isValidIp(ip: string): boolean {
  return isValidIpv4(ip) || isValidIpv6(ip);
}