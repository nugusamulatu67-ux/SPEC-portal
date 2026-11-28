import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, Clock3, MapPin, Search, Users, X } from 'lucide-react';
import { EVENT_TYPES, eventTypeLabels } from '@spec/shared';
import { toast } from 'sonner';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserAvatar } from '@/components/ui/avatar';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import type { EventListItem, PageMeta } from '@/types/models';

interface MemberEvent extends EventListItem {
  registrationStatus?: string;
  registeredAt?: string;
}

type EventView = 'upcoming' | 'past';
type EventMode = 'mine' | 'discover';

function EventRegistrationCard({
  event,
  pending,
  disabled,
  onRegister,
  onCancel,
}: {
  event: MemberEvent;
  pending: boolean;
  disabled: boolean;
  onRegister: () => void;
  onCancel: () => void;
}) {
  const status = event.registrationStatus ?? event.myRegistrationStatus;
  const registered = status === 'REGISTERED' || status === 'WAITLISTED';
  const started = new Date(event.startsAt).getTime() <= Date.now();
  const deadlinePassed = event.registrationDeadline
    ? new Date(event.registrationDeadline).getTime() < Date.now()
    : false;
  const open = event.status === 'PUBLISHED' && !started && !deadlinePassed;
  const full = event.spotsLeft === 0 && !event.waitlistEnabled;
  const type =
    eventTypeLabels[event.type as keyof typeof eventTypeLabels] ?? event.type.replaceAll('_', ' ');

  return (
    <Card className="group surface-hover flex h-full flex-col overflow-hidden">
      {event.coverImageUrl ? (
        <img
          src={event.coverImageUrl}
          alt=""
          className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          loading="lazy"
        />
      ) : (
        <div className="flex h-32 items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10">
          <CalendarDays className="size-10 text-primary/60" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{type}</Badge>
          <StatusBadge status={event.status} />
          {status && <StatusBadge status={status} />}
        </div>
        <Link
          to={`/events/${event.slug}`}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <h2 className="font-display text-xl font-semibold leading-snug transition-colors group-hover:text-primary">
            {event.title}
          </h2>
        </Link>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {event.description}
        </p>
        <div className="mt-4 space-y-2 text-sm text-muted-foreground">
          <p className="flex items-start gap-2">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary/70" />
            {formatDateTime(event.startsAt)}
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-primary/70" />
            {event.venue || (event.meetingLink ? 'Online event' : 'Venue to be announced')}
          </p>
          <p className="flex items-center gap-2">
            <Users className="size-4 shrink-0 text-primary/70" />
            {event.spotsLeft === null
              ? `${event.registeredCount} registered`
              : event.spotsLeft > 0
                ? `${event.spotsLeft} spots left`
                : event.waitlistEnabled
                  ? 'Waitlist available'
                  : 'Fully booked'}
          </p>
          {event.registrationDeadline && (
            <p className="flex items-center gap-2 text-xs">
              <Clock3 className="size-3.5 shrink-0" />
              Register by {formatDate(event.registrationDeadline)}
            </p>
          )}
        </div>
        <div className="mt-auto space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex min-w-0 items-center gap-2">
              <UserAvatar
                name={event.organizer.fullName}
                src={event.organizer.avatarUrl}
                className="size-6"
              />
              <span className="truncate">{event.organizer.fullName}</span>
            </span>
            <Link
              to={`/events/${event.slug}`}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"
            >
              Details <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          {registered ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <p className="flex-1 text-xs font-medium text-muted-foreground">
                {status === 'WAITLISTED'
                  ? 'You are on the waitlist.'
                  : 'Your registration is confirmed.'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCancel}
                loading={pending}
                disabled={disabled || started || event.status === 'CANCELLED'}
              >
                <X className="size-4" />
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              className="w-full"
              onClick={onRegister}
              loading={pending}
              disabled={disabled || !open || full}
            >
              {!open
                ? event.status === 'CANCELLED'
                  ? 'Event cancelled'
                  : started
                    ? 'Event ended'
                    : deadlinePassed
                      ? 'Registration closed'
                      : 'Registration unavailable'
                : full
                  ? 'Event full'
                  : event.spotsLeft === 0
                    ? 'Join waitlist'
                    : 'Register'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function MemberEventsPage() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<EventMode>('mine');
  const [view, setView] = useState<EventView>('upcoming');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);

  const mine = useQuery({
    queryKey: ['events', 'mine', view],
    queryFn: () =>
      apiRequest<{ data: MemberEvent[] }>(`/api/events/mine?view=${view}`).then(
        (response) => response.data,
      ),
    enabled: mode === 'mine',
  });
  const discover = useQuery({
    queryKey: ['events', 'member-discover', view, query, type, page],
    queryFn: () => {
      const params = new URLSearchParams({ view, page: String(page), pageSize: '9' });
      if (query) params.set('q', query);
      if (type) params.set('type', type);
      return apiRequest<{ data: MemberEvent[]; meta: PageMeta }>(
        `/api/events?${params.toString()}`,
      );
    },
    enabled: mode === 'discover',
  });

  const registration = useMutation({
    mutationFn: ({ eventId, action }: { eventId: string; action: 'register' | 'cancel' }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/events/${encodeURIComponent(eventId)}/register`,
        { method: action === 'register' ? 'POST' : 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : 'Your registration could not be updated.',
      ),
  });

  const visibleEvents = useMemo(() => {
    const events = mode === 'mine' ? (mine.data ?? []) : (discover.data?.data ?? []);
    if (mode === 'discover') return events;
    const term = query.trim().toLowerCase();
    return events.filter(
      (event) =>
        (!type || event.type === type) &&
        (!term ||
          `${event.title} ${event.description} ${event.venue ?? ''}`.toLowerCase().includes(term)),
    );
  }, [discover.data, mine.data, mode, query, type]);

  const current = mode === 'mine' ? mine : discover;
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setQuery(search.trim());
    setPage(1);
  };
  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setType('');
    setPage(1);
  };
  const changeMode = (next: EventMode) => {
    setMode(next);
    setPage(1);
  };
  const changeView = (next: EventView) => {
    setView(next);
    setPage(1);
  };

  return (
    <>
      <Seo
        title="Member events"
        description="Manage your event registrations and discover SPEC activities."
        noIndex
      />
      <PageHeader
        eyebrow="Learn and connect"
        title="Events"
        description="Keep track of your upcoming registrations, manage waitlists, and explore what the club is hosting."
      />

      <Tabs value={mode} onValueChange={(value) => changeMode(value as EventMode)} className="mb-5">
        <TabsList aria-label="Event lists">
          <TabsTrigger value="mine">My events</TabsTrigger>
          <TabsTrigger value="discover">Discover</TabsTrigger>
        </TabsList>
      </Tabs>
      <Tabs value={view} onValueChange={(value) => changeView(value as EventView)} className="mb-6">
        <TabsList aria-label="Event timeframe">
          <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
          <TabsTrigger value="past">Past</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="mb-7 p-4 sm:p-5">
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitSearch}>
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder="Search events, topics, or venues"
              aria-label="Search events"
            />
          </div>
          <Select
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
            className="sm:w-52"
            aria-label="Filter by event type"
          >
            <option value="">All event types</option>
            {EVENT_TYPES.map((item) => (
              <option key={item} value={item}>
                {eventTypeLabels[item]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Apply
          </Button>
          {(query || type) && (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </form>
        {mode === 'mine' && (
          <p className="mt-3 text-xs text-muted-foreground">
            Filters are applied to your registered events.
          </p>
        )}
      </Card>

      {current.isPending ? (
        <LoadingState label="Loading events" cards={6} />
      ) : current.isError ? (
        <ErrorState
          title="Events could not be loaded"
          description={current.error instanceof Error ? current.error.message : 'Please try again.'}
          onRetry={() => void current.refetch()}
        />
      ) : visibleEvents.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-6" />}
          title={mode === 'mine' ? `No ${view} events` : 'No matching events'}
          description={
            mode === 'mine'
              ? view === 'upcoming'
                ? 'You have no upcoming registrations. Discover an event and save your place.'
                : 'Your past event history will appear here.'
              : 'Try another search or event type, or check back for new activities.'
          }
          action={
            mode === 'mine' ? (
              <Button onClick={() => changeMode('discover')}>Discover events</Button>
            ) : (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleEvents.map((event) => {
              const isPending =
                registration.isPending && registration.variables?.eventId === event.id;
              return (
                <EventRegistrationCard
                  key={event.id}
                  event={event}
                  pending={isPending}
                  disabled={registration.isPending}
                  onRegister={() => registration.mutate({ eventId: event.id, action: 'register' })}
                  onCancel={() => registration.mutate({ eventId: event.id, action: 'cancel' })}
                />
              );
            })}
          </div>
          {mode === 'discover' && discover.data && (
            <Pagination
              className="mt-10"
              page={discover.data.meta.page}
              totalPages={discover.data.meta.totalPages}
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </>
  );
}
