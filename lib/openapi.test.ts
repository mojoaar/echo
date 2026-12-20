import { describe, expect, it } from 'vitest';
import { openApiDocument } from './openapi';
import { GET } from '@/app/openapi.json/route';

const paths = [
  '/api/ip',
  '/api/json',
  '/api/whois',
  '/api/dns',
  '/api/ptr',
  '/api/history',
  '/api/stats',
  '/api/health',
] as const;

describe('openApiDocument', () => {
  const doc = openApiDocument('1.2.3');

  it('is an OpenAPI 3.1 document with the supplied version', () => {
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.info.version).toBe('1.2.3');
  });

  it('documents every public endpoint', () => {
    expect(Object.keys(doc.paths).sort()).toEqual([...paths].sort());
    for (const path of paths) {
      expect(doc.paths[path].get).toBeDefined();
    }
  });

  it('documents auth and the deprecated query token', () => {
    expect(doc.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(doc.components.securitySchemes.statsQueryToken).toMatchObject({ type: 'apiKey', in: 'query', name: 'token' });
    expect(doc.paths['/api/stats'].get.security).toContainEqual({ bearerAuth: [] });
    expect(doc.paths['/api/stats'].get.parameters[0]).toMatchObject({ name: 'token', deprecated: true });
    expect(doc.paths['/api/health'].get.description).toMatch(/HEALTH_TOKEN/);
  });

  it('defines the key response schemas', () => {
    expect(doc.components.schemas.IpInfo.required).toContain('countryCode');
    expect(doc.components.schemas.DnsResponse.required).toContain('records');
    expect(doc.components.schemas.DnsRecords.required).toEqual(
      expect.arrayContaining(['cname', 'srv', 'caa']),
    );
    expect(doc.components.schemas.PtrResponse.required).toContain('hostnames');
    expect(doc.components.schemas.DnsResponse.required).toContain('dnssec');
    expect(doc.components.schemas.StatsResponse.required).toContain('topIps');
  });
});

describe('GET /openapi.json', () => {
  it('serves the document as cacheable JSON', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    const body = await response.json();
    expect(body.openapi).toBe('3.1.0');
    expect(body.paths['/api/json']).toBeDefined();
  });
});
