import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  ExternalLink,
  LockKeyhole,
  PlayCircle,
  RotateCcw,
} from 'lucide-react';
import { Seo } from '@/components/seo';
import { ErrorState, LoadingState } from '@/components/common';
import { ProgressBar } from '@/components/cards/content-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LearningTrackDetail, LessonDetail } from '@/types/models';

function safeHttpUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

const markdownComponents: Components = {
  a: ({ href, children }) => {
    const safeHref = safeHttpUrl(href);
    if (!safeHref) return <span>{children}</span>;
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary underline underline-offset-4"
      >
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  },
  img: ({ src, alt }) => {
    const safeSrc = safeHttpUrl(src);
    return safeSrc ? (
      <img
        src={safeSrc}
        alt={alt ?? ''}
        loading="lazy"
        className="my-6 rounded-xl border border-border"
      />
    ) : null;
  },
  h1: ({ children }) => (
    <h2 className="mb-4 mt-9 font-display text-3xl font-bold tracking-tight first:mt-0">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 className="mb-3 mt-8 font-display text-2xl font-bold tracking-tight first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-3 mt-7 font-display text-xl font-semibold first:mt-0">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mb-2 mt-6 font-display text-lg font-semibold first:mt-0">{children}</h4>
  ),
  p: ({ children }) => <p className="my-4 leading-7 text-muted-foreground">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-5 list-disc space-y-2 pl-6 leading-7 text-muted-foreground marker:text-primary">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-5 list-decimal space-y-2 pl-6 leading-7 text-muted-foreground marker:text-primary">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-6 border-l-4 border-primary/50 bg-primary/[0.05] px-5 py-3 text-muted-foreground">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.9em] text-foreground">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="my-6 overflow-x-auto rounded-xl border border-border bg-slate-950 p-4 font-mono text-sm leading-6 text-slate-100">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-6 overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-border bg-muted/60 px-4 py-3 text-left font-semibold">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border px-4 py-3 text-muted-foreground last:border-0">
      {children}
    </td>
  ),
  hr: () => <hr className="my-8 border-border" />,
};

export default function LessonPage() {
  const { trackId = '', lessonId = '' } = useParams();
  const queryClient = useQueryClient();
  const lessonQuery = useQuery({
    queryKey: ['learning', 'lesson', trackId, lessonId],
    queryFn: () =>
      apiRequest<{ data: LessonDetail }>(
        `/api/learning/tracks/${encodeURIComponent(trackId)}/lessons/${encodeURIComponent(lessonId)}`,
      ).then((response) => response.data),
  });
  const trackQuery = useQuery({
    queryKey: ['learning', 'track', trackId],
    queryFn: () =>
      apiRequest<{ data: LearningTrackDetail }>(
        `/api/learning/tracks/${encodeURIComponent(trackId)}`,
      ).then((response) => response.data),
    enabled: Boolean(trackId),
  });

  const progressMutation = useMutation({
    mutationFn: (completed: boolean) =>
      apiRequest<{
        data: {
          completed: boolean;
          progress: { totalLessons: number; completedLessons: number; percent: number };
        };
      }>(`/api/learning/lessons/${encodeURIComponent(lessonId)}/progress`, {
        method: 'POST',
        body: JSON.stringify({ completed }),
      }),
    onSuccess: (response) => {
      const completed = response.data.completed;
      queryClient.setQueryData<LessonDetail>(
        ['learning', 'lesson', trackId, lessonId],
        (current) =>
          current
            ? { ...current, completed, completedAt: completed ? new Date().toISOString() : null }
            : current,
      );
      toast.success(completed ? 'Lesson marked complete.' : 'Lesson marked incomplete.');
      void queryClient.invalidateQueries({ queryKey: ['learning'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['achievements'] });
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Your progress could not be saved. Please try again.',
      ),
  });

  if (lessonQuery.isPending) {
    return (
      <>
        <Seo title="Lesson" noIndex />
        <LoadingState label="Loading lesson" cards={1} />
      </>
    );
  }

  if (lessonQuery.isError || !lessonQuery.data) {
    return (
      <>
        <Seo title="Lesson unavailable" noIndex />
        <ErrorState
          title="Lesson not available"
          description={
            lessonQuery.error instanceof ApiError ? lessonQuery.error.message : undefined
          }
          onRetry={() => void lessonQuery.refetch()}
        />
      </>
    );
  }

  const lesson = lessonQuery.data;
  const videoUrl = safeHttpUrl(lesson.videoUrl);
  const track = trackQuery.data;
  const trackLessons =
    track?.modules.flatMap((module) =>
      module.lessons.map((item) => ({ ...item, moduleTitle: module.title })),
    ) ?? [];
  const currentIndex = trackLessons.findIndex((item) => item.id === lesson.id);
  const previousLesson = currentIndex > 0 ? trackLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 ? trackLessons[currentIndex + 1] : null;
  const lessonBase = `/app/learning/${lesson.track.id}/lessons`;

  return (
    <>
      <Seo title={lesson.title} description={`Lesson from ${lesson.track.title}`} noIndex />
      <Link
        to={`/app/learning/${lesson.track.id}`}
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to {lesson.track.title}
      </Link>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="min-w-0">
          <header className="border-b border-border pb-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{lesson.module.title}</Badge>
              {lesson.completed && (
                <Badge variant="success">
                  <CheckCircle2 className="size-3.5" /> Completed
                </Badge>
              )}
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {lesson.title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {lesson.estimatedMinutes !== null && (
                <span className="inline-flex items-center gap-2">
                  <Clock3 className="size-4 text-primary" /> {lesson.estimatedMinutes} min read
                </span>
              )}
              {lesson.completed && lesson.completedAt && (
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success" /> Completed{' '}
                  {formatDate(lesson.completedAt)}
                </span>
              )}
            </div>
          </header>

          {videoUrl && (
            <section className="mt-7" aria-label="Lesson video">
              <video
                src={videoUrl}
                controls
                preload="metadata"
                className="aspect-video w-full rounded-2xl border border-border bg-slate-950 shadow-soft"
                aria-label={`Video for ${lesson.title}`}
              >
                Your browser does not support embedded video.
              </video>
              <a
                href={videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                Open video in a new tab <ExternalLink className="size-4" />
              </a>
            </section>
          )}

          <div className="lesson-content mt-8 max-w-3xl text-base">
            {lesson.contentMarkdown.trim() ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeSanitize]}
                components={markdownComponents}
                skipHtml
              >
                {lesson.contentMarkdown}
              </ReactMarkdown>
            ) : (
              <p className="rounded-xl border border-border bg-muted/30 p-5 text-sm text-muted-foreground">
                No written content has been added to this lesson yet.
              </p>
            )}
          </div>

          <Card className="mt-10 flex flex-col gap-4 border-primary/20 bg-primary/[0.04] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h2 className="font-display text-lg font-semibold">
                {lesson.completed ? 'Lesson completed' : 'Finished this lesson?'}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {lesson.completed
                  ? 'You can mark it incomplete if you need to revisit it.'
                  : 'Save your progress and continue with the curriculum.'}
              </p>
            </div>
            <Button
              variant={lesson.completed ? 'outline' : 'default'}
              onClick={() => progressMutation.mutate(!lesson.completed)}
              loading={progressMutation.isPending}
              aria-busy={progressMutation.isPending}
              className="shrink-0"
            >
              {lesson.completed ? (
                <RotateCcw className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {lesson.completed ? 'Mark incomplete' : 'Mark complete'}
            </Button>
          </Card>

          <nav
            className="mt-6 flex items-center justify-between gap-3"
            aria-label="Lesson navigation"
          >
            {previousLesson ? (
              <Button asChild variant="outline">
                <Link to={`${lessonBase}/${previousLesson.id}`} rel="prev">
                  <ArrowLeft className="size-4" />
                  <span className="hidden max-w-48 truncate sm:inline">{previousLesson.title}</span>
                  <span className="sm:hidden">Previous</span>
                </Link>
              </Button>
            ) : (
              <span />
            )}
            {nextLesson ? (
              <Button asChild>
                <Link to={`${lessonBase}/${nextLesson.id}`} rel="next">
                  <span className="hidden max-w-48 truncate sm:inline">{nextLesson.title}</span>
                  <span className="sm:hidden">Next</span>
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link to={`/app/learning/${lesson.track.id}`}>
                  Back to track <ArrowRight className="size-4" />
                </Link>
              </Button>
            )}
          </nav>
        </article>

        <aside className="space-y-5 lg:sticky lg:top-24" aria-label="Track curriculum">
          {trackQuery.isPending ? (
            <Card className="p-5" role="status" aria-label="Loading track curriculum">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="mt-4 h-2 w-full" />
              <div className="mt-5 space-y-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <Skeleton className="size-4 shrink-0 rounded-full" />
                    <Skeleton className="h-4 flex-1" />
                  </div>
                ))}
              </div>
            </Card>
          ) : trackQuery.isError || !track ? (
            <Card className="p-5">
              <h2 className="font-display text-lg font-semibold">Curriculum unavailable</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                The lesson is still available, but previous and next navigation could not be loaded.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => void trackQuery.refetch()}
              >
                Try again
              </Button>
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-semibold">Track progress</h2>
                  <span className="text-sm font-semibold tabular-nums text-primary">
                    {track.progress.percent}%
                  </span>
                </div>
                <ProgressBar
                  value={track.progress.percent}
                  className="mt-3"
                  label="Track completion"
                />
                <p className="mt-3 text-xs text-muted-foreground">
                  {track.progress.completedLessons} of {track.progress.totalLessons} lessons
                  complete
                </p>
              </Card>
              {track.locked ? (
                <Card className="flex items-start gap-3 p-5 text-sm text-muted-foreground">
                  <LockKeyhole className="mt-0.5 size-4 shrink-0 text-primary" />
                  This track is currently locked for your account.
                </Card>
              ) : (
                <Card className="overflow-hidden">
                  <div className="border-b border-border p-5">
                    <h2 className="font-display text-lg font-semibold">In this track</h2>
                    <p className="mt-1 text-xs text-muted-foreground">{track.title}</p>
                  </div>
                  <nav
                    className="max-h-[28rem] overflow-y-auto p-2"
                    aria-label="Lessons in this track"
                  >
                    {track.modules.map((module, moduleIndex) => (
                      <div key={module.id} className="mb-3 last:mb-0">
                        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {moduleIndex + 1}. {module.title}
                        </p>
                        {module.lessons.map((item) => (
                          <Link
                            key={item.id}
                            to={`${lessonBase}/${item.id}`}
                            aria-current={item.id === lesson.id ? 'page' : undefined}
                            className={cn(
                              'flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              item.id === lesson.id
                                ? 'bg-primary/10 font-medium text-primary'
                                : 'text-muted-foreground',
                            )}
                          >
                            {item.completed ? (
                              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                            ) : item.id === lesson.id ? (
                              <PlayCircle className="mt-0.5 size-4 shrink-0 text-primary" />
                            ) : (
                              <BookOpen className="mt-0.5 size-4 shrink-0 opacity-60" />
                            )}
                            <span className="leading-snug">{item.title}</span>
                          </Link>
                        ))}
                      </div>
                    ))}
                  </nav>
                </Card>
              )}
            </>
          )}
          {track?.modules.length === 0 && (
            <Card className="p-5">
              <SkeletonText lines={2} />
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
