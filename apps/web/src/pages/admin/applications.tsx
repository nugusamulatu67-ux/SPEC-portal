import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, FileCheck2, Inbox, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import type { ApiList, ApplicationDecision } from '@spec/shared';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import type { AdminMember } from '@/types/models';

type ReviewableStatus = Exclude<ApplicationDecision, 'PENDING'>;
type ApplicationStatus = ApplicationDecision;

interface AdminApplication {
  id: string;
  status: ApplicationStatus;
  note: string | null;
  decisionNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: { id: string; fullName: string } | null;
  applicant: AdminMember & {
    bio: string | null;
    skills: string[];
    languages: string[];
    interests: string[];
    experienceLevel: string | null;
  };
}

interface DecisionVariables {
  id: string;
  status: ReviewableStatus;
  note: string;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function TagList({ label, values }: { label: string; values: string[] }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-2">
        {values.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {values.map((value) => (
              <li
                key={value}
                className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium"
              >
                {value}
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-sm text-muted-foreground">None provided</span>
        )}
      </dd>
    </div>
  );
}

export default function AdminApplicationsPage() {
  const { hasPermission } = useAuth();
  const canReview = hasPermission('membership:review');
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ApplicationStatus>('PENDING');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminApplication | null>(null);
  const [decision, setDecision] = useState<{
    application: AdminApplication;
    status: ReviewableStatus;
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const applicationsQuery = useQuery({
    queryKey: ['admin', 'applications', { status, search, page }],
    queryFn: () => {
      const params = new URLSearchParams({ status, page: String(page), pageSize: '12' });
      if (search) params.set('q', search);
      return apiRequest<ApiList<AdminApplication>>(`/api/admin/applications?${params.toString()}`);
    },
    enabled: canReview,
    placeholderData: keepPreviousData,
  });

  const pendingQuery = useQuery({
    queryKey: ['admin', 'applications', 'pending-count'],
    queryFn: () =>
      apiRequest<ApiList<AdminApplication>>(
        '/api/admin/applications?status=PENDING&page=1&pageSize=1',
      ),
    enabled: canReview,
  });

  const decisionMutation = useMutation({
    mutationFn: async ({ id, status: nextStatus, note }: DecisionVariables) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/applications/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus, note }) },
      );
      return response.data;
    },
    onSuccess: async (data) => {
      setDecision(null);
      setSelected(null);
      if (applicationsQuery.data?.data.length === 1 && page > 1) setPage((current) => current - 1);
      toast.success(data.message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'applications'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'members'] }),
      ]);
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'The application could not be updated. Please try again.'));
    },
  });

  const openDecision = (application: AdminApplication, nextStatus: ReviewableStatus) => {
    decisionMutation.reset();
    setDecisionNote('');
    setSelected(null);
    setDecision({ application, status: nextStatus });
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('PENDING');
    setPage(1);
  };

  const applications = applicationsQuery.data?.data ?? [];
  const meta = applicationsQuery.data?.meta;
  const pendingCount = pendingQuery.data?.meta.total;

  return (
    <div className="space-y-6">
      <Seo
        title="Membership applications"
        description="Private review workspace for SPEC membership applications."
        noIndex
      />
      <PageHeader
        eyebrow="People"
        title="Membership applications"
        description="Review applicant context, record a decision, and keep the member directory in sync."
        actions={
          <Button
            variant="outline"
            onClick={() => void applicationsQuery.refetch()}
            loading={applicationsQuery.isFetching}
            disabled={!canReview}
          >
            <RefreshCw aria-hidden="true" /> Refresh
          </Button>
        }
      />

      {!canReview ? (
        <EmptyState
          title="Review permission required"
          description="Your account cannot review membership applications. Ask a super administrator for the membership:review permission."
        />
      ) : applicationsQuery.isPending ? (
        <LoadingState label="Loading membership applications" cards={3} />
      ) : applicationsQuery.isError || !applicationsQuery.data ? (
        <ErrorState
          title="Applications unavailable"
          description={errorMessage(
            applicationsQuery.error,
            'The applications could not be loaded. Please try again.',
          )}
          onRetry={() => void applicationsQuery.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="surface flex items-center gap-4 p-5">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-warning/10 text-warning">
                <FileCheck2 className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-2xl font-bold tracking-tight">
                  {pendingCount?.toLocaleString() ?? '—'}
                </p>
                <p className="text-sm font-medium">Pending applications</p>
                <p className="text-xs text-muted-foreground">
                  {pendingQuery.isError
                    ? 'Pending count is temporarily unavailable.'
                    : 'Across all applicants, independent of filters.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setStatus('PENDING');
                setPage(1);
              }}
              className="surface flex min-w-44 items-center justify-between gap-4 p-5 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="block text-sm font-semibold">Review queue</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Show pending applications
                </span>
              </span>
              <Check className="size-4 text-primary" aria-hidden="true" />
            </button>
          </div>

          <section className="surface p-4 sm:p-5" aria-label="Application filters">
            <div className="grid gap-4 md:grid-cols-[1fr_220px_auto] md:items-end">
              <div>
                <label htmlFor="application-search" className="mb-2 block text-sm font-medium">
                  Search applicants
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="application-search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Name, email, or student ID"
                    maxLength={120}
                    className="pl-10"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="application-status" className="mb-2 block text-sm font-medium">
                  Application status
                </label>
                <Select
                  id="application-status"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value as ApplicationStatus);
                    setPage(1);
                  }}
                >
                  <option value="PENDING">Pending</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                </Select>
              </div>
              <Button
                variant="ghost"
                onClick={resetFilters}
                disabled={status === 'PENDING' && !searchInput}
              >
                <X aria-hidden="true" /> Clear filters
              </Button>
            </div>
          </section>

          {applications.length === 0 ? (
            <EmptyState
              icon={<Inbox className="size-6" aria-hidden="true" />}
              title="No applications found"
              description={
                search || status !== 'PENDING'
                  ? 'No applications match these filters. Try a different search or status.'
                  : 'There are no pending membership applications right now.'
              }
              action={
                <Button variant="outline" onClick={resetFilters}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <div
                className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"
                aria-live="polite"
              >
                <p>
                  Showing{' '}
                  <span className="font-semibold text-foreground">
                    {((meta?.page ?? 1) - 1) * (meta?.pageSize ?? 12) + 1}–
                    {Math.min(
                      (meta?.page ?? 1) * (meta?.pageSize ?? 12),
                      meta?.total ?? applications.length,
                    )}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-foreground">
                    {meta?.total ?? applications.length}
                  </span>
                </p>
                {applicationsQuery.isFetching && <span role="status">Updating results…</span>}
              </div>
              <Table>
                <caption className="sr-only">
                  Membership applications with applicant details and review actions
                </caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Applicant</TableHead>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Academic context</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applications.map((application) => (
                    <TableRow key={application.id}>
                      <TableCell>
                        <p className="font-semibold text-foreground">
                          {application.applicant.fullName}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {application.applicant.email}
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {application.applicant.studentId ?? '—'}
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">
                          {application.applicant.department ?? 'No department'}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {application.applicant.academicYear ?? 'No academic year'}
                        </p>
                      </TableCell>
                      <TableCell>
                        <time
                          dateTime={application.submittedAt}
                          className="whitespace-nowrap text-sm"
                        >
                          {formatDate(application.submittedAt)}
                        </time>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={application.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelected(application)}
                        >
                          {application.status === 'PENDING' ? 'Review' : 'View details'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={meta?.page ?? page}
                totalPages={meta?.totalPages ?? 1}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.applicant.fullName}</DialogTitle>
                <DialogDescription>
                  Submitted {formatDateTime(selected.submittedAt)} · {selected.applicant.email}
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selected.status} />
                <StatusBadge
                  status={selected.applicant.status}
                  label={`Account ${selected.applicant.status.toLowerCase()}`}
                />
                <StatusBadge status={selected.applicant.membershipStatus} />
              </div>

              <dl className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Student ID
                  </dt>
                  <dd className="mt-1 font-mono text-sm">
                    {selected.applicant.studentId ?? 'Not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Department
                  </dt>
                  <dd className="mt-1 text-sm">
                    {selected.applicant.department ?? 'Not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Academic year
                  </dt>
                  <dd className="mt-1 text-sm">
                    {selected.applicant.academicYear ?? 'Not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Experience
                  </dt>
                  <dd className="mt-1 text-sm">
                    {selected.applicant.experienceLevel
                      ? selected.applicant.experienceLevel.replaceAll('_', ' ').toLowerCase()
                      : 'Not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Email verified
                  </dt>
                  <dd className="mt-1 text-sm">
                    {selected.applicant.emailVerified ? 'Yes' : 'No'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Joined
                  </dt>
                  <dd className="mt-1 text-sm">{formatDate(selected.applicant.createdAt)}</dd>
                </div>
              </dl>

              <div className="grid gap-5 sm:grid-cols-2">
                <TagList label="Skills" values={selected.applicant.skills} />
                <TagList label="Interests" values={selected.applicant.interests} />
                <TagList label="Languages" values={selected.applicant.languages} />
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Applicant bio
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {selected.applicant.bio || 'No bio provided.'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border p-4">
                <h3 className="text-sm font-semibold">Application note</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {selected.note || 'No note provided.'}
                </p>
              </div>

              {selected.status !== 'PENDING' && (
                <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm">
                  <p className="font-semibold">Review recorded</p>
                  <p className="mt-1 text-muted-foreground">
                    {selected.reviewedBy?.fullName ?? 'Administrator'}
                    {selected.reviewedAt ? ` · ${formatDateTime(selected.reviewedAt)}` : ''}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                    {selected.decisionNote || 'No decision note was added.'}
                  </p>
                </div>
              )}

              {selected.applicant.status === 'SUSPENDED' && selected.status === 'PENDING' && (
                <div
                  className="flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning"
                  role="alert"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    This account is suspended. Reactivate it in member management before approving
                    membership.
                  </p>
                </div>
              )}

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Close
                </Button>
                {selected.status === 'PENDING' && (
                  <>
                    <Button variant="outline" onClick={() => openDecision(selected, 'REJECTED')}>
                      Reject application
                    </Button>
                    <Button
                      onClick={() => openDecision(selected, 'APPROVED')}
                      disabled={selected.applicant.status === 'SUSPENDED'}
                    >
                      <Check aria-hidden="true" /> Approve application
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(decision)}
        onOpenChange={(open) => {
          if (!open && !decisionMutation.isPending) setDecision(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {decision && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {decision.status === 'REJECTED'
                    ? 'Reject this application?'
                    : 'Approve this application?'}
                </DialogTitle>
                <DialogDescription>
                  {decision.status === 'REJECTED'
                    ? `${decision.application.applicant.fullName} will be notified that their membership was not approved. This decision can be recorded now but the route only accepts pending applications.`
                    : `${decision.application.applicant.fullName} will become an approved member and receive a membership notification.`}
                </DialogDescription>
              </DialogHeader>
              {decision.status === 'REJECTED' && (
                <div
                  className="flex gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive"
                  role="alert"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    Confirm the applicant and decision carefully. A rejection is recorded in the
                    audit log.
                  </p>
                </div>
              )}
              <div>
                <label htmlFor="decision-note" className="mb-2 block text-sm font-medium">
                  Decision note{' '}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Textarea
                  id="decision-note"
                  value={decisionNote}
                  onChange={(event) => setDecisionNote(event.target.value)}
                  maxLength={500}
                  rows={4}
                  placeholder={
                    decision.status === 'REJECTED'
                      ? 'Briefly explain what is needed for a future application.'
                      : 'Add an optional welcome or review note.'
                  }
                  aria-describedby="decision-note-hint"
                />
                <p id="decision-note-hint" className="mt-2 text-xs text-muted-foreground">
                  {decisionNote.length}/500 characters. Included in the applicant notification when
                  provided.
                </p>
              </div>
              {decisionMutation.isError && (
                <div
                  className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive"
                  role="alert"
                >
                  {errorMessage(
                    decisionMutation.error,
                    'The decision could not be saved. Please try again.',
                  )}
                </div>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setDecision(null)}
                  disabled={decisionMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  variant={decision.status === 'REJECTED' ? 'destructive' : 'default'}
                  loading={decisionMutation.isPending}
                  onClick={() =>
                    decisionMutation.mutate({
                      id: decision.application.id,
                      status: decision.status,
                      note: decisionNote.trim(),
                    })
                  }
                >
                  {decision.status === 'REJECTED' ? (
                    <X aria-hidden="true" />
                  ) : (
                    <Check aria-hidden="true" />
                  )}
                  {decision.status === 'REJECTED' ? 'Confirm rejection' : 'Confirm approval'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
