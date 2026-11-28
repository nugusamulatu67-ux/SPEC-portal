import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  FileText,
  Search,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { DIFFICULTIES, difficultyLabels, resourceTypeLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { TrackCard } from '@/components/cards/content-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError, apiRequest } from '@/lib/api';
import type { LearningResource, LearningTrackListItem, PageMeta } from '@/types/models';

const PAGE_SIZE = 9;

function safeExternalUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function LearningPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'resources' ? 'resources' : 'tracks';
  const q = params.get('q')?.trim() ?? '';
  const categoryId = params.get('categoryId') ?? '';
  const difficulty = params.get('difficulty') ?? '';
  const parsedPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const paramsString = params.toString();
  const [search, setSearch] = useState(q);

  useEffect(() => setSearch(q), [q]);

  const categoriesQuery = useQuery({
    queryKey: ['learning', 'categories'],
    queryFn: () =>
      apiRequest<{
        data: { id: string; name: string; description: string | null; trackCount: number }[];
      }>('/api/learning/categories').then((response) => response.data),
    enabled: tab === 'tracks',
  });

  const tracksQuery = useQuery({
    queryKey: ['learning', 'member', 'tracks', paramsString],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (q) query.set('q', q);
      if (categoryId) query.set('categoryId', categoryId);
      if (difficulty) query.set('difficulty', difficulty);
      return apiRequest<{ data: LearningTrackListItem[]; meta: PageMeta }>(
        `/api/learning/tracks?${query}`,
      );
    },
    enabled: tab === 'tracks',
  });

  const resourcesQuery = useQuery({
    queryKey: ['learning', 'member', 'resources', paramsString],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (q) query.set('q', q);
      return apiRequest<{ data: LearningResource[]; meta: PageMeta }>(
        `/api/learning/resources?${query}`,
      );
    },
    enabled: tab === 'resources',
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const applySearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateParam('q', search.trim());
  };

  const clearFilters = () => {
    setSearch('');
    setParams(tab === 'resources' ? { tab: 'resources' } : {});
  };

  return (
    <>
      <Seo
        title="Learning"
        description="Continue your SPEC learning tracks and explore curated member resources."
        noIndex
      />
      <PageHeader
        eyebrow="Grow with SPEC"
        title="Your learning workspace"
        description="Build practical skills through structured tracks, lessons, and resources selected for the SPEC community."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/app/challenges">
                <Swords className="size-4" /> Challenges
              </Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/app/achievements">
                <Trophy className="size-4" /> Achievements
              </Link>
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(value) => updateParam('tab', value)} className="mb-7">
        <TabsList aria-label="Learning content">
          <TabsTrigger value="tracks">
            <BookOpen className="mr-2 size-4" /> Learning tracks
          </TabsTrigger>
          <TabsTrigger value="resources">
            <FileText className="mr-2 size-4" /> Resources
          </TabsTrigger>
        </TabsList>

        <form
          onSubmit={applySearch}
          className="surface mb-7 flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search
              className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder={
                tab === 'tracks' ? 'Search tracks by title or topic' : 'Search resources'
              }
              aria-label={tab === 'tracks' ? 'Search learning tracks' : 'Search learning resources'}
            />
          </div>
          {tab === 'tracks' && (
            <>
              <Select
                value={categoryId}
                onChange={(event) => updateParam('categoryId', event.target.value)}
                className="sm:w-48"
                aria-label="Filter tracks by category"
              >
                <option value="">All categories</option>
                {categoriesQuery.data?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
              <Select
                value={difficulty}
                onChange={(event) => updateParam('difficulty', event.target.value)}
                className="sm:w-44"
                aria-label="Filter tracks by difficulty"
              >
                <option value="">All levels</option>
                {DIFFICULTIES.map((item) => (
                  <option key={item} value={item}>
                    {difficultyLabels[item]}
                  </option>
                ))}
              </Select>
            </>
          )}
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>

        {tab === 'tracks' && categoriesQuery.isError && (
          <div
            className="mb-5 flex flex-col gap-3 rounded-xl border border-warning/25 bg-warning/5 px-4 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <p>Category filters are unavailable. You can still search and browse all tracks.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void categoriesQuery.refetch()}
            >
              Retry categories
            </Button>
          </div>
        )}

        <TabsContent value="tracks">
          {tracksQuery.isPending ? (
            <LoadingState label="Loading learning tracks" cards={6} />
          ) : tracksQuery.isError ? (
            <ErrorState
              title="Tracks could not be loaded"
              description={
                tracksQuery.error instanceof ApiError ? tracksQuery.error.message : undefined
              }
              onRetry={() => void tracksQuery.refetch()}
            />
          ) : tracksQuery.data.data.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-6" />}
              title="No tracks match your filters"
              description="Try another search or clear the filters to explore all published learning tracks."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
                {tracksQuery.data.meta.total} published track
                {tracksQuery.data.meta.total === 1 ? '' : 's'}
              </p>
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {tracksQuery.data.data.map((track) => (
                  <TrackCard key={track.id} track={track} member />
                ))}
              </div>
              <Pagination
                className="mt-10"
                page={tracksQuery.data.meta.page}
                totalPages={tracksQuery.data.meta.totalPages}
                onPageChange={(next) => updateParam('page', String(next))}
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="resources">
          {resourcesQuery.isPending ? (
            <LoadingState label="Loading learning resources" cards={6} />
          ) : resourcesQuery.isError ? (
            <ErrorState
              title="Resources could not be loaded"
              description={
                resourcesQuery.error instanceof ApiError ? resourcesQuery.error.message : undefined
              }
              onRetry={() => void resourcesQuery.refetch()}
            />
          ) : resourcesQuery.data.data.length === 0 ? (
            <EmptyState
              icon={<FileText className="size-6" />}
              title="No resources found"
              description="Try a broader search. New articles, documentation, videos, and repositories will appear here when published."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <>
              <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
                {resourcesQuery.data.meta.total} resource
                {resourcesQuery.data.meta.total === 1 ? '' : 's'}
              </p>
              <div className="grid gap-5 md:grid-cols-2">
                {resourcesQuery.data.data.map((resource) => {
                  const href = safeExternalUrl(resource.url);
                  const typeLabel =
                    resourceTypeLabels[resource.type as keyof typeof resourceTypeLabels] ??
                    resource.type.replaceAll('_', ' ');
                  return (
                    <article key={resource.id} className="surface surface-hover flex flex-col p-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          <FileText className="size-3.5" /> {typeLabel}
                        </Badge>
                        {resource.category && <Badge variant="outline">{resource.category}</Badge>}
                      </div>
                      <h2 className="mt-4 font-display text-xl font-semibold leading-snug">
                        {resource.title}
                      </h2>
                      {resource.description && (
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                          {resource.description}
                        </p>
                      )}
                      {resource.track && (
                        <Link
                          to={`/app/learning/${resource.track.id}`}
                          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                        >
                          <BookOpen className="size-3.5" /> {resource.track.title}
                        </Link>
                      )}
                      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-5">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                          >
                            Open resource <ExternalLink className="size-4" />
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            External link unavailable
                          </span>
                        )}
                        {href && (
                          <span className="hidden max-w-[45%] truncate text-xs text-muted-foreground sm:block">
                            {new URL(href).hostname}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              <Pagination
                className="mt-10"
                page={resourcesQuery.data.meta.page}
                totalPages={resourcesQuery.data.meta.totalPages}
                onPageChange={(next) => updateParam('page', String(next))}
              />
            </>
          )}
        </TabsContent>
      </Tabs>

      <div className="mt-10 flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-5 text-sm text-muted-foreground">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Looking for a way to apply what you learn? Explore open challenges and track your
          achievements in your{' '}
          <Link
            to="/app/challenges"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            member workspace <ArrowUpRight className="size-3.5" />
          </Link>
          .
        </p>
      </div>
    </>
  );
}
