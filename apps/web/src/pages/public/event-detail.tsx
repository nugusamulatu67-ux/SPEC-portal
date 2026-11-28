import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  ExternalLink,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import { eventTypeLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { ErrorState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { useAuth } from '@/features/auth/auth-provider';
import type { EventListItem } from '@/types/models';
import { toast } from 'sonner';

interface EventDetail extends EventListItem {
  canManage: boolean;
  organizers: { id: string; fullName: string }[];
  updates: {
    id: string;
    title: string;
    body: string;
    createdAt: string;
    author: { id: string; fullName: string };
  }[];
}

export default function EventDetailPage() {
  const { slug = '' } = useParams();
  const { user, isStaff, isApprovedMember } = useAuth();
  const queryClient = useQueryClient();
  const {
    data: event,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['events', 'detail', slug],
    queryFn: () =>
      apiRequest<{ data: EventDetail }>(`/api/events/${encodeURIComponent(slug)}`).then(
        (r) => r.data,
      ),
  });
  const registration = useMutation({
    mutationFn: (action: 'register' | 'cancel') =>
      apiRequest<{ data: { message: string; status?: string } }>(
        `/api/events/${event!.id}/register`,
        { method: action === 'register' ? 'POST' : 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : 'The request could not be completed.',
      ),
  });

  if (isPending)
    return (
      <div className="container-page py-12">
        <LoadingState cards={1} />
      </div>
    );
  if (isError || !event)
    return (
      <div className="container-page py-12">
        <ErrorState title="Event not available" onRetry={() => void refetch()} />
      </div>
    );

  const started = new Date(event.startsAt).getTime() <= Date.now();
  const deadlinePassed = event.registrationDeadline
    ? new Date(event.registrationDeadline).getTime() < Date.now()
    : false;
  const canRegister = event.status === 'PUBLISHED' && !started && !deadlinePassed;
  const type =
    eventTypeLabels[event.type as keyof typeof eventTypeLabels] ?? event.type.replaceAll('_', ' ');

  return (
    <>
      <Seo
        title={event.title}
        description={event.description.slice(0, 180)}
        image={event.coverImageUrl}
      />
      <div className="container-page py-8 sm:py-12">
        <Link
          to="/events"
          className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to events
        </Link>
        {event.coverImageUrl && (
          <div className="mb-8 h-56 overflow-hidden rounded-2xl border border-border sm:h-80">
            <img src={event.coverImageUrl} alt="" className="size-full object-cover" />
          </div>
        )}
        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{type}</Badge>
              <StatusBadge status={event.status} />
            </div>
            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {event.title}
            </h1>
            <p className="mt-4 whitespace-pre-wrap text-base leading-relaxed text-muted-foreground">
              {event.description}
            </p>
            {event.requirements && (
              <Card className="mt-8 p-6">
                <h2 className="font-display text-lg font-semibold">Before you attend</h2>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {event.requirements}
                </p>
              </Card>
            )}
            {event.updates.length > 0 && (
              <section className="mt-10">
                <h2 className="font-display text-2xl font-semibold">Event updates</h2>
                <div className="mt-5 space-y-4">
                  {event.updates.map((update) => (
                    <Card key={update.id} className="p-5">
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(update.createdAt)} · {update.author.fullName}
                      </p>
                      <h3 className="mt-2 font-display text-lg font-semibold">{update.title}</h3>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                        {update.body}
                      </p>
                    </Card>
                  ))}
                </div>
              </section>
            )}
          </div>
          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold">Event details</h2>
              <dl className="mt-5 space-y-4 text-sm">
                <div className="flex gap-3">
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <dt className="font-medium">Starts</dt>
                    <dd className="mt-1 text-muted-foreground">{formatDateTime(event.startsAt)}</dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <dt className="font-medium">Ends</dt>
                    <dd className="mt-1 text-muted-foreground">{formatDateTime(event.endsAt)}</dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <dt className="font-medium">Location</dt>
                    <dd className="mt-1 text-muted-foreground">
                      {event.venue || (event.meetingLink ? 'Online' : 'To be announced')}
                    </dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Users className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <dt className="font-medium">Attendance</dt>
                    <dd className="mt-1 text-muted-foreground">
                      {event.registeredCount} registered
                      {event.waitlistCount > 0 ? ` · ${event.waitlistCount} waitlisted` : ''}
                    </dd>
                  </div>
                </div>
                {event.registrationDeadline && (
                  <div>
                    <dt className="font-medium">Registration closes</dt>
                    <dd className="mt-1 text-muted-foreground">
                      {formatDate(event.registrationDeadline)}
                    </dd>
                  </div>
                )}
              </dl>
              {event.meetingLink && (
                <Button asChild variant="outline" className="mt-5 w-full">
                  <a href={event.meetingLink} target="_blank" rel="noreferrer">
                    Join online meeting <ExternalLink className="size-4" />
                  </a>
                </Button>
              )}
              <div className="mt-5 border-t border-border pt-5">
                {!user ? (
                  <Button asChild className="w-full">
                    <Link to="/login" state={{ from: `/events/${event.slug}` }}>
                      Sign in to register
                    </Link>
                  </Button>
                ) : !isApprovedMember ? (
                  <Button asChild className="w-full">
                    <Link to="/membership-status">Check membership access</Link>
                  </Button>
                ) : event.myRegistrationStatus === 'REGISTERED' ||
                  event.myRegistrationStatus === 'WAITLISTED' ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 rounded-xl border border-success/25 bg-success/10 p-3 text-sm text-success">
                      <Check className="size-4" />
                      {event.myRegistrationStatus === 'REGISTERED'
                        ? 'You are registered'
                        : 'You are on the waitlist'}
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={started || registration.isPending}
                      onClick={() => registration.mutate('cancel')}
                    >
                      <X className="size-4" />
                      Cancel registration
                    </Button>
                  </div>
                ) : (
                  <Button
                    className="w-full"
                    disabled={!canRegister || registration.isPending}
                    onClick={() => registration.mutate('register')}
                  >
                    {registration.isPending
                      ? 'Updating…'
                      : canRegister
                        ? event.spotsLeft === 0 && event.waitlistEnabled
                          ? 'Join waitlist'
                          : 'Register for event'
                        : 'Registration closed'}
                  </Button>
                )}
              </div>
              {event.canManage && (
                <Button asChild variant="ghost" className="mt-3 w-full">
                  <Link
                    to={
                      isStaff
                        ? '/admin/events'
                        : `/organizer/events?event=${encodeURIComponent(event.slug)}`
                    }
                  >
                    Manage this event
                  </Link>
                </Button>
              )}
            </Card>
            <Card className="p-6">
              <h2 className="text-sm font-semibold">
                Organizer{event.organizers.length > 1 ? 's' : ''}
              </h2>
              <div className="mt-4 space-y-3">
                {[
                  event.organizer,
                  ...event.organizers.filter((organizer) => organizer.id !== event.organizer.id),
                ].map((organizer) => (
                  <div key={organizer.id} className="flex items-center gap-3">
                    <UserAvatar name={organizer.fullName} src={null} className="size-9" />
                    <div>
                      <p className="text-sm font-medium">{organizer.fullName}</p>
                      <p className="text-xs text-muted-foreground">SPEC event team</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </aside>
        </div>
      </div>
    </>
  );
}
