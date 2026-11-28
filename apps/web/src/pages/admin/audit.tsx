import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileJson, Inbox, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { roleLabels, type ApiList, type Role } from '@spec/shared';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { formatDateTime } from '@/lib/format';

interface AuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: unknown;
  createdAt: string;
  actor: { id: string; fullName: string; role: string } | null;
}

function humanize(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function AdminAuditPage() {
  const { hasPermission } = useAuth();
  const canView = hasPermission('audit:view');
  const [searchInput, setSearchInput] = useState('');
  const [actionInput, setActionInput] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const seo = (
    <Seo
      title="Audit log"
      description="Private super-administrator view of SPEC audit activity."
      noIndex
    />
  );

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setAction(actionInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [searchInput, actionInput]);

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit', { search, action, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (search) params.set('q', search);
      if (action) params.set('action', action);
      return apiRequest<ApiList<AuditEntry>>(`/api/admin/audit?${params.toString()}`);
    },
    enabled: canView,
    placeholderData: keepPreviousData,
  });

  const resetFilters = () => {
    setSearchInput('');
    setActionInput('');
    setSearch('');
    setAction('');
    setPage(1);
  };

  const entries = auditQuery.data?.data ?? [];
  const meta = auditQuery.data?.meta;
  const metadataText =
    selected?.metadata === null || selected?.metadata === undefined
      ? 'No metadata was recorded for this entry.'
      : JSON.stringify(selected.metadata, null, 2);

  return (
    <div className="space-y-6">
      {seo}
      <PageHeader
        eyebrow="Administration"
        title="Audit log"
        description="Read-only history of permission-sensitive actions across SPEC."
        actions={
          <>
            <Badge variant="outline" className="h-9 px-3">
              <ShieldCheck className="size-3.5" aria-hidden="true" /> Super admin
            </Badge>
            <Button
              variant="outline"
              onClick={() => void auditQuery.refetch()}
              loading={auditQuery.isFetching}
              disabled={!canView}
            >
              <RefreshCw aria-hidden="true" /> Refresh
            </Button>
          </>
        }
      />

      {!canView ? (
        <EmptyState
          icon={<ShieldCheck className="size-6" aria-hidden="true" />}
          title="Super-administrator access required"
          description="The audit log is restricted to accounts with the audit:view permission. Your access is also enforced by the server."
        />
      ) : auditQuery.isPending ? (
        <LoadingState label="Loading audit log" cards={3} />
      ) : auditQuery.isError || !auditQuery.data ? (
        <ErrorState
          title="Audit log unavailable"
          description={errorMessage(
            auditQuery.error,
            'Audit entries could not be loaded. Please try again.',
          )}
          onRetry={() => void auditQuery.refetch()}
        />
      ) : (
        <>
          <section className="surface p-4 sm:p-5" aria-label="Audit filters">
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <div>
                <label htmlFor="audit-search" className="mb-2 block text-sm font-medium">
                  Search activity
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="audit-search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Actor, target type, or action"
                    maxLength={120}
                    className="pl-10"
                    aria-describedby="audit-search-hint"
                  />
                </div>
                <p id="audit-search-hint" className="mt-2 text-xs text-muted-foreground">
                  Matches actor name, target type, or action.
                </p>
              </div>
              <div>
                <label htmlFor="audit-action" className="mb-2 block text-sm font-medium">
                  Action filter
                </label>
                <Input
                  id="audit-action"
                  value={actionInput}
                  onChange={(event) => setActionInput(event.target.value)}
                  placeholder="e.g. member.suspended"
                  maxLength={80}
                />
              </div>
              <Button
                variant="ghost"
                onClick={resetFilters}
                disabled={!searchInput && !actionInput}
              >
                <X aria-hidden="true" /> Clear filters
              </Button>
            </div>
          </section>

          {entries.length === 0 ? (
            <EmptyState
              icon={<Inbox className="size-6" aria-hidden="true" />}
              title="No audit entries found"
              description={
                search || action
                  ? 'No entries match these filters. Try a broader search.'
                  : 'No administrative actions have been recorded yet.'
              }
              action={
                search || action ? (
                  <Button variant="outline" onClick={resetFilters}>
                    Clear filters
                  </Button>
                ) : undefined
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
                    {((meta?.page ?? 1) - 1) * (meta?.pageSize ?? 20) + 1}–
                    {Math.min(
                      (meta?.page ?? 1) * (meta?.pageSize ?? 20),
                      meta?.total ?? entries.length,
                    )}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-foreground">
                    {meta?.total ?? entries.length}
                  </span>
                </p>
                {auditQuery.isFetching && <span role="status">Updating entries…</span>}
              </div>
              <Table>
                <caption className="sr-only">
                  Audit log entries with actor, action, target, timestamp, and metadata details
                </caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Metadata</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <time dateTime={entry.createdAt} className="whitespace-nowrap text-sm">
                          {formatDateTime(entry.createdAt)}
                        </time>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-foreground">
                          {entry.actor?.fullName ?? 'System'}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {entry.actor
                            ? (roleLabels[entry.actor.role as Role] ?? humanize(entry.actor.role))
                            : 'Automated action'}
                        </p>
                      </TableCell>
                      <TableCell>
                        <code className="rounded-md bg-muted px-2 py-1 text-xs text-foreground">
                          {entry.action}
                        </code>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">{humanize(entry.targetType)}</p>
                        {entry.targetId && (
                          <p
                            className="mt-0.5 max-w-44 truncate font-mono text-[11px] text-muted-foreground"
                            title={entry.targetId}
                          >
                            {entry.targetId}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        {entry.metadata === null || entry.metadata === undefined ? (
                          <span className="text-xs text-muted-foreground">None</span>
                        ) : (
                          <Badge variant="muted">JSON</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => setSelected(entry)}>
                          <FileJson aria-hidden="true" /> Details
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
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>Audit entry details</DialogTitle>
                <DialogDescription>
                  Recorded {formatDateTime(selected.createdAt)}. This record is read-only.
                </DialogDescription>
              </DialogHeader>

              <dl className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Entry ID
                  </dt>
                  <dd className="mt-1 break-all font-mono text-xs">{selected.id}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Action
                  </dt>
                  <dd className="mt-1">
                    <code className="text-xs">{selected.action}</code>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Actor
                  </dt>
                  <dd className="mt-1 text-sm">
                    {selected.actor?.fullName ?? 'System'}
                    {selected.actor
                      ? ` · ${roleLabels[selected.actor.role as Role] ?? humanize(selected.actor.role)}`
                      : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Target
                  </dt>
                  <dd className="mt-1 text-sm">
                    {humanize(selected.targetType)}
                    {selected.targetId ? ` · ${selected.targetId}` : ''}
                  </dd>
                </div>
              </dl>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">Metadata</h3>
                  <Badge variant="muted">Read-only JSON</Badge>
                </div>
                <pre
                  tabIndex={0}
                  aria-label="Audit entry metadata as formatted JSON"
                  className="max-h-80 overflow-auto rounded-xl border border-border bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {metadataText}
                </pre>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Close details
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
