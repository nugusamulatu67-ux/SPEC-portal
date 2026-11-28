import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowUpRight, Bell, BellRing, Check, CheckCheck, Inbox, X } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDateTime, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { NotificationItem } from '@/types/models';

interface NotificationsResponse {
  data: NotificationItem[];
  meta: { unreadCount: number };
}

type NotificationFilter = 'all' | 'unread';
type ReadPayload = { ids: string[] } | { all: true };

function sameOriginPath(link: string | null): string | null {
  return link?.startsWith('/') && !link.startsWith('//') && !link.includes('\\') ? link : null;
}

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : fallback;
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [actionError, setActionError] = useState('');

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list', filter],
    queryFn: () => apiRequest<NotificationsResponse>('/api/notifications'),
  });

  const notifications = notificationsQuery.data?.data ?? [];
  const unreadCount = notificationsQuery.data?.meta.unreadCount ?? 0;
  const visibleNotifications = useMemo(
    () =>
      filter === 'unread'
        ? notifications.filter((notification) => !notification.readAt)
        : notifications,
    [filter, notifications],
  );

  const readMutation = useMutation({
    mutationFn: (payload: ReadPayload) =>
      apiRequest<{ data: { unreadCount: number } }>('/api/notifications/read', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async (_response, payload) => {
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      toast.success(
        'all' in payload ? 'All notifications marked as read.' : 'Notification marked as read.',
      );
    },
    onError: (error) => {
      const message = messageFor(error, 'We could not update the notification. Please try again.');
      setActionError(message);
      toast.error(message);
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ data: { message: string } }>(`/api/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      toast.success('Notification dismissed.');
    },
    onError: (error) => {
      const message = messageFor(error, 'We could not dismiss the notification. Please try again.');
      setActionError(message);
      toast.error(message);
    },
  });

  const readVariables = readMutation.variables;
  const isMarking = (notification: NotificationItem) =>
    Boolean(
      readMutation.isPending &&
      readVariables &&
      'ids' in readVariables &&
      readVariables.ids.includes(notification.id),
    );
  const isMarkingAll = Boolean(readMutation.isPending && readVariables && 'all' in readVariables);

  return (
    <div className="space-y-6">
      <Seo
        title="Notifications"
        description="Your SPEC membership, event, project, and learning notifications."
        noIndex
      />
      <PageHeader
        eyebrow="Updates"
        title="Notifications"
        description={
          notificationsQuery.isPending
            ? 'Loading your latest updates.'
            : unreadCount > 0
              ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'} across your account.`
              : 'You are all caught up.'
        }
        actions={
          <Button
            variant="outline"
            onClick={() => readMutation.mutate({ all: true })}
            loading={isMarkingAll}
            disabled={unreadCount === 0 || readMutation.isPending || dismissMutation.isPending}
          >
            <CheckCheck className="size-4" /> Mark all as read
          </Button>
        }
      />

      {actionError && (
        <div
          className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          {actionError}
        </div>
      )}

      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value === 'unread' ? 'unread' : 'all')}
      >
        <TabsList aria-label="Filter notifications">
          <TabsTrigger value="all">
            All{' '}
            <Badge variant="muted" className="ml-1">
              {notifications.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="unread">
            Unread{' '}
            <Badge variant="muted" className="ml-1">
              {unreadCount}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {notificationsQuery.isPending ? (
        <LoadingState label="Loading notifications" cards={3} />
      ) : notificationsQuery.isError ? (
        <ErrorState
          title="Notifications unavailable"
          description={
            notificationsQuery.error instanceof Error
              ? notificationsQuery.error.message
              : 'We could not load your notifications. Please try again.'
          }
          onRetry={() => void notificationsQuery.refetch()}
        />
      ) : visibleNotifications.length === 0 ? (
        <EmptyState
          icon={
            filter === 'unread' ? <CheckCheck className="size-6" /> : <Inbox className="size-6" />
          }
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? 'You have read every notification. Switch to all to revisit earlier updates.'
              : 'Membership, event, project, learning, and certificate updates will appear here.'
          }
          action={
            filter === 'unread' ? (
              <Button variant="outline" onClick={() => setFilter('all')}>
                Show all notifications
              </Button>
            ) : (
              <Button asChild>
                <Link to="/app">Back to dashboard</Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <ul
            className="divide-y divide-border"
            aria-label={`${filter === 'unread' ? 'Unread' : 'All'} notifications`}
          >
            {visibleNotifications.map((notification) => {
              const unread = !notification.readAt;
              const link = sameOriginPath(notification.link);
              const marking = isMarking(notification);
              const dismissing =
                dismissMutation.isPending && dismissMutation.variables === notification.id;
              return (
                <li
                  key={notification.id}
                  className={cn('p-5 transition-colors sm:p-6', unread && 'bg-primary/[0.035]')}
                >
                  <article
                    aria-labelledby={`notification-${notification.id}-title`}
                    className="flex flex-col gap-4 sm:flex-row sm:items-start"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={cn(
                          'mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-xl',
                          unread ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                        )}
                        aria-hidden="true"
                      >
                        {unread ? <BellRing className="size-4" /> : <Bell className="size-4" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{notification.type.replaceAll('_', ' ')}</Badge>
                          {unread ? (
                            <Badge variant="default">Unread</Badge>
                          ) : (
                            <Badge variant="muted">Read</Badge>
                          )}
                        </div>
                        {link ? (
                          <Link
                            to={link}
                            className="mt-3 block rounded font-display text-lg font-semibold leading-snug hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span id={`notification-${notification.id}-title`}>
                              {notification.title}
                            </span>
                            <ArrowUpRight className="ml-1 inline size-4" aria-hidden="true" />
                          </Link>
                        ) : (
                          <h2
                            id={`notification-${notification.id}-title`}
                            className="mt-3 font-display text-lg font-semibold leading-snug"
                          >
                            {notification.title}
                          </h2>
                        )}
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                          {notification.body}
                        </p>
                        <time
                          dateTime={notification.createdAt}
                          title={formatDateTime(notification.createdAt)}
                          className="mt-3 block text-xs text-muted-foreground"
                        >
                          {relativeTime(notification.createdAt)}
                        </time>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                      {unread && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => readMutation.mutate({ ids: [notification.id] })}
                          loading={marking}
                          disabled={readMutation.isPending || dismissMutation.isPending}
                          aria-label={`Mark ${notification.title} as read`}
                        >
                          <Check className="size-4" /> Mark read
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => dismissMutation.mutate(notification.id)}
                        loading={dismissing}
                        disabled={readMutation.isPending || dismissMutation.isPending}
                        aria-label={`Dismiss ${notification.title}`}
                      >
                        <X className="size-4" /> Dismiss
                      </Button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
