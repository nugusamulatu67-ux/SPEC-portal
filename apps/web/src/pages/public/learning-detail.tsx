import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, CheckCircle2, Clock3, LockKeyhole, PlayCircle } from 'lucide-react';
import { difficultyLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { ErrorState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ProgressBar } from '@/components/cards/content-cards';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/features/auth/auth-provider';
import type { LearningTrackDetail } from '@/types/models';

export default function LearningDetailPage() {
  const { trackId = '' } = useParams();
  const { user, isApprovedMember } = useAuth();
  const {
    data: track,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['learning', 'track', trackId],
    queryFn: () =>
      apiRequest<{ data: LearningTrackDetail }>(
        `/api/learning/tracks/${encodeURIComponent(trackId)}`,
      ).then((r) => r.data),
  });
  if (isPending)
    return (
      <div className="container-page py-12">
        <LoadingState cards={1} />
      </div>
    );
  if (isError || !track)
    return (
      <div className="container-page py-12">
        <ErrorState title="Learning track not available" onRetry={() => void refetch()} />
      </div>
    );
  const unlocked = !track.locked;
  const lessonBase = `/app/learning/${track.id}/lessons`;

  return (
    <>
      <Seo title={track.title} description={track.description} image={track.coverImageUrl} />
      <div className="container-page py-8 sm:py-12">
        <Link
          to="/learn"
          className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to learning
        </Link>
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{track.category.name}</Badge>
              <Badge variant={track.difficulty === 'BEGINNER' ? 'success' : 'warning'}>
                {difficultyLabels[track.difficulty as keyof typeof difficultyLabels] ??
                  track.difficulty}
              </Badge>
            </div>
            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {track.title}
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {track.description}
            </p>
            {track.prerequisites && (
              <Card className="mt-6 p-5">
                <h2 className="text-sm font-semibold">Prerequisites</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {track.prerequisites}
                </p>
              </Card>
            )}
            <div className="mt-10 space-y-6">
              {track.modules.map((module, moduleIndex) => (
                <section key={module.id}>
                  <div className="mb-3 flex items-center gap-3">
                    <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                      {String(moduleIndex + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-semibold">{module.title}</h2>
                      {module.description && (
                        <p className="mt-1 text-sm text-muted-foreground">{module.description}</p>
                      )}
                    </div>
                  </div>
                  <Card className="divide-y divide-border overflow-hidden">
                    {module.lessons.map((lesson) => (
                      <div key={lesson.id} className="flex items-center gap-3 p-4">
                        {lesson.completed ? (
                          <CheckCircle2 className="size-5 shrink-0 text-success" />
                        ) : unlocked ? (
                          <PlayCircle className="size-5 shrink-0 text-primary" />
                        ) : (
                          <LockKeyhole className="size-5 shrink-0 text-muted-foreground" />
                        )}
                        {unlocked ? (
                          <Link
                            to={`${lessonBase}/${lesson.id}`}
                            className="flex flex-1 items-center justify-between gap-3 rounded-lg text-sm font-medium hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span>{lesson.title}</span>
                            <span className="text-xs text-muted-foreground">
                              {lesson.estimatedMinutes
                                ? `${lesson.estimatedMinutes} min`
                                : 'Lesson'}
                            </span>
                          </Link>
                        ) : (
                          <div className="flex flex-1 items-center justify-between gap-3 text-sm">
                            <span>{lesson.title}</span>
                            <span className="text-xs text-muted-foreground">Members only</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </Card>
                </section>
              ))}
            </div>
          </div>
          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold">Track overview</h2>
              <div className="mt-4 space-y-3 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <BookOpen className="size-4 text-primary" />
                  {track.modules.length} modules · {track.progress.totalLessons} lessons
                </p>
                {track.estimatedMinutes && (
                  <p className="flex items-center gap-2">
                    <Clock3 className="size-4 text-primary" />
                    About {Math.round(track.estimatedMinutes / 60)} hours
                  </p>
                )}
              </div>
              {unlocked && (
                <div className="mt-5 border-t border-border pt-5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Your progress</span>
                    <span>{track.progress.percent}%</span>
                  </div>
                  <ProgressBar
                    value={track.progress.percent}
                    className="mt-2"
                    label="Track progress"
                  />
                </div>
              )}
            </Card>
            {!unlocked && (
              <Card className="border-primary/25 bg-primary/[0.05] p-6">
                <LockKeyhole className="size-7 text-primary" />
                <h2 className="mt-4 font-display text-lg font-semibold">
                  Full lessons are member-only
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  You can preview the curriculum publicly. Create an account and apply for
                  membership to access lesson content, resources, and progress tracking.
                </p>
                <div className="mt-5 space-y-2">
                  {user ? (
                    <Button asChild className="w-full">
                      <Link to="/membership-status">View membership status</Link>
                    </Button>
                  ) : (
                    <>
                      <Button asChild className="w-full">
                        <Link to="/register">Create an account</Link>
                      </Button>
                      <Button asChild variant="outline" className="w-full">
                        <Link to="/login">Sign in</Link>
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            )}
            {unlocked && !isApprovedMember && (
              <p className="text-xs text-muted-foreground">
                You are viewing this track with administrator access.
              </p>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}
