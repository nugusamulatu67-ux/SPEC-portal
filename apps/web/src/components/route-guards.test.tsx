import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@spec/shared';
import {
  MemberRoute,
  OrganizerRoute,
  StaffRoute,
  SuperAdminRoute,
} from '@/components/route-guards';
import { useAuth } from '@/features/auth/auth-provider';

vi.mock('@/features/auth/auth-provider', () => ({
  useAuth: vi.fn(),
}));

const member: AuthUser = {
  id: 'member-1',
  email: 'member@example.com',
  fullName: 'Test Member',
  role: 'MEMBER',
  membershipStatus: 'APPROVED',
  status: 'ACTIVE',
  emailVerified: true,
  avatarUrl: null,
  profileVisibility: 'MEMBERS',
  permissions: [],
  createdAt: new Date().toISOString(),
};

function mockAuth(user: AuthUser | null, isStaff = false) {
  vi.mocked(useAuth).mockReturnValue({
    user,
    loading: false,
    refresh: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    hasPermission: () => false,
    isStaff,
    isOrganizer: user?.role === 'EVENT_ORGANIZER',
    isApprovedMember: user?.membershipStatus === 'APPROVED' || isStaff,
  });
}

function renderGuard(element: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={['/app/profile']}>
      <Routes>
        <Route path="/app/profile" element={element} />
        <Route path="/login" element={<div>Sign in page</div>} />
        <Route path="/verify-email" element={<div>Verify email page</div>} />
        <Route path="/membership-status" element={<div>Membership status page</div>} />
        <Route path="/app" element={<div>Member dashboard</div>} />
        <Route path="/admin" element={<div>Admin dashboard</div>} />
        <Route path="/organizer/events" element={<div>Organizer events</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Portal route guards', () => {
  it('sends unauthenticated users to sign in', () => {
    mockAuth(null);
    renderGuard(
      <MemberRoute>
        <div>Protected content</div>
      </MemberRoute>,
    );
    expect(screen.getByText('Sign in page')).toBeInTheDocument();
  });

  it('requires email verification before member access', () => {
    mockAuth({ ...member, emailVerified: false });
    renderGuard(
      <MemberRoute>
        <div>Protected content</div>
      </MemberRoute>,
    );
    expect(screen.getByText('Verify email page')).toBeInTheDocument();
  });

  it('redirects pending members to their application status', () => {
    mockAuth({ ...member, membershipStatus: 'PENDING' });
    renderGuard(
      <MemberRoute>
        <div>Protected content</div>
      </MemberRoute>,
    );
    expect(screen.getByText('Membership status page')).toBeInTheDocument();
  });

  it('allows approved members into protected content', () => {
    mockAuth(member);
    renderGuard(
      <MemberRoute>
        <div>Protected content</div>
      </MemberRoute>,
    );
    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it('prevents ordinary members from opening staff routes', () => {
    mockAuth(member);
    renderGuard(
      <StaffRoute>
        <div>Admin content</div>
      </StaffRoute>,
    );
    expect(screen.getByText('Member dashboard')).toBeInTheDocument();
  });

  it('allows verified event organizers into organizer workflows without membership approval', () => {
    mockAuth({ ...member, role: 'EVENT_ORGANIZER', membershipStatus: 'PENDING' });
    renderGuard(
      <OrganizerRoute>
        <div>Organizer content</div>
      </OrganizerRoute>,
    );
    expect(screen.getByText('Organizer content')).toBeInTheDocument();
  });

  it('prevents ordinary members from opening organizer workflows', () => {
    mockAuth(member);
    renderGuard(
      <OrganizerRoute>
        <div>Organizer content</div>
      </OrganizerRoute>,
    );
    expect(screen.getByText('Member dashboard')).toBeInTheDocument();
  });

  it('limits super-admin routes to super administrators', () => {
    mockAuth({ ...member, role: 'ADMIN', permissions: [] }, true);
    renderGuard(
      <SuperAdminRoute>
        <div>Super admin content</div>
      </SuperAdminRoute>,
    );
    expect(screen.getByText('Admin dashboard')).toBeInTheDocument();
  });
});
