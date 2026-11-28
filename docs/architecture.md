# Architecture

## Runtime shape

SPEC is a TypeScript monorepo with one deployable web origin. In production, Express serves both the built React SPA and every `/api/*` route; there is no separate frontend host or production API base URL.

```mermaid
flowchart LR
  Browser[Browser] -->|HTTPS| Edge[Render / reverse proxy]
  Edge --> App[Express :PORT]
  App --> Static[apps/web/dist + SPA fallback]
  App --> API[/api routers/]
  API --> Auth[Session + authorization middleware]
  Auth --> Services[Prisma / storage / mail / audit]
  Services --> DB[(Managed PostgreSQL)]
  Services --> S3[(S3-compatible images)]
  Services --> SMTP[SMTP provider]
```

## Workspaces

| Workspace         | Responsibility                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `apps/web`        | React 19 SPA, React Router routes, TanStack Query server state, forms and role-specific workspaces    |
| `apps/api`        | Express HTTP API, authentication/session middleware, Prisma access, uploads, mail, static SPA hosting |
| `packages/shared` | Enums, role/permission maps, Zod request schemas, shared DTO types                                    |

The API is bundled with tsup to `apps/api/dist/index.js`. The web app is type-checked and built with Vite to `apps/web/dist`. The shared package is bundled into the API and consumed as TypeScript source by the web build.

## HTTP pipeline

`apps/api/src/app.ts` configures the pipeline in this order:

1. Trust one proxy hop and disable `x-powered-by`.
2. Helmet security headers, request logging, and origin guard.
3. Health routes, before body, cookie, and session processing.
4. JSON parsing (`1mb`) and URL-encoded parsing (`100kb`).
5. Cookie parsing and database-backed session loading, then the general `/api` rate limiter.
6. Feature routers under `/api`.
7. Local upload serving only when `STORAGE_PROVIDER=local`.
8. Static web assets and SPA fallback.
9. API/non-API 404 handlers and the common error handler.

The SPA fallback does not swallow `/api` or `/uploads`. `index.html` is served with `Cache-Control: no-store`; hashed files under `assets/` are cached for one year as immutable.

### Health

- `GET /api/health`: process-level status, version, uptime, and environment; no database query.
- `GET /api/health/ready`: executes `SELECT 1`; returns 200 when ready and 503 when PostgreSQL is unreachable. Render uses this path.

## Frontend routes and role workflows

- Public: home, about, team, events, projects, learning, contact, certificate verification, and legal pages.
- Account: register, login, email verification, forgot/reset password.
- Member: `/app/*` dashboard, profile, membership, events, projects, learning, challenges, discussions, opportunities, notifications, achievements, announcements, and certificates.
- Organizer: `/organizer/events`, reached from the organizer navigation and login redirect.
- Administration: `/admin/*`; audit and settings are super-administrator-only.

The organizer page reuses the event-management interface in organizer mode. It lists only events the user created or is assigned to, and supports creating/editing events, changing event status, reviewing/exporting registrations, recording/removing attendance, and posting updates. Organizers cannot delete events or replace organizer assignments.

Client route guards mirror server permissions for navigation. They are not the security boundary.

## Authentication, sessions, and CSRF

- Passwords are hashed with bcrypt; the configured default is 12 rounds.
- Login issues a cryptographically random opaque token. Only its SHA-256 hash is stored in `Session`.
- `SESSION_SECRET` salts stored IP hashes; it is not a session-cookie signing key.
- The `spec_session` cookie is `HttpOnly`, `SameSite=Lax`, path `/`, and `Secure` in production.
- Expired sessions and sessions belonging to suspended users are rejected. Active sessions have sliding expiry, touched at most once per hour.
- Logout deletes the current session. Password reset and password change revoke all sessions for the user.
- Verification links expire after 24 hours; password-reset links after one hour.

For unsafe methods, the origin guard:

- skips `GET`, `HEAD`, and `OPTIONS`;
- rejects cross-site `Sec-Fetch-Site` values;
- rejects an `Origin` outside `APP_URL` (plus `DEV_WEB_ORIGIN` outside production).

There is no CSRF-token implementation. Requests without `Origin` and Fetch Metadata are allowed; the defense relies on browser metadata, the origin allowlist, and same-site cookies. Production is designed as a single same-origin deployment.

## Authorization

`requireAuth`, `requireVerified`, `requireMember`, `requireRole`, and `requirePermission` provide server-side gates. Approved membership is required for member features; staff bypass the membership gate.

| Role              | Permission summary                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| `MEMBER`          | No administrative permissions                                                                           |
| `EVENT_ORGANIZER` | `events:create`; event mutation also requires creator/assignment ownership                              |
| `ADMIN`           | Operational management, moderation, member/role management, reports; no audit/settings/admin management |
| `SUPER_ADMIN`     | All permissions, including audit, settings, and administrator management                                |

Administrators may assign `MEMBER` or `EVENT_ORGANIZER`; only super administrators may assign any role. Event ownership checks distinguish creator/assigned organizers from staff. Project operations similarly enforce leader/team/staff rules in route handlers.

## Persistence and integrations

- PostgreSQL is accessed only through Prisma. The datasource is PostgreSQL and committed migrations live under `apps/api/prisma/migrations`.
- S3-compatible storage persists avatars, project/event covers, leader photos, and resource images. Keys use `spec/<purpose>/<uuid>.<extension>`.
- Uploads declare JPEG, PNG, or WebP and must contain the corresponding file signature; one file; maximum 2 MiB. This is signature validation, not a full image-decoding security scan. Multer buffers the file in memory before the storage adapter writes it.
- SMTP delivers transactional email. Production startup rejects missing SMTP, and STARTTLS is required when implicit TLS is disabled. Development logs email when SMTP is absent.
- Audit logs record selected administrative and account actions. HTTP request URLs redact token, code, password, secret, API-key, session, and email query values; the logger also redacts configured cookie, authorization, password, and token fields.

## Rate limits and scaling boundary

| Scope                             | Limit                     |
| --------------------------------- | ------------------------- |
| General API (after health routes) | 600 requests / 15 minutes |
| Authentication flows              | 40 / 15 minutes           |
| Login                             | 15 / 15 minutes           |
| Contact form                      | 5 / hour                  |
| Image uploads                     | 40 / hour                 |

Limiters use `express-rate-limit` process memory and are disabled in test mode. A write limiter exists but is not mounted. The supplied Render configuration therefore uses one web instance. Horizontal scaling would require shared limiter state and session-safe operational planning.

## Deployment boundary

Render builds both applications, runs `prisma migrate deploy` in `preDeployCommand`, and starts only the API. A failed pre-deploy migration aborts the release and leaves the previous version live. PostgreSQL, S3-compatible storage, and SMTP are managed external dependencies. See [deployment.md](deployment.md) for environment variables and operational steps.
