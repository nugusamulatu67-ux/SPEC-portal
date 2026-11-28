import { ArrowUpRight, Github, Linkedin, Mail, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useLeadership } from '@/features/content/hooks';
import { cn } from '@/lib/utils';
import type { LeadershipProfile } from '@/types/models';

function safePhotoUrl(value: string | null) {
  if (!value) return null;
  if (value.startsWith('/uploads/') && !value.startsWith('//')) return value;

  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function safeSocialUrl(value: string | null, platform: 'github' | 'linkedin') {
  if (!value) return null;

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    const allowed =
      platform === 'github'
        ? hostname === 'github.com' || hostname === 'www.github.com'
        : hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com');

    return url.protocol === 'https:' && allowed ? url.toString() : null;
  } catch {
    return null;
  }
}

function SocialLink({
  href,
  platform,
  name,
}: {
  href: string;
  platform: 'github' | 'linkedin';
  name: string;
}) {
  const Icon = platform === 'github' ? Github : Linkedin;
  const label = platform === 'github' ? 'GitHub' : 'LinkedIn';

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${name} on ${label} (opens in a new tab)`}
      className="inline-flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="size-4" aria-hidden="true" />
    </a>
  );
}

function LeadershipCard({ leader }: { leader: LeadershipProfile }) {
  const photoUrl = safePhotoUrl(leader.photoUrl);
  const githubUrl = safeSocialUrl(leader.githubUrl, 'github');
  const linkedinUrl = safeSocialUrl(leader.linkedinUrl, 'linkedin');

  return (
    <Card className="surface-hover flex h-full flex-col overflow-hidden">
      <div className="relative border-b border-border bg-gradient-to-br from-primary/[0.09] via-card to-secondary/[0.07] px-6 pb-6 pt-8">
        <div
          className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-primary/10 blur-2xl"
          aria-hidden="true"
        />
        <UserAvatar
          name={leader.name}
          src={photoUrl}
          className="relative size-24 rounded-2xl border-2 border-background text-lg shadow-soft ring-1 ring-border"
        />
        <Badge variant="secondary" className="relative mt-5 max-w-full">
          <span className="truncate">{leader.position}</span>
        </Badge>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <h2 className="font-display text-xl font-semibold leading-snug">{leader.name}</h2>
        {leader.bio ? (
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {leader.bio}
          </p>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Part of the student-led SPEC leadership team.
          </p>
        )}

        {leader.skills.length > 0 && (
          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Skills & interests
            </h3>
            <ul
              className="mt-3 flex flex-wrap gap-1.5"
              aria-label={`${leader.name}'s skills and interests`}
            >
              {leader.skills.map((skill) => (
                <li key={skill}>
                  <Badge variant="muted">{skill}</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(githubUrl || linkedinUrl) && (
          <div className="mt-auto flex items-center gap-2 border-t border-border pt-5">
            {githubUrl && <SocialLink href={githubUrl} platform="github" name={leader.name} />}
            {linkedinUrl && (
              <SocialLink href={linkedinUrl} platform="linkedin" name={leader.name} />
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

export default function TeamPage() {
  const leadershipQuery = useLeadership();
  const leaders = leadershipQuery.data ?? [];

  return (
    <>
      <Seo
        title="Leadership Team"
        description="Meet the published student leadership profiles of the Software Programming and Engineering Club at Jimma Institute of Technology."
      />

      <div className="container-page py-10 sm:py-14">
        <PageHeader
          eyebrow="People behind the community"
          title="SPEC leadership"
          description="Meet the students and club administrators who help coordinate learning, projects, events, and community activities."
          actions={
            <Button variant="outline" asChild>
              <Link to="/contact">
                Contact the team <Mail className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          }
        />

        {leadershipQuery.isPending ? (
          <LoadingState label="Loading leadership profiles" cards={6} />
        ) : leadershipQuery.isError ? (
          <ErrorState
            title="Leadership profiles are unavailable"
            description="We could not load the club team right now. Please try again."
            onRetry={() => void leadershipQuery.refetch()}
          />
        ) : leaders.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" />}
            title="Leadership profiles are not published yet"
            description="SPEC has not published individual leadership profiles. You can still contact the club or follow announcements for updates."
            action={
              <div className="flex flex-col justify-center gap-3 sm:flex-row">
                <Button asChild>
                  <Link to="/contact">Contact SPEC</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/about">
                    Learn about the club <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            }
          />
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {leaders.map((leader) => (
                <LeadershipCard key={leader.id} leader={leader} />
              ))}
            </div>
            <div
              className={cn(
                'mt-10 flex flex-col gap-4 rounded-2xl border border-border bg-muted/40 p-5 sm:flex-row sm:items-center sm:justify-between',
              )}
            >
              <div className="max-w-2xl">
                <h2 className="font-display text-lg font-semibold">A student-led portal</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Profiles and role details are published by club leadership. If something needs
                  correcting, contact SPEC so an administrator can review it.
                </p>
              </div>
              <Button variant="outline" asChild className="shrink-0">
                <Link to="/contact">Request a correction</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
