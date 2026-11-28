import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AchievementsPage from '@/pages/member/achievements';
import AnnouncementsPage from '@/pages/member/announcements';
import CertificatesPage from '@/pages/member/certificates';
import { apiRequest } from '@/lib/api';
import { renderWithProviders } from '@/test/render';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiRequest: vi.fn() };
});

const mockedApi = vi.mocked(apiRequest);

beforeEach(() => {
  mockedApi.mockReset();
});

describe('Member achievement collection', () => {
  it('renders earned and locked achievements and filters them', async () => {
    mockedApi.mockResolvedValue({
      data: [
        {
          id: 'achievement-1',
          code: 'FIRST_EVENT',
          title: 'First Event',
          description: 'Attend your first club event.',
          icon: 'CalendarCheck',
          earnedAt: '2026-01-01T00:00:00.000Z',
          note: null,
        },
        {
          id: 'achievement-2',
          code: 'FIRST_PROJECT',
          title: 'First Project',
          description: 'Contribute to a club project.',
          icon: 'Rocket',
          earnedAt: null,
          note: null,
        },
      ],
      meta: { earned: 1, total: 2 },
    });

    renderWithProviders(<AchievementsPage />);
    expect(await screen.findByRole('heading', { name: 'First Event' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'First Project' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Locked' }));
    expect(screen.queryByRole('heading', { name: 'First Event' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'First Project' })).toBeInTheDocument();
    expect(mockedApi).toHaveBeenCalledWith('/api/achievements');
  });
});

describe('Member certificates', () => {
  it('renders verification links and clearly labels revoked certificates', async () => {
    mockedApi.mockResolvedValue({
      data: [
        {
          id: 'certificate-1',
          code: 'SPEC-1234',
          activity: 'Web Development Workshop',
          recipientName: 'Test Member',
          issuedAt: '2026-01-01T00:00:00.000Z',
          issuerName: 'SPEC',
          issuerRole: 'Club Administration',
          revokedAt: '2026-02-01T00:00:00.000Z',
        },
      ],
    });

    renderWithProviders(<CertificatesPage />);
    expect(
      await screen.findByRole('heading', { name: 'Web Development Workshop' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Revoked')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /Verify publicly/ })).toHaveAttribute(
      'href',
      '/verify-certificate?code=SPEC-1234',
    );
    expect(mockedApi).toHaveBeenCalledWith('/api/certificates/me');
  });
});

describe('Member announcements', () => {
  it('filters pinned announcements without inventing read state', async () => {
    mockedApi.mockResolvedValue({
      data: [
        {
          id: 'announcement-1',
          title: 'Pinned update',
          body: 'Important club information.',
          visibility: 'MEMBERS',
          roles: [],
          pinned: true,
          publishedAt: '2026-01-01T00:00:00.000Z',
          createdAt: '2026-01-01T00:00:00.000Z',
          author: { id: 'admin-1', fullName: 'Club Admin' },
        },
        {
          id: 'announcement-2',
          title: 'General update',
          body: 'General club information.',
          visibility: 'PUBLIC',
          roles: [],
          pinned: false,
          publishedAt: '2026-01-02T00:00:00.000Z',
          createdAt: '2026-01-02T00:00:00.000Z',
          author: { id: 'admin-1', fullName: 'Club Admin' },
        },
      ],
    });

    renderWithProviders(<AnnouncementsPage />);
    expect(await screen.findByText('Pinned update')).toBeInTheDocument();
    expect(screen.getByText('General update')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Pinned only/ }));
    expect(screen.queryByText('General update')).not.toBeInTheDocument();
    expect(screen.getByText('Pinned update')).toBeInTheDocument();
    expect(mockedApi).toHaveBeenCalledWith('/api/announcements');
  });
});
