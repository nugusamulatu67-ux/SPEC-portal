# API Reference

## Conventions

- Base path: `/api`. The web client uses relative URLs and same-origin credentials.
- Authentication uses the `spec_session` cookie; there is no bearer-token API.
- Success responses normally use `{ "data": ... }`; collection endpoints normally add `meta`.
- Standard list pagination is `page` (default 1) and `pageSize` (default 12, maximum 100). Not every collection is paginated.
- JSON request bodies are validated with shared Zod schemas. Uploads use `multipart/form-data` with one `file` field.
- Registration and report exports return CSV rather than JSON.
- Errors use:

  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "..." } }
  ```

  Common statuses: 400 invalid request/JSON, 401 unauthenticated, 403 forbidden, 404 missing, 409 conflict, 413 payload too large, 422 validation/upload error, 429 rate limited, 500 internal error, 503 dependency unavailable.

### Access labels

| Label     | Meaning                                                                         |
| --------- | ------------------------------------------------------------------------------- |
| Public    | No session required; visibility rules may still restrict records                |
| Auth      | Valid active session                                                            |
| Verified  | Session plus verified email                                                     |
| Member    | Verified email plus approved membership; staff bypass membership                |
| Owner     | Caller must own the resource or have the documented moderation/staff permission |
| Organizer | Event creator or assigned organizer, with verified email                        |
| Staff     | Administrator/super-administrator with the named permission                     |

Resource-level checks still apply after route middleware.

## Health

| Method | Path                | Access                                     |
| ------ | ------------------- | ------------------------------------------ |
| GET    | `/api/health`       | Public; process status                     |
| GET    | `/api/health/ready` | Public; database readiness, 503 on failure |

## Account, profile, and membership

| Method | Path                            | Access / purpose                                              |
| ------ | ------------------------------- | ------------------------------------------------------------- |
| POST   | `/api/auth/register`            | Public; create user/profile/application and send verification |
| POST   | `/api/auth/verify-email`        | Public; consume verification token                            |
| POST   | `/api/auth/login`               | Public; verified, active users only                           |
| POST   | `/api/auth/logout`              | Public; destroy current session if present                    |
| GET    | `/api/auth/me`                  | Auth; current user and permissions                            |
| POST   | `/api/auth/forgot-password`     | Public; generic response                                      |
| POST   | `/api/auth/reset-password`      | Public; reset and revoke sessions                             |
| POST   | `/api/auth/resend-verification` | Public; generic response                                      |
| POST   | `/api/auth/change-password`     | Auth; verify current password and revoke sessions             |
| GET    | `/api/users/me/profile`         | Auth                                                          |
| PATCH  | `/api/users/me/profile`         | Auth                                                          |
| DELETE | `/api/users/me`                 | Auth; password confirmation and ownership safeguards          |
| GET    | `/api/users/:id`                | Public/member view filtered by profile visibility             |
| GET    | `/api/memberships/me`           | Auth; current application and history                         |
| POST   | `/api/memberships/apply`        | Auth; profile required                                        |
| GET    | `/api/dashboard`                | Auth; role/membership-aware dashboard                         |

## Uploads

| Method | Path           | Access                                      |
| ------ | -------------- | ------------------------------------------- |
| POST   | `/api/uploads` | Verified user; purpose-specific permissions |

`purpose` accepts `avatar`, `project-cover`, `event-cover`, `leader-photo`, or `resource`. Event covers need `events:create`; leader and resource images need staff permissions.

JPEG, PNG, and WebP declarations must match the uploaded file signature; one file; maximum 2 MiB. The endpoint returns a URL. It is not a challenge-file upload endpoint.

## Events

| Method | Path                                   | Access / purpose                                                           |
| ------ | -------------------------------------- | -------------------------------------------------------------------------- |
| GET    | `/api/events`                          | Public; published, completed, and cancelled events with filters/pagination |
| GET    | `/api/events/mine`                     | Auth; current registrations/waitlist                                       |
| GET    | `/api/events/managed`                  | Verified; staff see all, others see created/assigned events                |
| GET    | `/api/events/:slug`                    | Public; draft/nonpublic details restricted                                 |
| POST   | `/api/events`                          | `events:create`; organizers become creator                                 |
| PATCH  | `/api/events/:id`                      | Organizer ownership or staff                                               |
| DELETE | `/api/events/:id`                      | Staff with `events:manage`                                                 |
| POST   | `/api/events/:id/register`             | Member; capacity/waitlist transaction                                      |
| DELETE | `/api/events/:id/register`             | Member; cancel registration                                                |
| GET    | `/api/events/:id/registrations`        | Organizer ownership or staff                                               |
| GET    | `/api/events/:id/registrations/export` | Organizer ownership or staff; CSV                                          |
| POST   | `/api/events/:id/attendance`           | Organizer ownership or staff                                               |
| DELETE | `/api/events/:id/attendance/:userId`   | Organizer ownership or staff                                               |
| POST   | `/api/events/:id/updates`              | Organizer ownership or staff                                               |
| PATCH  | `/api/events/:id/organizers`           | Staff with `events:manage`                                                 |

### Organizer workspace

`/organizer/events` uses `/api/events/managed` and the event endpoints above. Organizers can create and edit events they own or are assigned to, publish/complete/cancel them, manage registrations and attendance, export registration CSV, and post updates. They cannot delete events or add/remove organizer assignments. Staff retain full management access.

## Projects

| Method | Path                                                            | Access / purpose                                                             |
| ------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| GET    | `/api/projects`                                                 | Public/member; `mine=true` requires Auth                                     |
| GET    | `/api/projects/technology-options`                              | Public                                                                       |
| GET    | `/api/projects/:projectId`                                      | Visibility-aware                                                             |
| POST   | `/api/projects`                                                 | Member; creator becomes leader                                               |
| PATCH  | `/api/projects/:projectId`                                      | Project leader or staff                                                      |
| POST   | `/api/projects/:projectId/apply`                                | Member                                                                       |
| GET    | `/api/projects/:projectId/applications`                         | Project leader or staff                                                      |
| POST   | `/api/projects/:projectId/applications/:applicationId/decision` | Project leader or staff                                                      |
| POST   | `/api/projects/:projectId/members`                              | Project leader or staff                                                      |
| PATCH  | `/api/projects/:projectId/members/:userId`                      | Project leader or staff                                                      |
| DELETE | `/api/projects/:projectId/members/:userId`                      | Project leader/staff, or member removing themselves; leader safeguards apply |
| POST   | `/api/projects/:projectId/milestones`                           | Project leader or staff                                                      |
| PATCH  | `/api/projects/:projectId/milestones/:milestoneId`              | Project leader or staff                                                      |
| DELETE | `/api/projects/:projectId/milestones/:milestoneId`              | Project leader or staff                                                      |
| POST   | `/api/projects/:projectId/tasks`                                | Project leader or staff                                                      |
| PATCH  | `/api/projects/:projectId/tasks/:taskId`                        | Project leader/staff; assignee may update status only                        |
| DELETE | `/api/projects/:projectId/tasks/:taskId`                        | Project leader or staff                                                      |
| POST   | `/api/projects/:projectId/updates`                              | Project leader or staff                                                      |

Administrative project routes require `projects:manage`:

| Method | Path                                      |
| ------ | ----------------------------------------- |
| GET    | `/api/admin/projects`                     |
| GET    | `/api/admin/projects/:projectId`          |
| POST   | `/api/admin/projects/:projectId/decision` |
| PATCH  | `/api/admin/projects/:projectId/status`   |
| DELETE | `/api/admin/projects/:projectId`          |

## Learning

| Method | Path                                              | Access                                             |
| ------ | ------------------------------------------------- | -------------------------------------------------- |
| GET    | `/api/learning/categories`                        | Public                                             |
| GET    | `/api/learning/tracks`                            | Public; staff can include unpublished tracks       |
| GET    | `/api/learning/tracks/:trackId`                   | Public for published tracks; staff can view drafts |
| GET    | `/api/learning/tracks/:trackId/lessons/:lessonId` | Member                                             |
| POST   | `/api/learning/lessons/:lessonId/progress`        | Member                                             |
| GET    | `/api/learning/resources`                         | Member                                             |

Administrative routes require `learning:manage`:

| Resource   | Endpoints                                                              |
| ---------- | ---------------------------------------------------------------------- |
| Categories | GET/POST `/api/admin/learning/categories`; PATCH/DELETE `/:categoryId` |
| Tracks     | GET/POST `/api/admin/learning/tracks`; GET/PATCH/DELETE `/:trackId`    |
| Modules    | POST `/api/admin/learning/modules`; PATCH/DELETE `/:moduleId`          |
| Lessons    | POST `/api/admin/learning/lessons`; PATCH/DELETE `/:lessonId`          |
| Resources  | GET/POST `/api/admin/learning/resources`; PATCH/DELETE `/:resourceId`  |

## Challenges

| Method | Path                                                     | Access                                                       |
| ------ | -------------------------------------------------------- | ------------------------------------------------------------ |
| GET    | `/api/challenges`                                        | Member                                                       |
| GET    | `/api/challenges/leaderboard`                            | Member                                                       |
| GET    | `/api/challenges/:challengeId`                           | Member                                                       |
| POST   | `/api/challenges/:challengeId/submissions`               | Member; upserts current submission                           |
| GET    | `/api/admin/challenges`                                  | Staff, `challenges:manage`                                   |
| GET    | `/api/admin/challenges/submissions`                      | Staff, `challenges:manage`                                   |
| POST   | `/api/admin/challenges`                                  | Staff, `challenges:manage`                                   |
| PATCH  | `/api/admin/challenges/:challengeId`                     | Staff, `challenges:manage`                                   |
| DELETE | `/api/admin/challenges/:challengeId`                     | Staff, `challenges:manage`                                   |
| POST   | `/api/admin/challenges/submissions/:submissionId/review` | Staff, `challenges:manage`; accepts `ACCEPTED` or `REJECTED` |

## Discussions and moderation

| Method | Path                                            | Access                            |
| ------ | ----------------------------------------------- | --------------------------------- |
| GET    | `/api/discussions/threads`                      | Member                            |
| GET    | `/api/discussions/threads/:threadId`            | Member                            |
| POST   | `/api/discussions/threads`                      | Member                            |
| PATCH  | `/api/discussions/threads/:threadId`            | Author or moderator               |
| DELETE | `/api/discussions/threads/:threadId`            | Author or moderator               |
| POST   | `/api/discussions/threads/:threadId/replies`    | Member; locked-thread rules apply |
| DELETE | `/api/discussions/replies/:replyId`             | Author or moderator               |
| POST   | `/api/discussions/threads/:threadId/answers`    | Thread author or moderator        |
| POST   | `/api/discussions/threads/:threadId/moderation` | Moderator                         |
| POST   | `/api/discussions/reports`                      | Member                            |
| GET    | `/api/admin/discussions/reports`                | Staff, `discussions:moderate`     |
| PATCH  | `/api/admin/discussions/reports/:reportId`      | Staff, `discussions:moderate`     |

## Opportunities

| Method | Path                                         | Access                        |
| ------ | -------------------------------------------- | ----------------------------- |
| GET    | `/api/opportunities`                         | Member                        |
| GET    | `/api/opportunities/:opportunityId`          | Member; accepts ID or slug    |
| POST   | `/api/opportunities/:opportunityId/bookmark` | Member; toggles bookmark      |
| GET    | `/api/admin/opportunities`                   | Staff, `opportunities:manage` |
| POST   | `/api/admin/opportunities`                   | Staff, `opportunities:manage` |
| PATCH  | `/api/admin/opportunities/:opportunityId`    | Staff, `opportunities:manage` |
| DELETE | `/api/admin/opportunities/:opportunityId`    | Staff, `opportunities:manage` |

## Notifications and achievements

| Method | Path                                 | Access / behavior                                       |
| ------ | ------------------------------------ | ------------------------------------------------------- |
| GET    | `/api/notifications`                 | Auth; latest 60, no pagination                          |
| POST   | `/api/notifications/read`            | Auth; mark selected IDs or all read                     |
| DELETE | `/api/notifications/:notificationId` | Auth; own notification only                             |
| GET    | `/api/achievements`                  | Member; all definitions and earned state, no pagination |

## Public content, announcements, and certificates

| Method | Path                             | Access                                      |
| ------ | -------------------------------- | ------------------------------------------- |
| GET    | `/api/public/settings`           | Public                                      |
| GET    | `/api/public/options`            | Public; departments, years, categories      |
| GET    | `/api/public/stats`              | Public                                      |
| GET    | `/api/public/leadership`         | Public                                      |
| GET    | `/api/public/announcements`      | Public; latest 6 public announcements       |
| POST   | `/api/public/contact`            | Public; contact rate limit and honeypot     |
| GET    | `/api/public/certificates/:code` | Public verification                         |
| GET    | `/api/announcements`             | Member; latest 30 visible announcements     |
| GET    | `/api/certificates/me`           | Member; all own certificates, no pagination |

Administrative content routes require the corresponding permission:

| Resource      | Endpoints                                                            | Permission             |
| ------------- | -------------------------------------------------------------------- | ---------------------- |
| Announcements | GET/POST `/api/admin/announcements`; PATCH/DELETE `/:announcementId` | `announcements:manage` |
| Leadership    | GET/POST `/api/admin/leadership`; PATCH/DELETE `/:leaderId`          | `content:manage`       |
| Settings      | GET/PATCH `/api/admin/settings`                                      | `settings:manage`      |
| Contact inbox | GET `/api/admin/contact`; PATCH `/:messageId`                        | `contact:manage`       |
| Certificates  | GET/POST `/api/admin/certificates`; PATCH `/:certificateId/revoke`   | `certificates:manage`  |

## Administration and reports

| Method | Path                                | Permission / purpose                            |
| ------ | ----------------------------------- | ----------------------------------------------- |
| GET    | `/api/admin/applications`           | `membership:review`                             |
| PATCH  | `/api/admin/applications/:id`       | `membership:review`; decision                   |
| GET    | `/api/admin/members`                | `members:manage`                                |
| GET    | `/api/admin/members/:id`            | `members:manage`                                |
| PATCH  | `/api/admin/members/:id`            | `members:manage`; member/profile administration |
| PATCH  | `/api/admin/members/:id/role`       | `roles:assign`; role hierarchy enforced         |
| PATCH  | `/api/admin/members/:id/suspension` | `members:suspend`                               |
| GET    | `/api/admin/overview`               | Staff operational overview                      |
| GET    | `/api/admin/audit`                  | `audit:view`; super administrator only          |
| GET    | `/api/admin/reports`                | `reports:view`                                  |
| GET    | `/api/admin/reports/export`         | `reports:view`; CSV                             |

## Security controls

- Production requires HTTPS. The session cookie is `HttpOnly`, `Secure`, and `SameSite=Lax`.
- Unsafe requests are checked with Fetch Metadata and the `APP_URL` origin allowlist; no CSRF token is used.
- Server middleware enforces role, permission, membership, verification, and ownership checks.
- JSON bodies are limited to 1 MiB; URL-encoded bodies to 100 KiB; image uploads to 2 MiB.
- Helmet supplies production CSP and other headers. Production CSP permits scripts only from self, styles from self/inline, images from self/data/blob/HTTPS, and connections only to self.

| Limiter                           | Limit            |
| --------------------------------- | ---------------- |
| General API (after health routes) | 600 / 15 minutes |
| Auth flows                        | 40 / 15 minutes  |
| Login                             | 15 / 15 minutes  |
| Contact                           | 5 / hour         |
| Upload                            | 40 / hour        |

Limits are per process and backed by memory. Test mode disables them. A 60/minute write limiter exists but is not mounted.

## Current API limitations

- No automated challenge execution or grading. `AUTOMATED` and `automatedConfig` are stored data only.
- Challenge `fileUrl` is an external URL supplied by the client; there is no challenge-file upload endpoint.
- A user has one current challenge submission per challenge. There is no submission history, withdrawal, or deletion endpoint.
- Review accepts only `ACCEPTED` or `REJECTED`; there is no API transition to `UNDER_REVIEW`.
- Certificates support database issuance, revocation, and public verification, but no PDF generation.
- Achievements and member certificates are not paginated. Public/member announcements are capped at 6/30; only the admin announcement list is paginated.
- Announcements have no read state. Notifications are separate records with their own read state.
- Account self-deletion requires a password and is blocked for project leaders and event creators; the last active super administrator is also protected. There is no self-service project-leadership transfer or event reassignment workflow.
