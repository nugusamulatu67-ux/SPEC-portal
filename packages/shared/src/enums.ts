export const ROLES = ['MEMBER', 'EVENT_ORGANIZER', 'ADMIN', 'SUPER_ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_RANK: Record<Role, number> = {
  MEMBER: 0,
  EVENT_ORGANIZER: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const MEMBERSHIP_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const EXPERIENCE_LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const PROFILE_VISIBILITIES = ['PUBLIC', 'MEMBERS', 'PRIVATE'] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

export const EVENT_TYPES = [
  'WORKSHOP',
  'SEMINAR',
  'HACKATHON',
  'CODING_COMPETITION',
  'TRAINING',
  'CLUB_MEETING',
  'GUEST_LECTURE',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_STATUSES = ['DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const REGISTRATION_STATUSES = ['REGISTERED', 'WAITLISTED', 'CANCELLED'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const PROJECT_STATUSES = [
  'PROPOSED',
  'RECRUITING',
  'IN_PROGRESS',
  'COMPLETED',
  'ARCHIVED',
  'REJECTED',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_VISIBILITIES = ['PUBLIC', 'MEMBERS', 'PRIVATE'] as const;
export type ProjectVisibility = (typeof PROJECT_VISIBILITIES)[number];

export const PROJECT_MEMBER_ROLES = ['LEADER', 'MEMBER'] as const;
export type ProjectMemberRole = (typeof PROJECT_MEMBER_ROLES)[number];

export const APPLICATION_DECISIONS = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ApplicationDecision = (typeof APPLICATION_DECISIONS)[number];

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const DIFFICULTIES = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const RESOURCE_TYPES = [
  'ARTICLE',
  'VIDEO',
  'DOCUMENTATION',
  'REPOSITORY',
  'BOOK',
  'OTHER',
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const CHALLENGE_TYPES = ['MANUAL', 'AUTOMATED'] as const;
export type ChallengeType = (typeof CHALLENGE_TYPES)[number];

export const CHALLENGE_STATUSES = ['DRAFT', 'OPEN', 'CLOSED'] as const;
export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

export const SUBMISSION_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const DISCUSSION_CATEGORIES = [
  'GENERAL',
  'PROGRAMMING_HELP',
  'PROJECT_IDEAS',
  'CAREER',
  'EVENTS',
  'ANNOUNCEMENTS',
] as const;
export type DiscussionCategory = (typeof DISCUSSION_CATEGORIES)[number];

export const OPPORTUNITY_CATEGORIES = [
  'INTERNSHIP',
  'SCHOLARSHIP',
  'HACKATHON',
  'COMPETITION',
  'TRAINING',
  'VOLUNTEER',
  'OPEN_SOURCE',
] as const;
export type OpportunityCategory = (typeof OPPORTUNITY_CATEGORIES)[number];

export const OPPORTUNITY_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export const ANNOUNCEMENT_VISIBILITIES = ['PUBLIC', 'MEMBERS', 'ROLES'] as const;
export type AnnouncementVisibility = (typeof ANNOUNCEMENT_VISIBILITIES)[number];

export const NOTIFICATION_TYPES = [
  'MEMBERSHIP',
  'EVENT',
  'PROJECT',
  'ANNOUNCEMENT',
  'CHALLENGE',
  'CERTIFICATE',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const CONTACT_STATUSES = ['NEW', 'READ', 'ARCHIVED'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_TARGETS = ['THREAD', 'REPLY'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const CLUB_TIMEZONE = 'Africa/Addis_Ababa';

export const PROJECT_TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
};

export function roleAtLeast(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}
