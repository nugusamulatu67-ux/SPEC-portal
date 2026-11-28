import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  ExternalLink,
  Flag,
  Github,
  Users,
} from 'lucide-react';
import { projectStatusLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { ErrorState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UserAvatar } from '@/components/ui/avatar';
import { ProgressBar } from '@/components/cards/content-cards';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/features/auth/auth-provider';
import type { ProjectDetail } from '@/types/models';
import { toast } from 'sonner';

export default function ProjectDetailPage() {
  const { projectId = '' } = useParams();
  const { user, isApprovedMember } = useAuth();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  const {
    data: project,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['projects', 'detail', projectId],
    queryFn: () =>
      apiRequest<{ data: ProjectDetail }>(`/api/projects/${encodeURIComponent(projectId)}`).then(
        (r) => r.data,
      ),
  });
  const apply = useMutation({
    mutationFn: () =>
      apiRequest<{ data: { message: string } }>(`/api/projects/${project!.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setMessage('');
      void queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : 'Your application could not be submitted.',
      ),
  });

  if (isPending)
    return (
      <div className="container-page py-12">
        <LoadingState cards={1} />
      </div>
    );
  if (isError || !project)
    return (
      <div className="container-page py-12">
        <ErrorState title="Project not available" onRetry={() => void refetch()} />
      </div>
    );

  return (
    <>
      <Seo title={project.title} description={project.summary} image={project.coverImageUrl} />
      <div className="container-page py-8 sm:py-12">
        <Link
          to="/projects"
          className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to projects
        </Link>
        {project.coverImageUrl && (
          <div className="mb-8 h-56 overflow-hidden rounded-2xl border border-border sm:h-80">
            <img src={project.coverImageUrl} alt="" className="size-full object-cover" />
          </div>
        )}
        <div className="grid gap-8 lg:grid-cols-[1fr_330px]">
          <div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                status={project.status}
                label={projectStatusLabels[project.status as keyof typeof projectStatusLabels]}
              />
              {project.category && <Badge variant="outline">{project.category}</Badge>}
              <Badge variant="muted">
                {project.visibility === 'PUBLIC'
                  ? 'Public project'
                  : project.visibility === 'MEMBERS'
                    ? 'Members only'
                    : 'Private team'}
              </Badge>
            </div>
            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {project.title}
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{project.summary}</p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {project.technologies.map((technology) => (
                <Badge variant="secondary" key={technology}>
                  {technology}
                </Badge>
              ))}
            </div>
            <section className="mt-10">
              <h2 className="font-display text-2xl font-semibold">About the project</h2>
              <p className="mt-4 whitespace-pre-wrap leading-relaxed text-muted-foreground">
                {project.description}
              </p>
            </section>
            {project.requiredSkills.length > 0 && (
              <section className="mt-8">
                <h2 className="font-display text-xl font-semibold">
                  Skills the team is looking for
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.requiredSkills.map((skill) => (
                    <Badge variant="outline" key={skill}>
                      {skill}
                    </Badge>
                  ))}
                </div>
              </section>
            )}
            {(project.githubUrl || project.demoUrl) && (
              <div className="mt-8 flex flex-wrap gap-3">
                {project.githubUrl && (
                  <Button asChild variant="outline">
                    <a href={project.githubUrl} target="_blank" rel="noreferrer">
                      <Github className="size-4" />
                      View repository
                    </a>
                  </Button>
                )}
                {project.demoUrl && (
                  <Button asChild variant="outline">
                    <a href={project.demoUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="size-4" />
                      Live demo
                    </a>
                  </Button>
                )}
              </div>
            )}
            {project.updates.length > 0 && (
              <section className="mt-12">
                <h2 className="font-display text-2xl font-semibold">Project updates</h2>
                <div className="mt-5 space-y-4">
                  {project.updates.map((update) => (
                    <Card key={update.id} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold">{update.title}</h3>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(update.createdAt)}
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
              </section>
            )}
            {project.milestones.length > 0 && (
              <section className="mt-12">
                <h2 className="font-display text-2xl font-semibold">Milestones</h2>
                <div className="mt-5 space-y-3">
                  {project.milestones.map((milestone) => (
                    <Card key={milestone.id} className="flex gap-3 p-4">
                      {milestone.completedAt ? (
                        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                      ) : (
                        <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                      )}
                      <div>
                        <h3 className="text-sm font-semibold">{milestone.title}</h3>
                        {milestone.description && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {milestone.description}
                          </p>
                        )}
                        {milestone.dueDate && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <CalendarDays className="size-3.5" />
                            Due {formatDate(milestone.dueDate)}
                          </p>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            )}
          </div>
          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Project progress</h2>
                <span className="font-display text-xl font-bold text-primary">
                  {project.progress}%
                </span>
              </div>
              <ProgressBar value={project.progress} className="mt-4" label="Project completion" />
              <div className="mt-4 grid grid-cols-2 gap-3 text-center text-xs text-muted-foreground">
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="font-display text-lg font-semibold text-foreground">
                    {project.counts.members}
                  </p>
                  Team members
                </div>
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="font-display text-lg font-semibold text-foreground">
                    {project.counts.doneTasks}/{project.counts.tasks}
                  </p>
                  Tasks done
                </div>
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold">Project team</h2>
              <div className="mt-4 flex items-center gap-3 border-b border-border pb-4">
                <UserAvatar name={project.leader.fullName} src={project.leader.avatarUrl} />
                <div>
                  <p className="text-sm font-semibold">{project.leader.fullName}</p>
                  <p className="text-xs text-primary">Project leader</p>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {project.team
                  .filter((member) => member.userId !== project.leader.id)
                  .map((member) => (
                    <div key={member.userId} className="flex items-center gap-3">
                      <UserAvatar
                        name={member.fullName}
                        src={member.avatarUrl}
                        className="size-8"
                      />
                      <div>
                        <p className="text-sm font-medium">{member.fullName}</p>
                        <p className="text-xs capitalize text-muted-foreground">
                          {member.role.toLowerCase()}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold">Join this team</h2>
              {project.permissions.canApply ? (
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    apply.mutate();
                  }}
                >
                  <Label htmlFor="application-message">How can you contribute?</Label>
                  <textarea
                    id="application-message"
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    required
                    minLength={10}
                    maxLength={800}
                    rows={4}
                    className="w-full rounded-xl border border-input bg-background/70 px-3.5 py-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="Share your relevant skills and interest."
                  />
                  <p className="text-xs text-muted-foreground">{message.length}/800 characters</p>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={message.trim().length < 10 || apply.isPending}
                  >
                    {apply.isPending ? 'Submitting…' : 'Apply to join'}
                  </Button>
                </form>
              ) : project.myApplication ? (
                <div className="mt-4 rounded-xl border border-border bg-muted/40 p-4">
                  <StatusBadge status={project.myApplication.status} />
                  <p className="mt-3 text-sm text-muted-foreground">
                    {project.myApplication.decisionNote ||
                      'Your application is with the project team.'}
                  </p>
                </div>
              ) : !user ? (
                <div className="mt-4 space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Sign in and become an approved member to apply.
                  </p>
                  <Button asChild className="w-full">
                    <Link to="/login" state={{ from: `/projects/${project.id}` }}>
                      Sign in
                    </Link>
                  </Button>
                </div>
              ) : !isApprovedMember ? (
                <div className="mt-4 space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Membership approval is required to join project teams.
                  </p>
                  <Button asChild variant="outline" className="w-full">
                    <Link to="/membership-status">View membership status</Link>
                  </Button>
                </div>
              ) : project.status !== 'RECRUITING' ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  This project is not currently recruiting new team members.
                </p>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  This project is not accepting public applications.
                </p>
              )}
            </Card>
            {project.permissions.canManage && (
              <Button asChild className="w-full">
                <Link to={`/app/projects/${project.id}`}>
                  Manage project <ArrowUpRight className="size-4" />
                </Link>
              </Button>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}
