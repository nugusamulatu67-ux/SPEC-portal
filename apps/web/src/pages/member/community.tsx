import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, LockKeyhole, MessageSquareText, Pin, Plus, Search } from 'lucide-react';
import { createThreadSchema, DISCUSSION_CATEGORIES, discussionCategoryLabels } from '@spec/shared';
import { toast } from 'sonner';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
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
import { Input, Textarea } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { UserAvatar } from '@/components/ui/avatar';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import type { DiscussionListItem, PageMeta } from '@/types/models';

export default function CommunityPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [reportThread, setReportThread] = useState<DiscussionListItem | null>(null);

  const threads = useQuery({
    queryKey: ['discussions', 'threads', query, category, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '10' });
      if (query) params.set('q', query);
      if (category) params.set('category', category);
      return apiRequest<{ data: DiscussionListItem[]; meta: PageMeta }>(
        `/api/discussions/threads?${params.toString()}`,
      );
    },
  });

  const create = useMutation({
    mutationFn: (values: { title: string; body: string; category: string }) =>
      apiRequest<{ data: { id: string; message: string } }>('/api/discussions/threads', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['discussions'] });
      navigate(`/app/community/${response.data.id}`);
    },
  });

  const report = useMutation({
    mutationFn: (values: { threadId: string; reason: string }) =>
      apiRequest<{ data: { message: string } }>('/api/discussions/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'THREAD',
          targetId: values.threadId,
          reason: values.reason,
        }),
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setReportThread(null);
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'The report could not be submitted.'),
  });

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setQuery(search.trim());
    setPage(1);
  };
  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setCategory('');
    setPage(1);
  };

  return (
    <>
      <Seo
        title="Community discussions"
        description="Ask questions, share project ideas, and learn with the SPEC community."
        noIndex
      />
      <PageHeader
        eyebrow="Community knowledge"
        title="Discussions"
        description="Ask for help, exchange ideas, and make useful answers easy for the next member to find."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Start a discussion
          </Button>
        }
      />

      <Card className="mb-7 p-4 sm:p-5">
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitSearch}>
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder="Search discussions"
              aria-label="Search discussions"
            />
          </div>
          <Select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            className="sm:w-52"
            aria-label="Filter by discussion category"
          >
            <option value="">All categories</option>
            {DISCUSSION_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {discussionCategoryLabels[item]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Apply
          </Button>
          {(query || category) && (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </form>
      </Card>

      {threads.isPending ? (
        <LoadingState label="Loading discussions" cards={5} />
      ) : threads.isError ? (
        <ErrorState
          title="Discussions could not be loaded"
          description={threads.error instanceof Error ? threads.error.message : 'Please try again.'}
          onRetry={() => void threads.refetch()}
        />
      ) : threads.data.data.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="size-6" />}
          title="No discussions found"
          description={
            query || category
              ? 'Try another search or category.'
              : 'Start the first conversation and invite the community to share what they know.'
          }
          action={
            query || category ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Start a discussion
              </Button>
            )
          }
        />
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            {threads.data.meta.total} discussion{threads.data.meta.total === 1 ? '' : 's'}
          </p>
          <div className="space-y-4">
            {threads.data.data.map((thread) => (
              <Card key={thread.id} className="p-5 transition-colors hover:border-primary/40">
                <div className="flex items-start gap-4">
                  <UserAvatar
                    name={thread.author.fullName}
                    src={thread.author.avatarUrl}
                    className="size-10"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        {discussionCategoryLabels[
                          thread.category as keyof typeof discussionCategoryLabels
                        ] ?? thread.category}
                      </Badge>
                      {thread.pinned && (
                        <Badge variant="default">
                          <Pin className="size-3" />
                          Pinned
                        </Badge>
                      )}
                      {thread.locked && (
                        <Badge variant="muted">
                          <LockKeyhole className="size-3" />
                          Locked
                        </Badge>
                      )}
                    </div>
                    <Link
                      to={`/app/community/${thread.id}`}
                      className="mt-3 block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <h2 className="font-display text-lg font-semibold leading-snug hover:text-primary sm:text-xl">
                        {thread.title}
                      </h2>
                    </Link>
                    <p className="mt-2 line-clamp-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                      {thread.excerpt}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                      <p>
                        {thread.author.fullName} · {relativeTime(thread.lastActivityAt)}
                      </p>
                      <div className="flex items-center gap-4">
                        <Link
                          to={`/app/community/${thread.id}`}
                          className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary"
                        >
                          <MessageSquareText className="size-3.5" />
                          {thread.replyCount} repl{thread.replyCount === 1 ? 'y' : 'ies'}
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setReportThread(thread)}
                          aria-label={`Report discussion: ${thread.title}`}
                        >
                          <Flag className="size-3.5" />
                          Report
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <Pagination
            className="mt-9"
            page={threads.data.meta.page}
            totalPages={threads.data.meta.totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <CreateThreadDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        pending={create.isPending}
        error={create.error}
        onSubmit={(values) => create.mutate(values)}
      />
      <ReportThreadDialog
        thread={reportThread}
        onClose={() => setReportThread(null)}
        pending={report.isPending}
        error={report.error}
        onSubmit={(reason) => reportThread && report.mutate({ threadId: reportThread.id, reason })}
      />
    </>
  );
}

function CreateThreadDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  error: unknown;
  onSubmit: (values: { title: string; body: string; category: string }) => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<(typeof DISCUSSION_CATEGORIES)[number]>('GENERAL');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validation = createThreadSchema.safeParse({ title, body, category });
    if (!validation.success) {
      setErrors(
        Object.fromEntries(
          validation.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
        ),
      );
      return;
    }
    setErrors(error instanceof ApiError ? fieldErrors(error) : {});
    onSubmit(validation.data);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          onOpenChange(next);
          if (!next) {
            setErrors({});
            setTitle('');
            setBody('');
            setCategory('GENERAL');
          }
        }
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Start a discussion</DialogTitle>
          <DialogDescription>
            Share enough context for members to give a useful answer.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5" noValidate>
          {error instanceof ApiError && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error.message}
            </p>
          )}
          <FormField
            label="Title"
            htmlFor="thread-title"
            required
            error={errors.title}
            hint={`${title.length}/140`}
          >
            <Input
              id="thread-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={5}
              maxLength={140}
              placeholder="What do you want to discuss?"
              aria-invalid={Boolean(errors.title)}
            />
          </FormField>
          <FormField label="Category" htmlFor="thread-category" required error={errors.category}>
            <Select
              id="thread-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as typeof category)}
            >
              {DISCUSSION_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {discussionCategoryLabels[item]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Details"
            htmlFor="thread-body"
            required
            error={errors.body}
            hint={`${body.length}/10,000`}
          >
            <Textarea
              id="thread-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              required
              minLength={20}
              maxLength={10000}
              rows={7}
              placeholder="Include what you have tried, relevant context, and the outcome you need."
              aria-invalid={Boolean(errors.body)}
            />
          </FormField>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Post discussion
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReportThreadDialog({
  thread,
  onClose,
  pending,
  error,
  onSubmit,
}: {
  thread: DiscussionListItem | null;
  onClose: () => void;
  pending: boolean;
  error: unknown;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog
      open={Boolean(thread)}
      onOpenChange={(open) => {
        if (!open && !pending) {
          onClose();
          setReason('');
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report discussion</DialogTitle>
          <DialogDescription>{thread?.title}. Tell moderators what needs review.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(reason.trim());
          }}
        >
          {error instanceof ApiError && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error.message}
            </p>
          )}
          <FormField label="Reason" htmlFor="thread-report-reason" required>
            <Textarea
              id="thread-report-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
              minLength={10}
              maxLength={500}
              rows={4}
              placeholder="Explain the concern in at least 10 characters."
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              loading={pending}
              disabled={reason.trim().length < 10}
            >
              Submit report
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
