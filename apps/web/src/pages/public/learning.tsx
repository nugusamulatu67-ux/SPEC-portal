import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Search } from 'lucide-react';
import { DIFFICULTIES, difficultyLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/common';
import { TrackCard } from '@/components/cards/content-cards';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { apiRequest } from '@/lib/api';
import type { LearningTrackListItem, PageMeta } from '@/types/models';

export default function LearningPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const difficulty = params.get('difficulty') ?? '';
  const categoryId = params.get('categoryId') ?? '';
  const page = Number(params.get('page') ?? 1);
  const paramsString = params.toString();
  const queryKey = useMemo(() => ['learning', 'public', paramsString, page], [paramsString, page]);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: () =>
      apiRequest<{ data: LearningTrackListItem[]; meta: PageMeta }>(
        `/api/learning/tracks?${new URLSearchParams({ difficulty, categoryId, q: params.get('q') ?? '', page: String(page), pageSize: '9' })}`,
      ),
  });
  const categories = useQuery({
    queryKey: ['learning', 'categories'],
    queryFn: () =>
      apiRequest<{ data: { id: string; name: string; trackCount: number }[] }>(
        '/api/learning/categories',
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
        title="Learning"
        description="Explore SPEC learning tracks in programming, engineering, and collaborative software development."
      />
      <div className="container-page py-12 sm:py-16">
        <PageHeader
          eyebrow="Learning hub"
          title="Build your foundations"
          description="Browse published tracks and their curriculum. Approved members can access lessons and record progress."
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
              placeholder="Search learning tracks"
              aria-label="Search learning tracks"
            />
          </div>
          <Select
            value={categoryId}
            onChange={(event) => update('categoryId', event.target.value)}
            className="sm:w-48"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          <Select
            value={difficulty}
            onChange={(event) => update('difficulty', event.target.value)}
            className="sm:w-44"
            aria-label="Filter by difficulty"
          >
            <option value="">All levels</option>
            {DIFFICULTIES.map((item) => (
              <option key={item} value={item}>
                {difficultyLabels[item]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        {isPending ? (
          <LoadingState cards={6} />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : data.data.length ? (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.data.map((track) => (
                <TrackCard key={track.id} track={track} />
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
            icon={<BookOpen className="size-6" />}
            title="No published tracks match"
            description="Try a different search, or check back when new learning content is published."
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
