# Status

## Verification legend

- **Implemented / source-verified**: present in the inspected repository and consistent across the relevant code, schema, or configuration. This is not a runtime test result.
- **Runtime-verified**: executed successfully in the local development environment on 2026-11-28. Production deployment and external-service checks are listed separately.
- **Remaining**: requires implementation, operator configuration, or execution/verification.

## Implemented and source-verified

- [x] npm workspaces for `apps/*` and `packages/*`; Node engine `>=22.12.0`.
- [x] Root scripts for development, build, start, Prisma generate/migrate/deploy/seed, type-checking, tests, and formatting.
- [x] React SPA with public, account, member, organizer, and admin route groups.
- [x] Express API with routers under `/api`, common validation/error handling, and health endpoints.
- [x] Single-origin production hosting: API serves `apps/web/dist` and falls back to `index.html` for SPA routes.
- [x] PostgreSQL Prisma schema, initial migration, migration lock, and seed.
- [x] Registration, email verification, login/logout, password reset/change, profile, and membership flows.
- [x] Database-backed opaque sessions with hashed tokens, expiry, suspension checks, and secure production cookies.
- [x] Fetch Metadata/origin-allowlist CSRF checks, Helmet headers, and production CSP.
- [x] Server-side role/permission/membership/ownership checks; client guards mirror them only for UX.
- [x] Organizer event management at `/organizer/events`; backend scopes managed events and enforces creator/assignment ownership.
- [x] Event creation/editing/status, registration/waitlist, attendance, updates, and CSV export.
- [x] Projects, learning/progress, challenges, discussions/moderation, opportunities, notifications, achievements, announcements, certificates, contact, and audit/report APIs.
- [x] S3-compatible image uploads with JPEG/PNG/WebP validation, one file, and 2 MiB limit; local storage only outside production.
- [x] SMTP integration and production startup validation for HTTPS app URL, S3 configuration, and SMTP host.
- [x] General/auth/login/contact/upload rate limits using in-memory storage.
- [x] Render Blueprint with one web service, managed PostgreSQL, release migrations, and `/api/health/ready`.
- [x] Requested README, architecture, database/ERD, API, deployment, and status documentation.

## Runtime verification completed

These checks were executed against the current checkout and local development services. They do not constitute a production deployment result.

- [x] `npm run typecheck` across the shared, API, and web workspaces.
- [x] `npm run test:api`: 25 tests passed across 10 files.
- [x] `npm run test:web`: 14 tests passed across 3 files.
- [x] `npm run test:e2e`: 4 Chromium tests passed and 1 administrator smoke test was intentionally skipped because administrator credentials were not provided. Coverage includes public navigation, mobile navigation, member dashboard/profile/logout, and organizer event creation with administrator-only controls absent.
- [x] `npm run build`: production web and API bundles completed successfully.
- [x] Compiled single-origin server smoke test: `/api/health` and `/api/health/ready` returned 200; `/` and `/app/profile` returned the SPA HTML with 200; an unknown `/api/*` route returned the JSON 404 envelope.
- [x] Development database migration and demo seed completed against local PostgreSQL; the seed is explicitly labeled for development use.
- [x] `npm audit` reported 0 known vulnerabilities at verification time. This is a point-in-time dependency result, not a security guarantee.

## Runtime verification still required

- [ ] `npm ci` and the complete verification sequence from a clean checkout.
- [ ] Prisma migration and seed from a fresh development database.
- [ ] `npm run db:deploy` against a clean or rehearsal production-style PostgreSQL database.
- [ ] Render Blueprint validation and a real deployment.
- [ ] Live SMTP verification and password-reset delivery.
- [ ] Live S3-compatible upload and public URL read.
- [ ] Production session-cookie, CSRF/origin, RBAC, organizer ownership, and rate-limit checks. Automated integration tests cover important authorization behavior, but the deployed configuration still requires verification.
- [ ] Administrator browser smoke test with explicitly supplied credentials.
- [ ] Production backup and restore rehearsal.

The operator should record those results separately rather than inferring them from the local checks above.

## Current product limitations

These are implemented constraints or missing capabilities, not claims that a test passed:

- [ ] No automated challenge execution or grading; `AUTOMATED` and `automatedConfig` are data only.
- [ ] Challenge `fileUrl` is external. The upload endpoint accepts images only and has no challenge-file purpose.
- [ ] One current challenge submission per user/challenge; no submission history, withdrawal, or deletion endpoint.
- [ ] Review accepts `ACCEPTED` or `REJECTED`; there is no API transition to `UNDER_REVIEW`.
- [ ] Certificates support issuance/revocation/public verification, but no PDF generation.
- [ ] Achievements and member certificates are not paginated.
- [ ] Announcements are not fully paginated: public is capped at 6, member at 30; only the admin list is paginated.
- [ ] Announcements have no read state. Notification read state is separate.
- [ ] Account self-deletion is blocked for project leaders and event creators, and for the last active super administrator.
- [ ] No self-service project leadership transfer or event reassignment workflow; event organizer assignment is administrative.
- [ ] Notifications return only the latest 60 without pagination.
- [ ] S3 upload has no delete workflow; replaced objects require external lifecycle/cleanup handling.
- [ ] Rate limits are per process. Horizontal scaling needs shared limiter state.

## Remaining operational work

- [ ] Select/confirm Render region, plan availability, final hostname, and optional custom domain.
- [ ] Provision SMTP and S3-compatible storage; set all `sync: false` values securely.
- [ ] Set the final HTTPS `APP_URL` and verify email links/origin checks.
- [ ] Run the one-time production seed, sign in, and rotate the bootstrap administrator password.
- [ ] Configure database/object retention, backups, restore drills, log alerts, and credential rotation.
- [ ] Complete the runtime verification checklist above before declaring production readiness.
