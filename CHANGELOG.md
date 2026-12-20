# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.13.0] - 2026-12-20

### Added

- A snowflake toggle next to the theme toggle turns the December hero effects off/on; it appears only in December, is hidden when reduced motion is preferred, and persists the choice in localStorage.

### Fixed

- Snowflakes use a dark slate color in light mode instead of white so they remain visible.

## [1.12.0] - 2026-12-20

### Added

- Main page hero now plays snowfall throughout December and a one-shot fireworks burst on December 31 after the IP finishes loading, respecting reduced-motion preferences.

## [1.11.1] - 2026-12-20

### Added

- Main page now shows DNSSEC status with expandable DS/DNSKEY records, a PTR records section, a "Use my IP" reset for explicit lookups, and a prefilled lookup form.

### Fixed

- Swagger UI at `/docs/api` now follows the site's dark/light theme using Swagger's built-in dark mode.
- Main UI lookup fixes: explicit private-IP lookups show the IP and copy actions instead of claiming the visitor is on a private network; WHOIS data resets when navigating to another IP; DNS/WHOIS/PTR requests are cancelled and stale results cleared; invalid lookups keep the "Your IP address" label; a malformed `APP_URL` no longer crashes metadata; the map modal locks background scrolling and reports tile failures; rate-limit messages use `Retry-After`.
- Documentation now matches runtime behavior: privacy exposure via `/api/stats`, rate-limit scope and headers, containerized reverse-proxy networking, environment defaults, retention windows, and the release/tag push flow. README, AGENTS.md, `.env.example` and sitemap were updated; `/api/dns` now rate-limits before input validation.

## [1.11.0] - 2026-12-20

### Added

- Public OpenAPI 3.1 specification at `/openapi.json`, covering all public endpoints.
- `/api/ptr?ip=` reverse-DNS endpoint returning PTR hostnames for public IPs, with DNS caching/timeouts, rate limiting, activity logging, OpenAPI and docs coverage.
- DNSSEC metadata (`DNSKEY`, `DS`, validation status) in `/api/dns`, using a configurable DoH endpoint with best-effort `unknown` fallback.
- Self-hosted Swagger UI at `/docs/api` for the `/openapi.json` spec.

## [1.10.2] - 2026-12-20

### Changed

- Tag pushes create GitHub Releases populated from `CHANGELOG.md`, and existing releases have been backfilled.

## [1.10.1] - 2026-12-20

### Added

- Playwright coverage for the service worker offline fallback and unit coverage for the 30-second homepage statistics cache.

### Changed

- `/api/stats` documents `Authorization: Bearer` as the preferred authentication method; `?token=` remains supported but is deprecated and returns a `Warning` header.
- `npm run lint` now runs oxlint alongside TypeScript type checking; ESLint is not used because `typescript-eslint` does not support the repo's TypeScript 7.

### Fixed

- The container SBOM step no longer tries to attach the SBOM to a GitHub Release from the read-only container job; it remains a workflow artifact.
- Homepage falls back to empty statistics instead of crashing when the database read fails.
- The map modal browser test stubs the self-hosted Leaflet assets instead of the removed unpkg URLs.

## [1.10.0] - 2026-12-20

### Changed

- Admin resource trend charts sort samples chronologically, so "now" shows the newest sample and the x-axis runs oldest to newest.
- Admin session cookies are marked `Secure` only when `APP_URL` uses HTTPS (or in production without an explicit URL), so local HTTP admin login works.
- Leaflet assets are self-hosted instead of loaded from unpkg; docs page is statically rendered and documents the current API payloads and `TRUST_PROXY`.
- Homepage lookup aggregate statistics are cached for 30 seconds.

### Fixed

- MMDB downloads use the current month (falling back to the previous month when not yet published) instead of a pinned month that disappears from db-ip, and no longer crash with `ReferenceError: reject is not defined` on download errors.
- Service worker caches static assets and serves an offline page for navigations when the network is unavailable.
- `isDbReady()` initializes the database on first readiness check instead of reporting not ready until another request opens it.
- Reverse DNS/WHOIS cache pressure or resolver failures no longer fail page/API lookups; CAA records with non-`issue` fields normalize without empty values.
- IPv4-embedded IPv6 addresses validate, and IPv6/IPv4 documentation, benchmark and mapped ranges classify correctly.
- Admin logout ignores malformed session cookies; admin date ranges enforce the configured day count inclusively without an extra day.
- CPU sampling treats cgroup quotas of zero or less as unlimited; data volume is scanned once per sample.
- `/api/json` and `/api/whois` rate limit before input validation; failed readiness-token checks are rate limited.

### Security

- Forwarded client IP headers (`X-Real-IP`, `X-Forwarded-For`) are only trusted when `TRUST_PROXY=1`; Docker Compose binds port 3100 to loopback and sets `TRUST_PROXY=1` for the local reverse proxy.

## [1.9.1] - 2026-09-01

### Changed

- Map tiles authenticate via the CARTO basemap API key (configurable via `CARTO_BASEMAP_KEY`), avoiding the "API key required" watermark.

## [1.9.0] - 2026-08-20

### Changed

- Homepage lookup statistics gain a range selector (24 hours default / 7 days / 30 days / all time) with per-range totals and top countries.
- DNS lookup also resolves CNAME, SRV, and CAA records.

### Fixed

- Admin activity trend renders a flat line for single-day ranges instead of an isolated dot.

## [1.8.0] - 2026-08-20

### Changed

- The `/data` card shows the actual volume contents plus free space on the backing volume instead of the host filesystem usage
- Admin resource trends gain Y and X axis value labels, a CPU chart, and network ingress/egress charts
- Admin dashboard adds a network card with live ingress and egress rates in bytes per second

### Fixed

- Admin activity trend dots are no longer distorted on single-day ranges

## [1.7.0] - 2026-08-20

### Changed

- The `echo` brand in the header links back to the home page
- Admin activity no longer shows legacy/unclassified rows and avoids duplicate lookup writes
- Public stats are now derived from attributed activity events instead of the separate lookup log
- Admin resource charts show current, peak, and minimum values for memory and `/data`
- Admin memory card shows usage as a percentage of the container limit or a `no container memory limit` note when unset
- Admin dashboard gains a refresh button, light/dark theme toggle, and site footer
- The resource sampler self-heals when authenticated but stopped, without requiring a container restart
- Admin dashboard includes a SQLite storage breakdown from `dbstat` and page-count pragmas

### Fixed

- Navigating back from `/docs` is now possible via the header brand link
- Mobile Safari keyboard activation of the light/dark toggle no longer flakes in the test suite
- Admin activity trend stays visible when the selected range contains a single day of activity

## [1.6.0] - 2026-08-20

### Added

- Public `/docs` page with usage, API reference, environment variables and deployment notes

## [1.5.0] - 2026-08-20

### Fixed

- DNS result timestamps now use strict ISO 8601 formatting with the browser's local timezone offset
- Admin login card no longer stretches to the full viewport height
- Connectivity diagnostics are hidden when no probe URL is configured

### Added

- Private `/admin` dashboard for retained visitor activity and Echo container resources
- Attributed activity events for successful page, geo, IP, WHOIS, and DNS lookups
- In-process resource sampling with bounded history and optional deployment-provided image size

### Security

- Separate `ADMIN_TOKEN` authentication with signed expiring sessions for the admin surface

## [1.4.3] - 2026-08-19

### Fixed

- Removed unused npm and npx tooling from the production image so container vulnerability scanning covers only runtime dependencies

## [1.4.2] - 2026-08-19

### Fixed

- Container vulnerability scanning now uses the current Trivy action release with a valid tag

## [1.4.1] - 2026-08-19

### Fixed

- CI version-sensitive health tests, consolidated WHOIS browser assertions, and mobile Safari theme keyboard coverage

### Changed

- Docker Compose now exposes the recommended endpoint-specific rate-limit defaults and corrected history window configuration

## [1.4.0] - 2026-08-19

### Added

- Independent IP and ASN registration presentation, including richer RDAP ASN fields and honest unavailable states
- On-demand browser IPv4/IPv6 connectivity diagnostics with separate public probe configuration
- Share links in the canonical `/?ip=` format with lookup-specific noindex metadata and main-site canonical URLs
- Public liveness and authenticated readiness reporting through `/api/health`

### Changed

- DNS lookups now enforce public-only policy and expose bounded cache, timing, and partial-result metadata
- DNS result timestamps now use 24-hour formatting while preserving the browser's local timezone
- WHOIS IP and ASN registration details are presented together in one consolidated table
- Lookup retention, aggregate public history, endpoint budgets, stable error codes, and HTTP rate headers are documented as explicit contracts
- CI and browser verification gates now cover coverage thresholds, CSP, supply chain, container, and deterministic browser behavior

### Security

- Documented CSP and COOP/CORP responsibilities, proxy header trust, LAN firewall boundaries, and proxy-owned HSTS
- Documented the query-string stats-token tradeoff and recommended bearer-header authentication

### Fixed

- Map marker now renders as a CSS pin so the content security policy does not block it

## [1.3.0] - 2026-08-19

### Added

- WHOIS ownership lookup via RDAP, with a TTL cache and an on-demand button
- Forward DNS lookup (A, AAAA, MX, NS, TXT, SOA records) via `/api/dns`
- Plain-text arbitrary IP lookup via `/api/ip?ip=8.8.8.8`
- Private owner-analytics endpoint `/api/stats`, guarded by a `STATS_TOKEN`

### Changed

- The public lookup feed and `/api/history` now return aggregates (totals and top countries) instead of raw visitor IPs, for privacy
- Per-visitor rate limiting now applies to all public API endpoints
- Copy and copy-as-JSON buttons are hidden together on private networks

## [1.2.0] - 2026-08-18

### Added

- Robots and sitemap routes, theme color, and structured data for search engines
- PWA support: web manifest, installable metadata, and a service worker for static assets
- Larger tap targets for touch devices
- Nginx Proxy Manager header configuration documented in the README

## [1.1.0] - 2026-08-18

### Added

- Security response headers and a Content-Security-Policy
- TTL cache for hostname lookups and MMDB preload at boot
- Coverage tooling via `npm run coverage`

### Fixed

- Rate limiting now keys on the proxy-verified address and bounds tracked keys
- IPv6 `fe00::/10` classified as reserved
- `/api/ip` 400 now returns `text/plain` with `no-store`
- Hostname race timer cleared on completion

## [1.0.0] - 2026-08-18

### Added

- Server-side IP and geo lookup for the visitor's own address and arbitrary `?ip=` lookups
- Full `IpInfo` payload: city, region, country, flag, ISP/ASN, timezone and UTC offset, coordinates, hostname
- Bundled offline geo database (db-ip City and ASN MMDB files) with no client-side lookups
- SQLite lookup history with a public `/api/history` endpoint
- Public API endpoints `/api/ip` (plain text) and `/api/json` (full payload, CORS enabled)
- Per-visitor fixed-window rate limiting on `/api/json`
- Light and dark themes with an anti-flash inline init and a manual toggle
- Typed IP animation, copy and copy-as-JSON buttons, and a Leaflet map modal for coordinates
- Self-hosted Umami analytics script injection, gated on environment variables
- Docker delivery with a multi-stage build, non-root runtime, and a persistent data volume

### Fixed

- IPv6-mapped IPv4 addresses (`::ffff:a.b.c.d`) normalized to plain IPv4 before storage and logging
- UTC offsets normalized to a padded `±HH:MM` shape, with `+00:00` for zero-offset zones
- Timezone derived from coordinates when the geo database carries no per-IP timezone
- Map modal width: overlaid layout and portal rendering escape the card hover transform
- Leaflet CSS and JavaScript awaited before map initialization
- Self-referential `--font-mono` token that prevented JetBrains Mono from applying
- Copy button now reports success only when the clipboard write succeeds
