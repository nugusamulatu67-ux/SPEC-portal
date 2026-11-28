import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FolderKanban, Search, SlidersHorizontal } from 'lucide-react';
import { PROJECT_STATUSES, projectStatusLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/common';
import { ProjectCard } from '@/components/cards/content-cards';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { apiRequest } from '@/lib/api';
import type { ProjectListItem, PageMeta } from '@/types/models';

export default function ProjectsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const status = params.get('status') ?? '';
  const technology = params.get('technology') ?? '';
  const page = Number(params.get('page') ?? 1);
  const searchParams = new URLSearchParams(params);
  const queryKey = useMemo(
    () => ['projects', 'public', searchParams.toString(), page],
    [searchParams.toString(), page],
  );
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: () =>
      apiRequest<{ data: ProjectListItem[]; meta: PageMeta }>(
        `/api/projects?${new URLSearchParams({ status, technology, q: params.get('q') ?? '', page: String(page), pageSize: '9' })}`,
      ),
  });
  const technologies = useQuery({
    queryKey: ['projects', 'technologies'],
    queryFn: () =>
      apiRequest<{ data: { value: string; count: number }[] }>(
        '/api/projects/technology-options',
      ).then((r) => r.data),
  });
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <>
      <Seo
        title="Projects"
        description="Explore collaborative software projects proposed and delivered by SPEC students at Jimma Institute of Technology."
      />
      <div className="container-page py-12 sm:py-16">
        <PageHeader
          eyebrow="Student-built"
          title="Project showcase"
          description="Explore public club projects, the teams behind them, and the technologies they use."
        />
        <form
          className="mb-8 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            update('q', search.trim());
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder="Search projects or technologies"
              aria-label="Search projects"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => update('status', event.target.value)}
            className="sm:w-48"
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {PROJECT_STATUSES.filter((item) =>
              ['RECRUITING', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED'].includes(item),
            ).map((item) => (
              <option key={item} value={item}>
                {projectStatusLabels[item]}
              </option>
            ))}
          </Select>
          <Select
            value={technology}
            onChange={(event) => update('technology', event.target.value)}
            className="sm:w-48"
            aria-label="Filter by technology"
          >
            <option value="">All technologies</option>
            {technologies.data?.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value} ({item.count})
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            <SlidersHorizontal className="size-4" />
            Filter
          </Button>
        </form>
        {isPending ? (
          <LoadingState cards={6} />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : data.data.length ? (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.data.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
            <Pagination
              className="mt-10"
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              onPageChange={(next) => update('page', String(next))}
            />
          </>
        ) : (
          <EmptyState
            icon={<FolderKanban className="size-6" />}
            title="No public projects found"
            description="Projects appear here after administrator approval. Try clearing the filters or propose one as an approved member."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setParams({});
                }}
              >
                Clear filters
              </Button>
            }
          />
        )}
      </div>
    </>
  );
}
