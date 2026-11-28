import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Edit3,
  ExternalLink,
  Flag,
  FolderKanban,
  Github,
  ListChecks,
  MessageSquareText,
  Milestone as MilestoneIcon,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addProjectMemberSchema,
  milestoneSchema,
  milestoneUpdateSchema,
  PROJECT_MEMBER_ROLES,
  PROJECT_TASK_STATUS_LABELS,
  PROJECT_VISIBILITIES,
  projectApplicationDecisionSchema,
  projectApplicationSchema,
  projectStatusLabels,
  projectUpdatePostSchema,
  projectVisibilityLabels,
  taskSchema,
  taskUpdateSchema,
  updateProjectSchema,
} from '@spec/shared';
import { toast } from 'sonner';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, FormField, LoadingState } from '@/components/common';
import { ProgressBar } from '@/components/cards/content-cards';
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
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserAvatar } from '@/components/ui/avatar';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import type { ProjectDetail, ProjectMilestone, ProjectTask } from '@/types/models';

type TeamMember = ProjectDetail['team'][number];
type Application = NonNullable<ProjectDetail['applications']>[number];
type ProjectUpdateInput = {
  title?: string;
  summary?: string;
  description?: string;
  technologies?: string[];
  requiredSkills?: string[];
  category?: string;
  coverImageUrl?: string;
  visibility?: 'PUBLIC' | 'MEMBERS' | 'PRIVATE';
  githubUrl?: string;
  demoUrl?: string;
};
type MilestoneInput = {
  title: string;
  description: string;
  dueDate: string;
  sortOrder?: number;
  completed?: boolean;
};
type TaskInput = {
  title: string;
  description: string;
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
  milestoneId: string | null;
  assigneeId: string | null;
  dueDate: string;
};

function zodErrors(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  return Object.fromEntries(
    error.issues.map((issue) => [issue.path.map(String).join('.'), issue.message]),
  );
}

function safeExternalUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function safeImageUrl(value: string | null) {
  if (!value) return null;
  if (value.startsWith('/uploads/')) return value;
  return safeExternalUrl(value);
}

function toDateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function mutationMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function MemberProjectDetailPage() {
  const { projectId = '' } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [decision, setDecision] = useState<{
    application: Application;
    status: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [memberCandidate, setMemberCandidate] = useState('');
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);
  const [milestoneDialog, setMilestoneDialog] = useState<{
    milestone: ProjectMilestone | null;
  } | null>(null);
  const [milestoneToDelete, setMilestoneToDelete] = useState<ProjectMilestone | null>(null);
  const [taskDialog, setTaskDialog] = useState<{ task: ProjectTask | null } | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<ProjectTask | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);

  const project = useQuery({
    queryKey: ['projects', 'detail', projectId],
    queryFn: () =>
      apiRequest<{ data: ProjectDetail }>(`/api/projects/${encodeURIComponent(projectId)}`).then(
        (response) => response.data,
      ),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
    void queryClient.invalidateQueries({ queryKey: ['projects', 'member-list'] });
    void queryClient.invalidateQueries({ queryKey: ['projects', 'public'] });
  };

  const updateProject = useMutation({
    mutationFn: (values: ProjectUpdateInput) =>
      apiRequest<{ data: { message: string } }>(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setEditOpen(false);
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The project could not be updated.')),
  });

  const apply = useMutation({
    mutationFn: (message: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/apply`,
        { method: 'POST', body: JSON.stringify({ message }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setApplyOpen(false);
      refresh();
    },
    onError: (error) =>
      toast.error(mutationMessage(error, 'Your application could not be submitted.')),
  });

  const decideApplication = useMutation({
    mutationFn: ({
      applicationId,
      status,
      note,
    }: {
      applicationId: string;
      status: 'APPROVED' | 'REJECTED';
      note: string;
    }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/applications/${encodeURIComponent(applicationId)}/decision`,
        { method: 'POST', body: JSON.stringify({ status, note }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setDecision(null);
      refresh();
    },
    onError: (error) =>
      toast.error(mutationMessage(error, 'The application could not be reviewed.')),
  });

  const addMember = useMutation({
    mutationFn: (userId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/members`,
        { method: 'POST', body: JSON.stringify({ userId }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setAddMemberOpen(false);
      setMemberCandidate('');
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The member could not be added.')),
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setMemberToRemove(null);
      refresh();
    },
    onError: (error) =>
      toast.error(mutationMessage(error, 'The team member could not be removed.')),
  });

  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: 'LEADER' | 'MEMBER' }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
        { method: 'PATCH', body: JSON.stringify({ role }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The team role could not be updated.')),
  });

  const saveMilestone = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: MilestoneInput }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/milestones${id ? `/${encodeURIComponent(id)}` : ''}`,
        { method: id ? 'PATCH' : 'POST', body: JSON.stringify(values) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setMilestoneDialog(null);
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The milestone could not be saved.')),
  });

  const deleteMilestone = useMutation({
    mutationFn: (milestoneId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setMilestoneToDelete(null);
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The milestone could not be deleted.')),
  });

  const saveTask = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: TaskInput }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/tasks${id ? `/${encodeURIComponent(id)}` : ''}`,
        { method: id ? 'PATCH' : 'POST', body: JSON.stringify(values) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setTaskDialog(null);
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The task could not be saved.')),
  });

  const deleteTask = useMutation({
    mutationFn: (taskId: string) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setTaskToDelete(null);
      refresh();
    },
    onError: (error) => toast.error(mutationMessage(error, 'The task could not be deleted.')),
  });

  const updateTaskStatus = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: string }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      refresh();
    },
    onError: (error) =>
      toast.error(mutationMessage(error, 'The task status could not be updated.')),
  });

  const postUpdate = useMutation({
    mutationFn: (values: { title: string; body: string }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/projects/${encodeURIComponent(projectId)}/updates`,
        { method: 'POST', body: JSON.stringify(values) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setUpdateOpen(false);
      refresh();
    },
    onError: (error) =>
      toast.error(mutationMessage(error, 'The project update could not be published.')),
  });

  if (project.isPending)
    return (
      <>
        <Seo title="Project" noIndex />
        <LoadingState label="Loading project" cards={2} />
      </>
    );
  if (project.isError || !project.data)
    return (
      <>
        <Seo title="Project" noIndex />
        <ErrorState
          title="Project not available"
          description={project.error instanceof Error ? project.error.message : 'Please try again.'}
          onRetry={() => void project.refetch()}
        />
      </>
    );

  const data = project.data;
  const applications = data.applications ?? [];
  const pendingApplications = applications.filter((item) => item.status === 'PENDING').length;
  const cover = safeImageUrl(data.coverImageUrl);
  const githubUrl = safeExternalUrl(data.githubUrl);
  const demoUrl = safeExternalUrl(data.demoUrl);
  const canLeave = data.permissions.isMember && user?.id !== data.leader.id;
  const canUpdateTask = (task: ProjectTask) =>
    data.permissions.canManage || task.assignee?.id === user?.id;
  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'team', label: 'Team' },
    { id: 'milestones', label: 'Milestones' },
    ...(data.permissions.isMember || data.permissions.canManage
      ? [{ id: 'tasks', label: 'Tasks' }]
      : []),
    ...(data.permissions.canManage
      ? [
          {
            id: 'applications',
            label: `Applications${pendingApplications ? ` (${pendingApplications})` : ''}`,
          },
        ]
      : []),
    { id: 'updates', label: 'Updates' },
  ];

  return (
    <>
      <Seo title={data.title} description={data.summary} image={cover} noIndex />
      <Link
        to="/app/projects"
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to projects
      </Link>

      <Card className="overflow-hidden">
        {cover && <img src={cover} alt="" className="h-56 w-full object-cover sm:h-80" />}
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={data.status}
              label={projectStatusLabels[data.status as keyof typeof projectStatusLabels]}
            />
            <Badge variant="outline">
              {projectVisibilityLabels[data.visibility as keyof typeof projectVisibilityLabels] ??
                data.visibility}
            </Badge>
            {data.category && <Badge variant="muted">{data.category}</Badge>}
          </div>
          <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {data.title}
              </h1>
              <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{data.summary}</p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-2">
                  <UserAvatar
                    name={data.leader.fullName}
                    src={data.leader.avatarUrl}
                    className="size-7"
                  />
                  Led by {data.leader.fullName}
                </span>
                <span>Created {formatDate(data.createdAt)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {githubUrl && (
                <Button asChild variant="outline">
                  <a href={githubUrl} target="_blank" rel="noreferrer">
                    <Github className="size-4" />
                    Repository
                  </a>
                </Button>
              )}
              {demoUrl && (
                <Button asChild variant="outline">
                  <a href={demoUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" />
                    Live demo
                  </a>
                </Button>
              )}
              {data.permissions.canManage && (
                <Button onClick={() => setEditOpen(true)}>
                  <Edit3 className="size-4" />
                  Edit project
                </Button>
              )}
              {data.permissions.canApply && (
                <Button onClick={() => setApplyOpen(true)}>
                  <UserPlus className="size-4" />
                  Apply to join
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="mt-8">
        <TabsList className="max-w-full overflow-x-auto" aria-label="Project sections">
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              <Card className="p-5 sm:p-7">
                <h2 className="font-display text-2xl font-semibold">About this project</h2>
                <p className="mt-4 whitespace-pre-wrap break-words leading-7 text-muted-foreground">
                  {data.description}
                </p>
                {data.technologies.length > 0 && (
                  <section className="mt-7">
                    <h3 className="text-sm font-semibold">Technologies</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {data.technologies.map((item) => (
                        <Badge key={item} variant="secondary">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  </section>
                )}
                {data.requiredSkills.length > 0 && (
                  <section className="mt-7">
                    <h3 className="text-sm font-semibold">Skills the team is looking for</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {data.requiredSkills.map((item) => (
                        <Badge key={item} variant="outline">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  </section>
                )}
                <dl className="mt-7 grid gap-4 border-t border-border pt-6 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Last updated</dt>
                    <dd className="mt-1 font-medium">{formatDate(data.updatedAt)}</dd>
                  </div>
                  {data.approvedAt && (
                    <div>
                      <dt className="text-muted-foreground">Approved</dt>
                      <dd className="mt-1 font-medium">{formatDate(data.approvedAt)}</dd>
                    </div>
                  )}
                  {data.completedAt && (
                    <div>
                      <dt className="text-muted-foreground">Completed</dt>
                      <dd className="mt-1 font-medium">{formatDate(data.completedAt)}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted-foreground">Team size</dt>
                    <dd className="mt-1 font-medium">
                      {data.counts.members} member{data.counts.members === 1 ? '' : 's'}
                    </dd>
                  </div>
                </dl>
              </Card>

              {data.reviewNote && (
                <Card className="border-warning/30 bg-warning/[0.06] p-5">
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                    <Flag className="size-4 text-warning" />
                    Review note
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {data.reviewNote}
                  </p>
                </Card>
              )}

              {data.myApplication && (
                <Card className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-semibold">Your application</h2>
                    <StatusBadge status={data.myApplication.status} />
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {data.myApplication.decisionNote ||
                      (data.myApplication.status === 'PENDING'
                        ? 'Your application is awaiting review by the project team.'
                        : 'No additional note was provided.')}
                  </p>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Submitted {formatDate(data.myApplication.createdAt)}
                  </p>
                </Card>
              )}

              <Card className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-semibold">Latest updates</h2>
                  <Button variant="link" size="sm" onClick={() => setTab('updates')}>
                    View all
                  </Button>
                </div>
                {data.updates.length === 0 ? (
                  <p className="mt-4 text-sm text-muted-foreground">
                    No project updates have been published yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {data.updates.slice(0, 2).map((item) => (
                      <article key={item.id} className="border-l-2 border-primary/30 pl-4">
                        <h3 className="font-medium">{item.title}</h3>
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                          {item.body}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {item.author.fullName} · {formatDate(item.createdAt)}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <aside className="space-y-5 lg:sticky lg:top-24">
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold">Progress</h2>
                  <span className="font-display text-2xl font-bold text-primary">
                    {data.progress}%
                  </span>
                </div>
                <ProgressBar value={data.progress} className="mt-4" label="Project completion" />
                <div className="mt-5 grid grid-cols-2 gap-3 text-center text-xs text-muted-foreground">
                  <div className="rounded-xl bg-muted/50 p-3">
                    <p className="font-display text-xl font-semibold text-foreground">
                      {data.counts.completedMilestones}/{data.counts.milestones}
                    </p>
                    Milestones
                  </div>
                  <div className="rounded-xl bg-muted/50 p-3">
                    <p className="font-display text-xl font-semibold text-foreground">
                      {data.counts.doneTasks}/{data.counts.tasks}
                    </p>
                    Tasks done
                  </div>
                </div>
              </Card>
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold">Project team</h2>
                  <Button variant="link" size="sm" onClick={() => setTab('team')}>
                    View all
                  </Button>
                </div>
                <div className="mt-4 space-y-3">
                  {data.team.slice(0, 5).map((member) => (
                    <div key={member.userId} className="flex items-center gap-3">
                      <UserAvatar
                        name={member.fullName}
                        src={member.avatarUrl}
                        className="size-9"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{member.fullName}</p>
                        <p className="text-xs capitalize text-muted-foreground">
                          {member.role.toLowerCase()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                {data.permissions.isMember && (
                  <p className="mt-4 flex items-center gap-2 rounded-lg bg-success/10 p-3 text-xs font-medium text-success">
                    <CheckCircle2 className="size-4" />
                    You are on this team
                  </p>
                )}
              </Card>
              {!data.permissions.canApply && !data.permissions.isMember && !data.myApplication && (
                <Card className="p-5">
                  <h2 className="font-display text-lg font-semibold">Join this team</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {data.status === 'RECRUITING'
                      ? 'This project is not accepting applications for your account or visibility setting.'
                      : 'This project is not currently recruiting new team members.'}
                  </p>
                </Card>
              )}
              {canLeave && (
                <Button
                  variant="outline"
                  className="w-full"
                  loading={removeMember.isPending && removeMember.variables === user?.id}
                  onClick={() => {
                    const self = data.team.find((member) => member.userId === user?.id);
                    if (self) setMemberToRemove(self);
                  }}
                >
                  Leave project team
                </Button>
              )}
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="team">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Team members</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Roles, skills, and membership for the project team.
              </p>
            </div>
            {data.permissions.canManage && (
              <Button
                onClick={() => {
                  setMemberCandidate('');
                  setAddMemberOpen(true);
                }}
              >
                <UserPlus className="size-4" />
                Add member
              </Button>
            )}
          </div>
          {data.team.length === 0 ? (
            <EmptyState
              icon={<Users className="size-6" />}
              title="No team members"
              description="Team members will appear here once added."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.team.map((member) => {
                const creator = member.userId === data.leader.id;
                const canRemove =
                  data.permissions.canManage && !creator && member.userId !== user?.id;
                return (
                  <Card key={member.userId} className="p-5">
                    <div className="flex items-start gap-3">
                      <UserAvatar
                        name={member.fullName}
                        src={member.avatarUrl}
                        className="size-11"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-semibold">{member.fullName}</h3>
                          <Badge variant={member.role === 'LEADER' ? 'default' : 'muted'}>
                            {member.role === 'LEADER' ? 'Leader' : 'Member'}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[member.department, member.academicYear].filter(Boolean).join(' · ') ||
                            'SPEC member'}{' '}
                          · Joined {formatDate(member.joinedAt)}
                        </p>
                      </div>
                    </div>
                    {member.skills.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {member.skills.slice(0, 8).map((skill) => (
                          <Badge key={skill} variant="outline">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {data.permissions.canManage && (
                      <div className="mt-5 flex flex-wrap items-end gap-2 border-t border-border pt-4">
                        <FormField
                          label="Team role"
                          htmlFor={`role-${member.userId}`}
                          className="min-w-40 flex-1"
                        >
                          <Select
                            id={`role-${member.userId}`}
                            value={member.role}
                            disabled={creator || changeRole.isPending}
                            onChange={(event) =>
                              changeRole.mutate({
                                userId: member.userId,
                                role: event.target.value as 'LEADER' | 'MEMBER',
                              })
                            }
                            aria-label={`Role for ${member.fullName}`}
                          >
                            {PROJECT_MEMBER_ROLES.map((role) => (
                              <option key={role} value={role}>
                                {role === 'LEADER' ? 'Leader' : 'Member'}
                              </option>
                            ))}
                          </Select>
                        </FormField>
                        {canRemove && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            loading={
                              removeMember.isPending && removeMember.variables === member.userId
                            }
                            onClick={() => setMemberToRemove(member)}
                            aria-label={`Remove ${member.fullName}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    )}
                    {creator && data.permissions.canManage && (
                      <p className="mt-3 text-xs text-muted-foreground">
                        The project creator must remain a leader.
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="milestones">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Milestones</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {data.counts.completedMilestones} of {data.counts.milestones} completed.
              </p>
            </div>
            {data.permissions.canManage && (
              <Button onClick={() => setMilestoneDialog({ milestone: null })}>
                <Plus className="size-4" />
                Add milestone
              </Button>
            )}
          </div>
          {data.milestones.length === 0 ? (
            <EmptyState
              icon={<MilestoneIcon className="size-6" />}
              title="No milestones yet"
              description={
                data.permissions.canManage
                  ? 'Break the project into clear, measurable milestones.'
                  : 'The project team has not added milestones yet.'
              }
              action={
                data.permissions.canManage ? (
                  <Button onClick={() => setMilestoneDialog({ milestone: null })}>
                    Add the first milestone
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {data.milestones.map((milestone) => (
                <Card key={milestone.id} className="p-5">
                  <div className="flex items-start gap-4">
                    {milestone.completedAt ? (
                      <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" />
                    ) : (
                      <Circle className="mt-0.5 size-6 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-semibold">{milestone.title}</h3>
                          {milestone.description && (
                            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                              {milestone.description}
                            </p>
                          )}
                        </div>
                        {data.permissions.canManage && (
                          <div className="flex flex-wrap gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={saveMilestone.isPending}
                              onClick={() =>
                                saveMilestone.mutate({
                                  id: milestone.id,
                                  values: {
                                    title: milestone.title,
                                    description: milestone.description ?? '',
                                    dueDate: milestone.dueDate ?? '',
                                    sortOrder: milestone.sortOrder,
                                    completed: !milestone.completedAt,
                                  },
                                })
                              }
                            >
                              {milestone.completedAt ? 'Reopen' : 'Mark complete'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={saveMilestone.isPending}
                              onClick={() => setMilestoneDialog({ milestone })}
                              aria-label={`Edit ${milestone.title}`}
                            >
                              <Edit3 className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              disabled={deleteMilestone.isPending}
                              onClick={() => setMilestoneToDelete(milestone)}
                              aria-label={`Delete ${milestone.title}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                        {milestone.dueDate && (
                          <span className="flex items-center gap-1.5">
                            <CalendarDays className="size-3.5" />
                            Due {formatDate(milestone.dueDate)}
                          </span>
                        )}
                        {milestone.completedAt && (
                          <span className="flex items-center gap-1.5 text-success">
                            <Check className="size-3.5" />
                            Completed {formatDate(milestone.completedAt)}
                          </span>
                        )}
                        <span>Order {milestone.sortOrder}</span>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {(data.permissions.isMember || data.permissions.canManage) && (
          <TabsContent value="tasks">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold">Tasks</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {data.counts.doneTasks} done · {data.counts.openTasks} open.
                </p>
              </div>
              {data.permissions.canManage && (
                <Button onClick={() => setTaskDialog({ task: null })}>
                  <Plus className="size-4" />
                  Add task
                </Button>
              )}
            </div>
            {data.tasks.length === 0 ? (
              <EmptyState
                icon={<ListChecks className="size-6" />}
                title="No tasks yet"
                description={
                  data.permissions.canManage
                    ? 'Create tasks and assign them to team members.'
                    : 'Project leaders have not assigned any tasks yet.'
                }
                action={
                  data.permissions.canManage ? (
                    <Button onClick={() => setTaskDialog({ task: null })}>Create a task</Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-4">
                {data.tasks.map((task) => (
                  <Card key={task.id} className="p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-semibold">{task.title}</h3>
                          <StatusBadge
                            status={task.status}
                            label={
                              PROJECT_TASK_STATUS_LABELS[
                                task.status as keyof typeof PROJECT_TASK_STATUS_LABELS
                              ]
                            }
                          />
                        </div>
                        {task.description && (
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                            {task.description}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
                          <span>Assignee: {task.assignee?.fullName ?? 'Unassigned'}</span>
                          {task.milestoneId && (
                            <span>
                              Milestone:{' '}
                              {data.milestones.find((item) => item.id === task.milestoneId)
                                ?.title ?? task.milestoneId}
                            </span>
                          )}
                          {task.dueDate && <span>Due {formatDate(task.dueDate)}</span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        {canUpdateTask(task) && (
                          <FormField
                            label="Status"
                            htmlFor={`task-status-${task.id}`}
                            className="w-40"
                          >
                            <Select
                              id={`task-status-${task.id}`}
                              value={task.status}
                              disabled={updateTaskStatus.isPending}
                              onChange={(event) =>
                                updateTaskStatus.mutate({
                                  taskId: task.id,
                                  status: event.target.value,
                                })
                              }
                            >
                              {Object.entries(PROJECT_TASK_STATUS_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>
                                  {label}
                                </option>
                              ))}
                            </Select>
                          </FormField>
                        )}
                        {data.permissions.canManage && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setTaskDialog({ task })}
                              aria-label={`Edit ${task.title}`}
                            >
                              <Edit3 className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              onClick={() => setTaskToDelete(task)}
                              aria-label={`Delete ${task.title}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {data.permissions.canManage && (
          <TabsContent value="applications">
            <div className="mb-5">
              <h2 className="font-display text-2xl font-semibold">Team applications</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Review messages and decide who joins the project.
              </p>
            </div>
            {applications.length === 0 ? (
              <EmptyState
                icon={<Users className="size-6" />}
                title="No applications yet"
                description="Applications from interested members will appear here for review."
              />
            ) : (
              <div className="space-y-4">
                {applications.map((application) => (
                  <Card key={application.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <UserAvatar
                          name={application.user.fullName}
                          src={application.user.avatarUrl}
                          className="size-11"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">{application.user.fullName}</h3>
                            <StatusBadge status={application.status} />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {[application.user.department, application.user.academicYear]
                              .filter(Boolean)
                              .join(' · ') || 'SPEC member'}{' '}
                            · Applied {formatDate(application.createdAt)}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                            User ID: {application.user.id}
                          </p>
                        </div>
                      </div>
                      {application.status === 'PENDING' && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={decideApplication.isPending}
                            onClick={() => setDecision({ application, status: 'REJECTED' })}
                          >
                            Reject
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={decideApplication.isPending}
                            onClick={() => setDecision({ application, status: 'APPROVED' })}
                          >
                            <Check className="size-4" />
                            Accept
                          </Button>
                        </div>
                      )}
                    </div>
                    <p className="mt-4 whitespace-pre-wrap rounded-xl bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
                      {application.message}
                    </p>
                    {application.user.skills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {application.user.skills.map((skill) => (
                          <Badge key={skill} variant="outline">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {application.decisionNote && (
                      <p className="mt-3 border-l-2 border-border pl-3 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">Decision note: </span>
                        {application.decisionNote}
                      </p>
                    )}
                    {application.status === 'REJECTED' &&
                      !data.team.some((member) => member.userId === application.user.id) && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          className="mt-3"
                          onClick={() => {
                            setMemberCandidate(application.user.id);
                            setAddMemberOpen(true);
                          }}
                        >
                          <UserPlus className="size-4" />
                          Add to team manually
                        </Button>
                      )}
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        <TabsContent value="updates">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Project updates</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Share progress, decisions, and news with the team and community.
              </p>
            </div>
            {data.permissions.canManage && (
              <Button onClick={() => setUpdateOpen(true)}>
                <Plus className="size-4" />
                Publish update
              </Button>
            )}
          </div>
          {data.updates.length === 0 ? (
            <EmptyState
              icon={<MessageSquareText className="size-6" />}
              title="No updates yet"
              description={
                data.permissions.canManage
                  ? 'Publish the first update to keep everyone informed.'
                  : 'Project news and progress notes will appear here.'
              }
              action={
                data.permissions.canManage ? (
                  <Button onClick={() => setUpdateOpen(true)}>Publish an update</Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {data.updates.map((item) => (
                <Card key={item.id} className="p-5">
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(item.createdAt)} · {item.author.fullName}
                  </p>
                  <h3 className="mt-2 font-display text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
                    {item.body}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <EditProjectDialog
        project={data}
        open={editOpen}
        onOpenChange={setEditOpen}
        pending={updateProject.isPending}
        error={updateProject.error}
        onSubmit={(values) => updateProject.mutate(values)}
      />
      <ApplyDialog
        open={applyOpen}
        onOpenChange={setApplyOpen}
        pending={apply.isPending}
        error={apply.error}
        onSubmit={(message) => apply.mutate(message)}
      />
      <DecisionDialog
        decision={decision}
        onClose={() => setDecision(null)}
        pending={decideApplication.isPending}
        error={decideApplication.error}
        onSubmit={(note) =>
          decision &&
          decideApplication.mutate({
            applicationId: decision.application.id,
            status: decision.status,
            note,
          })
        }
      />
      <AddMemberDialog
        open={addMemberOpen}
        initialUserId={memberCandidate}
        onOpenChange={(open) => {
          setAddMemberOpen(open);
          if (!open) setMemberCandidate('');
        }}
        pending={addMember.isPending}
        error={addMember.error}
        onSubmit={(userId) => addMember.mutate(userId)}
      />
      <MilestoneDialog
        dialog={milestoneDialog}
        onClose={() => setMilestoneDialog(null)}
        pending={saveMilestone.isPending}
        error={saveMilestone.error}
        onSubmit={(values) => {
          if (milestoneDialog) saveMilestone.mutate({ id: milestoneDialog.milestone?.id, values });
        }}
      />
      <TaskDialog
        project={data}
        dialog={taskDialog}
        onClose={() => setTaskDialog(null)}
        pending={saveTask.isPending}
        error={saveTask.error}
        onSubmit={(values) => {
          if (taskDialog) saveTask.mutate({ id: taskDialog.task?.id, values });
        }}
      />
      <ProjectUpdateDialog
        open={updateOpen}
        onOpenChange={setUpdateOpen}
        pending={postUpdate.isPending}
        error={postUpdate.error}
        onSubmit={(values) => postUpdate.mutate(values)}
      />
      <ConfirmDialog
        open={Boolean(memberToRemove)}
        title="Remove team member?"
        description={`${memberToRemove?.fullName ?? 'This member'} will lose access to project tasks and team workflows.`}
        confirmLabel="Remove member"
        pending={removeMember.isPending}
        onClose={() => setMemberToRemove(null)}
        onConfirm={() => memberToRemove && removeMember.mutate(memberToRemove.userId)}
      />
      <ConfirmDialog
        open={Boolean(milestoneToDelete)}
        title="Delete milestone?"
        description={`“${milestoneToDelete?.title ?? ''}” will be permanently removed. Tasks linked to it will remain but become unassigned to a milestone.`}
        confirmLabel="Delete milestone"
        pending={deleteMilestone.isPending}
        onClose={() => setMilestoneToDelete(null)}
        onConfirm={() => milestoneToDelete && deleteMilestone.mutate(milestoneToDelete.id)}
      />
      <ConfirmDialog
        open={Boolean(taskToDelete)}
        title="Delete task?"
        description={`“${taskToDelete?.title ?? ''}” will be permanently removed.`}
        confirmLabel="Delete task"
        pending={deleteTask.isPending}
        onClose={() => setTaskToDelete(null)}
        onConfirm={() => taskToDelete && deleteTask.mutate(taskToDelete.id)}
      />
    </>
  );
}

function TagInput({
  id,
  label,
  values,
  onChange,
  placeholder,
  error,
}: {
  id: string;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  error?: string;
}) {
  const [input, setInput] = useState('');
  const add = () => {
    const value = input.trim().replace(/,$/, '');
    if (
      !value ||
      value.length > 40 ||
      values.length >= 20 ||
      values.some((item) => item.toLowerCase() === value.toLowerCase())
    ) {
      setInput('');
      return;
    }
    onChange([...values, value]);
    setInput('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add();
    }
    if (event.key === 'Backspace' && !input && values.length) onChange(values.slice(0, -1));
  };
  return (
    <FormField label={label} htmlFor={id} error={error} hint={`${values.length}/20`}>
      <div className="rounded-xl border border-input bg-background/70 p-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        {values.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {values.map((value) => (
              <Badge key={value} variant="secondary" className="pr-1">
                {value}
                <button
                  type="button"
                  onClick={() => onChange(values.filter((item) => item !== value))}
                  className="rounded-full p-0.5 hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Remove ${value}`}
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Input
            id={id}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            onBlur={add}
            placeholder={placeholder}
            className="h-9 border-0 bg-transparent px-1 shadow-none focus:ring-0"
          />
          <Button type="button" variant="ghost" size="sm" onClick={add} disabled={!input.trim()}>
            Add
          </Button>
        </div>
      </div>
    </FormField>
  );
}

function EditProjectDialog({
  project,
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  project: ProjectDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  error: unknown;
  onSubmit: (values: ProjectUpdateInput) => void;
}) {
  const [values, setValues] = useState<ProjectUpdateInput>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setValues({
        title: project.title,
        summary: project.summary,
        description: project.description,
        technologies: project.technologies,
        requiredSkills: project.requiredSkills,
        category: project.category ?? '',
        coverImageUrl: project.coverImageUrl ?? '',
        visibility: project.visibility as ProjectUpdateInput['visibility'],
        githubUrl: project.githubUrl ?? '',
        demoUrl: project.demoUrl ?? '',
      });
      setErrors({});
    }
  }, [open, project]);
  const set = (
    key: keyof ProjectUpdateInput,
    value: ProjectUpdateInput[keyof ProjectUpdateInput],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validation = updateProjectSchema.safeParse(values);
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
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
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit project</DialogTitle>
          <DialogDescription>
            Update the project information, team needs, and links.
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
          <FormField
            label="Project title"
            htmlFor="edit-project-title"
            required
            error={errors.title}
          >
            <Input
              id="edit-project-title"
              value={values.title ?? ''}
              onChange={(event) => set('title', event.target.value)}
              required
              minLength={3}
              maxLength={140}
              aria-invalid={Boolean(errors.title)}
            />
          </FormField>
          <FormField
            label="Short summary"
            htmlFor="edit-project-summary"
            required
            error={errors.summary}
          >
            <Textarea
              id="edit-project-summary"
              value={values.summary ?? ''}
              onChange={(event) => set('summary', event.target.value)}
              required
              minLength={10}
              maxLength={300}
              rows={3}
              aria-invalid={Boolean(errors.summary)}
            />
          </FormField>
          <FormField
            label="Detailed description"
            htmlFor="edit-project-description"
            required
            error={errors.description}
          >
            <Textarea
              id="edit-project-description"
              value={values.description ?? ''}
              onChange={(event) => set('description', event.target.value)}
              required
              minLength={20}
              maxLength={20000}
              rows={6}
              aria-invalid={Boolean(errors.description)}
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Category" htmlFor="edit-project-category" error={errors.category}>
              <Input
                id="edit-project-category"
                value={values.category ?? ''}
                onChange={(event) => set('category', event.target.value)}
                maxLength={60}
              />
            </FormField>
            <FormField
              label="Visibility"
              htmlFor="edit-project-visibility"
              error={errors.visibility}
            >
              <Select
                id="edit-project-visibility"
                value={values.visibility ?? 'PUBLIC'}
                onChange={(event) =>
                  set('visibility', event.target.value as ProjectUpdateInput['visibility'])
                }
              >
                {PROJECT_VISIBILITIES.map((item) => (
                  <option key={item} value={item}>
                    {projectVisibilityLabels[item]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <TagInput
            id="edit-project-technologies"
            label="Technologies"
            values={values.technologies ?? []}
            onChange={(items) => set('technologies', items)}
            placeholder="Add a technology"
            error={errors.technologies ?? errors['technologies.0']}
          />
          <TagInput
            id="edit-project-skills"
            label="Required skills"
            values={values.requiredSkills ?? []}
            onChange={(items) => set('requiredSkills', items)}
            placeholder="Add a required skill"
            error={errors.requiredSkills ?? errors['requiredSkills.0']}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              label="Cover image URL"
              htmlFor="edit-project-cover"
              error={errors.coverImageUrl}
            >
              <Input
                id="edit-project-cover"
                type="url"
                value={values.coverImageUrl ?? ''}
                onChange={(event) => set('coverImageUrl', event.target.value)}
                placeholder="https://…"
              />
            </FormField>
            <FormField
              label="Repository URL"
              htmlFor="edit-project-github"
              error={errors.githubUrl}
            >
              <Input
                id="edit-project-github"
                type="url"
                value={values.githubUrl ?? ''}
                onChange={(event) => set('githubUrl', event.target.value)}
                placeholder="https://github.com/…"
              />
            </FormField>
            <FormField label="Demo URL" htmlFor="edit-project-demo" error={errors.demoUrl}>
              <Input
                id="edit-project-demo"
                type="url"
                value={values.demoUrl ?? ''}
                onChange={(event) => set('demoUrl', event.target.value)}
                placeholder="https://…"
              />
            </FormField>
          </div>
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

function ApplyDialog({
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
  onSubmit: (message: string) => void;
}) {
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setMessage('');
      setErrors({});
    }
  }, [open]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validation = projectApplicationSchema.safeParse({ message });
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
      return;
    }
    setErrors(error instanceof ApiError ? fieldErrors(error) : {});
    onSubmit(validation.data.message);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply to join the team</DialogTitle>
          <DialogDescription>
            Tell the project leaders how your skills and interests can contribute.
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
          <FormField
            label="Your message"
            htmlFor="project-application-message"
            required
            error={errors.message}
            hint={`${message.length}/800`}
          >
            <Textarea
              id="project-application-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              required
              minLength={10}
              maxLength={800}
              rows={6}
              placeholder="Share relevant experience, skills, and why this project interests you."
              aria-invalid={Boolean(errors.message)}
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
            <Button type="submit" loading={pending} disabled={message.trim().length < 10}>
              <Send className="size-4" />
              Submit application
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DecisionDialog({
  decision,
  onClose,
  pending,
  error,
  onSubmit,
}: {
  decision: { application: Application; status: 'APPROVED' | 'REJECTED' } | null;
  onClose: () => void;
  pending: boolean;
  error: unknown;
  onSubmit: (note: string) => void;
}) {
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (decision) {
      setNote('');
      setErrors({});
    }
  }, [decision]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!decision) return;
    const validation = projectApplicationDecisionSchema.safeParse({
      status: decision.status,
      note,
    });
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
      return;
    }
    setErrors(error instanceof ApiError ? fieldErrors(error) : {});
    onSubmit(validation.data.note ?? '');
  };
  return (
    <Dialog
      open={Boolean(decision)}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {decision?.status === 'APPROVED' ? 'Accept application' : 'Reject application'}
          </DialogTitle>
          <DialogDescription>
            {decision?.application.user.fullName} applied to join “
            {decision?.application.message.slice(0, 100)}
            {(decision?.application.message.length ?? 0) > 100 ? '…' : ''}”.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit}>
          {error instanceof ApiError && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error.message}
            </p>
          )}
          <FormField
            label="Decision note"
            htmlFor="application-decision-note"
            error={errors.note}
            hint="Optional · visible to the applicant"
          >
            <Textarea
              id="application-decision-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder={
                decision?.status === 'APPROVED'
                  ? 'Welcome the member and suggest a first step.'
                  : 'Explain the decision respectfully.'
              }
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={decision?.status === 'REJECTED' ? 'destructive' : 'default'}
              loading={pending}
            >
              {decision?.status === 'APPROVED' ? 'Accept and add to team' : 'Reject application'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddMemberDialog({
  open,
  initialUserId,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  initialUserId: string;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  error: unknown;
  onSubmit: (userId: string) => void;
}) {
  const [userId, setUserId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setUserId(initialUserId);
      setErrors({});
    }
  }, [open, initialUserId]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validation = addProjectMemberSchema.safeParse({ userId });
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
      return;
    }
    setErrors(error instanceof ApiError ? fieldErrors(error) : {});
    onSubmit(validation.data.userId);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a team member</DialogTitle>
          <DialogDescription>
            Add an approved, active SPEC member by their user ID.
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
          <FormField
            label="Member user ID"
            htmlFor="new-member-id"
            required
            error={errors.userId}
            hint="IDs are shown on application cards"
          >
            <Input
              id="new-member-id"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              required
              minLength={5}
              maxLength={64}
              placeholder="Paste the member’s user ID"
              aria-invalid={Boolean(errors.userId)}
            />
          </FormField>
          <p className="rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            The member must have an approved, active membership. Accepting a pending application is
            the easiest way to add an applicant.
          </p>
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
              <UserPlus className="size-4" />
              Add member
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MilestoneDialog({
  dialog,
  onClose,
  pending,
  error,
  onSubmit,
}: {
  dialog: { milestone: ProjectMilestone | null } | null;
  onClose: () => void;
  pending: boolean;
  error: unknown;
  onSubmit: (values: MilestoneInput) => void;
}) {
  const milestone = dialog?.milestone ?? null;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [completed, setCompleted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (dialog) {
      setTitle(milestone?.title ?? '');
      setDescription(milestone?.description ?? '');
      setDueDate(toDateTimeLocal(milestone?.dueDate ?? null));
      setSortOrder(milestone ? String(milestone.sortOrder) : '');
      setCompleted(Boolean(milestone?.completedAt));
      setErrors({});
    }
  }, [dialog, milestone]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const payload = {
      title,
      description,
      dueDate: dueDate ? new Date(dueDate).toISOString() : '',
      sortOrder: sortOrder === '' ? undefined : Number(sortOrder),
      ...(milestone ? { completed } : {}),
    };
    const validation = milestone
      ? milestoneUpdateSchema.safeParse(payload)
      : milestoneSchema.safeParse(payload);
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
      return;
    }
    setErrors(error instanceof ApiError ? fieldErrors(error) : {});
    onSubmit(payload);
  };
  return (
    <Dialog
      open={Boolean(dialog)}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{milestone ? 'Edit milestone' : 'Add milestone'}</DialogTitle>
          <DialogDescription>Define a clear outcome and an optional target date.</DialogDescription>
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
          <FormField
            label="Milestone title"
            htmlFor="milestone-title"
            required
            error={errors.title}
          >
            <Input
              id="milestone-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={2}
              maxLength={140}
              aria-invalid={Boolean(errors.title)}
            />
          </FormField>
          <FormField label="Description" htmlFor="milestone-description" error={errors.description}>
            <Textarea
              id="milestone-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="What will be delivered at this milestone?"
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Due date" htmlFor="milestone-due" error={errors.dueDate}>
              <Input
                id="milestone-due"
                type="datetime-local"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </FormField>
            <FormField label="Sort order" htmlFor="milestone-order" error={errors.sortOrder}>
              <Input
                id="milestone-order"
                type="number"
                min={0}
                max={1000}
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                placeholder="Automatic"
              />
            </FormField>
          </div>
          {milestone && (
            <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
              <input
                type="checkbox"
                checked={completed}
                onChange={(event) => setCompleted(event.target.checked)}
                className="size-4 rounded border-input accent-primary"
              />
              Mark this milestone complete
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {milestone ? 'Save milestone' : 'Add milestone'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TaskDialog({
  project,
  dialog,
  onClose,
  pending,
  error,
  onSubmit,
}: {
  project: ProjectDetail;
  dialog: { task: ProjectTask | null } | null;
  onClose: () => void;
  pending: boolean;
  error: unknown;
  onSubmit: (values: TaskInput) => void;
}) {
  const task = dialog?.task ?? null;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskInput['status']>('TODO');
  const [milestoneId, setMilestoneId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (dialog) {
      setTitle(task?.title ?? '');
      setDescription(task?.description ?? '');
      setStatus((task?.status ?? 'TODO') as TaskInput['status']);
      setMilestoneId(task?.milestoneId ?? '');
      setAssigneeId(task?.assignee?.id ?? '');
      setDueDate(toDateTimeLocal(task?.dueDate ?? null));
      setErrors({});
    }
  }, [dialog, task]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const payload: TaskInput = {
      title,
      description,
      status,
      milestoneId: milestoneId || null,
      assigneeId: assigneeId || null,
      dueDate: dueDate ? new Date(dueDate).toISOString() : '',
    };
    const validation = task ? taskUpdateSchema.safeParse(payload) : taskSchema.safeParse(payload);
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
      return;
    }
    setErrors(error instanceof ApiError ? fieldErrors(error) : {});
    onSubmit(payload);
  };
  return (
    <Dialog
      open={Boolean(dialog)}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{task ? 'Edit task' : 'Create task'}</DialogTitle>
          <DialogDescription>
            Assign clear work to a team member and track its progress.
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
          <FormField label="Task title" htmlFor="task-title" required error={errors.title}>
            <Input
              id="task-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={2}
              maxLength={140}
              aria-invalid={Boolean(errors.title)}
            />
          </FormField>
          <FormField label="Description" htmlFor="task-description" error={errors.description}>
            <Textarea
              id="task-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Describe the expected result."
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Status" htmlFor="task-form-status" error={errors.status}>
              <Select
                id="task-form-status"
                value={status}
                onChange={(event) => setStatus(event.target.value as TaskInput['status'])}
              >
                {Object.entries(PROJECT_TASK_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Assignee" htmlFor="task-assignee" error={errors.assigneeId}>
              <Select
                id="task-assignee"
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
              >
                <option value="">Unassigned</option>
                {project.team.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.fullName}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Milestone" htmlFor="task-milestone" error={errors.milestoneId}>
              <Select
                id="task-milestone"
                value={milestoneId}
                onChange={(event) => setMilestoneId(event.target.value)}
              >
                <option value="">No milestone</option>
                {project.milestones.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Due date" htmlFor="task-due" error={errors.dueDate}>
              <Input
                id="task-due"
                type="datetime-local"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {task ? 'Save task' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProjectUpdateDialog({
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
  onSubmit: (values: { title: string; body: string }) => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setTitle('');
      setBody('');
      setErrors({});
    }
  }, [open]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validation = projectUpdatePostSchema.safeParse({ title, body });
    if (!validation.success) {
      setErrors(zodErrors(validation.error));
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
          <DialogTitle>Publish project update</DialogTitle>
          <DialogDescription>
            Share a concise progress note with the team and everyone following the project.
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
          <FormField
            label="Update title"
            htmlFor="project-update-title"
            required
            error={errors.title}
          >
            <Input
              id="project-update-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={2}
              maxLength={140}
              aria-invalid={Boolean(errors.title)}
            />
          </FormField>
          <FormField
            label="Update details"
            htmlFor="project-update-body"
            required
            error={errors.body}
            hint={`${body.length}/5,000`}
          >
            <Textarea
              id="project-update-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              required
              minLength={5}
              maxLength={5000}
              rows={6}
              placeholder="What changed, what was delivered, and what comes next?"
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
              <Send className="size-4" />
              Publish update
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" loading={pending} onClick={onConfirm}>
            <Trash2 className="size-4" />
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
