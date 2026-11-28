import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { useAuth } from '@/features/auth/auth-provider';

export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="container-page py-16">
        <LoadingState label="Checking your session" cards={1} />
      </div>
    );
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children ?? <Outlet />;
}

export function MemberRoute({ children }: { children?: ReactNode }) {
  const { user, loading, isApprovedMember } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="container-page py-16">
        <LoadingState label="Checking membership access" cards={1} />
      </div>
    );
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!user.emailVerified) return <Navigate to="/verify-email" replace />;
  if (!isApprovedMember) return <Navigate to="/membership-status" replace />;
  return children ?? <Outlet />;
}

export function StaffRoute({ children }: { children?: ReactNode }) {
  const { user, loading, isStaff } = useAuth();
  if (loading)
    return (
      <div className="container-page py-16">
        <LoadingState label="Checking administrator access" cards={1} />
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (!user.emailVerified) return <Navigate to="/verify-email" replace />;
  if (!isStaff) return <Navigate to="/app" replace />;
  return children ?? <Outlet />;
}

export function OrganizerRoute({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="container-page py-16">
        <LoadingState label="Checking organizer access" cards={1} />
      </div>
    );
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!user.emailVerified) return <Navigate to="/verify-email" replace />;
  if (user.role !== 'EVENT_ORGANIZER') return <Navigate to="/app" replace />;
  return children ?? <Outlet />;
}

export function SuperAdminRoute({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="container-page py-16">
        <LoadingState cards={1} />
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (!user.emailVerified) return <Navigate to="/verify-email" replace />;
  if (user.role !== 'SUPER_ADMIN') return <Navigate to="/admin" replace />;
  return children ?? <Outlet />;
}

export function GuestRoute({ children }: { children?: ReactNode }) {
  const { user, loading, isStaff } = useAuth();
  if (loading)
    return (
      <div className="grid min-h-screen place-items-center">
        <LoadingState cards={1} />
      </div>
    );
  if (user)
    return (
      <Navigate
        to={isStaff ? '/admin' : user.role === 'EVENT_ORGANIZER' ? '/organizer/events' : '/app'}
        replace
      />
    );
  return children ?? <Outlet />;
}
