import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser, SessionResponse } from '@spec/shared';
import type { Permission } from '@spec/shared';
import { ApiError, apiRequest } from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (
    values: Record<string, unknown>,
  ) => Promise<{ message: string; devVerificationUrl?: string }>;
  logout: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
  isStaff: boolean;
  isOrganizer: boolean;
  isApprovedMember: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await apiRequest<{ data: SessionResponse }>('/api/auth/me');
      setUser(response.data.user);
      return response.data.user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        return null;
      }
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('spec:unauthorized', onUnauthorized);
    return () => window.removeEventListener('spec:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await apiRequest<{ data: SessionResponse }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const register = useCallback(async (values: Record<string, unknown>) => {
    const response = await apiRequest<{
      data: { message: string; devVerificationUrl?: string };
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    return response.data;
  }, []);

  const logout = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refresh,
      login,
      register,
      logout,
      hasPermission: (permission) => Boolean(user?.permissions.includes(permission)),
      isStaff: user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN',
      isOrganizer: user?.role === 'EVENT_ORGANIZER',
      isApprovedMember:
        user?.membershipStatus === 'APPROVED' ||
        user?.role === 'ADMIN' ||
        user?.role === 'SUPER_ADMIN',
    }),
    [user, loading, refresh, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
