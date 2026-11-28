import { useEffect, useState, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  CalendarDays,
  Check,
  ExternalLink,
  FolderKanban,
  Inbox,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trophy,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  canAssignRole,
  membershipLabels,
  MEMBERSHIP_STATUSES,
  ROLES,
  roleLabels,
  USER_STATUSES,
  userStatusLabels,
  type ApiList,
  type MembershipStatus,
  type Role,
  type UserStatus,
} from '@spec/shared';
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

interface AdminMemberDetail extends AdminMember {
  bio: string | null;
  skills: string[];
  languages: string[];
  interests: string[];
  experienceLevel: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  applications: {
    id: string;
    status: string;
    submittedAt: string;
    reviewedAt: string | null;
    decisionNote: string | null;
  }[];
  events: { id: string; slug: string; title: string; startsAt: string; status: string }[];
  projects: { id: string; slug: string; title: string; status: string; role: string }[];
  achievements: { title: string; awardedAt: string }[];
  certificates: { code: string; activity: string; issuedAt: string; revokedAt: string | null }[];
}

type MemberAction =
  | { kind: 'role'; memberId: string; role: Role; note: string }
  | { kind: 'suspension'; memberId: string; suspended: boolean; reason: string };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function safeExternalUrl(value: string | null) {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

function DetailSection({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-base font-semibold">{title}</h3>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
          {count}
        </span>
      </div>
      <div className="mt-4">
        {count === 0 ? (
          <p className="text-sm text-muted-foreground">No records to display.</p>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

function InfoItem({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm">{value || 'Not provided'}</dd>
    </div>
  );
}

export default function AdminMembersPage() {
  const { user, hasPermission } = useAuth();
  const canManage = hasPermission('members:manage');
  const canAssign = hasPermission('roles:assign');
  const canSuspend = hasPermission('members:suspend');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { id: selectedId } = useParams<{ id: string }>();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [membership, setMembership] = useState<MembershipStatus | ''>('');
  const [status, setStatus] = useState<UserStatus | ''>('');
  const [page, setPage] = useState(1);
  const [roleDraft, setRoleDraft] = useState<Role>('MEMBER');
  const [roleNote, setRoleNote] = useState('');
  const [suspensionReason, setSuspensionReason] = useState('');
  const [confirmAction, setConfirmAction] = useState<MemberAction | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const membersQuery = useQuery({
    queryKey: ['admin', 'members', { search, role, membership, status, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '12' });
      if (search) params.set('q', search);
      if (role) params.set('role', role);
      if (membership) params.set('membership', membership);
      if (status) params.set('status', status);
      return apiRequest<ApiList<AdminMember>>(`/api/admin/members?${params.toString()}`);
    },
    enabled: canManage,
    placeholderData: keepPreviousData,
  });

  const memberQuery = useQuery({
    queryKey: ['admin', 'members', 'detail', selectedId],
    queryFn: () =>
      apiRequest<{ data: AdminMemberDetail }>(
        `/api/admin/members/${encodeURIComponent(selectedId ?? '')}`,
      ),
    enabled: canManage && Boolean(selectedId),
  });

  const member = memberQuery.data?.data;
  const isSelf = Boolean(member && user?.id === member.id);
  const canManageTarget = Boolean(
    member &&
    (user?.role === 'SUPER_ADMIN' ||
      (user?.role === 'ADMIN' && (member.role === 'MEMBER' || member.role === 'EVENT_ORGANIZER'))),
  );
  const assignableRoles = user
    ? ROLES.filter((candidate) => canAssignRole(user.role, candidate))
    : [];

  const memberMutation = useMutation({
    mutationFn: async (action: MemberAction) => {
      const isRole = action.kind === 'role';
      const path = isRole
        ? `/api/admin/members/${encodeURIComponent(action.memberId)}/role`
        : `/api/admin/members/${encodeURIComponent(action.memberId)}/suspension`;
      const body = isRole
        ? { role: action.role, note: action.note }
        : { suspended: action.suspended, reason: action.reason };
      const response = await apiRequest<{ data: { message: string } }>(path, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      return response.data;
    },
    onSuccess: async (data, action) => {
      setConfirmAction(null);
      if (action.kind === 'role') setRoleDraft(action.role);
      toast.success(data.message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'members'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'applications'] }),
      ]);
    },
    onError: (error) => {
      toast.error(
        errorMessage(error, 'The member account could not be updated. Please try again.'),
      );
    },
  });

  useEffect(() => {
    if (member) setRoleDraft(member.role as Role);
  }, [member?.id, member?.role]);

  useEffect(() => {
    setRoleNote('');
    setSuspensionReason('');
    setConfirmAction(null);
    memberMutation.reset();
  }, [selectedId]);

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setRole('');
    setMembership('');
    setStatus('');
    setPage(1);
  };

  const members = membersQuery.data?.data ?? [];
  const meta = membersQuery.data?.meta;
  const githubUrl = safeExternalUrl(member?.githubUrl ?? null);
  const linkedinUrl = safeExternalUrl(member?.linkedinUrl ?? null);

  return (
    <div className="space-y-6">
      <Seo
        title="Member management"
        description="Private SPEC workspace for member records, roles, and account status."
        noIndex
      />
      <PageHeader
        eyebrow="People"
        title="Members"
        description="Search club accounts, inspect member context, and manage authorized role or suspension changes."
        actions={
          <Button
            variant="outline"
            onClick={() => void membersQuery.refetch()}
            loading={membersQuery.isFetching}
            disabled={!canManage}
          >
            <RefreshCw aria-hidden="true" /> Refresh
          </Button>
        }
      />

      {!canManage ? (
        <EmptyState
          title="Member management permission required"
          description="Your account cannot view or manage member records. Ask a super administrator for the members:manage permission."
        />
      ) : membersQuery.isPending ? (
        <LoadingState label="Loading member directory" cards={3} />
      ) : membersQuery.isError || !membersQuery.data ? (
        <ErrorState
          title="Members unavailable"
          description={errorMessage(
            membersQuery.error,
            'The member directory could not be loaded. Please try again.',
          )}
          onRetry={() => void membersQuery.refetch()}
        />
      ) : (
        <>
          <section className="surface p-4 sm:p-5" aria-label="Member filters">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <div className="sm:col-span-2 xl:col-span-1">
                <label htmlFor="member-search" className="mb-2 block text-sm font-medium">
                  Search members
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="member-search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Name, email, or student ID"
                    maxLength={120}
                    className="pl-10"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="member-role-filter" className="mb-2 block text-sm font-medium">
                  Role
                </label>
                <Select
                  id="member-role-filter"
                  value={role}
                  onChange={(event) => {
                    setRole(event.target.value as Role | '');
                    setPage(1);
                  }}
                >
                  <option value="">All roles</option>
                  {ROLES.map((candidate) => (
                    <option key={candidate} value={candidate}>
                      {roleLabels[candidate]}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label
                  htmlFor="member-membership-filter"
                  className="mb-2 block text-sm font-medium"
                >
                  Membership
                </label>
                <Select
                  id="member-membership-filter"
                  value={membership}
                  onChange={(event) => {
                    setMembership(event.target.value as MembershipStatus | '');
                    setPage(1);
                  }}
                >
                  <option value="">All memberships</option>
                  {MEMBERSHIP_STATUSES.map((candidate) => (
                    <option key={candidate} value={candidate}>
                      {membershipLabels[candidate]}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="member-status-filter" className="mb-2 block text-sm font-medium">
                  Account status
                </label>
                <Select
                  id="member-status-filter"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value as UserStatus | '');
                    setPage(1);
                  }}
                >
                  <option value="">All statuses</option>
                  {USER_STATUSES.map((candidate) => (
                    <option key={candidate} value={candidate}>
                      {userStatusLabels[candidate]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end">
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={resetFilters}
                  disabled={!searchInput && !role && !membership && !status}
                >
                  Clear filters
                </Button>
              </div>
            </div>
          </section>

          {members.length === 0 ? (
            <EmptyState
              icon={<Inbox className="size-6" aria-hidden="true" />}
              title="No members found"
              description="No accounts match these filters. Try another search or clear the filters."
              action={
                <Button variant="outline" onClick={resetFilters}>
                  Clear filters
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
                      meta?.total ?? members.length,
                    )}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-foreground">
                    {meta?.total ?? members.length}
                  </span>
                </p>
                {membersQuery.isFetching && <span role="status">Updating results…</span>}
              </div>
              <Table>
                <caption className="sr-only">
                  SPEC member directory with role, membership, account status, and student ID
                </caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Membership</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/members/${encodeURIComponent(entry.id)}`)}
                          className="text-left font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`View details for ${entry.fullName}`}
                        >
                          {entry.fullName}
                        </button>
                        <p className="mt-0.5 text-xs text-muted-foreground">{entry.email}</p>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">
                          {roleLabels[entry.role as Role] ?? entry.role}
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={entry.membershipStatus}
                          label={membershipLabels[entry.membershipStatus as MembershipStatus]}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={entry.status}
                          label={userStatusLabels[entry.status as UserStatus]}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs">{entry.studentId ?? '—'}</TableCell>
                      <TableCell>
                        <p className="text-sm">{entry.department ?? '—'}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {entry.academicYear ?? 'No academic year'}
                        </p>
                      </TableCell>
                      <TableCell>
                        <time dateTime={entry.createdAt} className="whitespace-nowrap text-sm">
                          {formatDate(entry.createdAt)}
                        </time>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/admin/members/${encodeURIComponent(entry.id)}`)}
                        >
                          <UserRound aria-hidden="true" /> Details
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
        open={canManage && Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) navigate('/admin/members');
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{member?.fullName ?? 'Member details'}</DialogTitle>
            <DialogDescription>
              {member
                ? `${member.email} · Member since ${formatDate(member.createdAt)}`
                : 'Loading the selected member record.'}
            </DialogDescription>
          </DialogHeader>

          {memberQuery.isPending ? (
            <div className="space-y-4" role="status" aria-label="Loading member details">
              <div className="h-20 animate-pulse rounded-xl bg-muted" />
              <div className="h-40 animate-pulse rounded-xl bg-muted" />
              <div className="h-32 animate-pulse rounded-xl bg-muted" />
            </div>
          ) : memberQuery.isError || !member ? (
            <ErrorState
              title="Member details unavailable"
              description={errorMessage(
                memberQuery.error,
                'This member record could not be loaded.',
              )}
              onRetry={() => void memberQuery.refetch()}
            />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  status={member.role}
                  label={roleLabels[member.role as Role] ?? member.role}
                />
                <StatusBadge
                  status={member.membershipStatus}
                  label={membershipLabels[member.membershipStatus as MembershipStatus]}
                />
                <StatusBadge
                  status={member.status}
                  label={userStatusLabels[member.status as UserStatus]}
                />
                {member.emailVerified && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                    <Check className="size-3.5" aria-hidden="true" /> Email verified
                  </span>
                )}
              </div>

              <dl className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <InfoItem label="Student ID" value={member.studentId} />
                <InfoItem label="Department" value={member.department} />
                <InfoItem label="Academic year" value={member.academicYear} />
                <InfoItem
                  label="Experience level"
                  value={member.experienceLevel?.replaceAll('_', ' ') ?? null}
                />
                <InfoItem
                  label="Account status"
                  value={userStatusLabels[member.status as UserStatus] ?? member.status}
                />
                <InfoItem label="Email" value={member.email} />
              </dl>

              <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Bio
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {member.bio || 'No bio provided.'}
                  </p>
                </div>
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Skills
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {member.skills.length ? member.skills.join(' · ') : 'None provided'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Interests
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {member.interests.length ? member.interests.join(' · ') : 'None provided'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Languages
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {member.languages.length ? member.languages.join(' · ') : 'None provided'}
                    </p>
                  </div>
                </div>
              </div>

              {(githubUrl || linkedinUrl) && (
                <div className="flex flex-wrap gap-2">
                  {githubUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={githubUrl} target="_blank" rel="noopener noreferrer">
                        GitHub <ExternalLink aria-hidden="true" />
                      </a>
                    </Button>
                  )}
                  {linkedinUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={linkedinUrl} target="_blank" rel="noopener noreferrer">
                        LinkedIn <ExternalLink aria-hidden="true" />
                      </a>
                    </Button>
                  )}
                </div>
              )}

              {(canAssign || canSuspend) && (
                <section
                  className="rounded-xl border border-border p-4"
                  aria-labelledby="account-management"
                >
                  <div className="flex items-start gap-3">
                    <ShieldCheck
                      className="mt-0.5 size-5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 id="account-management" className="font-display text-base font-semibold">
                        Account management
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        Changes are permission-checked again by the server and recorded in the audit
                        log.
                      </p>
                    </div>
                  </div>

                  {isSelf ? (
                    <p className="mt-4 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
                      You cannot change your own role or suspend your own account.
                    </p>
                  ) : !canManageTarget ? (
                    <p className="mt-4 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
                      Only super administrators can modify other administrator accounts.
                    </p>
                  ) : (
                    <div className="mt-5 grid gap-5 lg:grid-cols-2">
                      {canAssign && (
                        <div className="space-y-3">
                          <div>
                            <label htmlFor="member-role" className="mb-2 block text-sm font-medium">
                              Club role
                            </label>
                            <Select
                              id="member-role"
                              value={roleDraft}
                              onChange={(event) => setRoleDraft(event.target.value as Role)}
                              disabled={memberMutation.isPending}
                            >
                              {assignableRoles.map((candidate) => (
                                <option key={candidate} value={candidate}>
                                  {roleLabels[candidate]}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div>
                            <label htmlFor="role-note" className="mb-2 block text-sm font-medium">
                              Role note{' '}
                              <span className="font-normal text-muted-foreground">(optional)</span>
                            </label>
                            <Input
                              id="role-note"
                              value={roleNote}
                              onChange={(event) => setRoleNote(event.target.value)}
                              maxLength={300}
                              placeholder="Context for the role change"
                              disabled={memberMutation.isPending}
                            />
                          </div>
                          <Button
                            size="sm"
                            disabled={roleDraft === member.role || assignableRoles.length === 0}
                            onClick={() =>
                              setConfirmAction({
                                kind: 'role',
                                memberId: member.id,
                                role: roleDraft,
                                note: roleNote.trim(),
                              })
                            }
                          >
                            Update role
                          </Button>
                        </div>
                      )}

                      {canSuspend && (
                        <div className="lg:border-l lg:border-border lg:pl-5">
                          <h4 className="text-sm font-medium">Account status</h4>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {member.status === 'ACTIVE'
                              ? 'Suspending immediately revokes all active sessions and prevents account access.'
                              : 'This account is suspended. Reactivation restores sign-in access.'}
                          </p>
                          <Button
                            className="mt-4"
                            size="sm"
                            variant={member.status === 'ACTIVE' ? 'destructive' : 'outline'}
                            disabled={memberMutation.isPending}
                            onClick={() => {
                              setSuspensionReason('');
                              setConfirmAction({
                                kind: 'suspension',
                                memberId: member.id,
                                suspended: member.status === 'ACTIVE',
                                reason: '',
                              });
                            }}
                          >
                            {member.status === 'ACTIVE' ? (
                              <Ban aria-hidden="true" />
                            ) : (
                              <RotateCcw aria-hidden="true" />
                            )}
                            {member.status === 'ACTIVE' ? 'Suspend account' : 'Reactivate account'}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <DetailSection title="Membership applications" count={member.applications.length}>
                  <ul className="space-y-3">
                    {member.applications.map((application) => (
                      <li
                        key={application.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 last:border-0 last:pb-0"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            Submitted {formatDate(application.submittedAt)}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {application.decisionNote || 'No decision note'}
                          </p>
                        </div>
                        <StatusBadge status={application.status} />
                      </li>
                    ))}
                  </ul>
                </DetailSection>

                <DetailSection title="Event registrations" count={member.events.length}>
                  <ul className="space-y-3">
                    {member.events.map((event) => (
                      <li
                        key={event.id}
                        className="flex items-start gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
                      >
                        <CalendarDays
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{event.title}</p>
                          <time
                            dateTime={event.startsAt}
                            className="mt-0.5 block text-xs text-muted-foreground"
                          >
                            {formatDateTime(event.startsAt)}
                          </time>
                        </div>
                        <StatusBadge status={event.status} />
                      </li>
                    ))}
                  </ul>
                </DetailSection>

                <DetailSection title="Projects" count={member.projects.length}>
                  <ul className="space-y-3">
                    {member.projects.map((project) => (
                      <li
                        key={project.id}
                        className="flex items-start gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
                      >
                        <FolderKanban
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{project.title}</p>
                          <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                            {project.role.replaceAll('_', ' ').toLowerCase()}
                          </p>
                        </div>
                        <StatusBadge status={project.status} />
                      </li>
                    ))}
                  </ul>
                </DetailSection>

                <DetailSection title="Achievements" count={member.achievements.length}>
                  <ul className="space-y-3">
                    {member.achievements.map((achievement) => (
                      <li
                        key={`${achievement.title}-${achievement.awardedAt}`}
                        className="flex items-start gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
                      >
                        <Trophy
                          className="mt-0.5 size-4 shrink-0 text-warning"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-medium">{achievement.title}</p>
                          <time
                            dateTime={achievement.awardedAt}
                            className="mt-0.5 block text-xs text-muted-foreground"
                          >
                            {formatDate(achievement.awardedAt)}
                          </time>
                        </div>
                      </li>
                    ))}
                  </ul>
                </DetailSection>
              </div>

              <DetailSection title="Certificates" count={member.certificates.length}>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {member.certificates.map((certificate) => (
                    <li key={certificate.code} className="rounded-lg border border-border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium">{certificate.activity}</p>
                          <p className="mt-1 font-mono text-xs text-muted-foreground">
                            {certificate.code}
                          </p>
                        </div>
                        <StatusBadge status={certificate.revokedAt ? 'REVOKED' : 'VALID'} />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Issued {formatDate(certificate.issuedAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              </DetailSection>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => navigate('/admin/members')}>
              Close details
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open && !memberMutation.isPending) setConfirmAction(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {confirmAction && member && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {confirmAction.kind === 'role'
                    ? `Change ${member.fullName}'s role?`
                    : confirmAction.suspended
                      ? `Suspend ${member.fullName}?`
                      : `Reactivate ${member.fullName}?`}
                </DialogTitle>
                <DialogDescription>
                  {confirmAction.kind === 'role'
                    ? `The new role will be ${roleLabels[confirmAction.role]}. The member will be notified and the change will be audited.`
                    : confirmAction.suspended
                      ? 'All active sessions will be revoked immediately. The member will not be able to sign in until reactivated.'
                      : 'The account will return to active status and the member will be able to sign in again.'}
                </DialogDescription>
              </DialogHeader>

              {confirmAction.kind === 'suspension' && confirmAction.suspended && (
                <div
                  className="flex gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive"
                  role="alert"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    This is a destructive account action. Confirm the member and impact before
                    continuing.
                  </p>
                </div>
              )}

              {confirmAction.kind === 'suspension' && (
                <div>
                  <label htmlFor="suspension-reason" className="mb-2 block text-sm font-medium">
                    Reason <span className="font-normal text-muted-foreground">(optional)</span>
                  </label>
                  <Textarea
                    id="suspension-reason"
                    value={suspensionReason}
                    onChange={(event) => setSuspensionReason(event.target.value)}
                    maxLength={300}
                    rows={4}
                    placeholder={
                      confirmAction.suspended ? 'Reason for suspension' : 'Context for reactivation'
                    }
                    disabled={memberMutation.isPending}
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                    {suspensionReason.length}/300 characters. Stored in the audit log.
                  </p>
                </div>
              )}

              {confirmAction.kind === 'role' && (
                <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm">
                  <p className="text-muted-foreground">Role change note</p>
                  <p className="mt-1">{confirmAction.note || 'No note provided.'}</p>
                </div>
              )}

              {memberMutation.isError && (
                <div
                  className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive"
                  role="alert"
                >
                  {errorMessage(
                    memberMutation.error,
                    'The account could not be updated. Please try again.',
                  )}
                </div>
              )}

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setConfirmAction(null)}
                  disabled={memberMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  variant={
                    confirmAction.kind === 'suspension' && confirmAction.suspended
                      ? 'destructive'
                      : 'default'
                  }
                  loading={memberMutation.isPending}
                  onClick={() =>
                    memberMutation.mutate(
                      confirmAction.kind === 'role'
                        ? confirmAction
                        : { ...confirmAction, reason: suspensionReason.trim() },
                    )
                  }
                >
                  {confirmAction.kind === 'suspension' && confirmAction.suspended ? (
                    <Ban aria-hidden="true" />
                  ) : (
                    <Check aria-hidden="true" />
                  )}
                  {confirmAction.kind === 'role'
                    ? 'Confirm role change'
                    : confirmAction.suspended
                      ? 'Confirm suspension'
                      : 'Confirm reactivation'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
