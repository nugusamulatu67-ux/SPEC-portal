import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  CalendarCheck,
  Download,
  FileSpreadsheet,
  FolderCheck,
  Inbox,
  RefreshCw,
  TicketCheck,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  difficultyLabels,
  eventTypeLabels,
  projectStatusLabels,
  submissionStatusLabels,
  type Difficulty,
  type EventType,
  type ProjectStatus,
  type SubmissionStatus,
} from '@spec/shared';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatMonth } from '@/lib/format';

interface MonthCount {
  month: string;
  count: number;
}

interface AdminReportData {
  months: number;
  series: {
    memberSignups: MonthCount[];
    eventRegistrations: MonthCount[];
    eventsCompleted: MonthCount[];
    projectsCompleted: MonthCount[];
    acceptedSubmissions: MonthCount[];
    lessonsCompleted: MonthCount[];
  };
  distributions: {
    projectsByStatus: { label: string; count: number }[];
    submissionsByStatus: { label: string; count: number }[];
    eventsByType: { label: string; count: number }[];
    tracksByDifficulty: { label: string; count: number }[];
  };
  totals: { certificatesIssued: number };
}

type ExportType = 'members' | 'events' | 'projects' | 'challenges';
type DistributionKey = keyof AdminReportData['distributions'];

const EXPORT_OPTIONS: { type: ExportType; label: string; description: string; filename: string }[] =
  [
    {
      type: 'members',
      label: 'Members',
      description: 'Names, emails, roles, student IDs, and joining dates',
      filename: 'spec-members.csv',
    },
    {
      type: 'events',
      label: 'Events',
      description: 'Event details, organizers, capacity, and attendance counts',
      filename: 'spec-events.csv',
    },
    {
      type: 'projects',
      label: 'Projects',
      description: 'Project status, leaders, technologies, and team sizes',
      filename: 'spec-projects.csv',
    },
    {
      type: 'challenges',
      label: 'Challenge submissions',
      description: 'Member names, challenge results, scores, and submission dates',
      filename: 'spec-challenge-submissions.csv',
    },
  ];

const tooltipStyle = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '12px',
  color: 'hsl(var(--foreground))',
  fontSize: '12px',
};

function sumSeries(series: MonthCount[]) {
  return series.reduce((total, row) => total + row.count, 0);
}

function humanize(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function distributionLabel(kind: DistributionKey, value: string) {
  if (kind === 'projectsByStatus')
    return projectStatusLabels[value as ProjectStatus] ?? humanize(value);
  if (kind === 'submissionsByStatus')
    return submissionStatusLabels[value as SubmissionStatus] ?? humanize(value);
  if (kind === 'eventsByType') return eventTypeLabels[value as EventType] ?? humanize(value);
  return difficultyLabels[value as Difficulty] ?? humanize(value);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function ChartCard({
  title,
  description,
  isEmpty,
  emptyMessage,
  children,
  footer,
}: {
  title: string;
  description: string;
  isEmpty: boolean;
  emptyMessage: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      {isEmpty ? (
        <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-5 text-center">
          <Inbox className="size-7 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium">No activity in this range</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 h-[300px] w-full" role="img" aria-label={`${title}. ${description}`}>
            {children}
          </div>
          {footer}
        </>
      )}
    </Card>
  );
}

function DistributionCard({
  kind,
  title,
  data,
}: {
  kind: DistributionKey;
  title: string;
  data: { label: string; count: number }[];
}) {
  const isEmpty = data.length === 0;
  return (
    <ChartCard
      title={title}
      description="Current counts across all records, not limited to the selected reporting range."
      isEmpty={isEmpty}
      emptyMessage={`No ${title.toLowerCase()} have been recorded.`}
      footer={
        <dl className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          {data.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
            >
              <dt className="truncate text-muted-foreground">
                {distributionLabel(kind, row.label)}
              </dt>
              <dd className="font-semibold">{row.count}</dd>
            </div>
          ))}
        </dl>
      }
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={118}
            tickFormatter={(value: string) => distributionLabel(kind, value)}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ fill: 'hsl(var(--muted) / 0.45)' }}
            formatter={(value) => [Number(value).toLocaleString(), 'Count']}
            labelFormatter={(value) => distributionLabel(kind, String(value))}
          />
          <Bar
            dataKey="count"
            name="Count"
            fill="hsl(var(--primary))"
            radius={[0, 6, 6, 0]}
            maxBarSize={22}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminReportsPage() {
  const { hasPermission } = useAuth();
  const canView = hasPermission('reports:view');
  const [months, setMonths] = useState(6);
  const reportsQuery = useQuery({
    queryKey: ['admin', 'reports', months],
    queryFn: () => apiRequest<{ data: AdminReportData }>(`/api/admin/reports?months=${months}`),
    enabled: canView,
  });

  const exportMutation = useMutation({
    mutationFn: async (type: ExportType) => {
      const csv = await apiRequest<string>(`/api/admin/reports/export?type=${type}`);
      return {
        csv,
        filename:
          EXPORT_OPTIONS.find((option) => option.type === type)?.filename ?? 'spec-report.csv',
      };
    },
    onSuccess: ({ csv, filename }) => {
      downloadCsv(csv, filename);
      toast.success(`Downloaded ${filename}`);
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'The export could not be downloaded. Please try again.'));
    },
  });

  const report = reportsQuery.data?.data;

  if (!canView) {
    return (
      <div className="space-y-6">
        <Seo title="Reports" description="Private SPEC reporting workspace." noIndex />
        <PageHeader eyebrow="Administration" title="Reports" />
        <EmptyState
          title="Reports permission required"
          description="Your account cannot view club reports. Ask a super administrator for the reports:view permission."
        />
      </div>
    );
  }

  if (reportsQuery.isPending) {
    return (
      <div className="space-y-6">
        <Seo title="Reports" description="Private SPEC reporting workspace." noIndex />
        <PageHeader
          eyebrow="Administration"
          title="Reports"
          description="Review real club activity and export authorized records."
        />
        <LoadingState label="Loading reports" cards={3} />
      </div>
    );
  }

  if (reportsQuery.isError || !report) {
    return (
      <div className="space-y-6">
        <Seo title="Reports" description="Private SPEC reporting workspace." noIndex />
        <PageHeader eyebrow="Administration" title="Reports" />
        <ErrorState
          title="Reports unavailable"
          description={errorMessage(
            reportsQuery.error,
            'The reporting data could not be loaded. Please try again.',
          )}
          onRetry={() => void reportsQuery.refetch()}
        />
      </div>
    );
  }

  const trendData = report.series.memberSignups.map((row, index) => ({
    month: row.month,
    memberSignups: row.count,
    eventRegistrations: report.series.eventRegistrations[index]?.count ?? 0,
  }));
  const activityData = report.series.acceptedSubmissions.map((row, index) => ({
    month: row.month,
    eventsCompleted: report.series.eventsCompleted[index]?.count ?? 0,
    projectsCompleted: report.series.projectsCompleted[index]?.count ?? 0,
    acceptedSubmissions: row.count,
    lessonsCompleted: report.series.lessonsCompleted[index]?.count ?? 0,
  }));
  const trendTotal =
    sumSeries(report.series.memberSignups) + sumSeries(report.series.eventRegistrations);
  const activityTotal =
    sumSeries(report.series.eventsCompleted) +
    sumSeries(report.series.projectsCompleted) +
    sumSeries(report.series.acceptedSubmissions) +
    sumSeries(report.series.lessonsCompleted);
  const tableData = trendData.map((row, index) => ({ ...row, ...activityData[index] }));

  const totals = [
    {
      label: 'Member signups',
      value: sumSeries(report.series.memberSignups),
      icon: UserPlus,
      detail: 'In selected range',
    },
    {
      label: 'Event registrations',
      value: sumSeries(report.series.eventRegistrations),
      icon: TicketCheck,
      detail: 'In selected range',
    },
    {
      label: 'Events completed',
      value: sumSeries(report.series.eventsCompleted),
      icon: CalendarCheck,
      detail: 'In selected range',
    },
    {
      label: 'Projects completed',
      value: sumSeries(report.series.projectsCompleted),
      icon: FolderCheck,
      detail: 'In selected range',
    },
    {
      label: 'Accepted submissions',
      value: sumSeries(report.series.acceptedSubmissions),
      icon: FileSpreadsheet,
      detail: 'In selected range',
    },
    {
      label: 'Lessons completed',
      value: sumSeries(report.series.lessonsCompleted),
      icon: Award,
      detail: 'In selected range',
    },
    {
      label: 'Certificates issued',
      value: report.totals.certificatesIssued,
      icon: Award,
      detail: 'All-time, excluding revoked',
    },
  ];

  return (
    <div className="space-y-6">
      <Seo
        title="Reports"
        description="Private SPEC activity reports and authorized data exports."
        noIndex
      />
      <PageHeader
        eyebrow="Administration"
        title="Reports"
        description={`Activity for the last ${report.months} calendar ${report.months === 1 ? 'month' : 'months'}, including the current month.`}
        actions={
          <Button
            variant="outline"
            onClick={() => void reportsQuery.refetch()}
            loading={reportsQuery.isFetching}
          >
            <RefreshCw aria-hidden="true" /> Refresh
          </Button>
        }
      />

      <section
        className="surface flex flex-col gap-4 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5"
        aria-label="Report range"
      >
        <div>
          <label htmlFor="report-months" className="mb-2 block text-sm font-medium">
            Reporting range
          </label>
          <Select
            id="report-months"
            value={months}
            onChange={(event) => setMonths(Number(event.target.value))}
            className="sm:w-52"
          >
            {Array.from({ length: 24 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>
                Last {value} {value === 1 ? 'month' : 'months'}
              </option>
            ))}
          </Select>
        </div>
        <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
          Monthly series use the selected range. Distribution charts and the certificate total cover
          all current records.
        </p>
      </section>

      <section aria-labelledby="report-totals">
        <h2 id="report-totals" className="sr-only">
          Report totals
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {totals.map(({ label, value, icon: Icon, detail }) => (
            <Card key={label} className="p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {detail}
                </span>
              </div>
              <p className="mt-5 text-3xl font-bold tracking-tight">{value.toLocaleString()}</p>
              <p className="mt-1 text-sm font-semibold">{label}</p>
            </Card>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard
          title="Member signups & event registrations"
          description="Monthly series for the selected reporting range."
          isEmpty={trendTotal === 0}
          emptyMessage="No signups or event registrations were recorded in this range."
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="reportMemberFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="reportRegistrationFill" x1="0" y1="0" x2="0" y2="1">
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
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="memberSignups"
                name="Member signups"
                stroke="hsl(var(--primary))"
                strokeWidth={2.5}
                fill="url(#reportMemberFill)"
              />
              <Area
                type="monotone"
                dataKey="eventRegistrations"
                name="Event registrations"
                stroke="hsl(var(--secondary))"
                strokeWidth={2.5}
                fill="url(#reportRegistrationFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Program activity"
          description="Completed events and projects, accepted submissions, and lesson completions."
          isEmpty={activityTotal === 0}
          emptyMessage="No program activity was recorded in this range."
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={activityData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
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
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="eventsCompleted"
                name="Events completed"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="projectsCompleted"
                name="Projects completed"
                stroke="hsl(var(--secondary))"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="acceptedSubmissions"
                name="Accepted submissions"
                stroke="hsl(var(--success))"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="lessonsCompleted"
                name="Lessons completed"
                stroke="hsl(var(--warning))"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <details className="surface p-5">
        <summary className="cursor-pointer text-sm font-semibold">View monthly report data</summary>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Monthly report series for the selected range</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="py-2 pr-4">
                  Month
                </th>
                <th scope="col" className="py-2 pr-4">
                  Signups
                </th>
                <th scope="col" className="py-2 pr-4">
                  Registrations
                </th>
                <th scope="col" className="py-2 pr-4">
                  Events completed
                </th>
                <th scope="col" className="py-2 pr-4">
                  Projects completed
                </th>
                <th scope="col" className="py-2 pr-4">
                  Accepted submissions
                </th>
                <th scope="col" className="py-2">
                  Lessons completed
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {tableData.map((row) => (
                <tr key={row.month}>
                  <th scope="row" className="py-2 pr-4 text-left font-medium">
                    {formatMonth(row.month)}
                  </th>
                  <td className="py-2 pr-4">{row.memberSignups}</td>
                  <td className="py-2 pr-4">{row.eventRegistrations}</td>
                  <td className="py-2 pr-4">{row.eventsCompleted}</td>
                  <td className="py-2 pr-4">{row.projectsCompleted}</td>
                  <td className="py-2 pr-4">{row.acceptedSubmissions}</td>
                  <td className="py-2">{row.lessonsCompleted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <section aria-labelledby="report-distributions" className="space-y-4">
        <div>
          <h2
            id="report-distributions"
            className="font-display text-xl font-semibold tracking-tight"
          >
            Distributions
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Current records by project status, submission status, event type, and track difficulty.
          </p>
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <DistributionCard
            kind="projectsByStatus"
            title="Projects by status"
            data={report.distributions.projectsByStatus}
          />
          <DistributionCard
            kind="submissionsByStatus"
            title="Submissions by status"
            data={report.distributions.submissionsByStatus}
          />
          <DistributionCard
            kind="eventsByType"
            title="Events by type"
            data={report.distributions.eventsByType}
          />
          <DistributionCard
            kind="tracksByDifficulty"
            title="Learning tracks by difficulty"
            data={report.distributions.tracksByDifficulty}
          />
        </div>
      </section>

      <section className="surface p-5 sm:p-6" aria-labelledby="report-exports">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="report-exports" className="font-display text-xl font-semibold tracking-tight">
              CSV exports
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Exports contain the full current record set, independent of the chart range.
            </p>
          </div>
          <Download className="size-5 shrink-0 text-primary" aria-hidden="true" />
        </div>
        <div
          className="mt-5 flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Exports contain personal data</p>
            <p className="mt-1 leading-relaxed">
              Files may include names, email addresses, student IDs, and activity records. Download
              only for authorized club administration and store or share files securely.
            </p>
          </div>
        </div>
        {exportMutation.isError && (
          <div
            className="mt-4 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive"
            role="alert"
          >
            {errorMessage(exportMutation.error, 'The export could not be downloaded.')}
          </div>
        )}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {EXPORT_OPTIONS.map((option) => (
            <button
              key={option.type}
              type="button"
              onClick={() => exportMutation.mutate(option.type)}
              disabled={exportMutation.isPending}
              className="flex items-start gap-3 rounded-xl border border-border bg-background/40 p-4 text-left transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  {exportMutation.isPending && exportMutation.variables === option.type
                    ? `Preparing ${option.label.toLowerCase()}…`
                    : `Export ${option.label.toLowerCase()}`}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {option.description}
                </span>
              </span>
              <Download
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
