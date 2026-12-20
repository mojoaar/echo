const nullableString = { type: ['string', 'null'] };
const nullableNumber = { type: ['number', 'null'] };

const rateLimitHeaders = {
  'x-ratelimit-limit': { $ref: '#/components/headers/RateLimitLimit' },
  'x-ratelimit-remaining': { $ref: '#/components/headers/RateLimitRemaining' },
};

export function openApiDocument(version: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'echo API',
      version,
      description: 'IP, geo, WHOIS/RDAP and DNS lookup API.',
    },
    servers: [{ url: '/' }],
    tags: [
      { name: 'Public', description: 'Public lookup and aggregate endpoints.' },
      { name: 'Private', description: 'Token-protected owner endpoints.' },
    ],
    paths: {
      '/api/ip': {
        get: {
          tags: ['Public'],
          summary: 'Get the visitor IP or look up a specific IP',
          parameters: [{ $ref: '#/components/parameters/Ip' }],
          responses: {
            '200': {
              description: 'Normalized IP address as plain text.',
              content: { 'text/plain': { schema: { type: 'string' } } },
              headers: rateLimitHeaders,
            },
            '400': { $ref: '#/components/responses/BadRequest' },
            '429': { $ref: '#/components/responses/RateLimited' },
          },
        },
      },
      '/api/json': {
        get: {
          tags: ['Public'],
          summary: 'Look up the full geo and network payload',
          description: 'Returns CORS headers. The visitor IP is used when ?ip= is omitted.',
          parameters: [{ $ref: '#/components/parameters/Ip' }],
          responses: {
            '200': {
              description: 'Normalized IP lookup payload.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/IpInfo' } } },
              headers: rateLimitHeaders,
            },
            '400': { $ref: '#/components/responses/BadRequest' },
            '429': { $ref: '#/components/responses/RateLimited' },
          },
        },
      },
      '/api/whois': {
        get: {
          tags: ['Public'],
          summary: 'Look up WHOIS/RDAP registration and ASN data',
          description: 'Returns CORS headers. The visitor IP is used when ?ip= is omitted.',
          parameters: [{ $ref: '#/components/parameters/Ip' }],
          responses: {
            '200': {
              description: 'RDAP registration and ASN data.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/RdapResponse' } } },
              headers: rateLimitHeaders,
            },
            '400': { $ref: '#/components/responses/BadRequest' },
            '429': { $ref: '#/components/responses/RateLimited' },
          },
        },
      },
      '/api/dns': {
        get: {
          tags: ['Public'],
          summary: 'Resolve public DNS records',
          description: 'Returns CORS headers. Resolves A, AAAA, CNAME, MX, NS, SOA, SRV, TXT and CAA records.',
          parameters: [{ $ref: '#/components/parameters/DnsName' }],
          responses: {
            '200': {
              description: 'Resolved DNS records with cache metadata.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/DnsResponse' } } },
              headers: rateLimitHeaders,
            },
            '400': { $ref: '#/components/responses/BadRequest' },
            '429': { $ref: '#/components/responses/RateLimited' },
            '500': { $ref: '#/components/responses/InternalError' },
            '502': { $ref: '#/components/responses/UpstreamUnavailable' },
            '504': { $ref: '#/components/responses/UpstreamTimeout' },
          },
        },
      },
      '/api/ptr': {
        get: {
          tags: ['Public'],
          summary: 'Resolve PTR hostnames for a public IP',
          description: 'Returns CORS headers. Reverse DNS lookup for a public IPv4 or IPv6 address.',
          parameters: [
            {
              name: 'ip',
              in: 'query',
              required: true,
              description: 'Public IPv4 or IPv6 address to reverse-lookup.',
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': {
              description: 'PTR hostnames with cache metadata.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/PtrResponse' } } },
              headers: rateLimitHeaders,
            },
            '400': { $ref: '#/components/responses/BadRequest' },
            '429': { $ref: '#/components/responses/RateLimited' },
            '500': { $ref: '#/components/responses/InternalError' },
            '502': { $ref: '#/components/responses/UpstreamUnavailable' },
            '504': { $ref: '#/components/responses/UpstreamTimeout' },
          },
        },
      },
      '/api/history': {
        get: {
          tags: ['Public'],
          summary: 'Get aggregate lookup statistics',
          description: 'Returns CORS headers. Never returns raw IPs.',
          responses: {
            '200': {
              description: 'Aggregate lookup totals and top countries.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/HistoryResponse' } } },
              headers: rateLimitHeaders,
            },
            '429': { $ref: '#/components/responses/RateLimited' },
            '500': { $ref: '#/components/responses/InternalError' },
          },
        },
      },
      '/api/stats': {
        get: {
          tags: ['Private'],
          summary: 'Get private owner analytics',
          description: 'Requires STATS_TOKEN. Prefer Authorization: Bearer; the query token is deprecated.',
          security: [{ bearerAuth: [] }, { statsQueryToken: [] }],
          parameters: [
            {
              name: 'token',
              in: 'query',
              required: false,
              deprecated: true,
              description: 'Deprecated query-string alternative to Authorization: Bearer.',
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': {
              description: 'Private aggregate analytics.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/StatsResponse' } } },
            },
            '404': { $ref: '#/components/responses/NotFound' },
            '429': { $ref: '#/components/responses/RateLimited' },
            '500': { $ref: '#/components/responses/InternalError' },
          },
        },
      },
      '/api/health': {
        get: {
          tags: ['Public', 'Private'],
          summary: 'Liveness and readiness check',
          description: 'Without readiness=1 returns public liveness. readiness=1 requires HEALTH_TOKEN as Authorization: Bearer and returns readiness details.',
          parameters: [
            {
              name: 'readiness',
              in: 'query',
              required: false,
              description: 'Set to 1 to request authenticated readiness details.',
              schema: { type: 'string', enum: ['1'] },
            },
          ],
          responses: {
            '200': {
              description: 'Liveness or readiness payload.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } },
            },
            '404': { $ref: '#/components/responses/NotFound' },
            '429': { $ref: '#/components/responses/RateLimited' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'STATS_TOKEN or HEALTH_TOKEN as appropriate for the endpoint.',
        },
        statsQueryToken: {
          type: 'apiKey',
          in: 'query',
          name: 'token',
          description: 'Deprecated query-string stats token. Use Authorization: Bearer instead.',
        },
      },
      parameters: {
        Ip: {
          name: 'ip',
          in: 'query',
          required: false,
          description: 'IPv4 or IPv6 address to look up. Defaults to the visitor IP.',
          schema: { type: 'string' },
        },
        DnsName: {
          name: 'name',
          in: 'query',
          required: true,
          description: 'Public hostname to resolve.',
          schema: { type: 'string' },
        },
      },
      headers: {
        RateLimitLimit: {
          description: 'Request budget for the current window.',
          schema: { type: 'integer' },
        },
        RateLimitRemaining: {
          description: 'Remaining requests in the current window.',
          schema: { type: 'integer' },
        },
        RetryAfter: {
          description: 'Seconds to wait before retrying.',
          schema: { type: 'integer' },
        },
      },
      responses: {
        BadRequest: {
          description: 'Invalid input.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        NotFound: {
          description: 'Not found or unauthorized; indistinguishable by design.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        RateLimited: {
          description: 'Rate limit exceeded.',
          headers: { ...rateLimitHeaders, 'retry-after': { $ref: '#/components/headers/RetryAfter' } },
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        InternalError: {
          description: 'Internal server error.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        UpstreamUnavailable: {
          description: 'Upstream resolver or service unavailable.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        UpstreamTimeout: {
          description: 'Upstream lookup timed out.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          required: ['error', 'code'],
          properties: {
            error: { type: 'string' },
            code: { type: 'string' },
          },
        },
        IpInfo: {
          type: 'object',
          required: [
            'ip', 'city', 'region', 'country', 'countryCode', 'countryName', 'flag', 'org', 'asn',
            'timezone', 'utcOffset', 'latitude', 'longitude', 'hostname', 'isPrivate',
          ],
          properties: {
            ip: { type: 'string' },
            city: nullableString,
            region: nullableString,
            country: nullableString,
            countryCode: nullableString,
            countryName: nullableString,
            flag: nullableString,
            org: nullableString,
            asn: nullableString,
            timezone: nullableString,
            utcOffset: nullableString,
            latitude: nullableNumber,
            longitude: nullableNumber,
            hostname: nullableString,
            isPrivate: { type: 'boolean' },
          },
        },
        CountryCount: {
          type: 'object',
          required: ['iso', 'count'],
          properties: { iso: { type: 'string' }, count: { type: 'integer' } },
        },
        IpCount: {
          type: 'object',
          required: ['ip', 'count'],
          properties: { ip: { type: 'string' }, count: { type: 'integer' } },
        },
        DailyCount: {
          type: 'object',
          required: ['day', 'count'],
          properties: { day: { type: 'string' }, count: { type: 'integer' } },
        },
        HistoryResponse: {
          type: 'object',
          required: ['total', 'last24h', 'topCountries'],
          properties: {
            total: { type: 'integer' },
            last24h: { type: 'integer' },
            topCountries: { type: 'array', items: { $ref: '#/components/schemas/CountryCount' } },
          },
        },
        StatsResponse: {
          type: 'object',
          required: ['total', 'last24h', 'topCountries', 'topIps', 'daily'],
          properties: {
            total: { type: 'integer' },
            last24h: { type: 'integer' },
            topCountries: { type: 'array', items: { $ref: '#/components/schemas/CountryCount' } },
            topIps: { type: 'array', items: { $ref: '#/components/schemas/IpCount' } },
            daily: { type: 'array', items: { $ref: '#/components/schemas/DailyCount' } },
          },
        },
        RdapAbuse: {
          type: ['object', 'null'],
          required: ['email', 'phone'],
          properties: { email: nullableString, phone: nullableString },
        },
        RdapInfo: {
          type: ['object', 'null'],
          required: ['handle', 'name', 'startAddress', 'endAddress', 'country', 'cidr', 'organization', 'registrant', 'abuse'],
          properties: {
            handle: nullableString,
            name: nullableString,
            startAddress: nullableString,
            endAddress: nullableString,
            country: nullableString,
            cidr: nullableString,
            organization: nullableString,
            registrant: nullableString,
            abuse: { $ref: '#/components/schemas/RdapAbuse' },
          },
        },
        RdapAsnInfo: {
          type: ['object', 'null'],
          required: ['handle', 'name', 'startAutnum', 'endAutnum', 'country', 'organization', 'abuse'],
          properties: {
            handle: nullableString,
            name: nullableString,
            startAutnum: { type: ['integer', 'null'] },
            endAutnum: { type: ['integer', 'null'] },
            country: nullableString,
            organization: nullableString,
            abuse: { $ref: '#/components/schemas/RdapAbuse' },
          },
        },
        RdapResponse: {
          type: 'object',
          required: ['ip', 'asn'],
          properties: {
            ip: { $ref: '#/components/schemas/RdapInfo' },
            asn: { $ref: '#/components/schemas/RdapAsnInfo' },
          },
        },
        DnsRecords: {
          type: 'object',
          required: ['a', 'aaaa', 'cname', 'mx', 'ns', 'soa', 'srv', 'txt', 'caa'],
          properties: {
            a: { type: 'array', items: { type: 'string' } },
            aaaa: { type: 'array', items: { type: 'string' } },
            cname: { type: 'array', items: { type: 'string' } },
            mx: { type: 'array', items: { type: 'string' } },
            ns: { type: 'array', items: { type: 'string' } },
            soa: { type: 'array', items: { type: 'string' } },
            srv: { type: 'array', items: { type: 'string' } },
            txt: { type: 'array', items: { type: 'string' } },
            caa: { type: 'array', items: { type: 'string' } },
          },
        },
        DnssecInfo: {
          type: 'object',
          required: ['status', 'validated', 'ds', 'dnskey'],
          properties: {
            status: { type: 'string', enum: ['secure', 'insecure', 'unknown'] },
            validated: { type: 'boolean' },
            ds: { type: 'array', items: { type: 'string' } },
            dnskey: { type: 'array', items: { type: 'string' } },
          },
        },
        DnsResponse: {
          type: 'object',
          required: ['name', 'records', 'cache', 'resolvedAt', 'durationMs', 'partial', 'dnssec'],
          properties: {
            name: { type: 'string' },
            records: { $ref: '#/components/schemas/DnsRecords' },
            cache: { type: 'string', enum: ['hit', 'miss'] },
            resolvedAt: { type: 'string', format: 'date-time' },
            durationMs: { type: 'number' },
            partial: { type: 'boolean' },
            dnssec: { $ref: '#/components/schemas/DnssecInfo' },
          },
        },
        PtrResponse: {
          type: 'object',
          required: ['ip', 'hostnames', 'cache', 'resolvedAt', 'durationMs'],
          properties: {
            ip: { type: 'string' },
            hostnames: { type: 'array', items: { type: 'string' } },
            cache: { type: 'string', enum: ['hit', 'miss'] },
            resolvedAt: { type: 'string', format: 'date-time' },
            durationMs: { type: 'number' },
          },
        },
        LivenessResponse: {
          type: 'object',
          required: ['status'],
          properties: { status: { type: 'string', enum: ['ok'] } },
        },
        ReadinessResponse: {
          type: 'object',
          required: ['status', 'database', 'mmdb', 'version', 'uptimeSeconds', 'retentionDays'],
          properties: {
            status: { type: 'string', enum: ['ok', 'degraded'] },
            database: { type: 'object', required: ['ready'], properties: { ready: { type: 'boolean' } } },
            mmdb: { type: 'object', required: ['ready'], properties: { ready: { type: 'boolean' } } },
            version: { type: 'string' },
            uptimeSeconds: { type: 'integer' },
            retentionDays: { type: 'integer' },
          },
        },
        HealthResponse: {
          oneOf: [
            { $ref: '#/components/schemas/LivenessResponse' },
            { $ref: '#/components/schemas/ReadinessResponse' },
          ],
        },
      },
    },
  };
}
