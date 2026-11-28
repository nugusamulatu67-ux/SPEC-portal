import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ExternalLink,
  FolderKanban,
  Github,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  PROJECT_STATUSES,
  PROJECT_VISIBILITIES,
  projectDecisionSchema,
  projectStatusLabels,
  projectStatusSchema,
  projectVisibilityLabels,
  type ProjectStatus,
  type ProjectVisibility,
} from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserAvatar } from '@/components/ui/avatar';
import { Pagination } from '@/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate, relativeTime } from '@/lib/format';
import { useAuth } from '@/features/auth/auth-provider';
import type { PageMeta, ProjectDetail, ProjectListItem } from '@/types/models';

const PAGE_SIZE = 10;

type AdminProjectDetail = Omit<ProjectDetail, 'myApplication'> & {
  applications: NonNullable<ProjectDetail['applications']>;
};

type SelectedProject = Pick<ProjectListItem, 'id' | 'title'>;
type DecisionStatus = 'APPROVED' | 'REJECTED';

interface RejectDecision {
  project: AdminProjectDetail;
  note: string;
}

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function queryString(values: Record<string, string | number>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    const text = String(value);
    if (text.trim()) params.set(key, text);
  }
  return params.toString();
}

function statusLabel(status: string) {
  return projectStatusLabels[status as ProjectStatus] ?? status.replaceAll('_', ' ');
}

function visibilityLabel(visibility: string) {
  return (
    projectVisibilityLabels[visibility as ProjectVisibility] ?? visibility.replaceAll('_', ' ')
  );
}

function safeExternalUrl(value: string | null | undefined) {
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) onCancel();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="inline-flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-5" />
          </span>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProjectManageDialog({
  project,
  canManage,
  canViewAudit,
  statusPending,
  decisionPending,
  onClose,
  onDecision,
  onStatus,
  onDelete,
}: {
  project: SelectedProject;
  canManage: boolean;
  canViewAudit: boolean;
  statusPending: boolean;
  decisionPending: boolean;
  onClose: () => void;
  onDecision: (project: AdminProjectDetail, status: DecisionStatus, note: string) => void;
  onStatus: (project: AdminProjectDetail, status: ProjectStatus) => void;
  onDelete: (project: AdminProjectDetail) => void;
}) {
  const detail = useQuery({
    queryKey: ['admin', 'project', project.id],
    queryFn: () =>
      apiRequest<{ data: AdminProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(project.id)}`,
      ).then((response) => response.data),
  });
  const [nextStatus, setNextStatus] = useState<ProjectStatus | ''>('');
  const [decisionNote, setDecisionNote] = useState('');
  const githubUrl = safeExternalUrl(detail.data?.githubUrl);
  const demoUrl = safeExternalUrl(detail.data?.demoUrl);

  useEffect(() => {
    setNextStatus('');
    setDecisionNote('');
  }, [detail.data?.status]);

  const submitDecision = (status: DecisionStatus) => {
    if (!detail.data) return;
    const parsed = projectDecisionSchema.safeParse({ status, note: decisionNote });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Check the review note.');
      return;
    }
    onDecision(detail.data, parsed.data.status, parsed.data.note ?? '');
  };

  return (
    <Dialog open onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{project.title}</DialogTitle>
          <DialogDescription>
            Review the proposal, inspect the team and applications, and manage the project
            lifecycle.
          </DialogDescription>
        </DialogHeader>
        {detail.isPending ? (
          <LoadingState label="Loading project proposal" cards={1} />
        ) : detail.isError || !detail.data ? (
          <ErrorState
            title="Project details unavailable"
            description={messageFor(detail.error, 'This project proposal could not be loaded.')}
            onRetry={() => void detail.refetch()}
          />
        ) : (
          <Tabs defaultValue="overview" className="min-w-0">
            <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1.5">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="team">Team</TabsTrigger>
              <TabsTrigger value="applications">
                Applications ({detail.data.applications.length})
              </TabsTrigger>
              <TabsTrigger value="review">Review & activity</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="min-w-0">
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={detail.data.status}
                    label={statusLabel(detail.data.status)}
                  />
                  <Badge variant="outline">{visibilityLabel(detail.data.visibility)}</Badge>
                  {detail.data.category && (
                    <Badge variant="secondary">{detail.data.category}</Badge>
                  )}
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold">{detail.data.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-muted-foreground">
                    {detail.data.summary}
                  </p>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-4">
                  <UserAvatar
                    name={detail.data.leader.fullName}
                    src={detail.data.leader.avatarUrl}
                  />
                  <div>
                    <p className="text-sm font-medium">{detail.data.leader.fullName}</p>
                    <p className="text-xs text-muted-foreground">Project leader</p>
                  </div>
                </div>
                <section>
                  <h3 className="text-sm font-semibold">Project description</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {detail.data.description}
                  </p>
                </section>
                <div className="grid gap-6 sm:grid-cols-2">
                  <section>
                    <h3 className="text-sm font-semibold">Technologies</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {detail.data.technologies.length ? (
                        detail.data.technologies.map((technology) => (
                          <Badge key={technology} variant="secondary">
                            {technology}
                          </Badge>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">No technologies listed.</p>
                      )}
                    </div>
                  </section>
                  <section>
                    <h3 className="text-sm font-semibold">Required skills</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {detail.data.requiredSkills.length ? (
                        detail.data.requiredSkills.map((skill) => (
                          <Badge key={skill} variant="outline">
                            {skill}
                          </Badge>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">No required skills listed.</p>
                      )}
                    </div>
                  </section>
                </div>
                {(githubUrl || demoUrl) && (
                  <div className="flex flex-wrap gap-2">
                    {githubUrl && (
                      <Button asChild variant="outline" size="sm">
                        <a href={githubUrl} target="_blank" rel="noreferrer noopener">
                          <Github className="size-4" /> Repository
                        </a>
                      </Button>
                    )}
                    {demoUrl && (
                      <Button asChild variant="outline" size="sm">
                        <a href={demoUrl} target="_blank" rel="noreferrer noopener">
                          <ExternalLink className="size-4" /> Live demo
                        </a>
                      </Button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Team
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {detail.data.counts.members}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Milestones
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {detail.data.counts.completedMilestones}/{detail.data.counts.milestones}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Tasks done
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {detail.data.counts.doneTasks}/{detail.data.counts.tasks}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Progress
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold text-primary">
                      {detail.data.progress}%
                    </p>
                  </Card>
                </div>

                {detail.data.status === 'PROPOSED' && canManage && (
                  <Card className="border-primary/25 bg-primary/5 p-5">
                    <div>
                      <h3 className="font-display text-lg font-semibold">Review proposal</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Approval moves the project to Recruiting. Rejection preserves it for the
                        review record.
                      </p>
                    </div>
                    <FormField
                      label="Review note"
                      htmlFor="project-decision-note"
                      className="mt-4"
                      hint={`${decisionNote.length}/500`}
                      error={
                        decisionNote.length > 500
                          ? 'Review notes cannot exceed 500 characters.'
                          : undefined
                      }
                    >
                      <Textarea
                        id="project-decision-note"
                        value={decisionNote}
                        onChange={(changeEvent) => setDecisionNote(changeEvent.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder="Optional context for the project leader"
                      />
                    </FormField>
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <Button
                        variant="outline"
                        className="text-destructive hover:text-destructive"
                        onClick={() => submitDecision('REJECTED')}
                        loading={decisionPending}
                      >
                        <X className="size-4" /> Reject proposal
                      </Button>
                      <Button onClick={() => submitDecision('APPROVED')} loading={decisionPending}>
                        <Check className="size-4" /> Approve proposal
                      </Button>
                    </div>
                  </Card>
                )}
                {detail.data.status === 'PROPOSED' && !canManage && (
                  <p className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                    You do not have permission to review this proposal.
                  </p>
                )}

                {canManage && (
                  <div className="space-y-4 border-t border-border pt-5">
                    <div>
                      <h3 className="text-sm font-semibold">Project status</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Status changes are recorded by the server. Completing or archiving a project
                        notifies its team.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Select
                        value={nextStatus || detail.data.status}
                        onChange={(changeEvent) =>
                          setNextStatus(changeEvent.target.value as ProjectStatus)
                        }
                        className="sm:max-w-56"
                        aria-label="Select project status"
                      >
                        {PROJECT_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {projectStatusLabels[status]}
                          </option>
                        ))}
                      </Select>
                      <Button
                        variant="outline"
                        loading={statusPending}
                        disabled={(nextStatus || detail.data.status) === detail.data.status}
                        onClick={() =>
                          onStatus(
                            detail.data!,
                            (nextStatus || detail.data!.status) as ProjectStatus,
                          )
                        }
                      >
                        Apply status
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                  <Button asChild variant="outline">
                    <Link to={`/app/projects/${detail.data.id}`}>
                      Member project management <ArrowUpRight className="size-4" />
                    </Link>
                  </Button>
                  {canManage && (
                    <Button
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => onDelete(detail.data!)}
                    >
                      <Trash2 className="size-4" /> Delete project
                    </Button>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="team">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-display text-lg font-semibold">Project team</h3>
                <Badge variant="outline">
                  {detail.data.counts.members} member
                  {detail.data.counts.members === 1 ? '' : 's'}
                </Badge>
              </div>
              {detail.data.team.length === 0 ? (
                <EmptyState
                  icon={<Users className="size-6" />}
                  title="No team members"
                  description="This project does not have any team records yet."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {detail.data.team.map((member) => (
                    <Card key={member.userId} className="p-5">
                      <div className="flex items-start gap-3">
                        <UserAvatar
                          name={member.fullName}
                          src={member.avatarUrl}
                          className="size-11"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-foreground">{member.fullName}</p>
                              <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                                {member.role.replaceAll('_', ' ').toLowerCase()}
                              </p>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              Joined {formatDate(member.joinedAt)}
                            </span>
                          </div>
                          {(member.department || member.academicYear) && (
                            <p className="mt-3 text-xs text-muted-foreground">
                              {[member.department, member.academicYear].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {member.skills.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {member.skills.map((skill) => (
                                <Badge key={skill} variant="outline">
                                  {skill}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="applications">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-display text-lg font-semibold">Team applications</h3>
                <Badge variant="outline">{detail.data.applications.length} total</Badge>
              </div>
              {detail.data.applications.length === 0 ? (
                <EmptyState
                  icon={<Users className="size-6" />}
                  title="No applications"
                  description="Applications submitted to this project will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {detail.data.applications.map((application) => (
                    <Card key={application.id} className="p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={application.user.fullName}
                            src={application.user.avatarUrl}
                          />
                          <div>
                            <p className="font-medium text-foreground">
                              {application.user.fullName}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {[application.user.department, application.user.academicYear]
                                .filter(Boolean)
                                .join(' · ') || 'No profile details'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <StatusBadge status={application.status} />
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatDate(application.createdAt)}
                          </p>
                        </div>
                      </div>
                      <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                        {application.message}
                      </p>
                      {application.user.skills.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {application.user.skills.map((skill) => (
                            <Badge key={skill} variant="secondary">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {application.decisionNote && (
                        <div className="mt-4 rounded-lg border border-border bg-muted/40 p-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Decision note
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                            {application.decisionNote}
                          </p>
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="review">
              <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
                <Card className="h-fit p-5">
                  <h3 className="font-display text-lg font-semibold">Review record</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Current review information returned for this project.
                  </p>
                  <dl className="mt-5 space-y-4 text-sm">
                    <div>
                      <dt className="font-medium">Current status</dt>
                      <dd className="mt-1">
                        <StatusBadge
                          status={detail.data.status}
                          label={statusLabel(detail.data.status)}
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Review note</dt>
                      <dd className="mt-1 whitespace-pre-wrap text-muted-foreground">
                        {detail.data.reviewNote || 'No review note recorded.'}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Proposed</dt>
                      <dd className="mt-1 text-muted-foreground">
                        {formatDate(detail.data.createdAt)}
                      </dd>
                    </div>
                    {detail.data.approvedAt && (
                      <div>
                        <dt className="font-medium">Approved</dt>
                        <dd className="mt-1 text-muted-foreground">
                          {formatDate(detail.data.approvedAt)}
                        </dd>
                      </div>
                    )}
                    {detail.data.completedAt && (
                      <div>
                        <dt className="font-medium">Completed</dt>
                        <dd className="mt-1 text-muted-foreground">
                          {formatDate(detail.data.completedAt)}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt className="font-medium">Last updated</dt>
                      <dd className="mt-1 text-muted-foreground">
                        {formatDate(detail.data.updatedAt)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                    This is the current review record and lifecycle timeline, not a complete
                    moderation audit trail.
                  </p>
                  {canViewAudit && (
                    <Button asChild variant="outline" size="sm" className="mt-4">
                      <Link to="/admin/audit">Open audit log</Link>
                    </Button>
                  )}
                </Card>
                <section>
                  <h3 className="font-display text-lg font-semibold">Project updates</h3>
                  {detail.data.updates.length === 0 ? (
                    <EmptyState
                      className="mt-4"
                      title="No project updates"
                      description="Updates published by the project team will appear here."
                    />
                  ) : (
                    <div className="mt-4 space-y-3">
                      {detail.data.updates.map((update) => (
                        <Card key={update.id} className="p-5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h4 className="font-medium text-foreground">{update.title}</h4>
                            <span className="text-xs text-muted-foreground">
                              {relativeTime(update.createdAt)}
                            </span>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                            {update.body}
                          </p>
                          <p className="mt-3 text-xs text-muted-foreground">
                            Posted by {update.author.fullName}
                          </p>
                        </Card>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminProjectsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('projects:manage');
  const canViewAudit = hasPermission('audit:view');
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const status = params.get('status') ?? '';
  const visibility = params.get('visibility') ?? '';
  const category = params.get('category') ?? '';
  const query = params.get('q') ?? '';
  const [search, setSearch] = useState(query);
  const [categoryDraft, setCategoryDraft] = useState(category);
  const [selected, setSelected] = useState<SelectedProject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminProjectDetail | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RejectDecision | null>(null);

  useEffect(() => setSearch(query), [query]);
  useEffect(() => setCategoryDraft(category), [category]);

  const projects = useQuery({
    queryKey: ['admin', 'projects', status, visibility, category, query, page],
    queryFn: () =>
      apiRequest<{ data: ProjectListItem[]; meta: PageMeta }>(
        `/api/admin/projects?${queryString({
          status,
          visibility,
          category,
          q: query,
          page: String(page),
          pageSize: String(PAGE_SIZE),
        })}`,
      ),
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  const clearFilters = () => {
    setSearch('');
    setCategoryDraft('');
    setParams({});
  };
  const invalidateProjects = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'projects'] });
  };
  const updateStatus = useMutation({
    mutationFn: ({ id, status: nextStatus }: { id: string; status: ProjectStatus }) => {
      const parsed = projectStatusSchema.safeParse({ status: nextStatus });
      if (!parsed.success)
        throw new ApiError(400, {
          code: 'INVALID_STATUS',
          message: parsed.error.issues[0]?.message ?? 'Invalid project status.',
        });
      return apiRequest<{ data: { message: string } }>(
        `/api/admin/projects/${encodeURIComponent(id)}/status`,
        { method: 'PATCH', body: JSON.stringify(parsed.data) },
      );
    },
    onSuccess: (response) => {
      toast.success(response.data.message);
      invalidateProjects();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'project'] });
    },
    onError: (error) => toast.error(messageFor(error, 'The project status could not be updated.')),
  });
  const decide = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: DecisionStatus; note: string }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/admin/projects/${encodeURIComponent(id)}/decision`,
        { method: 'POST', body: JSON.stringify({ status, note }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setRejectTarget(null);
      invalidateProjects();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'project'] });
    },
    onError: (error) => toast.error(messageFor(error, 'The proposal decision could not be saved.')),
  });
  const deleteProject = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ data: { message: string } }>(`/api/admin/projects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setDeleteTarget(null);
      setSelected(null);
      invalidateProjects();
    },
    onError: (error) => toast.error(messageFor(error, 'The project could not be deleted.')),
  });

  const submitDecision = (project: AdminProjectDetail, status: DecisionStatus, note: string) => {
    if (status === 'REJECTED') {
      setRejectTarget({ project, note });
      return;
    }
    decide.mutate({ id: project.id, status, note });
  };

  return (
    <>
      <Seo
        title="Admin · Projects"
        description="Review SPEC project proposals and manage project lifecycles."
        noIndex
      />
      <PageHeader
        eyebrow="Programs"
        title="Project proposals"
        description="Review submissions, inspect teams and applications, and manage active projects without leaving the admin workspace."
      />

      <Card className="mb-6 p-4 sm:p-5">
        <form
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            const next = new URLSearchParams(params);
            if (search.trim()) next.set('q', search.trim());
            else next.delete('q');
            if (categoryDraft.trim()) next.set('category', categoryDraft.trim());
            else next.delete('category');
            next.delete('page');
            setParams(next);
          }}
          className="grid gap-3 lg:grid-cols-[1fr_180px_170px_180px_auto]"
        >
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(changeEvent) => setSearch(changeEvent.target.value)}
              className="pl-10"
              aria-label="Search projects"
              placeholder="Search title, summary, or leader"
            />
          </div>
          <Select
            value={status}
            onChange={(changeEvent) => updateParam('status', changeEvent.target.value)}
            aria-label="Filter projects by status"
          >
            <option value="">All statuses</option>
            {PROJECT_STATUSES.map((item) => (
              <option key={item} value={item}>
                {projectStatusLabels[item]}
              </option>
            ))}
          </Select>
          <Select
            value={visibility}
            onChange={(changeEvent) => updateParam('visibility', changeEvent.target.value)}
            aria-label="Filter projects by visibility"
          >
            <option value="">All visibility</option>
            {PROJECT_VISIBILITIES.map((item) => (
              <option key={item} value={item}>
                {projectVisibilityLabels[item]}
              </option>
            ))}
          </Select>
          <Input
            value={categoryDraft}
            onChange={(changeEvent) => setCategoryDraft(changeEvent.target.value)}
            aria-label="Filter by exact category"
            placeholder="Exact category"
            maxLength={60}
          />
          <Button type="submit" variant="outline">
            Apply
          </Button>
        </form>
        {(status || visibility || category || query) && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <X className="size-4" /> Clear filters
            </Button>
          </div>
        )}
      </Card>

      {projects.isPending ? (
        <LoadingState label="Loading projects" cards={3} />
      ) : projects.isError ? (
        <ErrorState
          title="Projects unavailable"
          description={messageFor(projects.error, 'The admin project list could not be loaded.')}
          onRetry={() => void projects.refetch()}
        />
      ) : projects.data.data.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-6" />}
          title="No projects match these filters"
          description="Try clearing the filters or reviewing another project status."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
            {projects.data.meta.total} project{projects.data.meta.total === 1 ? '' : 's'}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Leader</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Team & work</TableHead>
                <TableHead>Applications</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="text-right">Review</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.data.data.map((project) => (
                <TableRow key={project.id}>
                  <TableCell className="min-w-72">
                    <div className="flex items-start gap-3">
                      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
                        {project.coverImageUrl ? (
                          <img
                            src={project.coverImageUrl}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          <FolderKanban className="size-5 text-primary" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{project.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {project.summary}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {project.category && <Badge variant="outline">{project.category}</Badge>}
                          <Badge variant="muted">{visibilityLabel(project.visibility)}</Badge>
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <UserAvatar
                        name={project.leader.fullName}
                        src={project.leader.avatarUrl}
                        className="size-8"
                      />
                      <span className="text-sm">{project.leader.fullName}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={project.status} label={statusLabel(project.status)} />
                  </TableCell>
                  <TableCell>
                    <p className="text-sm">
                      {project.memberCount} member
                      {project.memberCount === 1 ? '' : 's'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {project.milestoneCount} milestones · {project.taskCount} tasks
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm font-medium">{project.applicationCount ?? '—'}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">total</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDate(project.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => setSelected(project)}>
                      Review
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            className="mt-8"
            page={projects.data.meta.page}
            totalPages={projects.data.meta.totalPages}
            onPageChange={(nextPage) => updateParam('page', String(nextPage))}
          />
        </>
      )}

      {selected && (
        <ProjectManageDialog
          key={selected.id}
          project={selected}
          canManage={canManage}
          canViewAudit={canViewAudit}
          statusPending={updateStatus.isPending}
          decisionPending={decide.isPending}
          onClose={() => setSelected(null)}
          onDecision={submitDecision}
          onStatus={(project, status) => updateStatus.mutate({ id: project.id, status })}
          onDelete={(project) => setDeleteTarget(project)}
        />
      )}
      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title="Reject this proposal?"
        description={
          rejectTarget
            ? `“${rejectTarget.project.title}” will be marked Rejected and the project leader will be notified.${rejectTarget.note ? ` Your review note will be included.` : ''}`
            : ''
        }
        confirmLabel="Reject proposal"
        pending={decide.isPending}
        onConfirm={() => {
          if (rejectTarget) {
            decide.mutate({
              id: rejectTarget.project.id,
              status: 'REJECTED',
              note: rejectTarget.note,
            });
          }
        }}
        onCancel={() => setRejectTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this project?"
        description={
          deleteTarget
            ? `“${deleteTarget.title}” and its team, milestones, tasks, updates, and applications will be permanently deleted. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete project"
        pending={deleteProject.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteProject.mutate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
