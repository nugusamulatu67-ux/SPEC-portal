import { useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, Pin, Search } from 'lucide-react';
import {
  announcementVisibilityLabels,
  roleLabels,
  type AnnouncementVisibility,
  type Role,
} from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { AnnouncementCard } from '@/components/cards/content-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, apiRequest } from '@/lib/api';
import type { AnnouncementItem } from '@/types/models';

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function AnnouncementsPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const announcementsQuery = useQuery({
    queryKey: ['announcements', 'member'],
    queryFn: () => apiRequest<{ data: AnnouncementItem[] }>('/api/announcements'),
  });

  const announcements = announcementsQuery.data?.data ?? [];
  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return announcements.filter((announcement) => {
      if (pinnedOnly && !announcement.pinned) return false;
      if (!normalized) return true;
      return [announcement.title, announcement.body, announcement.author.fullName]
        .join(' ')
        .toLowerCase()
        .includes(normalized);
    });
  }, [announcements, pinnedOnly, query]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(search.trim());
  };

  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setPinnedOnly(false);
  };

  return (
    <>
      <Seo
        title="Announcements"
        description="Read the latest SPEC club announcements available to your membership and role."
        noIndex
      />
      <PageHeader
        eyebrow="Club updates"
        title="Announcements"
        description="Stay informed about programs, opportunities, deadlines, and community news. Pinned updates appear first."
      />

      <Card className="mb-7 p-4 sm:p-5">
        <form className="flex flex-col gap-3 lg:flex-row lg:items-center" onSubmit={submitSearch}>
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder="Search announcements"
              aria-label="Search announcements"
            />
          </div>
          <Button
            type="button"
            variant={pinnedOnly ? 'default' : 'outline'}
            aria-pressed={pinnedOnly}
            onClick={() => setPinnedOnly((current) => !current)}
          >
            <Pin className="size-4" /> Pinned only
          </Button>
          <Button type="submit" variant="outline">
            Apply
          </Button>
          {(query || pinnedOnly) && (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </form>
      </Card>

      {announcementsQuery.isPending ? (
        <LoadingState label="Loading announcements" cards={3} />
      ) : announcementsQuery.isError ? (
        <ErrorState
          title="Announcements could not be loaded"
          description={messageFor(
            announcementsQuery.error,
            'We could not load announcements. Please try again.',
          )}
          onRetry={() => void announcementsQuery.refetch()}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title={query || pinnedOnly ? 'No matching announcements' : 'No announcements yet'}
          description={
            query || pinnedOnly
              ? 'Try a broader search or clear the pinned filter to see more updates.'
              : 'Published announcements for your membership and role will appear here.'
          }
          action={
            query || pinnedOnly ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Showing {visible.length} of {announcements.length} available announcement
            {announcements.length === 1 ? '' : 's'}.
          </p>
          {visible.map((announcement) => (
            <article key={announcement.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {announcementVisibilityLabels[
                    announcement.visibility as AnnouncementVisibility
                  ] ?? announcement.visibility}
                </Badge>
                {announcement.visibility === 'ROLES' &&
                  announcement.roles.map((role) => (
                    <Badge key={role} variant="muted">
                      {roleLabels[role as Role] ?? role}
                    </Badge>
                  ))}
                {announcement.pinned && (
                  <Badge variant="secondary">
                    <Pin className="size-3.5" /> Pinned
                  </Badge>
                )}
              </div>
              <AnnouncementCard announcement={announcement} />
            </article>
          ))}
          {announcements.length === 30 && (
            <p className="rounded-xl border border-border bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
              The member announcement feed currently returns the 30 most recent applicable updates.
              Older announcements are not available through this endpoint.
            </p>
          )}
        </div>
      )}
    </>
  );
}
