import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, FolderKanban, Plus, Search, Users } from 'lucide-react';
import { PROJECT_STATUSES, projectStatusLabels, projectVisibilityLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserAvatar } from '@/components/ui/avatar';
import { apiRequest } from '@/lib/api';
import type { PageMeta, ProjectListItem } from '@/types/models';

const publicStatuses = new Set(['RECRUITING', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED']);

export default function MemberProjectsPage() {
  const [params, setParams] = useSearchParams();
  const mode = params.get('view') === 'discover' ? 'discover' : 'mine';
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const technology = params.get('technology') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const query = params.get('q') ?? '';
  const [search, setSearch] = useState(query);

  const queryString = useMemo(() => {
    const values = new URLSearchParams({ page: String(page), pageSize: '9' });
    if (mode === 'mine') values.set('mine', 'true');
    if (query) values.set('q', query);
    if (status) values.set('status', status);
    if (category) values.set('category', category);
    if (technology) values.set('technology', technology);
    return values.toString();
  }, [category, mode, page, query, status, technology]);

  const projects = useQuery({
    queryKey: ['projects', 'member-list', mode, query, status, category, technology, page],
    queryFn: () =>
      apiRequest<{ data: ProjectListItem[]; meta: PageMeta }>(`/api/projects?${queryString}`),
  });
  const technologies = useQuery({
    queryKey: ['projects', 'technology-options'],
    queryFn: () =>
      apiRequest<{ data: { value: string; count: number }[] }>(
        '/api/projects/technology-options',
      ).then((response) => response.data),
    enabled: mode === 'discover',
  });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    update('q', search.trim());
  };

  const clearFilters = () => {
    setSearch('');
    setParams(mode === 'mine' ? { view: 'mine' } : { view: 'discover' });
  };

  const statusOptions =
    mode === 'mine'
      ? PROJECT_STATUSES
      : PROJECT_STATUSES.filter((item) => publicStatuses.has(item));
  const hasFilters = Boolean(query || status || category || technology);

  return (
    <>
      <Seo
        title="Member projects"
        description="Manage your SPEC project teams or discover collaborative projects."
        noIndex
      />
      <PageHeader
        eyebrow="Build together"
        title="Projects"
        description="Move your team’s ideas forward, track delivery, and find projects that need your skills."
        actions={
          <Button asChild>
            <Link to="/app/projects/new">
              <Plus className="size-4" />
              Propose a project
            </Link>
          </Button>
        }
      />

      <Tabs value={mode} onValueChange={(value) => update('view', value)} className="mb-6">
        <TabsList aria-label="Project lists">
          <TabsTrigger value="mine">My projects</TabsTrigger>
          <TabsTrigger value="discover">Discover projects</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="mb-7 p-4 sm:p-5">
        <form
          className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px_190px_auto]"
          onSubmit={submitSearch}
        >
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder="Search projects or skills"
              aria-label="Search projects"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => update('status', event.target.value)}
            aria-label="Filter by project status"
          >
            <option value="">All statuses</option>
            {statusOptions.map((item) => (
              <option key={item} value={item}>
                {projectStatusLabels[item]}
              </option>
            ))}
          </Select>
          <Input
            value={category}
            onChange={(event) => update('category', event.target.value)}
            placeholder="Category"
            aria-label="Filter by category"
          />
          <Select
            value={technology}
            onChange={(event) => update('technology', event.target.value)}
            aria-label="Filter by technology"
            disabled={mode === 'mine'}
          >
            <option value="">All technologies</option>
            {technologies.data?.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value} ({item.count})
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Apply
          </Button>
        </form>
        {mode === 'discover' && technologies.isError && (
          <div
            className="mb-4 flex flex-col gap-3 rounded-xl border border-warning/25 bg-warning/5 px-4 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <p>
              Technology filter options are unavailable. You can still browse and search projects.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void technologies.refetch()}
            >
              Retry technologies
            </Button>
          </div>
        )}
        {hasFilters && (
          <Button type="button" variant="link" size="sm" className="mt-3" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </Card>

      {projects.isPending ? (
        <LoadingState label="Loading projects" cards={6} />
      ) : projects.isError ? (
        <ErrorState
          title="Projects could not be loaded"
          description={
            projects.error instanceof Error
              ? projects.error.message
              : 'Check your connection and try again.'
          }
          onRetry={() => void projects.refetch()}
        />
      ) : projects.data.data.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-6" />}
          title={mode === 'mine' ? 'No projects here yet' : 'No matching projects'}
          description={
            mode === 'mine'
              ? 'Propose a project or join a recruiting team to start collaborating.'
              : 'Try a broader search or clear the filters to see more club projects.'
          }
          action={
            mode === 'mine' ? (
              <Button asChild>
                <Link to="/app/projects/new">
                  <Plus className="size-4" />
                  Propose a project
                </Link>
              </Button>
            ) : (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <p>
              {projects.data.meta.total} project{projects.data.meta.total === 1 ? '' : 's'}
            </p>
            <p>
              {mode === 'mine'
                ? 'Projects where you lead or serve on the team'
                : 'Approved projects visible to members'}
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {projects.data.data.map((project) => (
              <Card
                key={project.id}
                className="group surface-hover flex h-full flex-col overflow-hidden"
              >
                {project.coverImageUrl ? (
                  <img
                    src={project.coverImageUrl}
                    alt=""
                    className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-gradient-to-br from-primary/10 via-secondary/10 to-accent">
                    <FolderKanban className="size-10 text-primary/60" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-4 flex flex-wrap gap-2">
                    <StatusBadge
                      status={project.status}
                      label={
                        projectStatusLabels[project.status as keyof typeof projectStatusLabels]
                      }
                    />
                    <Badge variant="outline">
                      {projectVisibilityLabels[
                        project.visibility as keyof typeof projectVisibilityLabels
                      ] ?? project.visibility}
                    </Badge>
                    {project.category && <Badge variant="muted">{project.category}</Badge>}
                  </div>
                  <Link
                    to={`/app/projects/${project.id}`}
                    className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <h2 className="font-display text-xl font-semibold leading-snug transition-colors group-hover:text-primary">
                      {project.title}
                    </h2>
                  </Link>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {project.summary}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {project.technologies.slice(0, 5).map((item) => (
                      <Badge key={item} variant="secondary">
                        {item}
                      </Badge>
                    ))}
                    {project.technologies.length > 5 && (
                      <Badge variant="muted">+{project.technologies.length - 5}</Badge>
                    )}
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-2">
                      <UserAvatar
                        name={project.leader.fullName}
                        src={project.leader.avatarUrl}
                        className="size-6"
                      />
                      {project.leader.fullName}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Users className="size-3.5" />
                      {project.memberCount}
                    </span>
                    <Link
                      to={`/app/projects/${project.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      Open <ArrowUpRight className="size-3.5" />
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <Pagination
            className="mt-10"
            page={projects.data.meta.page}
            totalPages={projects.data.meta.totalPages}
            onPageChange={(next) => update('page', String(next))}
          />
        </>
      )}
    </>
  );
}
