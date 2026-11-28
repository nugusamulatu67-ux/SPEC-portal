import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  BookmarkCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  ExternalLink,
  Search,
} from 'lucide-react';
import { OPPORTUNITY_CATEGORIES, opportunityCategoryLabels } from '@spec/shared';
import { toast } from 'sonner';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Opportunity, PageMeta } from '@/types/models';

function safeExternalUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function DeadlineBadge({ deadline }: { deadline: string | null }) {
  if (!deadline) return <Badge variant="muted">No deadline listed</Badge>;
  const remaining = new Date(deadline).getTime() - Date.now();
  if (remaining < 0)
    return <Badge variant="outline">Deadline passed · {formatDate(deadline)}</Badge>;
  const days = Math.ceil(remaining / 86_400_000);
  return (
    <Badge variant={days <= 7 ? 'warning' : 'secondary'}>
      <CalendarClock className="size-3" />
      {days <= 1 ? 'Closes within 24 hours' : `${days} days left`} · {formatDate(deadline)}
    </Badge>
  );
}

export default function OpportunitiesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const opportunities = useQuery({
    queryKey: ['opportunities', query, category, savedOnly, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '9' });
      if (query) params.set('q', query);
      if (category) params.set('category', category);
      if (savedOnly) params.set('bookmarked', 'true');
      return apiRequest<{ data: Opportunity[]; meta: PageMeta }>(
        `/api/opportunities?${params.toString()}`,
      );
    },
  });

  const bookmark = useMutation({
    mutationFn: (opportunityId: string) =>
      apiRequest<{ data: { bookmarked: boolean; message: string } }>(
        `/api/opportunities/${encodeURIComponent(opportunityId)}/bookmark`,
        { method: 'POST' },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      void queryClient.invalidateQueries({ queryKey: ['opportunities'] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'The bookmark could not be updated.'),
  });

  const selected = opportunities.data?.data.find((item) => item.id === selectedId) ?? null;
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setQuery(search.trim());
    setPage(1);
  };
  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setCategory('');
    setSavedOnly(false);
    setPage(1);
  };

  return (
    <>
      <Seo
        title="Opportunities"
        description="Discover internships, scholarships, competitions, and learning opportunities for SPEC members."
        noIndex
      />
      <PageHeader
        eyebrow="Your next step"
        title="Opportunities"
        description="Explore curated internships, scholarships, hackathons, and programs. Save what matters and apply before the deadline."
      />

      <Card className="mb-7 p-4 sm:p-5">
        <form className="flex flex-col gap-3 lg:flex-row" onSubmit={submitSearch}>
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-10"
              placeholder="Search by title, organization, or keyword"
              aria-label="Search opportunities"
            />
          </div>
          <Select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            className="lg:w-52"
            aria-label="Filter by opportunity category"
          >
            <option value="">All categories</option>
            {OPPORTUNITY_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {opportunityCategoryLabels[item]}
              </option>
            ))}
          </Select>
          <Button
            type="button"
            variant={savedOnly ? 'default' : 'outline'}
            aria-pressed={savedOnly}
            onClick={() => {
              setSavedOnly((current) => !current);
              setPage(1);
            }}
          >
            <Bookmark className="size-4" />
            Saved only
          </Button>
          <Button type="submit" variant="outline">
            Apply
          </Button>
          {(query || category || savedOnly) && (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </form>
      </Card>

      {opportunities.isPending ? (
        <LoadingState label="Loading opportunities" cards={6} />
      ) : opportunities.isError ? (
        <ErrorState
          title="Opportunities could not be loaded"
          description={
            opportunities.error instanceof Error ? opportunities.error.message : 'Please try again.'
          }
          onRetry={() => void opportunities.refetch()}
        />
      ) : opportunities.data.data.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness className="size-6" />}
          title={savedOnly ? 'No saved opportunities' : 'No matching opportunities'}
          description={
            savedOnly
              ? 'Save an opportunity with the bookmark button and it will stay easy to find here.'
              : query || category
                ? 'Try a broader search or another category.'
                : 'New opportunities will appear here when the club publishes them.'
          }
          action={
            savedOnly ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSavedOnly(false);
                  setPage(1);
                }}
              >
                Browse all opportunities
              </Button>
            ) : query || category ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            {opportunities.data.meta.total} opportunit
            {opportunities.data.meta.total === 1 ? 'y' : 'ies'}
          </p>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {opportunities.data.data.map((item) => {
              const pending = bookmark.isPending && bookmark.variables === item.id;
              const applyUrl = safeExternalUrl(item.url);
              return (
                <Card key={item.id} className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Badge variant="outline">
                      {opportunityCategoryLabels[
                        item.category as keyof typeof opportunityCategoryLabels
                      ] ?? item.category}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      loading={pending}
                      aria-label={
                        item.bookmarked
                          ? `Remove bookmark for ${item.title}`
                          : `Bookmark ${item.title}`
                      }
                      aria-pressed={item.bookmarked}
                      onClick={() => bookmark.mutate(item.id)}
                    >
                      {item.bookmarked ? (
                        <BookmarkCheck className="size-5 text-primary" />
                      ) : (
                        <Bookmark className="size-5" />
                      )}
                    </Button>
                  </div>
                  <h2 className="mt-4 font-display text-xl font-semibold leading-snug">
                    {item.title}
                  </h2>
                  <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <Building2 className="size-4 shrink-0 text-primary/70" />
                    {item.organization}
                  </p>
                  <p className="mt-4 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                  <div className="mt-4">
                    <DeadlineBadge deadline={item.deadline} />
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1"
                      onClick={() => setSelectedId(item.id)}
                    >
                      View details
                    </Button>
                    {applyUrl && (
                      <Button asChild className="flex-1">
                        <a href={applyUrl} target="_blank" rel="noreferrer">
                          Apply <ExternalLink className="size-4" />
                        </a>
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
          <Pagination
            className="mt-10"
            page={opportunities.data.meta.page}
            totalPages={opportunities.data.meta.totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">
                    {opportunityCategoryLabels[
                      selected.category as keyof typeof opportunityCategoryLabels
                    ] ?? selected.category}
                  </Badge>
                  <DeadlineBadge deadline={selected.deadline} />
                </div>
                <DialogTitle className="mt-2">{selected.title}</DialogTitle>
                <DialogDescription className="flex items-center gap-2">
                  <Building2 className="size-4 shrink-0" />
                  {selected.organization}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-6">
                <section>
                  <h3 className="text-sm font-semibold">About the opportunity</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
                    {selected.description}
                  </p>
                </section>
                <section>
                  <h3 className="text-sm font-semibold">Eligibility</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
                    {selected.eligibility ||
                      'No specific eligibility criteria were listed. Review the official application page for requirements.'}
                  </p>
                </section>
                <section className="rounded-xl border border-border bg-muted/40 p-4">
                  <h3 className="text-sm font-semibold">Deadline</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selected.deadline
                      ? formatDate(selected.deadline)
                      : 'No deadline listed. Check the official page for current dates.'}
                  </p>
                </section>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  loading={bookmark.isPending && bookmark.variables === selected.id}
                  onClick={() => bookmark.mutate(selected.id)}
                >
                  {selected.bookmarked ? (
                    <BookmarkCheck className="size-4" />
                  ) : (
                    <Bookmark className="size-4" />
                  )}
                  {selected.bookmarked ? 'Saved' : 'Save'}
                </Button>
                {safeExternalUrl(selected.url) && (
                  <Button asChild>
                    <a href={safeExternalUrl(selected.url)!} target="_blank" rel="noreferrer">
                      Apply on official site <ExternalLink className="size-4" />
                    </a>
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
