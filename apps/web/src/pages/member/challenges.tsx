import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarClock, Code2, Search, Swords, Trophy, Users } from 'lucide-react';
import {
  DIFFICULTIES,
  challengeStatusLabels,
  challengeTypeLabels,
  difficultyLabels,
  submissionStatusLabels,
} from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { useAuth } from '@/features/auth/auth-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/ui/avatar';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ChallengeListItem, PageMeta } from '@/types/models';

const PAGE_SIZE = 9;

interface LeaderboardEntry {
  rank: number;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  score: number;
  solved: number;
}

export default function ChallengesPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const category = params.get('category')?.trim() ?? '';
  const difficulty = params.get('difficulty') ?? '';
  const requestedStatus = params.get('status') ?? '';
  const parsedPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const paramsString = params.toString();
  const [search, setSearch] = useState(q);
  const [categorySearch, setCategorySearch] = useState(category);
  const { isStaff } = useStaffStatus();

  useEffect(() => setSearch(q), [q]);
  useEffect(() => setCategorySearch(category), [category]);

  const status = requestedStatus === 'DRAFT' && !isStaff ? '' : requestedStatus;
  const challengesQuery = useQuery({
    queryKey: ['challenges', 'member', paramsString],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (q) query.set('q', q);
      if (category) query.set('category', category);
      if (difficulty) query.set('difficulty', difficulty);
      if (status) query.set('status', status);
      return apiRequest<{ data: ChallengeListItem[]; meta: PageMeta }>(`/api/challenges?${query}`);
    },
  });
  const leaderboardQuery = useQuery({
    queryKey: ['challenges', 'leaderboard'],
    queryFn: () =>
      apiRequest<{ data: LeaderboardEntry[] }>('/api/challenges/leaderboard').then(
        (response) => response.data,
      ),
    staleTime: 60_000,
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams(params);
    if (search.trim()) next.set('q', search.trim());
    else next.delete('q');
    if (categorySearch.trim()) next.set('category', categorySearch.trim());
    else next.delete('category');
    next.delete('page');
    setParams(next);
  };

  const clearFilters = () => {
    setSearch('');
    setCategorySearch('');
    setParams({});
  };

  return (
    <>
      <Seo
        title="Challenges"
        description="Practice your engineering skills with SPEC programming challenges and community submissions."
        noIndex
      />
      <PageHeader
        eyebrow="Practice and compete"
        title="Programming challenges"
        description="Apply what you know, submit your work, and learn from reviewer feedback. Open challenges accept submissions until their deadline."
        actions={
          <Button variant="outline" asChild>
            <Link to="/app/learning">
              <Code2 className="size-4" /> Browse learning tracks
            </Link>
          </Button>
        }
      />

      <form
        onSubmit={applyFilters}
        className="surface mb-8 grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_180px_170px_auto] xl:items-center"
      >
        <div className="relative">
          <Search
            className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-10"
            placeholder="Search challenges"
            aria-label="Search challenges"
          />
        </div>
        <Input
          value={categorySearch}
          onChange={(event) => setCategorySearch(event.target.value)}
          placeholder="Category, e.g. algorithms"
          aria-label="Filter by challenge category"
        />
        <Select
          value={difficulty}
          onChange={(event) => updateParam('difficulty', event.target.value)}
          aria-label="Filter challenges by difficulty"
        >
          <option value="">All levels</option>
          {DIFFICULTIES.map((item) => (
            <option key={item} value={item}>
              {difficultyLabels[item]}
            </option>
          ))}
        </Select>
        <Select
          value={status}
          onChange={(event) => updateParam('status', event.target.value)}
          aria-label="Filter challenges by status"
        >
          <option value="">All available</option>
          <option value="OPEN">Open</option>
          <option value="CLOSED">Closed</option>
          {isStaff && <option value="DRAFT">Draft</option>}
        </Select>
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>

      {!isStaff && (
        <p className="-mt-4 mb-6 text-xs text-muted-foreground">
          Draft challenges are only visible to club staff.
        </p>
      )}

      <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="challenge-results">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="challenge-results" className="font-display text-xl font-semibold">
              Challenges
            </h2>
            {challengesQuery.data && (
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {challengesQuery.data.meta.total} result
                {challengesQuery.data.meta.total === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {challengesQuery.isPending ? (
            <LoadingState label="Loading challenges" cards={4} />
          ) : challengesQuery.isError ? (
            <ErrorState
              title="Challenges could not be loaded"
              description={
                challengesQuery.error instanceof ApiError
                  ? challengesQuery.error.message
                  : undefined
              }
              onRetry={() => void challengesQuery.refetch()}
            />
          ) : challengesQuery.data.data.length === 0 ? (
            <EmptyState
              icon={<Swords className="size-6" />}
              title="No challenges match"
              description="Try a different search or clear the filters to see every open and closed challenge available to you."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="space-y-4">
                {challengesQuery.data.data.map((challenge) => {
                  const deadlinePassed = challenge.deadline
                    ? new Date(challenge.deadline).getTime() <= Date.now()
                    : false;
                  const acceptingSubmissions = challenge.status === 'OPEN' && !deadlinePassed;
                  return (
                    <Card key={challenge.id} className="surface-hover p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            status={challenge.status}
                            label={
                              challengeStatusLabels[
                                challenge.status as keyof typeof challengeStatusLabels
                              ] ?? challenge.status
                            }
                          />
                          <Badge variant="outline">{challenge.category}</Badge>
                          <Badge
                            variant={
                              challenge.difficulty === 'BEGINNER'
                                ? 'success'
                                : challenge.difficulty === 'INTERMEDIATE'
                                  ? 'warning'
                                  : 'secondary'
                            }
                          >
                            {difficultyLabels[
                              challenge.difficulty as keyof typeof difficultyLabels
                            ] ?? challenge.difficulty}
                          </Badge>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                          <Trophy className="size-4" /> {challenge.points} pts
                        </span>
                      </div>

                      <Link
                        to={`/app/challenges/${challenge.id}`}
                        className="mt-4 block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <h3 className="font-display text-xl font-semibold leading-snug transition-colors hover:text-primary">
                          {challenge.title}
                        </h3>
                      </Link>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                        {challenge.description}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        <Badge variant="muted">
                          {challengeTypeLabels[
                            challenge.type as keyof typeof challengeTypeLabels
                          ] ?? challenge.type}
                        </Badge>
                        {challenge.languages.slice(0, 4).map((language) => (
                          <Badge key={language} variant="muted">
                            {language}
                          </Badge>
                        ))}
                        {challenge.languages.length > 4 && (
                          <Badge variant="muted">+{challenge.languages.length - 4}</Badge>
                        )}
                      </div>

                      <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarClock className="size-3.5" />
                            {challenge.deadline
                              ? deadlinePassed
                                ? `Deadline passed · ${formatDateTime(challenge.deadline)}`
                                : `Closes ${formatDateTime(challenge.deadline)}`
                              : 'No deadline'}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="size-3.5" /> {challenge.submissionCount} submission
                            {challenge.submissionCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        {challenge.mySubmission ? (
                          <StatusBadge
                            status={challenge.mySubmission.status}
                            label={`You: ${submissionStatusLabels[challenge.mySubmission.status as keyof typeof submissionStatusLabels] ?? challenge.mySubmission.status}`}
                          />
                        ) : (
                          <span>
                            {acceptingSubmissions ? 'Not submitted yet' : 'Submissions closed'}
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/app/challenges/${challenge.id}`}
                        className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                      >
                        View challenge <ArrowUpRight className="size-4" />
                        <span className="sr-only">: {challenge.title}</span>
                      </Link>
                    </Card>
                  );
                })}
              </div>
              <Pagination
                className="mt-8"
                page={challengesQuery.data.meta.page}
                totalPages={challengesQuery.data.meta.totalPages}
                onPageChange={(next) => updateParam('page', String(next))}
              />
            </>
          )}
        </section>

        <aside className="xl:sticky xl:top-24" aria-labelledby="leaderboard-title">
          <Card className="overflow-hidden">
            <div className="border-b border-border bg-gradient-to-r from-primary/10 to-secondary/10 p-5">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Trophy className="size-5" />
              </span>
              <h2 id="leaderboard-title" className="mt-3 font-display text-xl font-semibold">
                Community leaderboard
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Ranked by review scores from accepted challenge submissions.
              </p>
            </div>
            {leaderboardQuery.isPending ? (
              <div className="space-y-3 p-5" role="status" aria-label="Loading leaderboard">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <Skeleton className="h-5 w-5" />
                    <Skeleton className="size-8 rounded-full" />
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-4 w-10" />
                  </div>
                ))}
              </div>
            ) : leaderboardQuery.isError ? (
              <div className="p-5" role="alert">
                <p className="text-sm text-muted-foreground">
                  {leaderboardQuery.error instanceof ApiError
                    ? leaderboardQuery.error.message
                    : 'The leaderboard could not be loaded.'}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => void leaderboardQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : leaderboardQuery.data.length === 0 ? (
              <div className="p-6 text-center">
                <Trophy className="mx-auto size-7 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">No ranked members yet</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Accepted submissions will appear here after review.
                </p>
              </div>
            ) : (
              <ol className="max-h-[34rem] divide-y divide-border overflow-y-auto">
                {leaderboardQuery.data.map((entry) => (
                  <li key={entry.userId} className="flex items-center gap-3 px-5 py-3.5">
                    <span
                      className={`w-5 shrink-0 text-center text-sm font-bold tabular-nums ${
                        entry.rank <= 3 ? 'text-primary' : 'text-muted-foreground'
                      }`}
                      aria-label={`Rank ${entry.rank}`}
                    >
                      {entry.rank}
                    </span>
                    <UserAvatar name={entry.fullName} src={entry.avatarUrl} className="size-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{entry.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {entry.solved} accepted · {entry.score} pts
                      </p>
                    </div>
                    {entry.rank <= 3 && (
                      <Trophy className="size-4 shrink-0 text-warning" aria-hidden="true" />
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}

function useStaffStatus() {
  const { user } = useAuth();
  return { isStaff: user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' };
}
