import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Code2,
  Compass,
  FolderKanban,
  HandHeart,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserRoundPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnnouncementCard } from '@/components/cards/content-cards';
import { EmptyState, ErrorState, LoadingState, SectionHeading } from '@/components/common';
import { Seo } from '@/components/seo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePublicAnnouncements, useSettings } from '@/features/content/hooks';

const values: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Lightbulb,
    title: 'Learn with purpose',
    description:
      'Connect programming concepts to practical problems, ask questions openly, and build understanding one step at a time.',
  },
  {
    icon: Users,
    title: 'Build together',
    description:
      'Share knowledge, review one another’s work, and make collaboration part of learning rather than an afterthought.',
  },
  {
    icon: HandHeart,
    title: 'Make room to grow',
    description:
      'Welcome different experience levels and backgrounds. Beginners belong here, and helping someone else learn counts.',
  },
  {
    icon: ShieldCheck,
    title: 'Work responsibly',
    description:
      'Respect people, credit ideas and sources, protect private information, and contribute work we can stand behind.',
  },
];

const participation: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: UserRoundPlus,
    title: 'Create your account',
    description:
      'Register with your details and verify your email. Membership requests are reviewed by club administrators.',
  },
  {
    icon: Compass,
    title: 'Find your starting point',
    description:
      'Explore public events, projects, and learning tracks. Each listing explains its audience, requirements, and next step.',
  },
  {
    icon: CalendarDays,
    title: 'Join an activity',
    description:
      'Register for an event or express interest in a project team. Places and member-only activities may have eligibility rules.',
  },
  {
    icon: Code2,
    title: 'Contribute and reflect',
    description:
      'Share what you learn, document your work, and support teammates. Participation is about progress, not perfection.',
  },
];

function publishedText(value?: string) {
  const text = value?.trim();
  if (
    !text ||
    /not been published yet|will be published here once|can add the approved|will be documented here/i.test(
      text,
    )
  ) {
    return '';
  }
  return text;
}

export default function AboutPage() {
  const settingsQuery = useSettings();
  const announcementsQuery = usePublicAnnouncements();
  const settings = settingsQuery.data;

  const clubName = 'Software Programming and Engineering Club';
  const institution =
    settings?.['site.institution'] || 'Jimma Institute of Technology, Jimma University';
  const location = settings?.['site.location'] || 'Jimma, Ethiopia';
  const aboutText =
    publishedText(settings?.['about.mission']) ||
    'SPEC is a student-led community for learning, building, and growing together.';
  const mission =
    publishedText(settings?.['about.mission']) ||
    'We help students turn curiosity into practical engineering skills through collaborative learning and real projects.';
  const vision = publishedText(settings?.['about.vision']);
  const history = publishedText(settings?.['about.history']);
  const focus =
    publishedText(settings?.['about.focus']) ||
    'Workshops, collaborative software projects, hackathons, mentorship, and a welcoming technology community.';
  const objectives = publishedText(settings?.['about.objectives']);
  const howItWorks = publishedText(settings?.['about.howItWorks']);

  const facts = [
    { label: 'Community', value: clubName },
    { label: 'Institution', value: institution },
    { label: 'Location', value: location },
  ];

  const announcements = announcementsQuery.data ?? [];
  const showAnnouncements =
    announcementsQuery.isPending || announcementsQuery.isError || announcements.length > 0;

  return (
    <>
      <Seo
        title="About"
        description="Learn about SPEC, the student-led Software Programming and Engineering Club at Jimma Institute of Technology, Jimma University."
      />

      <div className="container-page py-10 sm:py-14">
        <div className="relative mb-14 overflow-hidden rounded-3xl border border-border/80 bg-card p-6 shadow-soft sm:p-10 lg:p-12">
          <div
            className="grid-bg pointer-events-none absolute inset-0 opacity-50"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full bg-primary/15 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative max-w-3xl">
            <Badge variant="secondary" className="mb-5">
              <Sparkles className="size-3.5" aria-hidden="true" /> Student-led · Jimma, Ethiopia
            </Badge>
            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              About <span className="text-primary">SPEC</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {aboutText}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" asChild>
                <Link to="/register">
                  Join the community <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/projects">
                  Explore projects <FolderKanban className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {settingsQuery.isError && (
          <div
            className="mb-10 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-foreground"
            role="status"
          >
            Club-managed content could not be loaded. General information about SPEC is shown below.
          </div>
        )}

        <section aria-label="Our mission and club facts" className="mb-16 sm:mb-20">
          <SectionHeading
            eyebrow="Our purpose"
            title="Curiosity, made collaborative"
            description="We learn by doing, share what we discover, and use technology to solve problems with our community."
          />
          <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
            <Card className="p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Compass className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-xl font-semibold">Our mission</h3>
                  <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground sm:text-base">
                    {mission}
                  </p>
                </div>
              </div>
              {(vision || history || objectives) && (
                <div className="mt-7 space-y-5 border-t border-border pt-7">
                  {vision && (
                    <div>
                      <h3 className="text-sm font-semibold">Our vision</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                        {vision}
                      </p>
                    </div>
                  )}
                  {history && (
                    <div>
                      <h3 className="text-sm font-semibold">Our story</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                        {history}
                      </p>
                    </div>
                  )}
                  {objectives && (
                    <div>
                      <h3 className="text-sm font-semibold">Our objectives</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                        {objectives}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card className="h-fit p-6 sm:p-7">
              <h3 className="font-display text-lg font-semibold">Club facts</h3>
              <dl className="mt-5 space-y-5">
                {facts.map((fact) => (
                  <div
                    key={fact.label}
                    className="border-b border-border pb-4 last:border-0 last:pb-0"
                  >
                    <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      {fact.label}
                    </dt>
                    <dd className="mt-1.5 flex items-start gap-2 text-sm font-medium leading-relaxed">
                      {fact.label === 'Location' && (
                        <MapPin
                          className="mt-0.5 size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      )}
                      {fact.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
        </section>

        <section aria-label="Our values" className="mb-16 sm:mb-20">
          <SectionHeading
            eyebrow="How we work"
            title="Values you can see in practice"
            description="These principles shape how we learn, collaborate, and treat one another as a student community."
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {values.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="surface-hover p-6">
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
              </Card>
            ))}
          </div>
        </section>

        <section aria-label="Club activities" className="mb-16 sm:mb-20">
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="What we do"
                title="Many ways to take part"
                description="You do not need to know everything before you begin. Start with the activities that match your interests and current experience."
              />
              <Button variant="outline" asChild>
                <Link to="/events">
                  See upcoming events <CalendarDays className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
            <Card className="overflow-hidden">
              <div className="border-b border-border bg-primary/[0.05] p-6 sm:p-7">
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-secondary/15 text-secondary">
                  <BookOpen className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-xl font-semibold">Areas of focus</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                  {focus}
                </p>
              </div>
              {howItWorks && (
                <div className="p-6 sm:p-7">
                  <h3 className="font-display text-xl font-semibold">How the club works</h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                    {howItWorks}
                  </p>
                </div>
              )}
            </Card>
          </div>
        </section>

        <section aria-label="How participation works" className="mb-16 sm:mb-20">
          <SectionHeading
            eyebrow="Getting involved"
            title="Participation, step by step"
            description="Club activities have different entry points. The portal keeps the requirements and next actions alongside each opportunity."
            align="center"
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {participation.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="relative p-6">
                <span className="inline-flex size-11 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
              </Card>
            ))}
          </div>
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p>
              Some activities require an approved membership, a confirmed registration, or specific
              prerequisites. Always check the activity details before making plans.
            </p>
          </div>
        </section>

        {showAnnouncements && (
          <section aria-label="Latest club announcements" className="mb-16 sm:mb-20">
            <SectionHeading
              eyebrow="From the club"
              title="Latest announcements"
              description="Published updates from SPEC leadership and club administrators."
            />
            {announcementsQuery.isPending ? (
              <LoadingState label="Loading announcements" cards={3} />
            ) : announcementsQuery.isError ? (
              <ErrorState
                title="Announcements are unavailable"
                description="We could not load the latest club updates. Please try again."
                onRetry={() => void announcementsQuery.refetch()}
              />
            ) : announcements.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="size-6" />}
                title="No announcements published yet"
                description="Club updates will appear here when leadership publishes them."
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {announcements.map((announcement) => (
                  <AnnouncementCard key={announcement.id} announcement={announcement} compact />
                ))}
              </div>
            )}
          </section>
        )}

        <section
          aria-label="Join SPEC"
          className="relative overflow-hidden rounded-3xl border border-primary/25 bg-primary/[0.07] p-7 sm:p-10"
        >
          <div
            className="pointer-events-none absolute -bottom-24 -right-16 size-72 rounded-full bg-secondary/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <Badge variant="default">Learn · Build · Belong</Badge>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Bring your curiosity. Find your people.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Create an account to follow club activities, or explore student projects to see the
                kind of work our community builds together.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
              <Button size="lg" asChild>
                <Link to="/register">
                  Join SPEC <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/projects">View projects</Link>
              </Button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
