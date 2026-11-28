# SPEC Club Portal

A full-stack portal for the **Software Programming and Engineering Club (SPEC)** at **Jimma Institute of Technology, Jimma University**. It combines a polished public website with authenticated member, organizer, and administration workflows.

The application is implemented as an npm monorepo with a React SPA, an Express API, PostgreSQL persistence through Prisma, shared TypeScript/Zod contracts, automated tests, and a single-origin production deployment configuration.

> **Project status:** the application builds and the documented local checks pass. A live Render deployment, external SMTP/S3 verification, and production operations rehearsals remain outstanding; see [Status and limitations](docs/status.md).

## Contents

- [Preview](#preview)
- [Features](#features)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Local development](#local-development)
- [Environment configuration](#environment-configuration)
- [Database and seed data](#database-and-seed-data)
- [Scripts](#scripts)
- [Testing and verification](#testing-and-verification)
- [Security model](#security-model)
- [Production deployment](#production-deployment)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)

## Preview

The screenshots below use clearly labeled development seed data.

### Public website

![SPEC public homepage](docs/images/public-home.png)

### Member workspace

![Member dashboard](docs/images/member-dashboard.png)

![Member profile and visibility controls](docs/images/member-profile.png)

### Organizer workspace

![Organizer event operations](docs/images/organizer-events.png)

## Features

### Public website

- Responsive home, about, team, events, projects, learning, and contact pages.
- Event details, project showcase, published learning tracks, announcements, and public club statistics.
- Public certificate verification.
- Registration, sign-in, password reset, legal, accessibility, and error pages.
- Dark/light themes, responsive navigation, Motion animations, reduced-motion support, semantic structure, and SEO metadata.

### Account and membership

- Registration with student and academic details.
- Email verification, login/logout, password reset, password change, and account deletion safeguards.
- Membership application and review status separate from account creation.
- Editable profile with skills, languages, links, academic year, profile photo, and visibility controls.
- Database-backed opaque sessions with hashed tokens, expiry, suspension checks, and secure production cookies.

### Member portal

- Role-aware dashboard with learning progress, event registrations, active projects, achievements, certificates, announcements, notifications, and resources.
- Learning categories, tracks, modules, lessons, resources, and per-user progress.
- Manual coding-challenge submissions and review status; no arbitrary code execution.
- Collaborative projects with teams, milestones, tasks, updates, applications, and leadership safeguards.
- Event discovery, registration, capacity/waitlist handling, deadlines, and personal registrations.
- Discussion threads, replies, useful answers, moderation, and reports.
- Opportunities and bookmarks.
- Achievements, certificates, announcements, notifications, profile, and account settings.

### Organizer workspace

- Scoped event management at `/organizer/events`.
- Create and edit events the organizer owns or is assigned to.
- Publish, complete, or cancel events; manage registrations, waitlists, attendance, CSV export, and event updates.
- Organizer assignment and event deletion remain administrator-only.
- Backend ownership checks enforce the same scope as the interface.

### Administration

- Overview and reporting.
- Membership applications, member administration, role assignment, suspension, and leadership management.
- Event, project, learning, challenge, discussion/moderation, announcement, and opportunity management.
- Contact inbox, certificate issuance/revocation, settings, reports, CSV exports, and audit logs.
- Permission checks are enforced by the API; hiding client controls is only a UX measure.

### Platform

- PostgreSQL and Prisma schema, migration, migration lock, and seed.
- Shared Zod validation and nested API error envelopes.
- Fetch Metadata/origin-allowlist CSRF protection and Helmet headers.
- Process-local rate limits for general, authentication, login, contact, and upload routes.
- JPEG/PNG/WebP uploads with MIME declaration and file-signature checks; local storage in development and S3-compatible storage in production.
- Nodemailer/SMTP verification and password-reset email, with mandatory STARTTLS in production when implicit TLS is disabled.
- Liveness and database-readiness health endpoints.
- Vitest, React Testing Library, Supertest, and Playwright coverage.
- Render Blueprint for one web service, managed PostgreSQL, release migrations, and single-origin SPA/API hosting.

## Architecture

| Path              | Purpose                                              |
| ----------------- | ---------------------------------------------------- |
| `apps/web`        | React SPA; production output in `apps/web/dist`      |
| `apps/api`        | Express API, Prisma schema/migrations/seed, SPA host |
| `packages/shared` | Shared enums, permissions, Zod schemas, and types    |
| `docs`            | Architecture, database/ERD, API, deployment, status  |
| `render.yaml`     | Render Blueprint for web service and PostgreSQL      |

### Stack

- Node.js `>=22.12.0` and npm workspaces
- React 19, Vite, React Router, TanStack Query
- Express 4, TypeScript, Prisma 6.12, PostgreSQL
- Tailwind CSS, Radix/shadcn-style components, Motion, Lucide
- Zod, React Hook Form, Recharts, Sonner
- bcryptjs, Nodemailer, Helmet, Pino, Multer
- S3-compatible object storage
- Vitest, React Testing Library, Supertest, Playwright

See [Architecture](docs/architecture.md) for request flow, authorization, storage, email, and deployment details.

## Prerequisites

- Node.js 22.12 or newer (`node --version`)
- npm included with Node
- PostgreSQL 16 for the production target; a local PostgreSQL database is fine for development
- Git

## Local development

### 1. Install dependencies

Run from the repository root:

```bash
npm ci
```

### 2. Configure the API environment

```bash
cp apps/api/.env.example apps/api/.env
```

In PowerShell:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
```

Edit `apps/api/.env`:

- Set `DATABASE_URL` to a PostgreSQL database you control.
- Set `APP_URL=http://localhost:5173` and `DEV_WEB_ORIGIN=http://localhost:5173`.
- Generate a session secret with `openssl rand -hex 32`, or with Node:

  ```bash
  node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
  ```

- Keep `STORAGE_PROVIDER=local` for development.
- Set `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD`, and `SEED_SUPER_ADMIN_NAME` if you want the seed to create the first administrator. Use a unique password of at least 10 characters.
- Leave `SEED_DEMO=false` for reference data only. Set `SEED_DEMO=true` only on a disposable development database.

Never commit `.env` or place real credentials in documentation. The repository ignore rules exclude local environment files, uploads, builds, dependencies, and test artifacts.

### 3. Prepare PostgreSQL

Create a development database, then generate Prisma Client, apply migrations, and seed:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

`db:migrate` is for development. Production/release environments use `npm run db:deploy` (`prisma migrate deploy`).

### 4. Start the application

```bash
npm run dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:4000/api`

Vite proxies `/api` and `/uploads` to the API in development. Without SMTP, development email is logged rather than delivered.

## Environment configuration

The complete annotated template is [apps/api/.env.example](apps/api/.env.example).

| Variable                                   | Purpose                                                               |
| ------------------------------------------ | --------------------------------------------------------------------- |
| `NODE_ENV`                                 | Runtime mode; production enables stricter security and storage checks |
| `PORT`                                     | API port; defaults to 4000                                            |
| `APP_URL`                                  | Public HTTPS application URL used for links and origin checks         |
| `DEV_WEB_ORIGIN`                           | Additional development-only web origin                                |
| `DATABASE_URL`                             | PostgreSQL connection string                                          |
| `SESSION_SECRET`                           | Long random secret for session configuration                          |
| `SESSION_TTL_DAYS`                         | Session lifetime in days                                              |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`    | SMTP transport configuration                                          |
| `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`     | SMTP authentication and sender                                        |
| `STORAGE_PROVIDER`                         | `local` for development or `s3` for production                        |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`    | S3-compatible storage target                                          |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Storage credentials                                                   |
| `S3_PUBLIC_BASE_URL`                       | Public HTTPS base URL for uploaded objects                            |
| `SEED_SUPER_ADMIN_*`                       | One-time bootstrap administrator configuration                        |
| `SEED_DEMO`                                | Development-only demo content switch; refused in production           |
| `WEB_DIST_DIR`                             | Optional SPA output path; Render uses `../web/dist`                   |
| `LOG_LEVEL`                                | Structured log level                                                  |

## Database and seed data

The Prisma schema and committed migration are the source of truth. See [Database and ERD](docs/database.md) for entities, relationships, constraints, and migration commands.

The seed can create:

- Reference data such as departments, categories, permissions, and settings.
- An initial super administrator when explicit seed credentials are supplied.
- Clearly labeled development demo members, leadership, events, projects, learning content, challenges, discussions, opportunities, notifications, achievements, and certificates when `SEED_DEMO=true`.

Demo seeding is refused in production. Do not run it against a production database or reuse development credentials outside a disposable local environment.

## Scripts

| Command                                 | Purpose                                                     |
| --------------------------------------- | ----------------------------------------------------------- |
| `npm run dev`                           | Run API and web together                                    |
| `npm run dev:api` / `npm run dev:web`   | Run one workspace                                           |
| `npm run build`                         | Build web, then bundle API                                  |
| `npm run start`                         | Start the built API                                         |
| `npm run start:prod`                    | Run migrations, then start the built API                    |
| `npm run db:generate`                   | Generate Prisma Client                                      |
| `npm run db:migrate`                    | Create/apply a development migration                        |
| `npm run db:deploy`                     | Apply committed migrations without generating new ones      |
| `npm run db:seed`                       | Seed reference data and optional administrator/demo content |
| `npm run typecheck`                     | Type-check shared, API, and web                             |
| `npm test`                              | Run API and web test scripts                                |
| `npm run test:api` / `npm run test:web` | Run one test suite                                          |
| `npm run test:e2e`                      | Run Playwright; starts or reuses local development servers  |
| `npm run format`                        | Format source and documentation                             |

## Testing and verification

Run the standard checks from the repository root:

```bash
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm audit
```

The latest local verification recorded in [status.md](docs/status.md) includes:

- Shared, API, and web type checking passed.
- 25 API tests passed across 10 files.
- 14 web tests passed across 3 files.
- 4 Playwright Chromium tests passed; 1 administrator smoke test was skipped because credentials were not supplied.
- Production web and API builds passed.
- Compiled single-origin smoke checks passed for health, readiness, SPA root/deep links, and unknown API routes.
- `npm audit` reported 0 known vulnerabilities at verification time.

These are point-in-time local results, not a guarantee of production readiness. Clean-install, real deployment, live SMTP/S3, production security, migration rehearsal, and backup/restore checks remain documented as outstanding.

## Security model

- Render terminates HTTPS; production session cookies are `HttpOnly`, `Secure`, and `SameSite=Lax`.
- Unsafe requests are checked with Fetch Metadata and an `APP_URL` origin allowlist. This is same-origin CSRF protection, not a CSRF-token system.
- Sessions are opaque, database-backed tokens stored as SHA-256 hashes. Password reset/change revokes sessions.
- Server middleware enforces authentication, email verification, approved membership, roles, permissions, and resource ownership. Client route guards are only a UX layer.
- Registration never allows users to select administrator roles.
- Uploads declare JPEG/PNG/WebP, contain a matching file signature, are limited to one file and 2 MiB, and use persistent S3-compatible storage in production. Signature checks are not a full image-decoding security scan.
- Production SMTP with `SMTP_SECURE=false` requires STARTTLS.
- HTTP and error logs redact sensitive query parameters and configured secret fields.
- API, authentication, login, contact, and upload routes have rate limits backed by process memory; the supplied deployment uses one web instance.
- Challenge automation configuration is data only. User-submitted code is not executed on the web server.

## Production deployment

From the repository root:

```bash
npm ci --include=dev
npm run db:generate -w @spec/api
npm run build
npm run db:deploy
npm run start
```

The build creates `apps/web/dist` and `apps/api/dist`. The API serves the SPA and `/api` from one origin. When the API workspace is the working directory, set `WEB_DIST_DIR=../web/dist` if automatic discovery is unsuitable.

Run the seed once in a trusted environment to create the initial super administrator; do not add it to every release. Rotate the bootstrap password immediately after first sign-in.

The included [Render Blueprint](render.yaml) defines:

- One Node web service.
- Managed PostgreSQL.
- `npm ci --include=dev`, Prisma generation, and production build.
- Release migrations through `preDeployCommand`.
- `/api/health/ready` health checks.
- Required S3 and SMTP configuration through `sync: false` values.

Read [Deployment](docs/deployment.md) before provisioning services. Region, plan availability, final hostname/custom domain, SMTP, object storage, secrets, backups, retention, alerts, and credential rotation require operator configuration.

## Documentation

- [Architecture](docs/architecture.md)
- [Database and ERD](docs/database.md)
- [API reference](docs/api.md)
- [Deployment](docs/deployment.md)
- [Status and limitations](docs/status.md)

## Known limitations

- No automated challenge execution or grading; `AUTOMATED` and `automatedConfig` are data only.
- Challenge `fileUrl` is external; the upload endpoint accepts images only.
- One current challenge submission per user/challenge; no submission history, withdrawal, or deletion endpoint.
- Review accepts `ACCEPTED` or `REJECTED`; there is no API transition to `UNDER_REVIEW`.
- Certificates support issuance, revocation, and public verification, but no PDF generation.
- Some member collections are capped rather than paginated; notifications return only the latest 60.
- Announcements have no read state.
- No self-service project leadership transfer or event reassignment workflow.
- S3 upload has no delete workflow; replaced objects require lifecycle/cleanup handling.
- Rate limits are per process; horizontal scaling requires shared limiter state.

The complete, authoritative list is maintained in [Status and limitations](docs/status.md).
