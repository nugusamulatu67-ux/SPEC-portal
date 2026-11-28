import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  FileCheck2,
  Flag,
  FolderKanban,
  Inbox,
  Mail,
  RefreshCw,
  UserCheck,
  UsersRound,
  UserRoundX,
  type LucideIcon,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDateTime, formatMonth } from '@/lib/format';
import type { AdminOverview } from '@/types/models';

const tooltipStyle = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '12px',
  color: 'hsl(var(--foreground))',
  fontSize: '12px',
};

function humanize(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  to,
}: {
  label: string;
  value: number;
  detail: string;
  icon: LucideIcon;
  to?: string;
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-4">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        {to && <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />}
      </div>
      <p className="mt-5 text-3xl font-bold tracking-tight">{value.toLocaleString()}</p>
      <p className="mt-1 text-sm font-semibold">{label}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>
    </>
  );

  return to ? (
    <Link
      to={to}
      className="surface surface-hover block p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={`${label}: ${value}. ${detail} Open ${label.toLowerCase()}.`}
    >
      {content}
    </Link>
  ) : (
    <Card className="p-5">{content}</Card>
  );
}

function ChartCard({
  title,
  description,
  children,
  isEmpty,
  emptyMessage,
  className,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  isEmpty: boolean;
  emptyMessage: string;
  className?: string;
  footer?: ReactNode;
}) {
  return (
    <Card className={`min-w-0 p-5 sm:p-6 ${className ?? ''}`}>
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      {isEmpty ? (
        <div className="mt-6 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-5 text-center">
          <Inbox className="size-7 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium">No chart data yet</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div
          className="mt-6 h-[300px] w-full"
          role="img"
          aria-label={`${title}. ${description} Data is also listed in the page's accessible chart summaries.`}
        >
          {children}
        </div>
      )}
      {footer}
    </Card>
  );
}

export default function AdminDashboardPage() {
  const { hasPermission } = useAuth();
  const canView = hasPermission('reports:view');
  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<{ data: AdminOverview }>('/api/admin/overview'),
    enabled: canView,
  });

  const overview = overviewQuery.data?.data;
  const seo = (
    <Seo
      title="Admin dashboard"
      description="Private SPEC administration overview for memberships, events, projects, and club activity."
      noIndex
    />
  );

  if (!canView) {
    return (
      <AccessState
        title="Reports permission required"
        description="Your account can access the admin portal but cannot view club reports. Ask a super administrator for the reports:view permission."
      />
    );
  }

  if (overviewQuery.isPending) {
    return (
      <div className="space-y-6">
        {seo}
        <LoadingState label="Loading club overview" cards={4} />
      </div>
    );
  }
  if (overviewQuery.isError || !overview) {
    return (
      <div className="space-y-6">
        {seo}
        <ErrorState
          title="Overview unavailable"
          description={
            overviewQuery.error instanceof ApiError
              ? overviewQuery.error.message
              : 'The club overview could not be loaded. Please try again.'
          }
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  const { summary, charts, recentActivity } = overview;
  const trendData = charts.memberSignups.map((row, index) => ({
    month: row.month,
    memberSignups: row.count,
    eventRegistrations: charts.eventRegistrations[index]?.count ?? 0,
  }));
  const trendTotal = trendData.reduce(
    (total, row) => total + row.memberSignups + row.eventRegistrations,
    0,
  );

  return (
    <div className="space-y-6">
      {seo}
      <PageHeader
        eyebrow="Club administration"
        title="Overview"
        description="A live snapshot of SPEC membership, programs, and recent administration activity."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/admin/reports">
                Reports <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => void overviewQuery.refetch()}
              loading={overviewQuery.isFetching}
            >
              <RefreshCw aria-hidden="true" /> Refresh
            </Button>
          </>
        }
      />

      <section aria-labelledby="key-metrics">
        <h2 id="key-metrics" className="sr-only">
          Key metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Approved members"
            value={summary.approvedMembers}
            detail="Approved membership and active account"
            icon={UserCheck}
            to={hasPermission('members:manage') ? '/admin/members' : undefined}
          />
          <MetricCard
            label="Pending applications"
            value={summary.pendingApplications}
            detail="Membership applications awaiting review"
            icon={FileCheck2}
            to={hasPermission('membership:review') ? '/admin/applications' : undefined}
          />
          <MetricCard
            label="Active projects"
            value={summary.activeProjects}
            detail="Projects recruiting or in progress"
            icon={FolderKanban}
            to={hasPermission('projects:manage') ? '/admin/projects' : undefined}
          />
          <MetricCard
            label="Upcoming events"
            value={summary.upcomingEvents}
            detail="Published events that have not started"
            icon={CalendarDays}
            to={hasPermission('events:manage') ? '/admin/events' : undefined}
          />
        </div>
      </section>

      <div
        className={`grid gap-5 ${hasPermission('audit:view') ? 'xl:grid-cols-[1.45fr_1fr]' : 'xl:grid-cols-1'}`}
      >
        <ChartCard
          title="Member signups & event registrations"
          description="Monthly totals for the last six calendar months, including the current month."
          isEmpty={trendTotal === 0}
          emptyMessage="No member signups or event registrations have been recorded in this six-month window."
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="memberSignupFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="registrationFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--secondary))" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="hsl(var(--secondary))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="month"
                tickFormatter={formatMonth}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={{ color: 'hsl(var(--foreground))', marginBottom: 4 }}
                labelFormatter={(value) => formatMonth(String(value))}
              />
              <Area
                type="monotone"
                dataKey="memberSignups"
                name="Member signups"
                stroke="hsl(var(--primary))"
                strokeWidth={2.5}
                fill="url(#memberSignupFill)"
              />
              <Area
                type="monotone"
                dataKey="eventRegistrations"
                name="Event registrations"
                stroke="hsl(var(--secondary))"
                strokeWidth={2.5}
                fill="url(#registrationFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {hasPermission('audit:view') && (
          <Card className="min-w-0 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold tracking-tight">
                Recent audit activity
              </h2>
              <Activity className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              The ten most recent recorded actions.
            </p>
            {recentActivity.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-border px-4 py-10 text-center">
                <Inbox className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium">No activity recorded</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Administrative actions will appear here.
                </p>
              </div>
            ) : (
              <ol className="mt-5 divide-y divide-border">
                {recentActivity.map((entry) => (
                  <li key={entry.id} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                    <span
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-primary ring-4 ring-primary/10"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-snug">{humanize(entry.action)}</p>
                      <p
                        className="mt-1 truncate text-xs text-muted-foreground"
                        title={entry.targetId ?? entry.targetType}
                      >
                        {entry.actor?.fullName ?? 'System'} · {humanize(entry.targetType)}
                      </p>
                      <time
                        dateTime={entry.createdAt}
                        className="mt-1 block text-[11px] text-muted-foreground"
                      >
                        {formatDateTime(entry.createdAt)}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <Button variant="ghost" size="sm" className="mt-4 -mb-2" asChild>
              <Link to="/admin/audit">
                Open full audit log <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          </Card>
        )}
      </div>

      <section aria-labelledby="club-metrics">
        <h2 id="club-metrics" className="sr-only">
          Additional club metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Total accounts"
            value={summary.totalMembers}
            detail="All registered accounts"
            icon={UsersRound}
          />
          <MetricCard
            label="Suspended accounts"
            value={summary.suspendedMembers}
            detail="Accounts currently suspended"
            icon={UserRoundX}
          />
          <MetricCard
            label="Completed projects"
            value={summary.completedProjects}
            detail="Projects marked completed"
            icon={FolderKanban}
          />
          <MetricCard
            label="Upcoming registrations"
            value={summary.upcomingRegistrations}
            detail="Registered or waitlisted for upcoming published events"
            icon={CalendarDays}
          />
          <MetricCard
            label="Published resources"
            value={summary.publishedResources}
            detail="Learning resources available to members"
            icon={BookOpen}
          />
          <MetricCard
            label="Open reports"
            value={summary.openReports}
            detail="Community reports awaiting review"
            icon={Flag}
            to={hasPermission('discussions:moderate') ? '/admin/moderation' : undefined}
          />
          <MetricCard
            label="New contact messages"
            value={summary.newContactMessages}
            detail="Unread enquiries in the contact inbox"
            icon={Mail}
            to={hasPermission('contact:manage') ? '/admin/contact' : undefined}
          />
          <MetricCard
            label="Certificates issued"
            value={summary.certificatesIssued}
            detail="Issued certificates that have not been revoked"
            icon={Award}
          />
        </div>
      </section>

      <section aria-labelledby="distributions" className="space-y-4">
        <div>
          <h2 id="distributions" className="font-display text-xl font-semibold tracking-tight">
            Club distributions
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Current records across all projects and events.
          </p>
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <ChartCard
            title="Projects by status"
            description="Project counts by current workflow status."
            isEmpty={charts.projectsByStatus.length === 0}
            emptyMessage="No projects have been created yet."
            footer={
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {charts.projectsByStatus.map((row) => (
                  <div
                    key={row.status}
                    className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
                  >
                    <dt className="truncate text-muted-foreground">{humanize(row.status)}</dt>
                    <dd className="font-semibold">{row.count}</dd>
                  </div>
                ))}
              </dl>
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.projectsByStatus}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="status"
                  width={100}
                  tickFormatter={humanize}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: 'hsl(var(--muted) / 0.45)' }}
                />
                <Bar
                  dataKey="count"
                  name="Projects"
                  fill="hsl(var(--primary))"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={22}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Events by type"
            description="Event counts across every event format."
            isEmpty={charts.eventsByType.length === 0}
            emptyMessage="No events have been created yet."
            footer={
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {charts.eventsByType.map((row) => (
                  <div
                    key={row.type}
                    className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
                  >
                    <dt className="truncate text-muted-foreground">{humanize(row.type)}</dt>
                    <dd className="font-semibold">{row.count}</dd>
                  </div>
                ))}
              </dl>
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.eventsByType}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="type"
                  width={112}
                  tickFormatter={humanize}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: 'hsl(var(--muted) / 0.45)' }}
                />
                <Bar
                  dataKey="count"
                  name="Events"
                  fill="hsl(var(--secondary))"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={22}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </section>

      <details className="surface p-5">
        <summary className="cursor-pointer text-sm font-semibold">
          View six-month chart data
        </summary>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Monthly member signups and event registrations for the last six months
            </caption>
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="py-2 pr-4">
                  Month
                </th>
                <th scope="col" className="py-2 pr-4">
                  Member signups
                </th>
                <th scope="col" className="py-2">
                  Event registrations
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {trendData.map((row) => (
                <tr key={row.month}>
                  <th scope="row" className="py-2 pr-4 text-left font-medium">
                    {formatMonth(row.month)}
                  </th>
                  <td className="py-2 pr-4">{row.memberSignups}</td>
                  <td className="py-2">{row.eventRegistrations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function AccessState({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-6">
      <Seo title="Admin dashboard" noIndex />
      <PageHeader eyebrow="Club administration" title="Overview" />
      <EmptyState title={title} description={description} />
    </div>
  );
}
