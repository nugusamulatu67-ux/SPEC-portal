import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Search, SlidersHorizontal } from 'lucide-react';
import { EVENT_TYPES, eventTypeLabels } from '@spec/shared';
import { Seo } from '@/components/seo';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/common';
import { EventCard } from '@/components/cards/content-cards';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiRequest } from '@/lib/api';
import type { EventListItem, PageMeta } from '@/types/models';

export default function EventsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const view = params.get('view') ?? 'upcoming';
  const type = params.get('type') ?? '';
  const page = Number(params.get('page') ?? 1);
  const queryKey = useMemo(
    () => ['events', 'public', view, type, params.get('q') ?? '', page],
    [view, type, params, page],
  );
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: () =>
      apiRequest<{ data: EventListItem[]; meta: PageMeta }>(
        `/api/events?${new URLSearchParams({ view, type, q: params.get('q') ?? '', page: String(page), pageSize: '9' })}`,
      ),
  });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <>
      <Seo
        title="Events"
        description="Workshops, seminars, hackathons, training, and club activities at SPEC, Jimma Institute of Technology."
      />
      <div className="container-page py-12 sm:py-16">
        <PageHeader
          eyebrow="What’s happening"
          title="Club events"
          description="Discover upcoming activities, revisit past events, and see what the community is learning together."
        />
        <div className="mb-8 space-y-4">
          <Tabs
            value={view}
            onValueChange={(value) => update('view', value === 'upcoming' ? 'upcoming' : value)}
          >
            <TabsList>
              <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
              <TabsTrigger value="past">Past events</TabsTrigger>
              <TabsTrigger value="all">All events</TabsTrigger>
            </TabsList>
          </Tabs>
          <form
            className="flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              update('q', search.trim());
            }}
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-10"
                placeholder="Search events, venues, or topics"
                aria-label="Search events"
              />
            </div>
            <Select
              value={type}
              onChange={(event) => update('type', event.target.value)}
              className="sm:w-52"
              aria-label="Filter by event type"
            >
              <option value="">All event types</option>
              {EVENT_TYPES.map((item) => (
                <option key={item} value={item}>
                  {eventTypeLabels[item]}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline">
              <SlidersHorizontal className="size-4" />
              Apply filters
            </Button>
          </form>
        </div>
        {isPending ? (
          <LoadingState cards={6} />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : data.data.length ? (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.data.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
            <Pagination
              className="mt-10"
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              onPageChange={(next) => update('page', String(next))}
            />
          </>
        ) : (
          <EmptyState
            icon={<CalendarDays className="size-6" />}
            title="No events match these filters"
            description="Try another search or view, or check back when the club publishes its next activity."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setParams({ view: 'upcoming' });
                }}
              >
                Clear filters
              </Button>
            }
          />
        )}
      </div>
    </>
  );
}
