import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Code2,
  FolderKanban,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Seo } from '@/components/seo';
import { SectionHeading } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  EventCard,
  ProjectCard,
  TrackCard,
  AnnouncementCard,
} from '@/components/cards/content-cards';
import {
  FadeIn,
  GradientOrb,
  NetworkVisual,
  StaggerContainer,
  StaggerItem,
} from '@/components/motion';
import { AnimatedNumber } from '@/components/motion';
import { usePublicStats, usePublicAnnouncements, useSettings } from '@/features/content/hooks';
import { apiRequest } from '@/lib/api';
import type {
  EventListItem,
  ProjectListItem,
  LearningTrackListItem,
  PageMeta,
} from '@/types/models';

function CardSkeletons() {
  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Card key={index} className="space-y-4 p-5">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
      ))}
    </div>
  );
}

export default function HomePage() {
  const { data: settings } = useSettings();
  const { data: stats } = usePublicStats();
  const { data: announcements } = usePublicAnnouncements();
  const events = useQuery({
    queryKey: ['events', 'public', 'upcoming', 1],
    queryFn: () =>
      apiRequest<{ data: EventListItem[]; meta: PageMeta }>('/api/events?view=upcoming&pageSize=3'),
  });
  const projects = useQuery({
    queryKey: ['projects', 'public', 1],
    queryFn: () =>
      apiRequest<{ data: ProjectListItem[]; meta: PageMeta }>('/api/projects?pageSize=3'),
  });
  const tracks = useQuery({
    queryKey: ['learning', 'public', 1],
    queryFn: () =>
      apiRequest<{ data: LearningTrackListItem[]; meta: PageMeta }>(
        '/api/learning/tracks?pageSize=3',
      ),
  });
  const projectItems = projects.data?.data ?? [];
  const trackItems = tracks.data?.data ?? [];

  return (
    <>
      <Seo title="Home" description={settings?.['seo.description']} />
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="grid-bg absolute inset-0 opacity-50" />
        <GradientOrb className="-left-40 top-0 size-[420px]" />
        <GradientOrb className="-right-32 bottom-0 size-[420px] bg-secondary/15" />
        <div className="container-page relative grid min-h-[650px] items-center gap-10 py-16 lg:grid-cols-[1.08fr_0.92fr] lg:py-20">
          <FadeIn>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" />
              {settings?.['hero.eyebrow'] ?? 'Student-led technology community'}
            </div>
            <h1 className="max-w-3xl font-display text-4xl font-bold leading-[1.08] tracking-[-0.035em] sm:text-5xl lg:text-6xl xl:text-[4.25rem]">
              {settings?.['hero.headline'] ?? (
                <>
                  Where curiosity becomes <span className="text-gradient">engineering.</span>
                </>
              )}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {settings?.['hero.subheadline'] ??
                'Learn through practical tracks, contribute to real student projects, and grow alongside a community of builders at Jimma Institute of Technology.'}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link to="/register">
                  Join the community <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/projects">Explore projects</Link>
              </Button>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-success" />
                Separate membership approval
              </span>
              <span className="flex items-center gap-2">
                <Users className="size-4 text-primary" />
                Open to JiT students
              </span>
              <span className="flex items-center gap-2">
                <Code2 className="size-4 text-secondary" />
                Built for collaboration
              </span>
            </div>
          </FadeIn>
          <FadeIn delay={0.15} className="hidden lg:block">
            <NetworkVisual />
          </FadeIn>
        </div>
      </section>

      <section className="border-b border-border/60 bg-card/25">
        <div className="container-page grid grid-cols-2 divide-x divide-border py-8 lg:grid-cols-4">
          {[
            { label: 'Approved members', value: stats?.members },
            { label: 'Completed projects', value: stats?.completedProjects },
            { label: 'Events organized', value: stats?.eventsOrganized },
            { label: 'Learning tracks', value: stats?.activePrograms },
          ].map((item) => (
            <div key={item.label} className="px-4 text-center first:pl-0 last:pr-0 sm:px-8">
              <p className="font-display text-3xl font-bold text-gradient sm:text-4xl">
                {item.value === undefined ? '—' : <AnimatedNumber value={item.value} />}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground sm:text-sm">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-20 sm:py-24">
        <SectionHeading
          eyebrow="What we do"
          title="More than a club. A place to practice engineering."
          description="SPEC brings learning, teamwork, and practical delivery into one student community."
          align="center"
        />
        <StaggerContainer className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: BookOpen,
              title: 'Learn with direction',
              text: 'Follow structured tracks and lessons, revisit useful resources, and track your own progress.',
            },
            {
              icon: FolderKanban,
              title: 'Build real projects',
              text: 'Propose ideas, form teams, manage milestones and tasks, and ship work you can show with confidence.',
            },
            {
              icon: Users,
              title: 'Grow through community',
              text: 'Join events, ask questions, share opportunities, and recognize the contributions of fellow students.',
            },
          ].map((item) => (
            <StaggerItem key={item.title}>
              <Card className="surface-hover h-full p-6">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/10 text-primary">
                  <item.icon className="size-6" />
                </span>
                <h3 className="mt-5 font-display text-xl font-semibold">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </Card>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      <section className="border-y border-border/60 bg-card/25">
        <div className="container-page py-20 sm:py-24">
          <SectionHeading
            eyebrow="Upcoming"
            title="Meet, learn, and make something."
            description="Browse published club events and register once your membership is approved."
            actions={
              <Button variant="outline" asChild>
                <Link to="/events">
                  All events <ArrowRight className="size-4" />
                </Link>
              </Button>
            }
          />
          {events.isPending ? (
            <CardSkeletons />
          ) : events.isError ? (
            <Card className="p-6 text-sm text-muted-foreground">
              Events are temporarily unavailable. Please try again shortly.
            </Card>
          ) : events.data.data.length ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {events.data.data.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <Card className="p-10 text-center">
              <CalendarDays className="mx-auto size-8 text-primary" />
              <h3 className="mt-4 font-display text-xl font-semibold">
                No upcoming events published yet
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Check the announcements or contact the club for the next activity.
              </p>
            </Card>
          )}
        </div>
      </section>

      <section className="container-page py-20 sm:py-24">
        <SectionHeading
          eyebrow="Student work"
          title="Projects built by the community."
          description="See what students are planning, recruiting for, and delivering."
          actions={
            <Button variant="outline" asChild>
              <Link to="/projects">
                All projects <ArrowRight className="size-4" />
              </Link>
            </Button>
          }
        />
        {projects.isPending ? (
          <CardSkeletons />
        ) : projects.isError ? (
          <Card className="p-6 text-sm text-muted-foreground">
            Projects are temporarily unavailable. Please try again shortly.
          </Card>
        ) : projectItems.length ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {projectItems.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <Card className="p-10 text-center">
            <Lightbulb className="mx-auto size-8 text-primary" />
            <h3 className="mt-4 font-display text-xl font-semibold">
              The project showcase is getting started
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Approved members can propose the first collaborative project.
            </p>
            <Button className="mt-5" asChild>
              <Link to="/register">Become a member</Link>
            </Button>
          </Card>
        )}
      </section>

      <section className="border-y border-border/60 bg-card/25">
        <div className="container-page py-20 sm:py-24">
          <SectionHeading
            eyebrow="Learning"
            title="Build skills one lesson at a time."
            description="Explore published learning tracks. Full lesson content is available to approved members."
            actions={
              <Button variant="outline" asChild>
                <Link to="/learn">
                  Browse tracks <ArrowRight className="size-4" />
                </Link>
              </Button>
            }
          />
          {tracks.isPending ? (
            <CardSkeletons />
          ) : tracks.isError ? (
            <Card className="p-6 text-sm text-muted-foreground">
              Learning tracks are temporarily unavailable. Please try again shortly.
            </Card>
          ) : trackItems.length ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {trackItems.map((track) => (
                <TrackCard key={track.id} track={track} />
              ))}
            </div>
          ) : (
            <Card className="p-10 text-center">
              <BookOpen className="mx-auto size-8 text-primary" />
              <h3 className="mt-4 font-display text-xl font-semibold">
                Learning tracks will appear here
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Club administrators publish tracks when they are ready for students.
              </p>
            </Card>
          )}
        </div>
      </section>

      {announcements && announcements.length > 0 && (
        <section className="container-page py-20">
          <SectionHeading
            eyebrow="Club updates"
            title="Announcements"
            actions={
              <Button variant="ghost" asChild>
                <Link to="/contact">
                  Contact SPEC <ArrowRight className="size-4" />
                </Link>
              </Button>
            }
          />
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {announcements.slice(0, 3).map((item) => (
              <AnnouncementCard key={item.id} announcement={item} compact />
            ))}
          </div>
        </section>
      )}

      <section className="container-page pb-8 pt-8 sm:pb-12">
        <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/15 via-card to-secondary/10 px-6 py-12 text-center sm:px-12 sm:py-16">
          <div className="grid-bg absolute inset-0 opacity-30" />
          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Code2 className="size-6" />
            </span>
            <h2 className="mt-6 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Your next step starts here.
            </h2>
            <p className="mt-4 text-muted-foreground">
              Create an account, tell us what you want to learn, and apply for membership. Club
              administrators review each application separately.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button size="lg" asChild>
                <Link to="/register">
                  Create an account <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/about">How membership works</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
