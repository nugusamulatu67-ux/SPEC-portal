import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  FolderKanban,
  MailWarning,
  MapPin,
  Pin,
  UserRound,
} from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/avatar';
import {
  EmptyCard,
  ExternalResourceLink,
  ProgressBar,
  StatCard,
} from '@/components/cards/content-cards';
import { ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { apiRequest } from '@/lib/api';
import { formatDate, formatDateTime, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DashboardData } from '@/types/models';

function DashboardPanel({
  title,
  icon,
  action,
  children,
  className,
}: {
  title: string;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <span className="text-primary" aria-hidden="true">
            {icon}
          </span>
          {title}
        </h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}

function isWebResource(url: string) {
  return /^https?:\/\//i.test(url);
}

export default function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiRequest<{ data: DashboardData }>('/api/dashboard'),
  });

  const data = dashboardQuery.data?.data;
  const isApprovedMember = Boolean(
    data &&
    (data.user.membershipStatus === 'APPROVED' ||
      data.user.role === 'ADMIN' ||
      data.user.role === 'SUPER_ADMIN'),
  );

  return (
    <div className="space-y-6">
      <Seo
        title="Member dashboard"
        description="Your SPEC membership, learning, events, projects, and notifications."
        noIndex
      />

      {dashboardQuery.isPending ? (
        <LoadingState label="Loading your dashboard" cards={5} />
      ) : dashboardQuery.isError || !data ? (
        <ErrorState
          title="Dashboard unavailable"
          description={
            dashboardQuery.error instanceof Error
              ? dashboardQuery.error.message
              : 'We could not load your dashboard. Please try again.'
          }
          onRetry={() => void dashboardQuery.refetch()}
        />
      ) : (
        <>
          <PageHeader
            eyebrow="Member workspace"
            title={`Welcome, ${data.user.fullName.split(/\s+/)[0] || 'member'}`}
            description="Your membership, learning, events, and projects in one place."
            actions={
              <>
                <Button variant="outline" asChild>
                  <Link to={isApprovedMember ? '/app/profile' : '/membership-status'}>
                    <UserRound className="size-4" />{' '}
                    {isApprovedMember ? 'My profile' : 'Membership status'}
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/app/notifications">
                    <Bell className="size-4" /> Notifications
                    {data.notifications.unread > 0 && (
                      <Badge variant="secondary">{data.notifications.unread}</Badge>
                    )}
                  </Link>
                </Button>
              </>
            }
          />

          <Card className="relative overflow-hidden border-primary/20">
            <div
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-primary/70 to-secondary"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-6 p-6 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <UserAvatar
                  name={data.user.fullName}
                  src={data.user.avatarUrl}
                  className="size-16 text-lg sm:size-20 sm:text-xl"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-bold tracking-tight">
                      {data.user.fullName}
                    </h2>
                    <StatusBadge status={data.user.membershipStatus} />
                    {data.user.emailVerified && (
                      <Badge variant="success">
                        <CheckCircle2 className="size-3" /> Email verified
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {[data.user.department, data.user.academicYear].filter(Boolean).join(' · ') ||
                      'Complete your academic details in your profile'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Member since {formatDate(data.user.memberSince)}
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 lg:max-w-sm">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {data.user.profileComplete ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <UserRound className="size-4 text-warning" />
                  )}
                  {data.user.profileComplete ? 'Profile complete' : 'Profile needs a few details'}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {data.user.profileComplete
                    ? 'Your bio, skills, and profile photo are on your account.'
                    : isApprovedMember
                      ? 'Add a bio, at least one skill, and a profile photo to complete your profile.'
                      : 'Add a bio, at least one skill, and a profile photo after membership approval.'}
                </p>
                {!data.user.profileComplete && (
                  <Link
                    to={isApprovedMember ? '/app/profile' : '/membership-status'}
                    className="mt-2 inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {isApprovedMember ? 'Complete profile' : 'Review membership access'}{' '}
                    <ArrowRight className="size-3" />
                  </Link>
                )}
              </div>
            </div>
          </Card>

          {!data.user.emailVerified && (
            <Card
              className="flex flex-col gap-4 border-warning/30 bg-warning/5 p-5 sm:flex-row sm:items-center sm:justify-between"
              role="alert"
            >
              <div className="flex items-start gap-3">
                <MailWarning className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
                <div>
                  <h2 className="font-semibold">Verify your email address</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Email verification is required before you can upload a profile photo.
                  </p>
                </div>
              </div>
              <Button variant="outline" asChild className="shrink-0">
                <Link to="/verify-email">
                  Verify email <ArrowRight className="size-4" />
                </Link>
              </Button>
            </Card>
          )}

          {data.user.membershipStatus === 'PENDING' && (
            <Card className="border-warning/30 bg-warning/5 p-5 sm:p-6" role="status">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="flex items-start gap-3">
                  <ClipboardCheck
                    className="mt-0.5 size-5 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <div>
                    <h2 className="font-display text-lg font-semibold">
                      Membership review pending
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                      Your account is not yet an approved club membership. You can follow the review
                      on the membership status page; public events and resources remain available
                      meanwhile.
                    </p>
                    {data.membership?.submittedAt && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Application submitted {formatDate(data.membership.submittedAt)}
                      </p>
                    )}
                  </div>
                </div>
                <Button variant="outline" asChild className="shrink-0">
                  <Link to="/membership-status">
                    View membership status <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </Card>
          )}

          {data.user.membershipStatus === 'REJECTED' && (
            <Card className="border-destructive/30 bg-destructive/5 p-5 sm:p-6" role="alert">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="flex items-start gap-3">
                  <ClipboardCheck
                    className="mt-0.5 size-5 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <div>
                    <h2 className="font-display text-lg font-semibold">Membership not approved</h2>
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                      {data.membership?.decisionNote ||
                        'Your membership application was not approved. Contact club administration for guidance about next steps.'}
                    </p>
                    {data.membership?.reviewedAt && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Reviewed {formatDate(data.membership.reviewedAt)}
                      </p>
                    )}
                  </div>
                </div>
                <Button variant="outline" asChild className="shrink-0">
                  <Link to="/contact">
                    Contact administration <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </Card>
          )}

          <section
            aria-label="Your activity totals"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
          >
            <StatCard
              label="Completed lessons"
              value={data.stats.completedLessons}
              hint="Lessons you have finished"
              icon={<BookOpen className="size-5" />}
            />
            <StatCard
              label="Event registrations"
              value={data.stats.registeredEvents}
              hint="Registered or waitlisted"
              icon={<CalendarDays className="size-5" />}
            />
            <StatCard
              label="Active projects"
              value={data.stats.activeProjects}
              hint="Recruiting or in progress"
              icon={<FolderKanban className="size-5" />}
            />
            <StatCard
              label="Achievements"
              value={data.stats.achievements}
              hint="Awards earned"
              icon={<Award className="size-5" />}
            />
            <StatCard
              label="Certificates"
              value={data.stats.certificates}
              hint="Valid, non-revoked"
              icon={<FileCheck2 className="size-5" />}
            />
          </section>

          {isApprovedMember && (
            <section aria-label="Member actions" className="grid gap-3 sm:grid-cols-3">
              <Button variant="outline" size="lg" asChild>
                <Link to="/app/events">
                  Find an event <CalendarDays className="size-4" />
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link to="/app/projects">
                  Explore projects <FolderKanban className="size-4" />
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link to="/app/learning">
                  Continue learning <BookOpen className="size-4" />
                </Link>
              </Button>
            </section>
          )}

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="space-y-6">
              <DashboardPanel
                title="Upcoming registrations"
                icon={<CalendarDays className="size-5" />}
                action={
                  <Link
                    to={isApprovedMember ? '/app/events' : '/events'}
                    className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    All events <ArrowUpRight className="size-3" />
                  </Link>
                }
              >
                {data.upcomingEvents.length ? (
                  <ul className="divide-y divide-border">
                    {data.upcomingEvents.map((event) => (
                      <li
                        key={event.id}
                        className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold leading-snug">{event.title}</h3>
                            <StatusBadge status={event.registrationStatus} />
                          </div>
                          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                            <CalendarDays className="size-4 shrink-0 text-primary/70" />
                            {formatDateTime(event.startsAt)}
                          </p>
                          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                            <MapPin className="size-4 shrink-0 text-primary/70" />
                            {event.venue || 'Venue to be announced'}
                          </p>
                        </div>
                        <Badge variant="outline" className="self-start">
                          {event.type.replaceAll('_', ' ')}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyCard
                    icon={<CalendarDays className="size-6" />}
                    title="No upcoming registrations"
                    description="When you register for a published event, it will appear here."
                    action={
                      <Button variant="outline" size="sm" asChild>
                        <Link to={isApprovedMember ? '/app/events' : '/events'}>Browse events</Link>
                      </Button>
                    }
                  />
                )}
              </DashboardPanel>

              <DashboardPanel
                title="Learning progress"
                icon={<BookOpen className="size-5" />}
                action={
                  <Link
                    to={isApprovedMember ? '/app/learning' : '/learn'}
                    className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Learning library <ArrowUpRight className="size-3" />
                  </Link>
                }
              >
                {data.learning.length ? (
                  <ul className="space-y-5">
                    {data.learning.map((track) => (
                      <li key={track.id}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <Link
                              to={`${isApprovedMember ? '/app' : ''}/learning/${track.id}`}
                              className="rounded font-semibold leading-snug hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {track.title}
                            </Link>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {track.category} · {track.difficulty.replaceAll('_', ' ')}
                            </p>
                          </div>
                          <span className="text-sm font-semibold tabular-nums">
                            {track.percent}%
                          </span>
                        </div>
                        <ProgressBar
                          className="mt-3"
                          value={track.percent}
                          label={`${track.title} progress`}
                        />
                        <p className="mt-2 text-xs text-muted-foreground">
                          {track.completedLessons} of {track.totalLessons} lessons completed
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyCard
                    icon={<BookOpen className="size-6" />}
                    title="No published tracks yet"
                    description="Published learning tracks and your lesson progress will appear here."
                  />
                )}
              </DashboardPanel>

              <DashboardPanel
                title="Active projects"
                icon={<FolderKanban className="size-5" />}
                action={
                  <Link
                    to={isApprovedMember ? '/app/projects' : '/projects'}
                    className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    All projects <ArrowUpRight className="size-3" />
                  </Link>
                }
              >
                {data.projects.length ? (
                  <ul className="space-y-4">
                    {data.projects.map((project) => (
                      <li
                        key={project.id}
                        className="rounded-xl border border-border bg-muted/30 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <Link
                            to={`${isApprovedMember ? '/app' : ''}/projects/${project.id}`}
                            className="rounded font-display text-lg font-semibold leading-snug hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {project.title}
                          </Link>
                          <StatusBadge status={project.status} />
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                          {project.summary}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                          <span>Lead: {project.leader.fullName}</span>
                          <span>
                            {project.memberCount} member{project.memberCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        {project.technologies.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {project.technologies.map((technology) => (
                              <Badge key={technology} variant="muted">
                                {technology}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyCard
                    icon={<FolderKanban className="size-6" />}
                    title="No active projects"
                    description="Projects you lead or join will appear here while recruiting or in progress."
                  />
                )}
              </DashboardPanel>
            </div>

            <div className="space-y-6">
              <DashboardPanel
                title="Announcements"
                icon={<Pin className="size-5" />}
                action={
                  isApprovedMember ? (
                    <Link
                      to="/app/announcements"
                      className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      View all <ArrowUpRight className="size-3" />
                    </Link>
                  ) : undefined
                }
              >
                {data.announcements.length ? (
                  <ul className="space-y-4">
                    {data.announcements.map((announcement) => (
                      <li
                        key={announcement.id}
                        className="border-b border-border pb-4 last:border-0 last:pb-0"
                      >
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {announcement.pinned && (
                            <Pin className="size-3.5 text-primary" aria-label="Pinned" />
                          )}
                          <span>
                            {announcement.publishedAt
                              ? formatDate(announcement.publishedAt)
                              : 'Publication date unavailable'}
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-lg font-semibold leading-snug">
                          {announcement.title}
                        </h3>
                        <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                          {announcement.body}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyCard
                    icon={<Pin className="size-6" />}
                    title="No announcements"
                    description="Club announcements visible to your account will appear here."
                  />
                )}
              </DashboardPanel>

              <DashboardPanel
                title="Latest notifications"
                icon={<Bell className="size-5" />}
                action={
                  <Link
                    to="/app/notifications"
                    className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    View all <ArrowUpRight className="size-3" />
                  </Link>
                }
              >
                {data.notifications.latest.length ? (
                  <ul className="space-y-4">
                    {data.notifications.latest.map((notification) => {
                      const safeLink =
                        notification.link?.startsWith('/') &&
                        !notification.link.startsWith('//') &&
                        !notification.link.includes('\\')
                          ? notification.link
                          : null;
                      return (
                        <li key={notification.id} className="flex items-start gap-3">
                          <span
                            className={cn(
                              'mt-1.5 size-2 shrink-0 rounded-full',
                              notification.read ? 'bg-muted-foreground/40' : 'bg-primary',
                            )}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {safeLink ? (
                                <Link
                                  to={safeLink}
                                  className="rounded text-sm font-semibold leading-snug hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  {notification.title}
                                </Link>
                              ) : (
                                <p className="text-sm font-semibold leading-snug">
                                  {notification.title}
                                </p>
                              )}
                              <Badge variant={notification.read ? 'muted' : 'default'}>
                                {notification.read ? 'Read' : 'Unread'}
                              </Badge>
                            </div>
                            <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                              {notification.body}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {relativeTime(notification.createdAt)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyCard
                    icon={<Bell className="size-6" />}
                    title="No notifications"
                    description="Membership, event, project, and learning updates will appear here."
                  />
                )}
              </DashboardPanel>

              <DashboardPanel
                title="Recommended resources"
                icon={<ExternalLink className="size-5" />}
              >
                <p className="mb-4 text-xs leading-relaxed text-muted-foreground">
                  Recently published resources from the club.
                </p>
                {data.resources.length ? (
                  <ul className="space-y-4">
                    {data.resources.map((resource) => (
                      <li
                        key={resource.id}
                        className="border-b border-border pb-4 last:border-0 last:pb-0"
                      >
                        <Badge variant="outline">{resource.type.replaceAll('_', ' ')}</Badge>
                        {isWebResource(resource.url) ? (
                          <ExternalResourceLink href={resource.url}>
                            {resource.title}
                          </ExternalResourceLink>
                        ) : (
                          <h3 className="mt-2 font-semibold">{resource.title}</h3>
                        )}
                        {resource.description && (
                          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                            {resource.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyCard
                    icon={<ExternalLink className="size-6" />}
                    title="No resources published"
                    description="Published learning resources will appear here."
                  />
                )}
              </DashboardPanel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
