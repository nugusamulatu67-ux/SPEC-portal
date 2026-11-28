import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpenCheck,
  CalendarCheck,
  Code2,
  GraduationCap,
  LockKeyhole,
  Rocket,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { ProgressBar, StatCard } from '@/components/cards/content-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AchievementItem } from '@/types/models';

interface AchievementsResponse {
  data: AchievementItem[];
  meta: { earned: number; total: number };
}

type AchievementFilter = 'all' | 'earned' | 'locked';

const achievementIcons: Record<string, LucideIcon> = {
  CalendarCheck,
  BookOpenCheck,
  Rocket,
  Trophy,
  GraduationCap,
  Code2,
};

export default function AchievementsPage() {
  const [filter, setFilter] = useState<AchievementFilter>('all');
  const achievementsQuery = useQuery({
    queryKey: ['achievements', 'me'],
    queryFn: () => apiRequest<AchievementsResponse>('/api/achievements'),
  });

  const achievements = achievementsQuery.data?.data ?? [];
  const earned = achievementsQuery.data?.meta.earned ?? 0;
  const total = achievementsQuery.data?.meta.total ?? 0;
  const percent = total > 0 ? Math.round((earned / total) * 100) : 0;
  const visible = useMemo(
    () =>
      achievements.filter((achievement) =>
        filter === 'earned'
          ? achievement.earnedAt !== null
          : filter === 'locked'
            ? achievement.earnedAt === null
            : true,
      ),
    [achievements, filter],
  );

  return (
    <>
      <Seo
        title="Achievements"
        description="Track the SPEC participation, learning, project, and challenge achievements you have earned."
        noIndex
      />
      <PageHeader
        eyebrow="Milestones"
        title="Achievements"
        description="Recognize the work you put into the club community. Achievements are awarded automatically when eligible activity is completed."
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <StatCard label="Earned" value={earned} icon={<Award className="size-5" />} />
        <StatCard
          label="Still to unlock"
          value={Math.max(0, total - earned)}
          icon={<LockKeyhole className="size-5" />}
        />
        <StatCard
          label="Collection progress"
          value={`${percent}%`}
          icon={<Trophy className="size-5" />}
          hint={`${earned} of ${total} achievements`}
        />
      </div>

      {achievementsQuery.isPending ? (
        <LoadingState label="Loading achievements" cards={6} />
      ) : achievementsQuery.isError ? (
        <ErrorState
          title="Achievements could not be loaded"
          description={
            achievementsQuery.error instanceof ApiError
              ? achievementsQuery.error.message
              : 'We could not load your achievements. Please try again.'
          }
          onRetry={() => void achievementsQuery.refetch()}
        />
      ) : (
        <>
          <Card className="mb-7 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-semibold">Your achievement journey</h2>
                  <span className="text-sm font-semibold text-primary">{percent}%</span>
                </div>
                <ProgressBar
                  value={percent}
                  className="mt-3"
                  label="Achievement collection progress"
                />
              </div>
              <Tabs
                value={filter}
                onValueChange={(value) =>
                  setFilter(value === 'earned' || value === 'locked' ? value : 'all')
                }
              >
                <TabsList aria-label="Filter achievements">
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="earned">Earned</TabsTrigger>
                  <TabsTrigger value="locked">Locked</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </Card>

          {visible.length === 0 ? (
            <EmptyState
              icon={
                filter === 'earned' ? <Award className="size-6" /> : <Trophy className="size-6" />
              }
              title={filter === 'earned' ? 'No achievements earned yet' : 'Nothing left to unlock'}
              description={
                filter === 'earned'
                  ? 'Attend an event, complete a lesson or project, or earn an accepted challenge submission to begin your collection.'
                  : 'You have earned every achievement currently available. More milestones may be added by the club.'
              }
              action={
                filter !== 'all' ? (
                  <Button variant="outline" onClick={() => setFilter('all')}>
                    Show all achievements
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((achievement) => {
                const Icon = achievementIcons[achievement.icon] ?? Award;
                const isEarned = achievement.earnedAt !== null;
                return (
                  <Card
                    key={achievement.id}
                    className={cn(
                      'relative flex h-full flex-col overflow-hidden p-6',
                      isEarned
                        ? 'border-primary/25 bg-gradient-to-br from-primary/[0.07] to-card'
                        : 'bg-muted/20',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={cn(
                          'inline-flex size-14 items-center justify-center rounded-2xl',
                          isEarned
                            ? 'bg-primary/15 text-primary'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="size-7" />
                      </span>
                      <Badge variant={isEarned ? 'success' : 'muted'}>
                        {isEarned ? (
                          <>
                            <Award className="size-3.5" /> Earned
                          </>
                        ) : (
                          <>
                            <LockKeyhole className="size-3.5" /> Locked
                          </>
                        )}
                      </Badge>
                    </div>
                    <h2 className="mt-5 font-display text-xl font-semibold leading-snug">
                      {achievement.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {achievement.description}
                    </p>
                    <div className="mt-auto pt-5">
                      {isEarned ? (
                        <div className="border-t border-border pt-4 text-xs text-muted-foreground">
                          <p className="font-medium text-foreground">
                            Earned {formatDate(achievement.earnedAt!)}
                          </p>
                          {achievement.note && <p className="mt-1">{achievement.note}</p>}
                        </div>
                      ) : (
                        <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                          Complete the qualifying activity to unlock this achievement.
                        </p>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
