# Database

## Engine and migrations

The authoritative schema is [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma). It uses PostgreSQL and Prisma Client 6.12. The production target is PostgreSQL 16.

Committed SQL is under `apps/api/prisma/migrations`; the initial migration is `20261031134802_init`, and `migration_lock.toml` fixes the provider to PostgreSQL.

| Command                         | Use                                                              |
| ------------------------------- | ---------------------------------------------------------------- |
| `npm run db:generate`           | Generate Prisma Client after installing or changing the schema   |
| `npm run db:migrate`            | Development: create and apply migrations                         |
| `npm run db:deploy`             | Release: apply committed migrations with `prisma migrate deploy` |
| `npm run db:seed`               | Seed reference/bootstrap data                                    |
| `npm run db:reset -w @spec/api` | Destructive development reset; never use on production           |

Do not edit an already-applied migration. Add a new migration, review its SQL, and deploy it. Render runs `npm run db:deploy` in `preDeployCommand`; seeding is deliberately a separate operator action.

## ERD

The diagrams show principal entities and relationships, not every column. See the Prisma schema for field types, defaults, indexes, and delete behavior.

### Identity and communications

```mermaid
erDiagram
  User ||--o| UserProfile : has
  User ||--o{ Session : owns
  User ||--o{ PasswordResetToken : requests
  User ||--o{ EmailVerificationToken : requests
  User ||--o{ MembershipApplication : submits
  User ||--o{ MembershipApplication : reviews
  User ||--o| LeadershipProfile : linked_to
  User ||--o{ Announcement : authors
  User ||--o{ Notification : receives
  User ||--o{ ClubSetting : updates
  Department ||--o{ UserProfile : groups
  AcademicYear ||--o{ UserProfile : groups
```

### Events and projects

```mermaid
erDiagram
  User ||--o{ Event : creates
  User ||--o{ EventOrganizer : assigned
  Event ||--o{ EventOrganizer : has
  Event ||--o{ EventRegistration : has
  User ||--o{ EventRegistration : registers
  Event ||--o{ EventAttendance : has
  User ||--o{ EventAttendance : attends
  User ||--o{ EventAttendance : marks
  Event ||--o{ EventUpdate : has
  User ||--o{ EventUpdate : authors

  User ||--o{ Project : leads
  Project ||--o{ ProjectMember : has
  User ||--o{ ProjectMember : joins
  Project ||--o{ ProjectApplication : receives
  User ||--o{ ProjectApplication : submits
  User ||--o{ ProjectApplication : reviews
  Project ||--o{ ProjectMilestone : has
  Project ||--o{ ProjectTask : has
  ProjectMilestone ||--o{ ProjectTask : groups
  User ||--o{ ProjectTask : assigned
  Project ||--o{ ProjectUpdate : has
  User ||--o{ ProjectUpdate : authors
```

### Learning, challenges, community, and recognition

```mermaid
erDiagram
  LearningCategory ||--o{ LearningTrack : contains
  LearningTrack ||--o{ LearningModule : contains
  LearningModule ||--o{ Lesson : contains
  User ||--o{ LessonProgress : records
  Lesson ||--o{ LessonProgress : tracks
  User ||--o{ LearningResource : creates
  LearningTrack ||--o{ LearningResource : optionally_groups

  User ||--o{ Challenge : creates
  Challenge ||--o{ ChallengeSubmission : receives
  User ||--o{ ChallengeSubmission : submits
  ChallengeSubmission ||--o| ChallengeReview : reviewed_by
  User ||--o{ ChallengeReview : writes

  User ||--o{ DiscussionThread : authors
  DiscussionThread ||--o{ DiscussionReply : has
  User ||--o{ DiscussionReply : authors
  User ||--o{ ContentReport : files
  User ||--o{ ContentReport : resolves

  Opportunity ||--o{ OpportunityBookmark : has
  User ||--o{ OpportunityBookmark : saves
  Achievement ||--o{ UserAchievement : awarded_as
  User ||--o{ UserAchievement : earns
  User ||--o{ Certificate : receives
  User ||--o{ Certificate : issues
  User ||--o{ AuditLog : acts
```

`ContactMessage` is standalone. `ContentReport.threadId` and `replyId` are logical target identifiers without Prisma foreign-key relations; route validation must enforce target consistency.

## Principal enums

| Domain          | Values                                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Role            | `MEMBER`, `EVENT_ORGANIZER`, `ADMIN`, `SUPER_ADMIN`                                                                           |
| User/membership | `ACTIVE`, `SUSPENDED`; `PENDING`, `APPROVED`, `REJECTED`                                                                      |
| Visibility      | `PUBLIC`, `MEMBERS`, `PRIVATE`                                                                                                |
| Events          | `DRAFT`, `PUBLISHED`, `CANCELLED`, `COMPLETED`; registration `REGISTERED`, `WAITLISTED`, `CANCELLED`                          |
| Projects        | `PROPOSED`, `RECRUITING`, `IN_PROGRESS`, `COMPLETED`, `ARCHIVED`, `REJECTED`                                                  |
| Tasks           | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`                                                                                    |
| Challenges      | type `MANUAL`, `AUTOMATED`; status `DRAFT`, `OPEN`, `CLOSED`                                                                  |
| Submissions     | `SUBMITTED`, `UNDER_REVIEW`, `ACCEPTED`, `REJECTED`                                                                           |
| Content         | announcement `PUBLIC`, `MEMBERS`, `ROLES`; notification and report/target enums; opportunity `DRAFT`, `PUBLISHED`, `ARCHIVED` |

## Important invariants

- One profile per user; unique email and student ID.
- One event registration row per `(eventId, userId)` and one attendance row per pair; cancellation changes registration status rather than creating another row.
- Event organizer assignments are unique per `(eventId, userId)`. The event creator is stored separately and uses restrictive deletion.
- Project creator/leader and learning-resource creator relations restrict deletion where ownership matters. Most child rows cascade with their parent.
- One current challenge submission per `(challengeId, userId)`. Resubmission updates that row; there is no history table or API.
- One review per submission. Review requests accept only `ACCEPTED` or `REJECTED`; the API does not transition to `UNDER_REVIEW`, although the enum and demo seed can contain that value.
- Certificates store verification metadata and revocation state, not generated files or PDFs.
- Announcements have no read-state column. Notification read state is separate.
- Dates are stored as PostgreSQL timestamps through Prisma `DateTime`; events additionally store an IANA timezone string.

## Seed behavior

`npm run db:seed` always upserts:

- club settings;
- departments and academic years;
- learning categories;
- achievement definitions.

If `SEED_SUPER_ADMIN_EMAIL` and `SEED_SUPER_ADMIN_PASSWORD` are set, it creates an approved, verified super administrator. The password must be at least 10 characters. An existing matching super administrator keeps its password; an existing non-super-admin account is upgraded. The seed logs the administrator email, so treat seed output as sensitive.

Demo content is created only when `SEED_DEMO=true`, `NODE_ENV` is not production, and `seedSuperAdmin()` returns an administrator. Configure `SEED_SUPER_ADMIN_EMAIL` and `SEED_SUPER_ADMIN_PASSWORD` as well as `SEED_DEMO=true`. It includes representative users, organizer, events, projects, learning content, challenges, discussions, opportunities, announcements, certificates, notifications, contact messages, and audit rows. A demo marker prevents duplicate demo seeding. Never promote demo data to production.

## Operations

- Enable managed PostgreSQL backups and test restores before launch.
- Take a backup before schema changes; Prisma deploy is forward-only and does not provide application rollback.
- Restrict database network access and keep `DATABASE_URL` out of logs and source control.
- Review migration SQL for locks or long-running table changes on populated databases.
- Clean expired sessions/tokens and orphaned S3 objects with an operator-owned process; no such scheduled jobs are included.
