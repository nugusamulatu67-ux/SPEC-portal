import { useQuery } from '@tanstack/react-query';
import { defaultSettings } from '@spec/shared';
import { apiRequest } from '@/lib/api';

export type ClubSettings = Record<string, string>;

export function useSettings() {
  return useQuery({
    queryKey: ['public', 'settings'],
    queryFn: async () => {
      const response = await apiRequest<{ data: Record<string, string> }>('/api/public/settings');
      return { ...defaultSettings(), ...response.data };
    },
    staleTime: 10 * 60_000,
  });
}

export function usePublicStats() {
  return useQuery({
    queryKey: ['public', 'stats'],
    queryFn: () =>
      apiRequest<{ data: import('@/types/models').PublicStats }>('/api/public/stats').then(
        (r) => r.data,
      ),
  });
}

export function usePublicAnnouncements() {
  return useQuery({
    queryKey: ['public', 'announcements'],
    queryFn: () =>
      apiRequest<{ data: import('@/types/models').AnnouncementItem[] }>(
        '/api/public/announcements',
      ).then((r) => r.data),
  });
}

export function useLeadership() {
  return useQuery({
    queryKey: ['public', 'leadership'],
    queryFn: () =>
      apiRequest<{ data: import('@/types/models').LeadershipProfile[] }>(
        '/api/public/leadership',
      ).then((r) => r.data),
  });
}
