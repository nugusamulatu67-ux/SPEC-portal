import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FolderKanban,
  MapPin,
  Pin,
  Sparkles,
  Users,
} from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { formatDate, formatDateTime } from '@/lib/format';
import { difficultyLabels, eventTypeLabels, projectStatusLabels } from '@spec/shared';
import type {
  AnnouncementItem,
  EventListItem,
  LearningTrackListItem,
  ProjectListItem,
} from '@/types/models';

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {icon && (
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {icon}
          </span>
        )}
      </div>
    </Card>
  );
}

export function ProgressBar({
  value,
  className,
  label,
}: {
  value: number;
  className?: string;
  label?: string;
}) {
  const bounded = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn('space-y-1.5', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={bounded}
      aria-label={label}
    >
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-500"
          style={{ width: `${bounded}%` }}
        />
      </div>
    </div>
  );
}

export function EventCard({ event, compact = false }: { event: EventListItem; compact?: boolean }) {
  const type =
    eventTypeLabels[event.type as keyof typeof eventTypeLabels] ?? event.type.replaceAll('_', ' ');
  return (
    <Card className="group surface-hover flex h-full flex-col overflow-hidden">
      {event.coverImageUrl && !compact && (
        <img
          src={event.coverImageUrl}
          alt=""
          className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          loading="lazy"
        />
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{type}</Badge>
          {event.myRegistrationStatus && <StatusBadge status={event.myRegistrationStatus} />}
          {event.status === 'CANCELLED' && <StatusBadge status="CANCELLED" />}
        </div>
        <Link
          to={`/events/${event.slug}`}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <h3 className="font-display text-xl font-semibold leading-snug transition-colors group-hover:text-primary">
            {event.title}
          </h3>
        </Link>
        {!compact && (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {event.description}
          </p>
        )}
        <div className="mt-5 space-y-2 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <CalendarDays className="size-4 shrink-0 text-primary/70" />
            {formatDateTime(event.startsAt)}
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-primary/70" />
            {event.venue || (event.meetingLink ? 'Online event' : 'Venue to be announced')}
          </p>
          {!compact && (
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
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <UserAvatar
              name={event.organizer.fullName}
              src={event.organizer.avatarUrl}
              className="size-6"
            />
            {event.organizer.fullName}
          </div>
          <Link
            to={`/events/${event.slug}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Details <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </Card>
  );
}

export function ProjectCard({ project }: { project: ProjectListItem }) {
  return (
    <Card className="group surface-hover flex h-full flex-col overflow-hidden">
      {project.coverImageUrl && (
        <img
          src={project.coverImageUrl}
          alt=""
          className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          loading="lazy"
        />
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <StatusBadge
            status={project.status}
            label={projectStatusLabels[project.status as keyof typeof projectStatusLabels]}
          />
          {project.category && <Badge variant="outline">{project.category}</Badge>}
        </div>
        <Link
          to={`/projects/${project.id}`}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <h3 className="font-display text-xl font-semibold leading-snug transition-colors group-hover:text-primary">
            {project.title}
          </h3>
        </Link>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
          {project.summary}
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {project.technologies.slice(0, 5).map((technology) => (
            <Badge key={technology} variant="muted">
              {technology}
            </Badge>
          ))}
          {project.technologies.length > 5 && (
            <Badge variant="muted">+{project.technologies.length - 5}</Badge>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Users className="size-3.5" />
            {project.memberCount} member{project.memberCount === 1 ? '' : 's'}
          </span>
          <Link
            to={`/projects/${project.id}`}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            View project <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </Card>
  );
}

export function TrackCard({
  track,
  member = false,
}: {
  track: LearningTrackListItem;
  member?: boolean;
}) {
  return (
    <Card className="group surface-hover flex h-full flex-col overflow-hidden">
      {track.coverImageUrl && (
        <img
          src={track.coverImageUrl}
          alt=""
          className="h-40 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          loading="lazy"
        />
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Badge variant="outline">{track.category.name}</Badge>
          <Badge
            variant={
              track.difficulty === 'BEGINNER'
                ? 'success'
                : track.difficulty === 'INTERMEDIATE'
                  ? 'warning'
                  : 'secondary'
            }
          >
            {difficultyLabels[track.difficulty as keyof typeof difficultyLabels] ??
              track.difficulty}
          </Badge>
        </div>
        <Link
          to={`${member ? '/app' : ''}/learning/${track.id}`}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <h3 className="font-display text-xl font-semibold leading-snug transition-colors group-hover:text-primary">
            {track.title}
          </h3>
        </Link>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
          {track.description}
        </p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <BookOpen className="size-3.5" />
            {track.lessonCount} lessons · {track.moduleCount} modules
          </span>
          {track.estimatedMinutes && (
            <span className="flex items-center gap-1.5">
              <Clock3 className="size-3.5" />
              {Math.round(track.estimatedMinutes / 60)}h
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

export function AnnouncementCard({
  announcement,
  compact = false,
}: {
  announcement: AnnouncementItem;
  compact?: boolean;
}) {
  return (
    <Card className={cn('p-5', compact && 'border-primary/20 bg-primary/[0.04]')}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {announcement.pinned && <Pin className="size-3.5 text-primary" />}
        <span>
          {announcement.publishedAt
            ? formatDate(announcement.publishedAt)
            : formatDate(announcement.createdAt)}
        </span>
      </div>
      <h3 className="mt-3 font-display text-lg font-semibold leading-snug">{announcement.title}</h3>
      <p
        className={cn(
          'mt-2 text-sm leading-relaxed text-muted-foreground',
          compact ? 'line-clamp-3' : 'whitespace-pre-wrap',
        )}
      >
        {announcement.body}
      </p>
      {!compact && (
        <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
          Published by {announcement.author.fullName}
        </p>
      )}
    </Card>
  );
}

export function EmptyCard({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center p-8 text-center">
      <span className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        {icon ?? <FolderKanban className="size-6" />}
      </span>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function SuccessNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 p-3 text-sm text-success">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function ExternalResourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
    >
      {children}
      <ExternalLink className="size-3.5" />
    </a>
  );
}

export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
    >
      {children}
      <Sparkles className="size-3.5" />
    </Link>
  );
}
