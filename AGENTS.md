<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project guide

Echo is a Next.js App Router app that shows a visitor's IP/geo details and provides
WHOIS/RDAP, DNS/DNSSEC, PTR, stats and admin endpoints. Data is stored in SQLite;
geo/ASN lookups use local MMDB files.

### Commands

- `npm run dev` — local dev server
- `npm test` — Vitest unit/route tests
- `npm run lint` — `tsc --noEmit && oxlint`
- `npm run build` — production build
- `npm run fetch:mmdb` — download db-ip city/ASN MMDB files into `data/`
- `npm run release:patch|minor|major` — run tests/lint, bump version, update CHANGELOG, commit and create a lightweight tag (does not push)

Playwright: run with `npx playwright test`; if port 3000 is occupied set
`ECHO_PLAYWRIGHT_PORT` (and optionally the other `ECHO_PLAYWRIGHT_*_PORT` vars).
The offline service-worker test uses the `offline-chromium` project. `next dev`
may regenerate `tsconfig.json`, `next-env.d.ts` and the Next.js blocks above;
review and revert unrelated generated diffs before committing.

### Conventions

- Keep API behavior, OpenAPI (`lib/openapi.ts`), docs (`app/docs/page.tsx`),
  `.env.example`, `docker-compose.yml` and tests in sync when adding or changing
  endpoints/config.
- `TRUST_PROXY=1` is required before `X-Real-IP`/`X-Forwarded-For` are trusted.
  Never trust forwarded headers without a proxy that overwrites them.
- Rate limiters live in `lib/ratelimit.ts`; add new names to `RateLimiterName`,
  defaults and compose/env docs. Admin auth is in `lib/admin-auth.ts`.
- Add user-facing changes under `## [Unreleased]` in `CHANGELOG.md`.
- Releases: release scripts only create the commit and tag; push `main` and the
  tag explicitly. A tag push runs CI image publish and creates a GitHub Release
  from the matching CHANGELOG section.
- Admin and test code should not mutate real databases; tests use temporary
  `DB_PATH` values and the `TRUST_PROXY` test env in `vitest.config.ts`.
