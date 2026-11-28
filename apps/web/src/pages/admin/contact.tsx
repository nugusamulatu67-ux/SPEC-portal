import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CONTACT_STATUSES, contactStatusLabels, type ContactStatus } from '@spec/shared';
import {
  Archive,
  Check,
  Clipboard,
  Clock3,
  Inbox,
  Mail,
  MailOpen,
  RotateCcw,
  Search,
  UserRound,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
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
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDateTime, truncate } from '@/lib/format';
import type { PageMeta } from '@/types/models';

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactStatus;
  createdAt: string;
}

interface ContactMeta extends PageMeta {
  newCount: number;
}

const CONTACT_KEY = ['admin', 'contact'] as const;
const PAGE_SIZE = 10;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function ContactPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('contact:manage');
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ContactStatus>('NEW');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [nextStatus, setNextStatus] = useState<ContactStatus>('READ');

  const messagesQuery = useQuery({
    queryKey: [...CONTACT_KEY, 'list', status, page, query],
    queryFn: async () => {
      const params = new URLSearchParams({
        status,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (query) params.set('q', query);
      const response = await apiRequest<{ data: ContactMessage[]; meta: ContactMeta }>(
        `/api/admin/contact?${params}`,
      );
      return response;
    },
    enabled: canManage,
  });
  const statusMutation = useMutation({
    mutationFn: async ({ id, status: next }: { id: string; status: ContactStatus }) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/contact/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: next }),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setSelectedMessage(null);
      void queryClient.invalidateQueries({ queryKey: CONTACT_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The message status could not be updated.')),
  });

  const openMessage = (message: ContactMessage) => {
    setSelectedMessage(message);
    setNextStatus(
      message.status === 'NEW' ? 'READ' : message.status === 'READ' ? 'ARCHIVED' : 'NEW',
    );
  };
  const copyEmail = async () => {
    if (!selectedMessage) return;
    try {
      await navigator.clipboard.writeText(selectedMessage.email);
      toast.success('Email address copied.');
    } catch {
      toast.error(
        'The email address could not be copied. Select it from the message details instead.',
      );
    }
  };

  if (!canManage) {
    return (
      <>
        <Seo title="Admin · Contact Inbox" noIndex />
        <PageHeader
          eyebrow="Community"
          title="Contact inbox"
          description="Read and organize messages submitted through the public contact form."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the contact:manage permission.
          </p>
        </Card>
      </>
    );
  }

  const messages = messagesQuery.data?.data ?? [];
  const newCount = messagesQuery.data?.meta.newCount ?? 0;

  return (
    <>
      <Seo
        title="Admin · Contact Inbox"
        description="Review SPEC contact form submissions and manage inbox status."
        noIndex
      />
      <PageHeader
        eyebrow="Community"
        title="Contact inbox"
        description="Read messages and keep the inbox organized. Replies are not sent from this workspace."
        actions={
          <Badge variant={newCount > 0 ? 'warning' : 'outline'} className="h-9 px-4">
            <Mail className="size-3.5" />
            {newCount} new
          </Badge>
        }
      />

      <div
        className="mb-5 flex flex-wrap gap-2"
        role="group"
        aria-label="Filter messages by status"
      >
        {CONTACT_STATUSES.map((item) => (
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
            {item === 'NEW' && <Inbox className="size-4" />}
            {contactStatusLabels[item]}
            {item === 'NEW' && messagesQuery.data && (
              <Badge variant="secondary" className="ml-1">
                {newCount}
              </Badge>
            )}
          </Button>
        ))}
      </div>

      <Card className="mb-6 p-4">
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email or subject"
            aria-label="Search contact messages"
          />
          <Button type="submit" variant="outline" className="sm:shrink-0">
            <Search className="size-4" />
            Search
          </Button>
          {query && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearch('');
                setQuery('');
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
        </form>
      </Card>

      {messagesQuery.isLoading ? (
        <LoadingState label="Loading contact messages" cards={2} />
      ) : messagesQuery.isError ? (
        <ErrorState
          title="Messages could not be loaded"
          description={messageFor(messagesQuery.error, 'Check your connection and try again.')}
          onRetry={() => void messagesQuery.refetch()}
        />
      ) : messages.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-6" />}
          title={
            query
              ? 'No matching messages'
              : `No ${contactStatusLabels[status].toLowerCase()} messages`
          }
          description={
            query
              ? 'Try another name, email address or subject.'
              : `Messages marked ${contactStatusLabels[status].toLowerCase()} will appear here.`
          }
        />
      ) : (
        <div className="space-y-3">
          {messages.map((message) => (
            <Card key={message.id} className="group transition-colors hover:border-primary/40">
              <button
                type="button"
                onClick={() => openMessage(message)}
                className="flex w-full flex-col gap-4 p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-center"
              >
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {message.status === 'NEW' ? (
                    <Mail className="size-5" />
                  ) : (
                    <MailOpen className="size-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={message.status} />
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(message.createdAt)}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-lg font-semibold tracking-tight">
                    {message.subject}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {message.name} · {message.email}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {truncate(message.message, 180)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-primary sm:shrink-0">Read message</span>
              </button>
            </Card>
          ))}
        </div>
      )}

      {messagesQuery.data && (
        <Pagination
          className="mt-7"
          page={messagesQuery.data.meta.page}
          totalPages={messagesQuery.data.meta.totalPages}
          onPageChange={setPage}
        />
      )}

      <Dialog
        open={Boolean(selectedMessage)}
        onOpenChange={(next) => {
          if (!next && !statusMutation.isPending) setSelectedMessage(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedMessage?.subject}</DialogTitle>
            <DialogDescription>
              Contact form submission and stored message details.
            </DialogDescription>
          </DialogHeader>
          {selectedMessage && (
            <div className="space-y-5">
              <div className="grid gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <UserRound className="size-3.5" />
                    Sender
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-foreground">
                    {selectedMessage.name}
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Mail className="size-3.5" />
                    Email
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <p className="break-all text-sm font-medium text-foreground">
                      {selectedMessage.email}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => void copyEmail()}
                    >
                      <Clipboard className="size-3.5" />
                      Copy
                    </Button>
                  </div>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Clock3 className="size-3.5" />
                    Received
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-foreground">
                    {formatDateTime(selectedMessage.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Status
                  </p>
                  <div className="mt-1.5">
                    <StatusBadge status={selectedMessage.status} />
                  </div>
                </div>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">Message</h3>
                <p className="mt-2 whitespace-pre-line rounded-xl border border-border bg-background/60 p-4 text-sm leading-relaxed text-foreground">
                  {selectedMessage.message}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <label
                  htmlFor="contact-next-status"
                  className="text-sm font-medium text-foreground"
                >
                  Update status
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Select
                    id="contact-next-status"
                    value={nextStatus}
                    onChange={(event) => setNextStatus(event.target.value as ContactStatus)}
                    disabled={statusMutation.isPending}
                  >
                    {CONTACT_STATUSES.map((item) => (
                      <option key={item} value={item}>
                        {contactStatusLabels[item]}
                      </option>
                    ))}
                  </Select>
                  <Button
                    onClick={() =>
                      statusMutation.mutate({ id: selectedMessage.id, status: nextStatus })
                    }
                    loading={statusMutation.isPending}
                    disabled={nextStatus === selectedMessage.status}
                  >
                    <Check className="size-4" />
                    Update status
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedMessage.status === 'NEW' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      statusMutation.mutate({ id: selectedMessage.id, status: 'READ' })
                    }
                    disabled={statusMutation.isPending}
                  >
                    <MailOpen className="size-4" />
                    Mark read
                  </Button>
                )}
                {selectedMessage.status !== 'ARCHIVED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      statusMutation.mutate({ id: selectedMessage.id, status: 'ARCHIVED' })
                    }
                    disabled={statusMutation.isPending}
                  >
                    <Archive className="size-4" />
                    Archive
                  </Button>
                )}
                {selectedMessage.status === 'ARCHIVED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => statusMutation.mutate({ id: selectedMessage.id, status: 'NEW' })}
                    disabled={statusMutation.isPending}
                  >
                    <RotateCcw className="size-4" />
                    Restore to new
                  </Button>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelectedMessage(null)}
              disabled={statusMutation.isPending}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
