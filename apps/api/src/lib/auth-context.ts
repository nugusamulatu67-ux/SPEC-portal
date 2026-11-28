import type { MembershipStatus, ProfileVisibility, Role, UserStatus } from '@spec/shared';
import { permissionsForRole } from '@spec/shared';

export interface AuthContext {
  userId: string;
  sessionId: string;
  role: Role;
  membershipStatus: MembershipStatus;
  status: UserStatus;
  emailVerified: boolean;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  profileVisibility: ProfileVisibility;
}

export function toAuthUser(auth: {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  membershipStatus: MembershipStatus;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  profile?: { avatarUrl: string | null; visibility: ProfileVisibility } | null;
}) {
  return {
    id: auth.id,
    email: auth.email,
    fullName: auth.fullName,
    role: auth.role,
    membershipStatus: auth.membershipStatus,
    status: auth.status,
    emailVerified: Boolean(auth.emailVerifiedAt),
    avatarUrl: auth.profile?.avatarUrl ?? null,
    profileVisibility: auth.profile?.visibility ?? ('MEMBERS' as ProfileVisibility),
    permissions: permissionsForRole(auth.role),
    createdAt: auth.createdAt.toISOString(),
  };
}

export function isApprovedMember(auth: AuthContext): boolean {
  return (
    auth.membershipStatus === 'APPROVED' || auth.role === 'ADMIN' || auth.role === 'SUPER_ADMIN'
  );
}
