import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  FolderKanban,
  Home,
  Mail,
  MapPinOff,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const destinations: { to: string; label: string; description: string; icon: LucideIcon }[] = [
  {
    to: '/',
    label: 'Home',
    description: 'Return to the SPEC portal homepage.',
    icon: Home,
  },
  {
    to: '/events',
    label: 'Events',
    description: 'Browse workshops, meetups, and club activities.',
    icon: CalendarDays,
  },
  {
    to: '/projects',
    label: 'Projects',
    description: 'Explore student-led engineering work.',
    icon: FolderKanban,
  },
  {
    to: '/contact',
    label: 'Contact',
    description: 'Ask the club team for help.',
    icon: Mail,
  },
];

export default function NotFoundPage() {
  return (
    <>
      <Seo
        title="Page Not Found"
        description="The page you requested could not be found. Explore SPEC events, projects, or contact the club."
        noIndex
      />

      <div className="container-page py-14 sm:py-20">
        <Card className="relative overflow-hidden px-6 py-12 text-center sm:px-10 sm:py-16">
          <div
            className="grid-bg pointer-events-none absolute inset-0 opacity-40"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute left-1/2 top-0 size-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
              <MapPinOff className="size-7" aria-hidden="true" />
            </span>
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Error 404
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
              This page isn’t on the map
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              The address may be incorrect, the page may have moved, or the content may no longer be
              available. Use one of the links below to continue exploring SPEC.
            </p>
            <Button size="lg" asChild className="mt-8">
              <Link to="/">
                <ArrowLeft className="size-4" aria-hidden="true" /> Back to home
              </Link>
            </Button>
          </div>
        </Card>

        <nav aria-label="Suggested pages" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {destinations.map(({ to, label, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="surface surface-hover group flex flex-col p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="mt-4 flex items-center justify-between gap-3 font-display text-base font-semibold">
                {label}
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {description}
              </span>
            </Link>
          ))}
        </nav>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          Looking for a certificate check?{' '}
          <Link to="/verify-certificate" className="font-semibold text-primary hover:underline">
            Verify a certificate
          </Link>
          .
        </p>
      </div>
    </>
  );
}
