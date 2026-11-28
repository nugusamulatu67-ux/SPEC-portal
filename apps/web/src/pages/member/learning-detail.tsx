import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  LockKeyhole,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import { difficultyLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState } from '@/components/common';
import { ProgressBar } from '@/components/cards/content-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiError, apiRequest } from '@/lib/api';
import type { LearningTrackDetail } from '@/types/models';

function formatDuration(minutes: number | null) {
  if (!minutes) return 'Self-paced';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

export default function LearningDetailPage() {
  const { trackId = '' } = useParams();
  const {
    data: track,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['learning', 'track', trackId],
    queryFn: () =>
      apiRequest<{ data: LearningTrackDetail }>(
        `/api/learning/tracks/${encodeURIComponent(trackId)}`,
      ).then((response) => response.data),
  });

  if (isPending) {
    return (
      <>
        <Seo title="Learning track" noIndex />
        <LoadingState label="Loading learning track" cards={1} />
      </>
    );
  }

  if (isError || !track) {
    return (
      <>
        <Seo title="Learning track unavailable" noIndex />
        <ErrorState
          title="Learning track not available"
          description={error instanceof ApiError ? error.message : undefined}
          onRetry={() => void refetch()}
        />
      </>
    );
  }

  const lessons = track.modules.flatMap((module) => module.lessons);
  const continueLesson = lessons.find((lesson) => !lesson.completed) ?? lessons[0];
  const lessonBase = `/app/learning/${track.id}/lessons`;
  const isComplete =
    lessons.length > 0 && track.progress.completedLessons === track.progress.totalLessons;

  return (
    <>
      <Seo title={track.title} description={track.description} noIndex />
      <Link
        to="/app/learning"
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to learning
      </Link>

      <section className="relative mb-8 overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/[0.12] via-card to-secondary/[0.08] p-6 shadow-soft sm:p-10">
        <div
          className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-primary/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{track.category.name}</Badge>
            <Badge
              variant={
                track.difficulty === 'BEGINNER'
                  ? 'success'
                  : track.difficulty === 'INTERMEDIATE'
                    ? 'warning'
                    : 'outline'
              }
            >
              {difficultyLabels[track.difficulty as keyof typeof difficultyLabels] ??
                track.difficulty}
            </Badge>
            {track.locked && (
              <Badge variant="outline">
                <LockKeyhole className="size-3.5" /> Member access required
              </Badge>
            )}
          </div>
          <h1 className="mt-5 font-display text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            {track.title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {track.description}
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <BookOpen className="size-4 text-primary" /> {track.modules.length} modules ·{' '}
              {lessons.length} lessons
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock3 className="size-4 text-primary" /> {formatDuration(track.estimatedMinutes)}
            </span>
            {!track.locked && (
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" /> {track.progress.completedLessons}{' '}
                completed
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {track.prerequisites && (
            <Card className="mb-8 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <ShieldCheck className="size-4.5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold">Before you begin</h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {track.prerequisites}
                  </p>
                </div>
              </div>
            </Card>
          )}

          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Curriculum
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold">Course content</h2>
            </div>
            {!track.locked && lessons.length > 0 && (
              <span className="text-sm text-muted-foreground">
                {track.progress.percent}% complete
              </span>
            )}
          </div>

          {track.modules.length === 0 || lessons.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-6" />}
              title="Lessons are being prepared"
              description="This track does not have any published lessons yet. Check back soon for the full curriculum."
            />
          ) : (
            <div className="space-y-7">
              {track.modules.map((module, moduleIndex) => (
                <section key={module.id} aria-labelledby={`module-${module.id}`}>
                  <div className="mb-3 flex items-start gap-3 px-1">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-mono text-xs font-bold text-primary">
                      {String(moduleIndex + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <h3
                        id={`module-${module.id}`}
                        className="font-display text-lg font-semibold leading-snug"
                      >
                        {module.title}
                      </h3>
                      {module.description && (
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          {module.description}
                        </p>
                      )}
                    </div>
                  </div>
                  {module.lessons.length === 0 ? (
                    <Card className="p-5 text-sm text-muted-foreground">
                      No lessons in this module yet.
                    </Card>
                  ) : (
                    <Card className="divide-y divide-border overflow-hidden">
                      {module.lessons.map((lesson) => {
                        const statusIcon = lesson.completed ? (
                          <CheckCircle2 className="size-5 shrink-0 text-success" />
                        ) : track.locked ? (
                          <LockKeyhole className="size-5 shrink-0 text-muted-foreground" />
                        ) : (
                          <PlayCircle className="size-5 shrink-0 text-primary" />
                        );
                        const content = (
                          <>
                            {statusIcon}
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium leading-snug">
                                {lesson.title}
                              </span>
                              {track.locked && (
                                <span className="mt-1 block text-xs text-muted-foreground">
                                  Members only
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {lesson.estimatedMinutes
                                ? `${lesson.estimatedMinutes} min`
                                : 'Lesson'}
                            </span>
                            {!track.locked && (
                              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                            )}
                          </>
                        );
                        return track.locked ? (
                          <div
                            key={lesson.id}
                            className="flex items-center gap-3 bg-muted/20 p-4 sm:px-5"
                          >
                            {content}
                          </div>
                        ) : (
                          <Link
                            key={lesson.id}
                            to={`${lessonBase}/${lesson.id}`}
                            className="flex items-center gap-3 p-4 transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
                            aria-label={`${lesson.title}${lesson.completed ? ', completed' : ''}`}
                          >
                            {content}
                          </Link>
                        );
                      })}
                    </Card>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24" aria-label="Track progress and access">
          {track.locked ? (
            <Card className="border-primary/25 bg-primary/[0.05] p-6">
              <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <LockKeyhole className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold">Unlock the full track</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Approved SPEC members can access every lesson, watch supported videos, and save
                their progress.
              </p>
              <Button asChild className="mt-5 w-full">
                <Link to="/membership-status">Check membership access</Link>
              </Button>
            </Card>
          ) : (
            <Card className="p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold">Your progress</h2>
                <span className="font-display text-2xl font-bold tabular-nums text-primary">
                  {track.progress.percent}%
                </span>
              </div>
              <ProgressBar
                value={track.progress.percent}
                className="mt-4"
                label="Track completion"
              />
              <p className="mt-3 text-sm text-muted-foreground">
                {track.progress.completedLessons} of {track.progress.totalLessons} lessons completed
              </p>
              {isComplete && (
                <p className="mt-4 flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 p-3 text-sm text-success">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> Track complete. Revisit any
                  lesson to review.
                </p>
              )}
              {continueLesson && (
                <Button asChild className="mt-5 w-full">
                  <Link to={`${lessonBase}/${continueLesson.id}`}>
                    <PlayCircle className="size-4" />
                    {track.progress.completedLessons === 0
                      ? 'Start learning'
                      : isComplete
                        ? 'Review track'
                        : 'Continue learning'}
                  </Link>
                </Button>
              )}
            </Card>
          )}

          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">Track overview</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Category</dt>
                <dd className="text-right font-medium">{track.category.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Modules</dt>
                <dd className="font-medium tabular-nums">{track.modules.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Lessons</dt>
                <dd className="font-medium tabular-nums">{lessons.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Estimated time</dt>
                <dd className="text-right font-medium">{formatDuration(track.estimatedMinutes)}</dd>
              </div>
            </dl>
          </Card>
        </aside>
      </div>
    </>
  );
}
