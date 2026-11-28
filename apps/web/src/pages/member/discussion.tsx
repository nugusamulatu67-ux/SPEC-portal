import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Flag,
  LockKeyhole,
  MessageSquareText,
  Pin,
  Send,
  Trash2,
  UnlockKeyhole,
} from 'lucide-react';
import {
  createReplySchema,
  DISCUSSION_CATEGORIES,
  discussionCategoryLabels,
  updateThreadSchema,
} from '@spec/shared';
import { toast } from 'sonner';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, FormField, LoadingState } from '@/components/common';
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
import { Select } from '@/components/ui/select';
import { UserAvatar } from '@/components/ui/avatar';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { formatDate, relativeTime } from '@/lib/format';
import type { DiscussionDetail } from '@/types/models';

type ReportTarget = { type: 'THREAD' | 'REPLY'; id: string; title: string };
type DeleteTarget = { type: 'THREAD' | 'REPLY'; id: string; title: string };
type ThreadEditInput = { title?: string; body?: string; category?: string };

export default function DiscussionPage() {
  const { threadId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const thread = useQuery({
    queryKey: ['discussions', 'thread', threadId],
    queryFn: () =>
      apiRequest<{ data: DiscussionDetail }>(
        `/api/discussions/threads/${encodeURIComponent(threadId)}`,
      ).then((response) => response.data),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['discussions', 'thread', threadId] });
    void queryClient.invalidateQueries({ queryKey: ['discussions', 'threads'] });
  };

  const postReply = useMutation({
    mutationFn: (body: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/discussions/threads/${encodeURIComponent(threadId)}/replies`,
        { method: 'POST', body: JSON.stringify({ body }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setReply('');
      setReplyError('');
      invalidate();
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        setReplyError(fieldErrors(error).body ?? error.message);
      } else setReplyError('Your reply could not be posted.');
    },
  });

  const editThread = useMutation({
    mutationFn: (values: ThreadEditInput) =>
      apiRequest<{ data: { message: string } }>(
        `/api/discussions/threads/${encodeURIComponent(threadId)}`,
        { method: 'PATCH', body: JSON.stringify(values) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setEditOpen(false);
      invalidate();
    },
  });

  const deleteThread = useMutation({
    mutationFn: () =>
      apiRequest<{ data: { message: string } }>(
        `/api/discussions/threads/${encodeURIComponent(threadId)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      void queryClient.invalidateQueries({ queryKey: ['discussions'] });
      navigate('/app/community');
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : 'The discussion could not be deleted.',
      ),
  });

  const deleteReply = useMutation({
    mutationFn: (replyId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/discussions/replies/${encodeURIComponent(replyId)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setDeleteTarget(null);
      invalidate();
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'The reply could not be deleted.'),
  });

  const markAnswer = useMutation({
    mutationFn: (replyId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/discussions/threads/${encodeURIComponent(threadId)}/answers`,
        { method: 'POST', body: JSON.stringify({ replyId }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      invalidate();
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'The answer could not be updated.'),
  });

  const moderate = useMutation({
    mutationFn: (values: { pinned?: boolean; locked?: boolean }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/discussions/threads/${encodeURIComponent(threadId)}/moderation`,
        { method: 'POST', body: JSON.stringify(values) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      invalidate();
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : 'Moderation settings could not be updated.',
      ),
  });

  const report = useMutation({
    mutationFn: ({ target, reason }: { target: ReportTarget; reason: string }) =>
      apiRequest<{ data: { message: string } }>('/api/discussions/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType: target.type, targetId: target.id, reason }),
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setReportTarget(null);
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'The report could not be submitted.'),
  });

  if (thread.isPending)
    return (
      <>
        <Seo title="Discussion" noIndex />
        <LoadingState label="Loading discussion" cards={2} />
      </>
    );
  if (thread.isError || !thread.data)
    return (
      <>
        <Seo title="Discussion" noIndex />
        <ErrorState
          title="Discussion not available"
          description={thread.error instanceof Error ? thread.error.message : 'Please try again.'}
          onRetry={() => void thread.refetch()}
        />
      </>
    );

  const data = thread.data;
  const isOwner = data.author.id === user?.id;
  const canDelete = isOwner || data.permissions.canModerate;
  const submitReply = (event: FormEvent) => {
    event.preventDefault();
    const validation = createReplySchema.safeParse({ body: reply });
    if (!validation.success) {
      setReplyError(validation.error.issues[0]?.message ?? 'Add a valid reply.');
      return;
    }
    setReplyError('');
    postReply.mutate(validation.data.body);
  };
  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'THREAD') deleteThread.mutate();
    else deleteReply.mutate(deleteTarget.id);
  };

  return (
    <>
      <Seo title={data.title} description={data.body.slice(0, 180)} noIndex />
      <Link
        to="/app/community"
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to discussions
      </Link>
      <Card className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {discussionCategoryLabels[data.category as keyof typeof discussionCategoryLabels] ??
              data.category}
          </Badge>
          {data.pinned && (
            <Badge variant="default">
              <Pin className="size-3" />
              Pinned
            </Badge>
          )}
          {data.locked && (
            <Badge variant="muted">
              <LockKeyhole className="size-3" />
              Locked
            </Badge>
          )}
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {data.title}
        </h1>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserAvatar name={data.author.fullName} src={data.author.avatarUrl} />
            <div>
              <p className="text-sm font-semibold">{data.author.fullName}</p>
              <p className="text-xs text-muted-foreground">
                {data.author.department ?? 'SPEC member'} · {relativeTime(data.createdAt)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.permissions.canEdit && (
              <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Edit3 className="size-4" />
                Edit
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setReportTarget({ type: 'THREAD', id: data.id, title: data.title })}
            >
              <Flag className="size-4" />
              Report
            </Button>
            {canDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => setDeleteTarget({ type: 'THREAD', id: data.id, title: data.title })}
              >
                <Trash2 className="size-4" />
                Delete
              </Button>
            )}
          </div>
        </div>
        <p className="mt-7 whitespace-pre-wrap break-words text-[15px] leading-7 text-foreground/90">
          {data.body}
        </p>
        {data.updatedAt !== data.createdAt && (
          <p className="mt-4 text-xs text-muted-foreground">Edited {formatDate(data.updatedAt)}</p>
        )}

        {data.permissions.canModerate && (
          <div className="mt-7 flex flex-wrap gap-2 border-t border-border pt-5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={moderate.isPending && moderate.variables?.pinned !== undefined}
              disabled={moderate.isPending}
              onClick={() => moderate.mutate({ pinned: !data.pinned })}
            >
              <Pin className="size-4" />
              {data.pinned ? 'Unpin' : 'Pin discussion'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={moderate.isPending && moderate.variables?.locked !== undefined}
              disabled={moderate.isPending}
              onClick={() => moderate.mutate({ locked: !data.locked })}
            >
              {data.locked ? (
                <UnlockKeyhole className="size-4" />
              ) : (
                <LockKeyhole className="size-4" />
              )}
              {data.locked ? 'Unlock' : 'Lock discussion'}
            </Button>
          </div>
        )}
      </Card>

      <section className="mt-8" aria-labelledby="replies-heading">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="replies-heading" className="font-display text-2xl font-semibold">
            {data.replies.length} {data.replies.length === 1 ? 'reply' : 'replies'}
          </h2>
          <MessageSquareText className="size-5 text-primary" />
        </div>
        {data.replies.length === 0 ? (
          <EmptyState
            icon={<MessageSquareText className="size-6" />}
            title="No replies yet"
            description={
              data.permissions.canReply
                ? 'Share a helpful response to get the conversation started.'
                : 'This discussion is locked, so no new replies can be added.'
            }
          />
        ) : (
          <div className="space-y-4">
            {data.replies.map((item) => {
              const ownReply = item.author.id === user?.id;
              const canDeleteReply = ownReply || data.permissions.canModerate;
              return (
                <Card
                  key={item.id}
                  className={item.isAnswer ? 'border-success/35 bg-success/[0.04] p-5' : 'p-5'}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        name={item.author.fullName}
                        src={item.author.avatarUrl}
                        className="size-9"
                      />
                      <div>
                        <p className="text-sm font-semibold">{item.author.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          {relativeTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                    {item.isAnswer && (
                      <Badge variant="success">
                        <CheckCircle2 className="size-3.5" />
                        Accepted answer
                      </Badge>
                    )}
                  </div>
                  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-foreground/90">
                    {item.body}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                    {data.permissions.canMarkAnswer && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={markAnswer.isPending}
                        onClick={() => markAnswer.mutate(item.id)}
                      >
                        <CheckCircle2 className="size-4" />
                        {item.isAnswer ? 'Unmark answer' : 'Mark as answer'}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setReportTarget({
                          type: 'REPLY',
                          id: item.id,
                          title: `Reply by ${item.author.fullName}`,
                        })
                      }
                    >
                      <Flag className="size-4" />
                      Report
                    </Button>
                    {canDeleteReply && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'REPLY',
                            id: item.id,
                            title: `Reply by ${item.author.fullName}`,
                          })
                        }
                      >
                        <Trash2 className="size-4" />
                        Delete
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Card className="mt-7 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold">Add a reply</h2>
        {data.permissions.canReply ? (
          <form className="mt-4 space-y-3" onSubmit={submitReply} noValidate>
            <label htmlFor="discussion-reply" className="sr-only">
              Your reply
            </label>
            <Textarea
              id="discussion-reply"
              value={reply}
              onChange={(event) => {
                setReply(event.target.value);
                if (replyError) setReplyError('');
              }}
              required
              minLength={2}
              maxLength={5000}
              rows={5}
              placeholder="Add a clear, constructive response."
              aria-invalid={Boolean(replyError)}
              aria-describedby={replyError ? 'discussion-reply-error' : undefined}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p id="discussion-reply-error" className="text-xs font-medium text-destructive">
                {replyError || `${reply.length}/5,000 characters`}
              </p>
              <Button
                type="submit"
                loading={postReply.isPending}
                disabled={reply.trim().length < 2}
              >
                <Send className="size-4" />
                Post reply
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
            <LockKeyhole className="size-4 shrink-0" />
            This discussion is locked. Only moderators can add replies.
          </p>
        )}
      </Card>

      <EditThreadDialog
        thread={data}
        open={editOpen}
        onOpenChange={setEditOpen}
        pending={editThread.isPending}
        error={editThread.error}
        onSubmit={(values) => editThread.mutate(values)}
      />
      <ReportDialog
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        pending={report.isPending}
        error={report.error}
        onSubmit={(reason) => reportTarget && report.mutate({ target: reportTarget, reason })}
      />
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteReply.isPending && !deleteThread.isPending) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {deleteTarget?.type === 'THREAD' ? 'discussion' : 'reply'}?
            </DialogTitle>
            <DialogDescription>
              {deleteTarget?.title}. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteReply.isPending || deleteThread.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={deleteReply.isPending || deleteThread.isPending}
              onClick={confirmDelete}
            >
              <Trash2 className="size-4" />
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EditThreadDialog({
  thread,
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  thread: DiscussionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  error: unknown;
  onSubmit: (values: ThreadEditInput) => void;
}) {
  const [title, setTitle] = useState(thread.title);
  const [body, setBody] = useState(thread.body);
  const [category, setCategory] = useState(thread.category);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setTitle(thread.title);
      setBody(thread.body);
      setCategory(thread.category);
      setErrors({});
    }
  }, [open, thread.body, thread.category, thread.title]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validation = updateThreadSchema.safeParse({ title, body, category });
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
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit discussion</DialogTitle>
          <DialogDescription>
            Update the title, category, or details while preserving the conversation.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit} noValidate>
          {error instanceof ApiError && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error.message}
            </p>
          )}
          <FormField label="Title" htmlFor="edit-thread-title" required error={errors.title}>
            <Input
              id="edit-thread-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={5}
              maxLength={140}
              aria-invalid={Boolean(errors.title)}
            />
          </FormField>
          <FormField
            label="Category"
            htmlFor="edit-thread-category"
            required
            error={errors.category}
          >
            <Select
              id="edit-thread-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {DISCUSSION_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {discussionCategoryLabels[item]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Details" htmlFor="edit-thread-body" required error={errors.body}>
            <Textarea
              id="edit-thread-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              required
              minLength={20}
              maxLength={10000}
              rows={7}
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
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReportDialog({
  target,
  onClose,
  pending,
  error,
  onSubmit,
}: {
  target: ReportTarget | null;
  onClose: () => void;
  pending: boolean;
  error: unknown;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open && !pending) {
          onClose();
          setReason('');
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report content</DialogTitle>
          <DialogDescription>
            {target?.title}. Reports are reviewed privately by moderators.
          </DialogDescription>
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
          <FormField label="Reason" htmlFor="content-report-reason" required>
            <Textarea
              id="content-report-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
              minLength={10}
              maxLength={500}
              rows={4}
              placeholder="Explain what needs moderator attention."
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
