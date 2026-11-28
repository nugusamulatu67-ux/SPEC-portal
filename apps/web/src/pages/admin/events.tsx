import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CLUB_TIMEZONE,
  EVENT_STATUSES,
  EVENT_TYPES,
  createEventSchema,
  eventOrganizerSchema,
  eventStatusLabels,
  eventTypeLabels,
  eventUpdatePostSchema,
  markAttendanceSchema,
  updateEventSchema,
  type EventStatus,
  type EventType,
  type UploadResponse,
} from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/toggle';
import { Switch } from '@/components/ui/toggle';
import { UserAvatar } from '@/components/ui/avatar';
import { Pagination } from '@/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { formatDate, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-provider';
import type { AdminMember, EventListItem, PageMeta } from '@/types/models';

const PAGE_SIZE = 10;
const ATTENDANCE_PAGE_SIZE = 20;

type EventPortal = 'admin' | 'organizer';

type SelectedEvent = Pick<EventListItem, 'id' | 'slug' | 'title'>;

interface AdminEventDetail extends EventListItem {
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

interface EventRegistration {
  id: string;
  status: 'REGISTERED' | 'WAITLISTED' | 'CANCELLED';
  registeredAt: string;
  attended: boolean;
  user: {
    id: string;
    fullName: string;
    email: string;
    studentId: string | null;
    department: string | null;
    academicYear: string | null;
  };
}

interface EventFormState {
  title: string;
  description: string;
  coverImageUrl: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venue: string;
  meetingLink: string;
  capacity: string;
  registrationDeadline: string;
  requirements: string;
  status: EventStatus;
  waitlistEnabled: boolean;
}

interface EventPayload {
  title: string;
  description: string;
  coverImageUrl: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venue: string;
  meetingLink: string;
  capacity: number | null;
  registrationDeadline: string;
  requirements: string;
  status: EventStatus;
  waitlistEnabled: boolean;
}

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function queryString(values: Record<string, string | number>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    const text = String(value);
    if (text.trim()) params.set(key, text);
  }
  return params.toString();
}

function eventTypeLabel(value: string) {
  return eventTypeLabels[value as EventType] ?? value.replaceAll('_', ' ');
}

function eventStatusLabel(value: string) {
  return eventStatusLabels[value as EventStatus] ?? value.replaceAll('_', ' ');
}

function formatInZone(value: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

function datePartsInZone(value: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

function isoToZonedInput(value: string | null, timeZone: string) {
  if (!value) return '';
  const parts = datePartsInZone(new Date(value), timeZone);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

function zonedInputToIso(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day, hour, minute] = match;
  const wallTime = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  const offsetAt = (timestamp: number) => {
    const parts = datePartsInZone(new Date(timestamp), timeZone);
    const represented = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    return represented - timestamp;
  };
  let timestamp = wallTime;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    timestamp = wallTime - offsetAt(timestamp);
  }
  return new Date(timestamp).toISOString();
}

function initialEventForm(event: AdminEventDetail | null): EventFormState {
  return {
    title: event?.title ?? '',
    description: event?.description ?? '',
    coverImageUrl: event?.coverImageUrl ?? '',
    type: (event?.type as EventType) ?? 'WORKSHOP',
    startsAt: event ? isoToZonedInput(event.startsAt, event.timezone) : '',
    endsAt: event ? isoToZonedInput(event.endsAt, event.timezone) : '',
    timezone: event?.timezone ?? CLUB_TIMEZONE,
    venue: event?.venue ?? '',
    meetingLink: event?.meetingLink ?? '',
    capacity: event?.capacity == null ? '' : String(event.capacity),
    registrationDeadline: event ? isoToZonedInput(event.registrationDeadline, event.timezone) : '',
    requirements: event?.requirements ?? '',
    status: (event?.status as EventStatus) ?? 'DRAFT',
    waitlistEnabled: event?.waitlistEnabled ?? true,
  };
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) onCancel();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="inline-flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-5" />
          </span>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EventFormDialog({
  event,
  canUpload,
  portal,
  onClose,
  onSaved,
}: {
  event: AdminEventDetail | null;
  canUpload: boolean;
  portal: EventPortal;
  onClose: () => void;
  onSaved: (event: AdminEventDetail) => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<EventFormState>(() => initialEventForm(event));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [coverFileName, setCoverFileName] = useState('');
  const isEditing = Boolean(event);
  const timezoneOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [CLUB_TIMEZONE, 'UTC', Intl.DateTimeFormat().resolvedOptions().timeZone].filter(Boolean),
        ),
      ),
    [],
  );

  const set = <K extends keyof EventFormState>(key: K, value: EventFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const uploadCover = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiRequest<{ data: UploadResponse }>('/api/uploads?purpose=event-cover', {
        method: 'POST',
        body,
      });
    },
    onSuccess: (response) => {
      set('coverImageUrl', response.data.url);
      toast.success('Cover image uploaded.');
    },
    onError: (error) => toast.error(messageFor(error, 'The cover image could not be uploaded.')),
  });

  const saveEvent = useMutation({
    mutationFn: (payload: EventPayload) =>
      apiRequest<{ data: AdminEventDetail }>(
        isEditing ? `/api/events/${encodeURIComponent(event!.id)}` : '/api/events',
        {
          method: isEditing ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (response) => {
      toast.success(isEditing ? 'Event updated.' : 'Event created.');
      void queryClient.invalidateQueries({ queryKey: [portal, 'events'] });
      void queryClient.invalidateQueries({
        queryKey: [portal, 'event', response.data.slug],
      });
      onSaved(response.data);
    },
    onError: (error) => {
      const nextErrors = fieldErrors(error);
      if (Object.keys(nextErrors).length) setErrors(nextErrors);
      toast.error(messageFor(error, 'The event could not be saved.'));
    },
  });

  const submit = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    const payload: EventPayload = {
      title: form.title.trim(),
      description: form.description.trim(),
      coverImageUrl: form.coverImageUrl.trim(),
      type: form.type,
      startsAt: form.startsAt ? zonedInputToIso(form.startsAt, form.timezone) : '',
      endsAt: form.endsAt ? zonedInputToIso(form.endsAt, form.timezone) : '',
      timezone: form.timezone,
      venue: form.venue.trim(),
      meetingLink: form.meetingLink.trim(),
      capacity: form.capacity.trim() === '' ? null : Number(form.capacity),
      registrationDeadline: form.registrationDeadline
        ? zonedInputToIso(form.registrationDeadline, form.timezone)
        : '',
      requirements: form.requirements.trim(),
      status: form.status,
      waitlistEnabled: form.waitlistEnabled,
    };
    const parsed = isEditing
      ? updateEventSchema.safeParse(payload)
      : createEventSchema.safeParse(payload);
    const nextErrors: Record<string, string> = {};

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        nextErrors[String(issue.path[0] ?? 'form')] = issue.message;
      }
    }
    if (
      payload.startsAt &&
      payload.endsAt &&
      new Date(payload.endsAt).getTime() <= new Date(payload.startsAt).getTime()
    ) {
      nextErrors.endsAt = 'Event must end after it starts.';
    }
    if (
      payload.registrationDeadline &&
      payload.startsAt &&
      new Date(payload.registrationDeadline).getTime() > new Date(payload.startsAt).getTime()
    ) {
      nextErrors.registrationDeadline = 'Registration must close before the event starts.';
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      toast.error(Object.values(nextErrors)[0] ?? 'Check the event details.');
      return;
    }
    saveEvent.mutate(payload);
  };

  const chooseCover = (file: File | undefined) => {
    if (!file) return;
    setCoverFileName(file.name);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Cover images must be 2 MB or smaller.');
      return;
    }
    uploadCover.mutate(file);
  };

  return (
    <Dialog open onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit event' : 'Create event'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update the event details, schedule, and registration settings.'
              : 'Create a draft or publish a new SPEC program. Required fields are marked.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-7" noValidate>
          <section className="space-y-4">
            <div>
              <h3 className="font-display text-lg font-semibold">Event details</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Give members a clear title and a useful description.
              </p>
            </div>
            <FormField label="Title" htmlFor="event-title" required error={errors.title}>
              <Input
                id="event-title"
                value={form.title}
                onChange={(changeEvent) => set('title', changeEvent.target.value)}
                minLength={3}
                maxLength={140}
                aria-invalid={Boolean(errors.title)}
                placeholder="e.g. Intro to TypeScript"
              />
            </FormField>
            <FormField
              label="Description"
              htmlFor="event-description"
              required
              error={errors.description}
              hint={`${form.description.length}/20,000`}
            >
              <Textarea
                id="event-description"
                value={form.description}
                onChange={(changeEvent) => set('description', changeEvent.target.value)}
                minLength={20}
                maxLength={20000}
                rows={5}
                aria-invalid={Boolean(errors.description)}
                placeholder="What will members learn or do at this event?"
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Event type" htmlFor="event-type" required error={errors.type}>
                <Select
                  id="event-type"
                  value={form.type}
                  onChange={(changeEvent) => set('type', changeEvent.target.value as EventType)}
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {eventTypeLabels[type]}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Status" htmlFor="event-status" error={errors.status}>
                <Select
                  id="event-status"
                  value={form.status}
                  onChange={(changeEvent) => set('status', changeEvent.target.value as EventStatus)}
                >
                  {EVENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {eventStatusLabels[status]}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          </section>

          <section className="space-y-4 border-t border-border pt-6">
            <div>
              <h3 className="font-display text-lg font-semibold">Schedule & location</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Times are entered in the selected event timezone.
              </p>
            </div>
            <FormField label="Timezone" htmlFor="event-timezone" error={errors.timezone}>
              <Select
                id="event-timezone"
                value={form.timezone}
                onChange={(changeEvent) => set('timezone', changeEvent.target.value)}
              >
                {timezoneOptions.map((timezone) => (
                  <option key={timezone} value={timezone}>
                    {timezone.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Starts" htmlFor="event-starts" required error={errors.startsAt}>
                <Input
                  id="event-starts"
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(changeEvent) => set('startsAt', changeEvent.target.value)}
                  aria-invalid={Boolean(errors.startsAt)}
                />
              </FormField>
              <FormField label="Ends" htmlFor="event-ends" required error={errors.endsAt}>
                <Input
                  id="event-ends"
                  type="datetime-local"
                  value={form.endsAt}
                  min={form.startsAt || undefined}
                  onChange={(changeEvent) => set('endsAt', changeEvent.target.value)}
                  aria-invalid={Boolean(errors.endsAt)}
                />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Venue" htmlFor="event-venue" error={errors.venue}>
                <Input
                  id="event-venue"
                  value={form.venue}
                  onChange={(changeEvent) => set('venue', changeEvent.target.value)}
                  maxLength={200}
                  aria-invalid={Boolean(errors.venue)}
                  placeholder="Room, building, or campus location"
                />
              </FormField>
              <FormField label="Meeting link" htmlFor="event-meeting" error={errors.meetingLink}>
                <Input
                  id="event-meeting"
                  type="url"
                  value={form.meetingLink}
                  onChange={(changeEvent) => set('meetingLink', changeEvent.target.value)}
                  aria-invalid={Boolean(errors.meetingLink)}
                  placeholder="https://meet.example.com/event"
                />
              </FormField>
            </div>
          </section>

          <section className="space-y-4 border-t border-border pt-6">
            <div>
              <h3 className="font-display text-lg font-semibold">Registration</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Leave capacity blank for unlimited registrations.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Capacity" htmlFor="event-capacity" error={errors.capacity}>
                <Input
                  id="event-capacity"
                  type="number"
                  min={1}
                  max={10000}
                  value={form.capacity}
                  onChange={(changeEvent) => set('capacity', changeEvent.target.value)}
                  aria-invalid={Boolean(errors.capacity)}
                  placeholder="Unlimited"
                />
              </FormField>
              <FormField
                label="Registration deadline"
                htmlFor="event-deadline"
                error={errors.registrationDeadline}
              >
                <Input
                  id="event-deadline"
                  type="datetime-local"
                  value={form.registrationDeadline}
                  max={form.startsAt || undefined}
                  onChange={(changeEvent) => set('registrationDeadline', changeEvent.target.value)}
                  aria-invalid={Boolean(errors.registrationDeadline)}
                />
              </FormField>
            </div>
            <FormField
              label="Requirements"
              htmlFor="event-requirements"
              error={errors.requirements}
              hint={`${form.requirements.length}/2,000`}
            >
              <Textarea
                id="event-requirements"
                value={form.requirements}
                onChange={(changeEvent) => set('requirements', changeEvent.target.value)}
                maxLength={2000}
                rows={3}
                aria-invalid={Boolean(errors.requirements)}
                placeholder="Laptop, prerequisites, or anything members should bring"
              />
            </FormField>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <Label htmlFor="event-waitlist" className="font-medium">
                  Enable waitlist
                </Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Members can join a waitlist when capacity is reached.
                </p>
              </div>
              <Switch
                id="event-waitlist"
                checked={form.waitlistEnabled}
                onCheckedChange={(checked) => set('waitlistEnabled', checked)}
              />
            </div>
          </section>

          <section className="space-y-4 border-t border-border pt-6">
            <div>
              <h3 className="font-display text-lg font-semibold">Cover image</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload a JPEG, PNG, or WebP image up to 2 MB, or use an image URL.
              </p>
            </div>
            {form.coverImageUrl && (
              <div className="overflow-hidden rounded-xl border border-border bg-muted">
                <img
                  src={form.coverImageUrl}
                  alt="Event cover preview"
                  className="h-44 w-full object-cover"
                />
              </div>
            )}
            {canUpload && (
              <div className="space-y-2">
                <label htmlFor="event-cover-file" className="text-sm font-medium">
                  Upload cover
                </label>
                <Input
                  id="event-cover-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadCover.isPending}
                  onChange={(changeEvent) => chooseCover(changeEvent.target.files?.[0])}
                />
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  {uploadCover.isPending
                    ? 'Uploading cover…'
                    : coverFileName || 'No new file selected.'}
                </p>
              </div>
            )}
            <FormField
              label="Cover image URL"
              htmlFor="event-cover-url"
              error={errors.coverImageUrl}
            >
              <Input
                id="event-cover-url"
                type="url"
                value={form.coverImageUrl}
                onChange={(changeEvent) => set('coverImageUrl', changeEvent.target.value)}
                aria-invalid={Boolean(errors.coverImageUrl)}
                placeholder="https://example.com/event-cover.jpg"
              />
            </FormField>
          </section>

          {errors.form && (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.form}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saveEvent.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saveEvent.isPending} disabled={uploadCover.isPending}>
              {isEditing ? 'Save changes' : 'Create event'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegistrationsPanel({ event, portal }: { event: AdminEventDetail; portal: EventPortal }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const registrations = useQuery({
    queryKey: [portal, 'event', event.id, 'registrations', status, query, page, PAGE_SIZE],
    queryFn: () =>
      apiRequest<{ data: EventRegistration[]; meta: PageMeta }>(
        `/api/events/${encodeURIComponent(event.id)}/registrations?${queryString({
          status,
          q: query,
          page: String(page),
          pageSize: String(PAGE_SIZE),
        })}`,
      ),
  });
  const exportCsv = useMutation({
    mutationFn: () =>
      apiRequest<string>(`/api/events/${encodeURIComponent(event.id)}/registrations/export`),
    onSuccess: (csv) => {
      downloadCsv(csv, `event-${event.slug}-registrations.csv`);
      toast.success('Registration CSV exported.');
    },
    onError: (error) =>
      toast.error(messageFor(error, 'The registration CSV could not be exported.')),
  });

  const applySearch = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <form onSubmit={applySearch} className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(changeEvent) => setSearch(changeEvent.target.value)}
              className="pl-10"
              aria-label="Search registrations"
              placeholder="Name, email, or student ID"
            />
          </div>
          <Select
            value={status}
            onChange={(changeEvent) => {
              setStatus(changeEvent.target.value);
              setPage(1);
            }}
            className="sm:w-44"
            aria-label="Filter registrations by status"
          >
            <option value="">All statuses</option>
            <option value="REGISTERED">Registered</option>
            <option value="WAITLISTED">Waitlisted</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <Button variant="outline" onClick={() => exportCsv.mutate()} loading={exportCsv.isPending}>
          <Download className="size-4" /> Export CSV
        </Button>
      </div>

      {registrations.isPending ? (
        <LoadingState label="Loading registrations" cards={1} />
      ) : registrations.isError ? (
        <ErrorState
          title="Registrations unavailable"
          description={messageFor(
            registrations.error,
            'The registration list could not be loaded.',
          )}
          onRetry={() => void registrations.refetch()}
        />
      ) : registrations.data.data.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" />}
          title="No registrations found"
          description="No registrations match the current search and status filter."
        />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Student details</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Registered</TableHead>
                <TableHead>Attended</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {registrations.data.data.map((registration) => (
                <TableRow key={registration.id}>
                  <TableCell>
                    <p className="font-medium text-foreground">{registration.user.fullName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {registration.user.email}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm">{registration.user.studentId ?? 'No student ID'}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[registration.user.department, registration.user.academicYear]
                        .filter(Boolean)
                        .join(' · ') || 'No profile details'}
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={registration.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDate(registration.registeredAt)}
                  </TableCell>
                  <TableCell>
                    {registration.attended ? (
                      <Badge variant="success">
                        <Check className="size-3.5" /> Attended
                      </Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">Not marked</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {registrations.data.meta.total} registration
              {registrations.data.meta.total === 1 ? '' : 's'}
            </p>
            <Pagination
              page={registrations.data.meta.page}
              totalPages={registrations.data.meta.totalPages}
              onPageChange={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
}

function AttendancePanel({
  event,
  canManage,
  portal,
}: {
  event: AdminEventDetail;
  canManage: boolean;
  portal: EventPortal;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [removeTarget, setRemoveTarget] = useState<EventRegistration | null>(null);
  const attendance = useQuery({
    queryKey: [
      portal,
      'event',
      event.id,
      'registrations',
      'REGISTERED',
      query,
      page,
      ATTENDANCE_PAGE_SIZE,
    ],
    queryFn: () =>
      apiRequest<{ data: EventRegistration[]; meta: PageMeta }>(
        `/api/events/${encodeURIComponent(event.id)}/registrations?${queryString({
          status: 'REGISTERED',
          q: query,
          page: String(page),
          pageSize: String(ATTENDANCE_PAGE_SIZE),
        })}`,
      ),
  });

  useEffect(() => setSelected(new Set()), [event.id, page, query]);

  const markAttendance = useMutation({
    mutationFn: (userIds: string[]) =>
      apiRequest<{ data: { message: string; count: number } }>(
        `/api/events/${encodeURIComponent(event.id)}/attendance`,
        { method: 'POST', body: JSON.stringify({ userIds }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setSelected(new Set());
      void queryClient.invalidateQueries({
        queryKey: [portal, 'event', event.id, 'registrations'],
      });
    },
    onError: (error) => toast.error(messageFor(error, 'Attendance could not be recorded.')),
  });
  const removeAttendance = useMutation({
    mutationFn: (userId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/events/${encodeURIComponent(event.id)}/attendance/${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setRemoveTarget(null);
      void queryClient.invalidateQueries({
        queryKey: [portal, 'event', event.id, 'registrations'],
      });
    },
    onError: (error) => toast.error(messageFor(error, 'Attendance could not be removed.')),
  });

  const toggle = (userId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  const markSelected = () => {
    const parsed = markAttendanceSchema.safeParse({ userIds: Array.from(selected) });
    if (!parsed.success) {
      toast.error('Select at least one registered attendee.');
      return;
    }
    markAttendance.mutate(parsed.data.userIds);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
        Attendance is read from each registration&apos;s recorded attendance flag. Only members with
        an active <strong className="text-foreground">Registered</strong> status can be marked as
        attending.
      </div>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(changeEvent) => setSearch(changeEvent.target.value)}
            className="pl-10"
            aria-label="Search registered attendees"
            placeholder="Search registered attendees"
          />
        </div>
        <Button type="submit" variant="outline">
          Search
        </Button>
        {canManage && (
          <Button
            type="button"
            onClick={markSelected}
            loading={markAttendance.isPending}
            disabled={selected.size === 0}
          >
            <UserCheck className="size-4" /> Mark selected ({selected.size})
          </Button>
        )}
      </form>

      {attendance.isPending ? (
        <LoadingState label="Loading attendance records" cards={1} />
      ) : attendance.isError ? (
        <ErrorState
          title="Attendance unavailable"
          description={messageFor(attendance.error, 'Attendance records could not be loaded.')}
          onRetry={() => void attendance.refetch()}
        />
      ) : attendance.data.data.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="size-6" />}
          title="No registered attendees found"
          description="Active registrations will appear here for attendance tracking."
        />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && <TableHead className="w-12">Mark</TableHead>}
                <TableHead>Member</TableHead>
                <TableHead>Student details</TableHead>
                <TableHead>Attendance</TableHead>
                {canManage && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {attendance.data.data.map((registration) => (
                <TableRow key={registration.id}>
                  {canManage && (
                    <TableCell>
                      {!registration.attended && (
                        <Checkbox
                          checked={selected.has(registration.user.id)}
                          onCheckedChange={() => toggle(registration.user.id)}
                          aria-label={`Mark ${registration.user.fullName} as attended`}
                        />
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <p className="font-medium text-foreground">{registration.user.fullName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {registration.user.email}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm">{registration.user.studentId ?? 'No student ID'}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[registration.user.department, registration.user.academicYear]
                        .filter(Boolean)
                        .join(' · ') || 'No profile details'}
                    </p>
                  </TableCell>
                  <TableCell>
                    {registration.attended ? (
                      <Badge variant="success">
                        <Check className="size-3.5" /> Attended
                      </Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">Not marked</span>
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      {registration.attended && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setRemoveTarget(registration)}
                        >
                          <X className="size-4" /> Remove
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={attendance.data.meta.page}
            totalPages={attendance.data.meta.totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove attendance?"
        description={
          removeTarget
            ? `This removes the attendance record for ${removeTarget.user.fullName}. Their event registration will not be changed.`
            : ''
        }
        confirmLabel="Remove attendance"
        pending={removeAttendance.isPending}
        onConfirm={() => {
          if (removeTarget) removeAttendance.mutate(removeTarget.user.id);
        }}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}

function UpdatesPanel({
  event,
  canManage,
  portal,
}: {
  event: AdminEventDetail;
  canManage: boolean;
  portal: EventPortal;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const postUpdate = useMutation({
    mutationFn: (values: { title: string; body: string }) =>
      apiRequest<{ data: { id: string; message?: string } }>(
        `/api/events/${encodeURIComponent(event.id)}/updates`,
        { method: 'POST', body: JSON.stringify(values) },
      ),
    onSuccess: () => {
      toast.success('Event update posted.');
      setTitle('');
      setBody('');
      void queryClient.invalidateQueries({
        queryKey: [portal, 'event', event.slug],
      });
    },
    onError: (error) => toast.error(messageFor(error, 'The event update could not be posted.')),
  });

  const submit = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    const parsed = eventUpdatePostSchema.safeParse({ title, body });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Check the update details.');
      return;
    }
    postUpdate.mutate(parsed.data);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <Card className="h-fit p-5">
        <h3 className="font-display text-lg font-semibold">Post an update</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Updates notify registered and waitlisted members.
        </p>
        {event.status === 'DRAFT' ? (
          <div className="mt-5 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
            Publish this event before posting an update.
          </div>
        ) : canManage ? (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <FormField label="Update title" htmlFor="event-update-title" required>
              <Input
                id="event-update-title"
                value={title}
                onChange={(changeEvent) => setTitle(changeEvent.target.value)}
                minLength={3}
                maxLength={140}
                placeholder="Schedule change"
              />
            </FormField>
            <FormField
              label="Message"
              htmlFor="event-update-body"
              required
              hint={`${body.length}/5,000`}
            >
              <Textarea
                id="event-update-body"
                value={body}
                onChange={(changeEvent) => setBody(changeEvent.target.value)}
                minLength={5}
                maxLength={5000}
                rows={6}
                placeholder="Share the details members need to know."
              />
            </FormField>
            <Button
              type="submit"
              className="w-full"
              loading={postUpdate.isPending}
              disabled={title.trim().length < 3 || body.trim().length < 5}
            >
              <Send className="size-4" /> Post update
            </Button>
          </form>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">
            You do not have permission to post event updates.
          </p>
        )}
      </Card>
      <section>
        <h3 className="font-display text-lg font-semibold">Published updates</h3>
        {event.updates.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={<FileText className="size-6" />}
            title="No updates yet"
            description="Published event updates will appear here."
          />
        ) : (
          <div className="mt-4 space-y-3">
            {event.updates.map((update) => (
              <Card key={update.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h4 className="font-medium text-foreground">{update.title}</h4>
                  <span className="text-xs text-muted-foreground">
                    {relativeTime(update.createdAt)}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {update.body}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Posted by {update.author.fullName}
                </p>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function OrganizersPanel({ event, canEdit }: { event: AdminEventDetail; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(event.organizers.map((organizer) => organizer.id)),
  );
  const members = useQuery({
    queryKey: ['admin', 'event-organizers', query],
    queryFn: () =>
      apiRequest<{ data: AdminMember[]; meta: PageMeta }>(
        `/api/admin/members?${queryString({
          status: 'ACTIVE',
          q: query,
          page: '1',
          pageSize: '100',
        })}`,
      ),
    enabled: canEdit,
  });
  const saveOrganizers = useMutation({
    mutationFn: (userIds: string[]) =>
      apiRequest<{ data: { message: string } }>(
        `/api/events/${encodeURIComponent(event.id)}/organizers`,
        { method: 'PATCH', body: JSON.stringify({ userIds }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'event', event.slug],
      });
    },
    onError: (error) => toast.error(messageFor(error, 'Organizers could not be updated.')),
  });

  const allOrganizers = [
    event.organizer,
    ...event.organizers.filter((organizer) => organizer.id !== event.organizer.id),
  ];
  const memberMap = new Map(members.data?.data.map((member) => [member.id, member]));
  for (const organizer of event.organizers) {
    if (!memberMap.has(organizer.id)) {
      memberMap.set(organizer.id, {
        id: organizer.id,
        fullName: organizer.fullName,
        email: '',
        role: 'MEMBER',
        membershipStatus: 'APPROVED',
        status: 'ACTIVE',
        emailVerified: true,
        createdAt: '',
        studentId: null,
        department: null,
        academicYear: null,
      });
    }
  }
  const toggle = (userId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  const save = () => {
    const parsed = eventOrganizerSchema.safeParse({ userIds: Array.from(selected) });
    if (!parsed.success) {
      toast.error('Organizer selection is invalid.');
      return;
    }
    saveOrganizers.mutate(parsed.data.userIds);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <Card className="h-fit p-5">
        <h3 className="font-display text-lg font-semibold">Organizer team</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          The creator is always included and cannot be removed here.
        </p>
        <div className="mt-5 space-y-3">
          {allOrganizers.map((organizer) => (
            <div key={organizer.id} className="flex items-center gap-3">
              <UserAvatar name={organizer.fullName} className="size-9" />
              <div>
                <p className="text-sm font-medium">{organizer.fullName}</p>
                <p className="text-xs text-muted-foreground">
                  {organizer.id === event.organizer.id ? 'Creator' : 'Organizer'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-5">
        <h3 className="font-display text-lg font-semibold">
          {canEdit ? 'Manage additional organizers' : 'Additional organizers'}
        </h3>
        {!canEdit ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Organizer assignment requires event management and member management permissions.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(submitEvent) => {
                submitEvent.preventDefault();
                setQuery(search.trim());
              }}
            >
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(changeEvent) => setSearch(changeEvent.target.value)}
                  className="pl-10"
                  aria-label="Search active members"
                  placeholder="Search active members"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
            {selected.size > 0 && (
              <div className="flex flex-wrap gap-2" aria-label="Selected organizers">
                {Array.from(selected).map((userId) => (
                  <button
                    key={userId}
                    type="button"
                    onClick={() => toggle(userId)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15"
                    aria-label={`Remove ${memberMap.get(userId)?.fullName ?? 'organizer'} from selection`}
                  >
                    {memberMap.get(userId)?.fullName ?? 'Organizer'}
                    <X className="size-3.5" />
                  </button>
                ))}
              </div>
            )}
            {members.isPending ? (
              <LoadingState label="Loading active members" cards={1} />
            ) : members.isError ? (
              <ErrorState
                title="Member directory unavailable"
                description={messageFor(members.error, 'Active members could not be loaded.')}
                onRetry={() => void members.refetch()}
              />
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-border p-2">
                {members.data.data.filter((member) => member.id !== event.organizer.id).length ===
                0 ? (
                  <p className="p-4 text-center text-sm text-muted-foreground">
                    No active members match this search.
                  </p>
                ) : (
                  members.data.data
                    .filter((member) => member.id !== event.organizer.id)
                    .map((member) => (
                      <label
                        key={member.id}
                        className="flex cursor-pointer items-center gap-3 rounded-lg p-3 hover:bg-muted/60"
                      >
                        <Checkbox
                          checked={selected.has(member.id)}
                          onCheckedChange={() => toggle(member.id)}
                          aria-label={`Assign ${member.fullName} as organizer`}
                        />
                        <UserAvatar name={member.fullName} className="size-9" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {member.fullName}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {member.email}
                          </span>
                        </span>
                      </label>
                    ))
                )}
              </div>
            )}
            <div className="flex justify-end">
              <Button
                onClick={save}
                loading={saveOrganizers.isPending}
                disabled={members.isPending || members.isError}
              >
                Save organizers
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function EventManageDialog({
  event,
  canManage,
  canAssignOrganizers,
  canDelete,
  portal,
  statusPending,
  onClose,
  onEdit,
  onStatus,
  onDelete,
}: {
  event: SelectedEvent;
  canManage: boolean;
  canAssignOrganizers: boolean;
  canDelete: boolean;
  portal: EventPortal;
  statusPending: boolean;
  onClose: () => void;
  onEdit: (event: AdminEventDetail) => void;
  onStatus: (event: AdminEventDetail, status: EventStatus) => void;
  onDelete: (event: AdminEventDetail) => void;
}) {
  const detail = useQuery({
    queryKey: [portal, 'event', event.slug],
    queryFn: () =>
      apiRequest<{ data: AdminEventDetail }>(`/api/events/${encodeURIComponent(event.slug)}`).then(
        (response) => response.data,
      ),
  });

  return (
    <Dialog open onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{event.title}</DialogTitle>
          <DialogDescription>
            Manage event details, registrations, attendance, updates, and organizers.
          </DialogDescription>
        </DialogHeader>
        {detail.isPending ? (
          <LoadingState label="Loading event management details" cards={1} />
        ) : detail.isError || !detail.data ? (
          <ErrorState
            title="Event details unavailable"
            description={messageFor(detail.error, 'This event could not be loaded.')}
            onRetry={() => void detail.refetch()}
          />
        ) : (
          <Tabs defaultValue="overview" className="min-w-0">
            <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1.5">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="registrations">Registrations</TabsTrigger>
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
              <TabsTrigger value="updates">Updates</TabsTrigger>
              <TabsTrigger value="organizers">Organizers</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="min-w-0">
              <div className="space-y-6">
                {detail.data.coverImageUrl && (
                  <div className="h-48 overflow-hidden rounded-xl border border-border bg-muted sm:h-60">
                    <img
                      src={detail.data.coverImageUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={detail.data.status}
                    label={eventStatusLabel(detail.data.status)}
                  />
                  <Badge variant="secondary">{eventTypeLabel(detail.data.type)}</Badge>
                  <Badge variant="outline">{detail.data.timezone}</Badge>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {detail.data.description}
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Registered
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {detail.data.registeredCount}
                      {detail.data.capacity != null && (
                        <span className="text-base font-medium text-muted-foreground">
                          {' '}
                          / {detail.data.capacity}
                        </span>
                      )}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Waitlisted
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {detail.data.waitlistCount}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Spots left
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {detail.data.spotsLeft ?? 'Unlimited'}
                    </p>
                  </Card>
                </div>
                <div className="grid gap-4 rounded-xl border border-border bg-muted/25 p-5 text-sm sm:grid-cols-2">
                  <div className="flex gap-3">
                    <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <p className="font-medium">Starts</p>
                      <p className="mt-1 text-muted-foreground">
                        {formatInZone(detail.data.startsAt, detail.data.timezone)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <p className="font-medium">Ends</p>
                      <p className="mt-1 text-muted-foreground">
                        {formatInZone(detail.data.endsAt, detail.data.timezone)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <p className="font-medium">Location</p>
                      <p className="mt-1 text-muted-foreground">
                        {detail.data.venue || 'No venue set'}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="font-medium">Registration deadline</p>
                    <p className="mt-1 text-muted-foreground">
                      {detail.data.registrationDeadline
                        ? formatInZone(detail.data.registrationDeadline, detail.data.timezone)
                        : 'No deadline'}
                    </p>
                  </div>
                </div>
                {detail.data.meetingLink && (
                  <Button asChild variant="outline">
                    <a href={detail.data.meetingLink} target="_blank" rel="noreferrer">
                      <ExternalLink className="size-4" /> Open meeting link
                    </a>
                  </Button>
                )}
                {detail.data.requirements && (
                  <div>
                    <h3 className="text-sm font-semibold">Requirements</h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                      {detail.data.requirements}
                    </p>
                  </div>
                )}
                {canManage && (
                  <div className="flex flex-wrap gap-2 border-t border-border pt-5">
                    <Button variant="outline" onClick={() => onEdit(detail.data!)}>
                      <Pencil className="size-4" /> Edit event
                    </Button>
                    {detail.data.status === 'DRAFT' && (
                      <Button
                        onClick={() => onStatus(detail.data!, 'PUBLISHED')}
                        loading={statusPending}
                      >
                        Publish event
                      </Button>
                    )}
                    {detail.data.status === 'PUBLISHED' && (
                      <Button
                        variant="outline"
                        onClick={() => onStatus(detail.data!, 'COMPLETED')}
                        loading={statusPending}
                      >
                        <Check className="size-4" /> Mark completed
                      </Button>
                    )}
                    {detail.data.status !== 'CANCELLED' && detail.data.status !== 'COMPLETED' && (
                      <Button
                        variant="outline"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onStatus(detail.data!, 'CANCELLED')}
                      >
                        Cancel event
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onDelete(detail.data!)}
                      >
                        <Trash2 className="size-4" /> Delete
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>
            <TabsContent value="registrations">
              <RegistrationsPanel event={detail.data} portal={portal} />
            </TabsContent>
            <TabsContent value="attendance">
              <AttendancePanel event={detail.data} canManage={canManage} portal={portal} />
            </TabsContent>
            <TabsContent value="updates">
              <UpdatesPanel event={detail.data} canManage={canManage} portal={portal} />
            </TabsContent>
            <TabsContent value="organizers">
              <OrganizersPanel event={detail.data} canEdit={canAssignOrganizers} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function EventManagementPage({ portal }: { portal: EventPortal }) {
  const { hasPermission, isStaff, isOrganizer } = useAuth();
  const organizer = portal === 'organizer';
  const canCreate = organizer ? isOrganizer : hasPermission('events:create');
  const canManage = organizer ? isOrganizer : hasPermission('events:manage');
  const canDelete = !organizer && hasPermission('events:manage');
  const canAssignOrganizers = !organizer && canManage && hasPermission('members:manage');
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const view = params.get('view') ?? 'all';
  const requestedStatus = params.get('status') ?? '';
  const status = !organizer && view === 'upcoming' ? 'PUBLISHED' : requestedStatus;
  const type = params.get('type') ?? '';
  const query = params.get('q') ?? '';
  const [search, setSearch] = useState(query);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<AdminEventDetail | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminEventDetail | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminEventDetail | null>(null);

  useEffect(() => setSearch(query), [query]);

  const events = useQuery({
    queryKey: [portal, 'events', status, type, view, query, page],
    queryFn: () =>
      apiRequest<{ data: EventListItem[]; meta: PageMeta }>(
        `${organizer ? '/api/events/managed' : '/api/events'}?${queryString({
          status,
          type,
          view,
          q: query,
          page: String(page),
          pageSize: String(PAGE_SIZE),
        })}`,
      ),
  });

  const selectedSlug = params.get('event');
  const selected: SelectedEvent | null = selectedSlug
    ? (events.data?.data.find((event) => event.slug === selectedSlug) ?? {
        id: selectedSlug,
        slug: selectedSlug,
        title: 'Event details',
      })
    : null;

  const openEvent = (slug: string) => {
    const next = new URLSearchParams(params);
    next.set('event', slug);
    next.delete('page');
    setParams(next);
  };
  const closeEvent = () => {
    const next = new URLSearchParams(params);
    next.delete('event');
    setParams(next);
  };

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (
      !organizer &&
      key === 'view' &&
      value === 'upcoming' &&
      requestedStatus &&
      requestedStatus !== 'PUBLISHED'
    ) {
      next.delete('status');
    }
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  const clearFilters = () => {
    setSearch('');
    setParams({});
  };
  const invalidateEvents = () => {
    void queryClient.invalidateQueries({ queryKey: [portal, 'events'] });
  };
  const changeStatus = useMutation({
    mutationFn: ({ id, status: nextStatus }: { id: string; status: EventStatus }) =>
      apiRequest<{ data: AdminEventDetail }>(`/api/events/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      }),
    onSuccess: (response, variables) => {
      toast.success(
        variables.status === 'PUBLISHED'
          ? 'Event published.'
          : variables.status === 'COMPLETED'
            ? 'Event marked as completed.'
            : variables.status === 'CANCELLED'
              ? 'Event cancelled and registrations notified.'
              : 'Event status updated.',
      );
      setCancelTarget(null);
      invalidateEvents();
      void queryClient.invalidateQueries({
        queryKey: [portal, 'event', response.data.slug],
      });
    },
    onError: (error) => toast.error(messageFor(error, 'The event status could not be updated.')),
  });
  const deleteEvent = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ data: { message: string } }>(`/api/events/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setDeleteTarget(null);
      closeEvent();
      invalidateEvents();
    },
    onError: (error) => toast.error(messageFor(error, 'The event could not be deleted.')),
  });

  const requestStatus = (event: AdminEventDetail, nextStatus: EventStatus) => {
    if (nextStatus === 'CANCELLED') {
      setCancelTarget(event);
      return;
    }
    changeStatus.mutate({ id: event.id, status: nextStatus });
  };

  return (
    <>
      <Seo
        title={organizer ? 'Organizer · Events' : 'Admin · Events'}
        description={
          organizer
            ? 'Create and manage the SPEC events assigned to you.'
            : 'Manage SPEC events, registrations, attendance, and organizers.'
        }
        noIndex
      />
      <PageHeader
        eyebrow={organizer ? 'Event operations' : 'Programs'}
        title="Events"
        description={
          organizer
            ? 'Create programs and manage registrations, attendance, and updates for events you own or are assigned to.'
            : 'Review drafts, publish programs, and manage registrations and attendance. Select Drafts to view unpublished events.'
        }
        actions={
          canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" /> Create event
            </Button>
          ) : undefined
        }
      />

      <Card className="mb-6 p-4 sm:p-5">
        <form
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            updateParam('q', search.trim());
          }}
          className="grid gap-3 lg:grid-cols-[1fr_180px_180px_170px_auto]"
        >
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(changeEvent) => setSearch(changeEvent.target.value)}
              className="pl-10"
              aria-label="Search events"
              placeholder="Search title, description, or venue"
            />
          </div>
          <Select
            value={status}
            onChange={(changeEvent) => updateParam('status', changeEvent.target.value)}
            aria-label="Filter events by status"
            aria-describedby={
              !organizer && view === 'upcoming' ? 'events-upcoming-status-note' : undefined
            }
            disabled={!organizer && view === 'upcoming'}
          >
            <option value="">{organizer ? 'All statuses' : 'All non-draft'}</option>
            {EVENT_STATUSES.map((item) => (
              <option key={item} value={item}>
                {eventStatusLabels[item]}
              </option>
            ))}
          </Select>
          <Select
            value={type}
            onChange={(changeEvent) => updateParam('type', changeEvent.target.value)}
            aria-label="Filter events by type"
          >
            <option value="">All types</option>
            {EVENT_TYPES.map((item) => (
              <option key={item} value={item}>
                {eventTypeLabels[item]}
              </option>
            ))}
          </Select>
          <Select
            value={view}
            onChange={(changeEvent) => updateParam('view', changeEvent.target.value)}
            aria-label="Filter events by date"
          >
            <option value="all">Any date</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </Select>
          <Button type="submit" variant="outline">
            Apply
          </Button>
        </form>
        {!organizer && view === 'upcoming' && (
          <p id="events-upcoming-status-note" className="mt-3 text-xs text-muted-foreground">
            Upcoming events are published only. Choose Any date or Past to filter by another status.
          </p>
        )}
        {(requestedStatus || type || view !== 'all' || query) && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <X className="size-4" /> Clear filters
            </Button>
          </div>
        )}
      </Card>

      {events.isPending ? (
        <LoadingState label="Loading events" cards={3} />
      ) : events.isError ? (
        <ErrorState
          title="Events unavailable"
          description={messageFor(events.error, 'The event list could not be loaded.')}
          onRetry={() => void events.refetch()}
        />
      ) : events.data.data.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-6" />}
          title="No events match these filters"
          description={
            organizer
              ? 'Create an event or adjust the search and filters.'
              : 'Try another status or search. Draft events are available under the Drafts filter.'
          }
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {events.data.meta.total} event{events.data.meta.total === 1 ? '' : 's'}
            </p>
            <p className="hidden text-xs text-muted-foreground sm:block">
              Times shown in each event&apos;s timezone
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Registrations</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Manage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.data.data.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="min-w-64">
                    <div className="flex items-center gap-3">
                      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
                        {event.coverImageUrl ? (
                          <img
                            src={event.coverImageUrl}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          <CalendarDays className="size-5 text-primary" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{event.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          Organizer: {event.organizer.fullName}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="min-w-48">
                    <p className="whitespace-nowrap text-sm text-foreground">
                      {formatInZone(event.startsAt, event.timezone)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {event.venue || (event.meetingLink ? 'Online' : 'Location not set')}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{eventTypeLabel(event.type)}</Badge>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm font-medium">{event.registeredCount} registered</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {event.waitlistCount} waitlisted
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={event.status} label={eventStatusLabel(event.status)} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => openEvent(event.slug)}>
                      Manage
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            className="mt-8"
            page={events.data.meta.page}
            totalPages={events.data.meta.totalPages}
            onPageChange={(nextPage) => updateParam('page', String(nextPage))}
          />
        </>
      )}

      {selected && (
        <EventManageDialog
          key={selected.slug}
          event={selected}
          canManage={canManage}
          canAssignOrganizers={canAssignOrganizers}
          canDelete={canDelete}
          portal={portal}
          statusPending={changeStatus.isPending}
          onClose={closeEvent}
          onEdit={(event) => {
            closeEvent();
            setEditing(event);
          }}
          onStatus={requestStatus}
          onDelete={(event) => {
            closeEvent();
            setDeleteTarget(event);
          }}
        />
      )}
      {(createOpen || editing) && (
        <EventFormDialog
          key={editing?.id ?? 'new-event'}
          event={editing}
          canUpload={isStaff || isOrganizer}
          portal={portal}
          onClose={() => {
            setCreateOpen(false);
            setEditing(null);
          }}
          onSaved={(event) => {
            setCreateOpen(false);
            setEditing(null);
            openEvent(event.slug);
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this event?"
        description={
          deleteTarget
            ? `“${deleteTarget.title}” and its registrations, attendance records, and updates will be permanently deleted. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete event"
        pending={deleteEvent.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteEvent.mutate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this event?"
        description={
          cancelTarget
            ? `“${cancelTarget.title}” will be marked cancelled. Registered and waitlisted members will be notified.`
            : ''
        }
        confirmLabel="Cancel event"
        pending={changeStatus.isPending}
        onConfirm={() => {
          if (cancelTarget) {
            changeStatus.mutate({ id: cancelTarget.id, status: 'CANCELLED' });
          }
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </>
  );
}

export default function AdminEventsPage() {
  return <EventManagementPage portal="admin" />;
}
