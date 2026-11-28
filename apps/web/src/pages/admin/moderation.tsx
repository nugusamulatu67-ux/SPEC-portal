import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  REPORT_STATUSES,
  reportResolveSchema,
  reportStatusLabels,
  type ReportStatus,
} from '@spec/shared';
import {
  ArrowUpRight,
  Check,
  Flag,
  MessageSquareText,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDateTime, relativeTime, truncate } from '@/lib/format';
import type { PageMeta } from '@/types/models';

interface ReportContent {
  id: string;
  body: string;
  author: { id: string; fullName: string };
}

interface ThreadReportContent extends ReportContent {
  title: string;
}

interface ReplyReportContent extends ReportContent {
  threadId: string;
  thread: { id: string; title: string };
}

interface ContentReport {
  id: string;
  targetType: 'THREAD' | 'REPLY';
  reason: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  reporter: { id: string; fullName: string };
  resolvedBy: { id: string; fullName: string } | null;
  content: ThreadReportContent | ReplyReportContent | null;
}

const REPORTS_KEY = ['admin', 'moderation'] as const;
const PAGE_SIZE = 10;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function ReviewDialog({
  report,
  status,
  onClose,
  onSave,
  pending,
}: {
  report: ContentReport | null;
  status: 'RESOLVED' | 'DISMISSED' | null;
  onClose: () => void;
  onSave: (payload: { status: 'RESOLVED' | 'DISMISSED'; note?: string }) => void;
  pending: boolean;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const open = Boolean(report && status);
  useEffect(() => {
    if (!open) return;
    setNote('');
    setError('');
  }, [open, report?.id, status]);

  const submit = () => {
    if (!status) return;
    const result = reportResolveSchema.safeParse({ status, note });
    if (!result.success) {
      setError(
        result.error.issues.find((issue) => issue.path[0] === 'note')?.message ??
          'Check the review details.',
      );
      return;
    }
    onSave(result.data);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) {
          setNote('');
          setError('');
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{status === 'RESOLVED' ? 'Resolve report' : 'Dismiss report'}</DialogTitle>
          <DialogDescription>
            {status === 'RESOLVED'
              ? 'Record that this report was reviewed and handled. The reporter will receive a review notification.'
              : 'Record that no further moderation action is needed. The reporter will receive a review notification.'}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
          <p className="font-semibold text-foreground">Reported reason</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">{report?.reason}</p>
        </div>
        <FormField
          label="Moderation note"
          htmlFor="report-note"
          error={error}
          hint="Optional; visible to administrators"
        >
          <Textarea
            id="report-note"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setError('');
            }}
            maxLength={500}
            rows={4}
            placeholder="Add context about the review decision"
            aria-invalid={Boolean(error)}
          />
        </FormField>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={status === 'RESOLVED' ? 'default' : 'secondary'}
            onClick={submit}
            loading={pending}
          >
            {status === 'RESOLVED' ? <Check className="size-4" /> : <X className="size-4" />}
            {status === 'RESOLVED' ? 'Mark resolved' : 'Dismiss report'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReportFacts({ report }: { report: ContentReport }) {
  const content = report.content;
  const threadId =
    report.targetType === 'THREAD'
      ? content?.id
      : content && 'threadId' in content
        ? content.threadId
        : undefined;
  const title =
    report.targetType === 'THREAD'
      ? content && 'title' in content
        ? content.title
        : null
      : content && 'thread' in content
        ? content.thread.title
        : null;

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_240px]">
      <div className="rounded-xl border border-border bg-muted/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="outline">{report.targetType}</Badge>
            {title && <span className="text-sm font-semibold text-foreground">{title}</span>}
          </div>
          {threadId && (
            <Button variant="link" size="sm" asChild className="h-auto px-0 py-0">
              <Link to={`/app/community/${threadId}`}>
                Open discussion <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          )}
        </div>
        {content ? (
          <>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {truncate(content.body, 1200)}
            </p>
            <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
              <UserRound className="size-3.5" /> Content author:{' '}
              <span className="font-medium text-foreground">{content.author.fullName}</span>
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-lg bg-background/70 p-3 text-sm text-muted-foreground">
            The reported content is no longer available. The report can still be reviewed.
          </p>
        )}
      </div>
      <dl className="space-y-4 rounded-xl border border-border p-4 text-sm">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Reported by
          </dt>
          <dd className="mt-1 font-medium text-foreground">{report.reporter.fullName}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Submitted
          </dt>
          <dd className="mt-1 text-foreground">{formatDateTime(report.createdAt)}</dd>
          <dd className="mt-0.5 text-xs text-muted-foreground">{relativeTime(report.createdAt)}</dd>
        </div>
        {report.resolvedBy && report.resolvedAt && (
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Reviewed by
            </dt>
            <dd className="mt-1 text-foreground">{report.resolvedBy.fullName}</dd>
            <dd className="mt-0.5 text-xs text-muted-foreground">
              {formatDateTime(report.resolvedAt)}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export default function ModerationPage() {
  const { hasPermission } = useAuth();
  const canModerate = hasPermission('discussions:moderate');
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ReportStatus>('OPEN');
  const [page, setPage] = useState(1);
  const [reviewReport, setReviewReport] = useState<ContentReport | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'RESOLVED' | 'DISMISSED' | null>(null);

  const openCountQuery = useQuery({
    queryKey: [...REPORTS_KEY, 'open-count'],
    queryFn: async () => {
      const response = await apiRequest<{ meta: PageMeta }>(
        '/api/admin/discussions/reports?status=OPEN&page=1&pageSize=1',
      );
      return response.meta.total;
    },
    enabled: canModerate,
    refetchInterval: 60_000,
  });
  const reportsQuery = useQuery({
    queryKey: [...REPORTS_KEY, 'reports', status, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        status,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const response = await apiRequest<{ data: ContentReport[]; meta: PageMeta }>(
        `/api/admin/discussions/reports?${params}`,
      );
      return response;
    },
    enabled: canModerate,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({
      reportId,
      payload,
    }: {
      reportId: string;
      payload: { status: 'RESOLVED' | 'DISMISSED'; note?: string };
    }) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/discussions/reports/${encodeURIComponent(reportId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setReviewReport(null);
      setReviewStatus(null);
      void queryClient.invalidateQueries({ queryKey: REPORTS_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The report could not be updated.')),
  });

  if (!canModerate) {
    return (
      <>
        <Seo title="Admin · Moderation" noIndex />
        <PageHeader
          eyebrow="Community"
          title="Moderation"
          description="Review reported discussions and replies."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the discussions:moderate permission.
          </p>
        </Card>
      </>
    );
  }

  const reports = reportsQuery.data?.data ?? [];

  return (
    <>
      <Seo
        title="Admin · Moderation"
        description="Review and resolve member-submitted content reports."
        noIndex
      />
      <PageHeader
        eyebrow="Community"
        title="Moderation"
        description="Review reported threads and replies. Resolving a report does not delete the underlying content."
        actions={
          <Badge variant={openCountQuery.data ? 'warning' : 'outline'} className="h-9 px-4">
            <Flag className="size-3.5" />
            {openCountQuery.data ?? 0} open reports
          </Badge>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter reports by status">
        {REPORT_STATUSES.map((item) => (
          <Button
            key={item}
            variant={status === item ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setStatus(item);
              setPage(1);
            }}
            aria-pressed={status === item}
          >
            {reportStatusLabels[item]}
            {item === 'OPEN' && openCountQuery.data !== undefined && (
              <Badge variant="secondary" className="ml-1">
                {openCountQuery.data}
              </Badge>
            )}
          </Button>
        ))}
      </div>

      {reportsQuery.isLoading ? (
        <LoadingState label="Loading content reports" cards={3} />
      ) : reportsQuery.isError ? (
        <ErrorState
          title="Reports could not be loaded"
          description={messageFor(reportsQuery.error, 'Check your connection and try again.')}
          onRetry={() => void reportsQuery.refetch()}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={
            status === 'OPEN' ? (
              <ShieldCheck className="size-6" />
            ) : (
              <MessageSquareText className="size-6" />
            )
          }
          title={
            status === 'OPEN'
              ? 'No open reports'
              : `No ${reportStatusLabels[status].toLowerCase()} reports`
          }
          description={
            status === 'OPEN'
              ? 'There are no reports waiting for moderator review.'
              : 'Reports with this status will appear here.'
          }
        />
      ) : (
        <div className="space-y-5">
          {reports.map((report) => (
            <Card key={report.id} className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={report.status} />
                    <Badge variant="outline">{report.targetType}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {relativeTime(report.createdAt)}
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-lg font-semibold">Report reason</h2>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                    {report.reason}
                  </p>
                </div>
                {report.status === 'OPEN' && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setReviewReport(report);
                        setReviewStatus('DISMISSED');
                      }}
                    >
                      <X className="size-4" />
                      Dismiss
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setReviewReport(report);
                        setReviewStatus('RESOLVED');
                      }}
                    >
                      <Check className="size-4" />
                      Resolve
                    </Button>
                  </div>
                )}
              </div>
              <ReportFacts report={report} />
              {report.resolutionNote && (
                <div className="mt-4 rounded-xl border border-border bg-background/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Resolution note
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {report.resolutionNote}
                  </p>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {reportsQuery.data && (
        <Pagination
          className="mt-7"
          page={reportsQuery.data.meta.page}
          totalPages={reportsQuery.data.meta.totalPages}
          onPageChange={setPage}
        />
      )}

      <ReviewDialog
        report={reviewReport}
        status={reviewStatus}
        onClose={() => {
          if (!reviewMutation.isPending) {
            setReviewReport(null);
            setReviewStatus(null);
          }
        }}
        onSave={(payload) => {
          if (reviewReport) reviewMutation.mutate({ reportId: reviewReport.id, payload });
        }}
        pending={reviewMutation.isPending}
      />
    </>
  );
}
