import type { PageMeta } from '@spec/shared';
import type { AuthUser, CertificateVerificationResult, SubmissionStatus } from '@spec/shared';

export type { AuthUser, CertificateVerificationResult, PageMeta };

export interface PersonSummary {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface EventListItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  type: string;
  status: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venue: string | null;
  meetingLink: string | null;
  capacity: number | null;
  registrationDeadline: string | null;
  requirements: string | null;
  waitlistEnabled: boolean;
  organizer: PersonSummary;
  registeredCount: number;
  waitlistCount: number;
  spotsLeft: number | null;
  isRegistered: boolean;
  myRegistrationStatus: string | null;
}

export interface ProjectListItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string | null;
  coverImageUrl: string | null;
  status: string;
  visibility: string;
  technologies: string[];
  requiredSkills: string[];
  githubUrl: string | null;
  demoUrl: string | null;
  leader: PersonSummary;
  memberCount: number;
  milestoneCount: number;
  taskCount: number;
  createdAt: string;
  updatedAt: string;
  applicationCount?: number;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  completedAt: string | null;
  sortOrder: number;
}

export interface ProjectTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  milestoneId: string | null;
  assignee: { id: string; fullName: string } | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  category: string | null;
  coverImageUrl: string | null;
  status: string;
  visibility: string;
  technologies: string[];
  requiredSkills: string[];
  githubUrl: string | null;
  demoUrl: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  completedAt: string | null;
  leader: PersonSummary;
  team: {
    userId: string;
    role: string;
    joinedAt: string;
    fullName: string;
    avatarUrl: string | null;
    skills: string[];
    department: string | null;
    academicYear: string | null;
  }[];
  milestones: ProjectMilestone[];
  tasks: ProjectTask[];
  updates: {
    id: string;
    title: string;
    body: string;
    createdAt: string;
    author: { id: string; fullName: string };
  }[];
  progress: number;
  counts: {
    members: number;
    milestones: number;
    completedMilestones: number;
    tasks: number;
    doneTasks: number;
    openTasks: number;
  };
  permissions: { canManage: boolean; isMember: boolean; canApply: boolean };
  applications?:
    | {
        id: string;
        message: string;
        status: string;
        decisionNote: string | null;
        createdAt: string;
        user: PersonSummary & {
          skills: string[];
          department: string | null;
          academicYear: string | null;
        };
      }[]
    | null;
  myApplication: {
    id: string;
    status: string;
    decisionNote: string | null;
    message: string;
    createdAt: string;
  } | null;
}

export interface LearningTrackListItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: string;
  prerequisites: string | null;
  estimatedMinutes: number | null;
  published: boolean;
  sortOrder: number;
  coverImageUrl: string | null;
  category: { id: string; name: string; slug: string };
  moduleCount: number;
  lessonCount: number;
}

export interface LearningTrackDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: string;
  prerequisites: string | null;
  estimatedMinutes: number | null;
  published: boolean;
  coverImageUrl: string | null;
  category: { id: string; name: string; slug: string };
  modules: {
    id: string;
    title: string;
    description: string | null;
    sortOrder: number;
    lessons: {
      id: string;
      title: string;
      estimatedMinutes: number | null;
      videoUrl: string | null;
      completed: boolean;
      contentMarkdown?: string;
    }[];
  }[];
  progress: { totalLessons: number; completedLessons: number; percent: number };
  locked: boolean;
}

export interface LessonDetail {
  id: string;
  title: string;
  contentMarkdown: string;
  videoUrl: string | null;
  estimatedMinutes: number | null;
  sortOrder: number;
  module: { id: string; title: string };
  track: { id: string; slug: string; title: string };
  completed: boolean;
  completedAt: string | null;
}

export interface LearningResource {
  id: string;
  title: string;
  description: string | null;
  url: string;
  type: string;
  category: string | null;
  published: boolean;
  track: { id: string; slug: string; title: string } | null;
  createdAt: string;
}

export interface ChallengeListItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: string;
  category: string;
  languages: string[];
  inputOutputExamples: string | null;
  constraints: string | null;
  deadline: string | null;
  points: number;
  type: string;
  status: string;
  submissionCount: number;
  createdAt: string;
  mySubmission: {
    status: SubmissionStatus;
    repoUrl: string | null;
    fileUrl: string | null;
    submittedAt: string;
  } | null;
}

export interface ChallengeDetail extends ChallengeListItem {
  isOpen: boolean;
  automatedConfig: string | null;
  mySubmission: {
    id: string;
    status: SubmissionStatus;
    repoUrl: string | null;
    fileUrl: string | null;
    answerText: string | null;
    submittedAt: string;
    review: { score: number; feedback: string | null; reviewedAt: string } | null;
  } | null;
}

export interface DiscussionListItem {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  pinned: boolean;
  locked: boolean;
  author: PersonSummary & { role: string; department: string | null };
  replyCount: number;
  lastActivityAt: string;
  createdAt: string;
}

export interface DiscussionDetail {
  id: string;
  title: string;
  body: string;
  category: string;
  pinned: boolean;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
  author: PersonSummary & { role: string; department: string | null };
  replies: {
    id: string;
    body: string;
    isAnswer: boolean;
    createdAt: string;
    author: PersonSummary & { role: string; department: string | null };
  }[];
  permissions: {
    canModerate: boolean;
    canEdit: boolean;
    canReply: boolean;
    canMarkAnswer: boolean;
  };
}

export interface Opportunity {
  id: string;
  slug: string;
  title: string;
  organization: string;
  description: string;
  eligibility: string | null;
  deadline: string | null;
  url: string;
  category: string;
  status: string;
  createdAt: string;
  bookmarked: boolean;
  bookmarkCount?: number;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AchievementItem {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  earnedAt: string | null;
  note: string | null;
}

export interface CertificateItem {
  id: string;
  code: string;
  activity: string;
  recipientName: string;
  issuedAt: string;
  issuerName: string;
  issuerRole: string;
  revokedAt: string | null;
  user?: PersonSummary & { email: string };
}

export interface LeadershipProfile {
  id: string;
  name: string;
  position: string;
  photoUrl: string | null;
  bio: string | null;
  skills: string[];
  githubUrl: string | null;
  linkedinUrl: string | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  visibility: string;
  roles: string[];
  pinned: boolean;
  publishedAt: string | null;
  createdAt: string;
  author: { id: string; fullName: string };
}

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  role: string;
  membershipStatus: string;
  status: string;
  emailVerified: boolean;
  createdAt: string;
  studentId: string | null;
  avatarUrl: string | null;
  bio: string | null;
  skills: string[];
  languages: string[];
  programmingInterests: string[];
  experienceLevel: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  visibility: string;
  department: { id: string; name: string; code?: string } | null;
  academicYear: { id: string; label: string } | null;
}

export interface RegistrationOptions {
  departments: { id: string; name: string; code: string }[];
  academicYears: { id: string; label: string }[];
  learningCategories: { id: string; name: string; slug: string }[];
}

export interface PublicStats {
  members: number;
  completedProjects: number;
  eventsOrganized: number;
  activePrograms: number;
  generatedAt: string;
}

export interface DashboardData {
  user: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
    membershipStatus: string;
    emailVerified: boolean;
    department: string | null;
    academicYear: string | null;
    profileComplete: boolean;
    memberSince: string;
  };
  membership: {
    status: string;
    submittedAt: string | null;
    reviewedAt: string | null;
    decisionNote: string | null;
  } | null;
  upcomingEvents: {
    id: string;
    registrationStatus: string;
    title: string;
    type: string;
    startsAt: string;
    endsAt: string;
    venue: string | null;
    timezone: string;
  }[];
  announcements: {
    id: string;
    title: string;
    body: string;
    pinned: boolean;
    publishedAt: string | null;
    visibility: string;
  }[];
  projects: {
    id: string;
    title: string;
    summary: string;
    status: string;
    technologies: string[];
    leader: PersonSummary;
    memberCount: number;
  }[];
  learning: {
    id: string;
    title: string;
    difficulty: string;
    category: string;
    completedLessons: number;
    totalLessons: number;
    percent: number;
  }[];
  resources: { id: string; title: string; description: string | null; url: string; type: string }[];
  achievements: {
    code: string;
    title: string;
    description: string;
    icon: string;
    awardedAt: string;
  }[];
  notifications: {
    unread: number;
    latest: {
      id: string;
      type: string;
      title: string;
      body: string;
      link: string | null;
      read: boolean;
      createdAt: string;
    }[];
  };
  stats: {
    completedLessons: number;
    registeredEvents: number;
    activeProjects: number;
    achievements: number;
    certificates: number;
  };
}

export interface AdminOverview {
  summary: {
    approvedMembers: number;
    totalMembers: number;
    suspendedMembers: number;
    pendingApplications: number;
    activeProjects: number;
    completedProjects: number;
    upcomingEvents: number;
    upcomingRegistrations: number;
    publishedResources: number;
    openReports: number;
    newContactMessages: number;
    certificatesIssued: number;
  };
  charts: {
    memberSignups: { month: string; count: number }[];
    eventRegistrations: { month: string; count: number }[];
    projectsByStatus: { status: string; count: number }[];
    eventsByType: { type: string; count: number }[];
  };
  recentActivity: {
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    createdAt: string;
    actor: { id: string; fullName: string; role: string } | null;
  }[];
}

export interface AdminMember {
  id: string;
  fullName: string;
  email: string;
  role: string;
  membershipStatus: string;
  status: string;
  emailVerified: boolean;
  createdAt: string;
  studentId: string | null;
  department: string | null;
  academicYear: string | null;
}

export interface MembershipApplication {
  id: string;
  status: string;
  note: string | null;
  decisionNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: { fullName: string } | null;
  applicant: AdminMember;
}
