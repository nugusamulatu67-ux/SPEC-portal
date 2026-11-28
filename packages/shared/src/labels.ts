import type {
  AnnouncementVisibility,
  ChallengeStatus,
  ChallengeType,
  ContactStatus,
  Difficulty,
  DiscussionCategory,
  EventStatus,
  EventType,
  ExperienceLevel,
  MembershipStatus,
  NotificationType,
  OpportunityCategory,
  OpportunityStatus,
  ProfileVisibility,
  ProjectStatus,
  ProjectVisibility,
  ReportStatus,
  ResourceType,
  Role,
  SubmissionStatus,
  TaskStatus,
  UserStatus,
} from './enums';

export const roleLabels: Record<Role, string> = {
  MEMBER: 'Member',
  EVENT_ORGANIZER: 'Event organizer',
  ADMIN: 'Club administrator',
  SUPER_ADMIN: 'Super administrator',
};

export const membershipLabels: Record<MembershipStatus, string> = {
  PENDING: 'Pending review',
  APPROVED: 'Approved member',
  REJECTED: 'Not approved',
};

export const userStatusLabels: Record<UserStatus, string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
};

export const experienceLabels: Record<ExperienceLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

export const visibilityLabels: Record<ProfileVisibility, string> = {
  PUBLIC: 'Public',
  MEMBERS: 'Members only',
  PRIVATE: 'Private',
};

export const projectVisibilityLabels: Record<ProjectVisibility, string> = {
  PUBLIC: 'Public',
  MEMBERS: 'Members only',
  PRIVATE: 'Private team',
};

export const eventTypeLabels: Record<EventType, string> = {
  WORKSHOP: 'Workshop',
  SEMINAR: 'Seminar',
  HACKATHON: 'Hackathon',
  CODING_COMPETITION: 'Coding competition',
  TRAINING: 'Training',
  CLUB_MEETING: 'Club meeting',
  GUEST_LECTURE: 'Guest lecture',
};

export const eventStatusLabels: Record<EventStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
};

export const projectStatusLabels: Record<ProjectStatus, string> = {
  PROPOSED: 'Proposed',
  RECRUITING: 'Recruiting',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
  REJECTED: 'Rejected',
};

export const difficultyLabels: Record<Difficulty, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

export const resourceTypeLabels: Record<ResourceType, string> = {
  ARTICLE: 'Article',
  VIDEO: 'Video',
  DOCUMENTATION: 'Documentation',
  REPOSITORY: 'Repository',
  BOOK: 'Book',
  OTHER: 'Other',
};

export const taskStatusLabels: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
};

export const challengeTypeLabels: Record<ChallengeType, string> = {
  MANUAL: 'Manual review',
  AUTOMATED: 'Automated (not enabled)',
};

export const challengeStatusLabels: Record<ChallengeStatus, string> = {
  DRAFT: 'Draft',
  OPEN: 'Open',
  CLOSED: 'Closed',
};

export const submissionStatusLabels: Record<SubmissionStatus, string> = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
};

export const discussionCategoryLabels: Record<DiscussionCategory, string> = {
  GENERAL: 'General',
  PROGRAMMING_HELP: 'Programming help',
  PROJECT_IDEAS: 'Project ideas',
  CAREER: 'Career guidance',
  EVENTS: 'Events',
  ANNOUNCEMENTS: 'Announcements',
};

export const opportunityCategoryLabels: Record<OpportunityCategory, string> = {
  INTERNSHIP: 'Internship',
  SCHOLARSHIP: 'Scholarship',
  HACKATHON: 'Hackathon',
  COMPETITION: 'Competition',
  TRAINING: 'Training program',
  VOLUNTEER: 'Volunteer',
  OPEN_SOURCE: 'Open source',
};

export const opportunityStatusLabels: Record<OpportunityStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

export const announcementVisibilityLabels: Record<AnnouncementVisibility, string> = {
  PUBLIC: 'Public',
  MEMBERS: 'All members',
  ROLES: 'Specific roles',
};

export const contactStatusLabels: Record<ContactStatus, string> = {
  NEW: 'New',
  READ: 'Read',
  ARCHIVED: 'Archived',
};

export const reportStatusLabels: Record<ReportStatus, string> = {
  OPEN: 'Open',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
};

export const notificationTypeLabels: Record<NotificationType, string> = {
  MEMBERSHIP: 'Membership',
  EVENT: 'Events',
  PROJECT: 'Projects',
  ANNOUNCEMENT: 'Announcements',
  CHALLENGE: 'Challenges',
  CERTIFICATE: 'Certificates',
  SYSTEM: 'System',
};
