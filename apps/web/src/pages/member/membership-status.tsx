import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FilePlus2,
  MailWarning,
  RefreshCw,
  Send,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { cn } from '@/lib/utils';

type ApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface MembershipApplicationRecord {
  id: string;
  status: ApplicationStatus;
  note: string | null;
  decisionNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

interface MembershipStatusResponse {
  status: ApplicationStatus;
  current: MembershipApplicationRecord | null;
  history: MembershipApplicationRecord[];
}

const statusLabels: Record<ApplicationStatus, string> = {
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  REJECTED: 'Not approved',
};

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}

export default function MembershipStatusPage() {
  const { user, refresh } = useAuth();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [notice, setNotice] = useState('');
  const membershipQuery = useQuery<MembershipStatusResponse>({
    queryKey: ['membership', 'me', user?.id],
    queryFn: async () => {
      const response = await apiRequest<{ data: MembershipStatusResponse }>('/api/memberships/me');
      return response.data;
    },
    enabled: Boolean(user),
  });
  const applyMutation = useMutation({
    mutationFn: async (applicationNote: string) => {
      const response = await apiRequest<{ data: { message: string } }>('/api/memberships/apply', {
        method: 'POST',
        body: JSON.stringify({ note: applicationNote }),
      });
      return response.data;
    },
    onSuccess: async (result) => {
      setNotice(result.message);
      setNote('');
      setNoteError('');
      await queryClient.invalidateQueries({ queryKey: ['membership', 'me', user?.id] });
      await refresh();
    },
  });

  const submitApplication = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice('');
    setNoteError('');
    applyMutation.reset();
    if (note.trim().length > 500) {
      setNoteError('Keep your note to 500 characters or fewer.');
      return;
    }
    applyMutation.mutate(note.trim());
  };

  const apiNoteError = fieldErrors(applyMutation.error).note;
  const applyError =
    applyMutation.isError && !apiNoteError
      ? applyMutation.error instanceof ApiError
        ? applyMutation.error.message
        : 'We could not submit your application. Please try again.'
      : '';

  return (
    <div className="space-y-7">
      <Seo
        title="Membership status"
        description="Track your SPEC membership application and approval status."
        noIndex
      />
      <PageHeader
        eyebrow="Your membership"
        title="Membership status"
        description="Follow your application review and take the next available step."
        actions={
          <Button
            variant="outline"
            onClick={() => void membershipQuery.refetch()}
            loading={membershipQuery.isFetching}
            disabled={membershipQuery.isLoading}
          >
            <RefreshCw aria-hidden="true" /> Refresh status
          </Button>
        }
      />

      {membershipQuery.isLoading ? (
        <LoadingState label="Loading membership status" cards={2} />
      ) : membershipQuery.isError ? (
        <ErrorState
          title="Membership status unavailable"
          description="We could not load your membership application. Please try again."
          onRetry={() => void membershipQuery.refetch()}
        />
      ) : membershipQuery.data ? (
        <MembershipContent
          data={membershipQuery.data}
          emailVerified={user?.emailVerified ?? false}
          note={note}
          noteError={noteError || apiNoteError}
          applyError={applyError}
          notice={notice}
          isApplying={applyMutation.isPending}
          onNoteChange={(value) => {
            setNote(value);
            setNoteError('');
            setNotice('');
            applyMutation.reset();
          }}
          onSubmit={submitApplication}
        />
      ) : null}
    </div>
  );
}

function MembershipContent({
  data,
  emailVerified,
  note,
  noteError,
  applyError,
  notice,
  isApplying,
  onNoteChange,
  onSubmit,
}: {
  data: MembershipStatusResponse;
  emailVerified: boolean;
  note: string;
  noteError?: string;
  applyError: string;
  notice: string;
  isApplying: boolean;
  onNoteChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const current = data.current ?? data.history[0] ?? null;
  const approved = data.status === 'APPROVED';
  const pending = !approved && current?.status === 'PENDING';
  const rejected = !approved && !pending && current?.status === 'REJECTED';
  const notApplied = !approved && !current;
  const canApply = rejected || (notApplied && data.status !== 'PENDING');
  const previousApplications = current
    ? data.history.filter((application) => application.id !== current.id)
    : data.history;
  const StatusIcon = approved ? BadgeCheck : pending ? Clock3 : rejected ? XCircle : FilePlus2;
  const title = approved
    ? 'You are an approved member'
    : pending
      ? 'Membership review pending'
      : rejected
        ? 'Application not approved'
        : 'No application on file';
  const description = approved
    ? 'Your club membership is approved. Open the member portal to continue.'
    : pending
      ? 'Your membership application is under review. Club administrators will update the status here.'
      : rejected
        ? 'Your latest membership application was not approved. You can submit a new application below.'
        : data.status === 'PENDING'
          ? 'No membership application record was returned, but your account is marked pending. Contact club administration if this looks incorrect.'
          : 'Submit a membership application for club administrators to review.';

  return (
    <>
      <section
        className={cn(
          'surface relative overflow-hidden p-6 sm:p-8',
          approved && 'border-success/25',
          rejected && 'border-destructive/25',
        )}
        aria-labelledby="membership-status-heading"
      >
        <div
          className={cn(
            'absolute inset-x-0 top-0 h-1 bg-gradient-to-r',
            approved
              ? 'from-success via-success/60 to-secondary'
              : rejected
                ? 'from-destructive via-destructive/60 to-warning'
                : 'from-primary via-primary/60 to-secondary',
          )}
        />
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex max-w-2xl items-start gap-4">
            <span
              className={cn(
                'inline-flex size-12 shrink-0 items-center justify-center rounded-2xl ring-1',
                approved
                  ? 'bg-success/10 text-success ring-success/15'
                  : rejected
                    ? 'bg-destructive/10 text-destructive ring-destructive/15'
                    : 'bg-primary/10 text-primary ring-primary/15',
              )}
            >
              <StatusIcon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <span
                className={cn(
                  'inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]',
                  approved
                    ? 'bg-success/10 text-success'
                    : rejected
                      ? 'bg-destructive/10 text-destructive'
                      : pending
                        ? 'bg-warning/10 text-warning'
                        : 'bg-muted text-muted-foreground',
                )}
              >
                {approved
                  ? 'Approved'
                  : pending
                    ? 'Pending'
                    : rejected
                      ? 'Rejected'
                      : 'Not applied'}
              </span>
              <h2
                id="membership-status-heading"
                className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl"
              >
                {title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
            </div>
          </div>
          {approved && (
            <Button asChild className="shrink-0">
              <Link to="/app">
                Open member portal <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          )}
          {notApplied && data.status === 'PENDING' && (
            <Button asChild variant="outline" className="shrink-0">
              <Link to="/contact">Contact the club</Link>
            </Button>
          )}
        </div>
      </section>

      {!emailVerified && (
        <section
          className="rounded-2xl border border-warning/25 bg-warning/5 p-5 sm:p-6"
          aria-labelledby="email-verification-heading"
        >
          <div className="flex items-start gap-3">
            <MailWarning className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <h2 id="email-verification-heading" className="font-display text-lg font-semibold">
                Verify your email address
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Email verification is required before signing in. Follow these steps:
              </p>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
                <li>Open the verification email sent to your account email.</li>
                <li>Select the verification link in that email.</li>
                <li>
                  If the link expired or did not arrive, request another on the verification page.
                </li>
              </ol>
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link to="/verify-email">
                  Open email verification <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {notice && (
        <div
          className="flex gap-3 rounded-xl border border-success/25 bg-success/5 px-4 py-3 text-sm text-success"
          role="status"
          aria-live="polite"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {notice}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {current && (
            <section className="surface p-6" aria-labelledby="application-details-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="application-details-heading" className="font-display text-xl font-semibold">
                  Latest application
                </h2>
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  {statusLabels[current.status]}
                </span>
              </div>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <CalendarDays
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">Submitted</dt>
                    <dd className="mt-1 text-sm font-medium">{formatDate(current.submittedAt)}</dd>
                  </div>
                </div>
                {current.reviewedAt && (
                  <div className="flex items-start gap-3">
                    <UserCheck
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">Reviewed</dt>
                      <dd className="mt-1 text-sm font-medium">
                        {formatDate(current.reviewedAt)}
                        {current.reviewedBy ? ` · ${current.reviewedBy}` : ''}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>
              {current.note && (
                <div className="mt-5 rounded-xl bg-muted/40 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Your note
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {current.note}
                  </p>
                </div>
              )}
              {current.decisionNote && (
                <div className="mt-4 rounded-xl border border-border p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Review note
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {current.decisionNote}
                  </p>
                </div>
              )}
            </section>
          )}

          {previousApplications.length > 0 && (
            <section className="surface p-6" aria-labelledby="application-history-heading">
              <h2 id="application-history-heading" className="font-display text-xl font-semibold">
                Previous applications
              </h2>
              <ul className="mt-4 divide-y divide-border">
                {previousApplications.map((application) => (
                  <li key={application.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{statusLabels[application.status]}</p>
                      <p className="text-xs text-muted-foreground">
                        Submitted {formatDate(application.submittedAt)}
                      </p>
                    </div>
                    {application.decisionNote && (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                        {application.decisionNote}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          {canApply && (
            <form
              id="membership-application"
              className="surface p-6"
              onSubmit={onSubmit}
              noValidate
            >
              <span className="mb-4 inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Send className="size-4" aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-semibold">
                {rejected ? 'Submit a new application' : 'Apply for membership'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Add an optional note for the club administrators reviewing your application.
              </p>
              <div className="mt-5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="membership-note">
                    Note for reviewers{' '}
                    <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <span className="text-xs text-muted-foreground">{note.length}/500</span>
                </div>
                <Textarea
                  id="membership-note"
                  value={note}
                  onChange={(event) => onNoteChange(event.target.value)}
                  maxLength={500}
                  placeholder="Share your interests or anything reviewers should know."
                  aria-invalid={Boolean(noteError)}
                  aria-describedby="membership-note-hint"
                />
                <p id="membership-note-hint" className="text-xs text-muted-foreground">
                  Optional · up to 500 characters.
                </p>
                {noteError && <p className="text-xs font-medium text-destructive">{noteError}</p>}
                {applyError && (
                  <p className="text-xs font-medium text-destructive" role="alert">
                    {applyError}
                  </p>
                )}
              </div>
              <Button type="submit" className="mt-5 w-full" loading={isApplying}>
                {isApplying
                  ? 'Submitting application'
                  : rejected
                    ? 'Resubmit application'
                    : 'Submit application'}{' '}
                <ArrowRight aria-hidden="true" />
              </Button>
            </form>
          )}

          {pending && (
            <section className="surface p-6">
              <Clock3 className="size-5 text-warning" aria-hidden="true" />
              <h2 className="mt-4 font-display text-lg font-semibold">While you wait</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Your latest application is awaiting review. Refresh this page to check for an
                update.
              </p>
            </section>
          )}

          {notApplied && data.status === 'PENDING' && (
            <section className="surface flex gap-3 p-6">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold">Application unavailable</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  The API reports your account as pending, so another application cannot be
                  submitted yet.
                </p>
              </div>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
