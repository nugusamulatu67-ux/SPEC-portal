import type { MembershipStatus, ProfileVisibility, Role, UserStatus } from './enums';
import type { Permission } from './permissions';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  membershipStatus: MembershipStatus;
  status: UserStatus;
  emailVerified: boolean;
  avatarUrl: string | null;
  profileVisibility: ProfileVisibility;
  permissions: Permission[];
  createdAt: string;
}

export interface PublicStats {
  members: number;
  completedProjects: number;
  eventsOrganized: number;
  activeLearningTracks: number;
}

export interface CertificateVerificationResult {
  valid: boolean;
  code: string;
  recipientName: string | null;
  activity: string;
  issuedAt: string;
  issuerName: string;
  issuerRole: string;
  revokedAt: string | null;
}

export interface SessionResponse {
  user: AuthUser;
}

export interface UploadResponse {
  url: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  database: boolean;
  timestamp: string;
  version: string;
}
