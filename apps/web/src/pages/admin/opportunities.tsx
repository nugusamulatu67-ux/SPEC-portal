import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_STATUSES,
  createOpportunitySchema,
  opportunityCategoryLabels,
  opportunityStatusLabels,
  type OpportunityCategory,
} from '@spec/shared';
import {
  Archive,
  Bookmark,
  BriefcaseBusiness,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Badge, StatusBadge } from '@/components/ui/badge';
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
import { Input, Textarea } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate, truncate } from '@/lib/format';
import type { Opportunity, PageMeta } from '@/types/models';

type Values = Record<string, unknown>;
type FormErrors = Record<string, string>;

const OPPORTUNITIES_KEY = ['admin', 'opportunities'] as const;
const PAGE_SIZE = 10;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  return Object.fromEntries(
    issues.map((issue) => [issue.path.map(String).join('.'), issue.message]),
  );
}

function safeExternalUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function toDateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function FormDialog({
  open,
  onClose,
  title,
  description,
  onSubmit,
  submitLabel,
  pending,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  onSubmit: () => void;
  submitLabel: string;
  pending: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent className={wide ? 'max-w-3xl' : undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          aria-busy={pending}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className="space-y-5"
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OpportunityDialog({
  open,
  item,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: Opportunity;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<FormErrors>({});
  useEffect(() => {
    if (!open) return;
    setValues(
      item
        ? {
            title: item.title,
            slug: item.slug,
            organization: item.organization,
            description: item.description,
            eligibility: item.eligibility ?? '',
            deadline: toDateTimeLocal(item.deadline),
            url: item.url,
            category: item.category,
            status: item.status,
          }
        : {
            title: '',
            slug: '',
            organization: '',
            description: '',
            eligibility: '',
            deadline: '',
            url: '',
            category: 'INTERNSHIP',
            status: 'DRAFT',
          },
    );
    setErrors({});
  }, [open, item]);
  const set = (key: string, value: unknown) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const submit = () => {
    if (!String(values.url ?? '').trim()) {
      setErrors({ url: 'Enter a valid http(s) URL' });
      return;
    }
    const payload = { ...values };
    if (!String(payload.slug ?? '').trim()) delete payload.slug;
    const rawDeadline = String(values.deadline ?? '');
    const parsedDeadline = rawDeadline ? new Date(rawDeadline) : null;
    const deadline =
      parsedDeadline && !Number.isNaN(parsedDeadline.getTime())
        ? parsedDeadline.toISOString()
        : rawDeadline;
    const result = createOpportunitySchema.safeParse({ ...payload, deadline });
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    onSave(result.data);
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={item ? 'Edit opportunity' : 'New opportunity'}
      description="Publish an external opportunity. SPEC stores the listing but does not process applications."
      onSubmit={submit}
      submitLabel={item ? 'Save opportunity' : 'Create opportunity'}
      pending={pending}
      wide
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Title"
          htmlFor="opportunity-title"
          required
          error={errors.title}
          className="sm:col-span-2"
        >
          <Input
            id="opportunity-title"
            value={String(values.title ?? '')}
            onChange={(event) => set('title', event.target.value)}
            maxLength={160}
            aria-invalid={Boolean(errors.title)}
          />
        </FormField>
        <FormField
          label="Organization"
          htmlFor="opportunity-organization"
          required
          error={errors.organization}
        >
          <Input
            id="opportunity-organization"
            value={String(values.organization ?? '')}
            onChange={(event) => set('organization', event.target.value)}
            maxLength={160}
            aria-invalid={Boolean(errors.organization)}
          />
        </FormField>
        <FormField
          label="Slug"
          htmlFor="opportunity-slug"
          error={errors.slug}
          hint="Optional; lowercase with hyphens"
        >
          <Input
            id="opportunity-slug"
            value={String(values.slug ?? '')}
            onChange={(event) => set('slug', event.target.value)}
            maxLength={120}
            placeholder="Generated from title if blank"
            aria-invalid={Boolean(errors.slug)}
          />
        </FormField>
        <FormField
          label="Description"
          htmlFor="opportunity-description"
          required
          error={errors.description}
          className="sm:col-span-2"
        >
          <Textarea
            id="opportunity-description"
            value={String(values.description ?? '')}
            onChange={(event) => set('description', event.target.value)}
            maxLength={20000}
            rows={5}
            aria-invalid={Boolean(errors.description)}
          />
        </FormField>
        <FormField
          label="Eligibility"
          htmlFor="opportunity-eligibility"
          error={errors.eligibility}
          className="sm:col-span-2"
        >
          <Textarea
            id="opportunity-eligibility"
            value={String(values.eligibility ?? '')}
            onChange={(event) => set('eligibility', event.target.value)}
            maxLength={3000}
            rows={3}
          />
        </FormField>
        <FormField
          label="External application URL"
          htmlFor="opportunity-url"
          required
          error={errors.url}
          hint="Applicants leave SPEC to apply"
          className="sm:col-span-2"
        >
          <Input
            id="opportunity-url"
            type="url"
            value={String(values.url ?? '')}
            onChange={(event) => set('url', event.target.value)}
            maxLength={600}
            placeholder="https://…"
            aria-invalid={Boolean(errors.url)}
          />
        </FormField>
        <FormField
          label="Deadline"
          htmlFor="opportunity-deadline"
          error={errors.deadline}
          hint="Optional; local date and time"
        >
          <Input
            id="opportunity-deadline"
            type="datetime-local"
            value={String(values.deadline ?? '')}
            onChange={(event) => set('deadline', event.target.value)}
            aria-invalid={Boolean(errors.deadline)}
          />
        </FormField>
        <FormField label="Category" htmlFor="opportunity-category" required error={errors.category}>
          <Select
            id="opportunity-category"
            value={String(values.category ?? 'INTERNSHIP')}
            onChange={(event) => set('category', event.target.value)}
          >
            {OPPORTUNITY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {opportunityCategoryLabels[category]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Status"
          htmlFor="opportunity-status"
          required
          error={errors.status}
          className="sm:col-span-2"
        >
          <Select
            id="opportunity-status"
            value={String(values.status ?? 'DRAFT')}
            onChange={(event) => set('status', event.target.value)}
          >
            {OPPORTUNITY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {opportunityStatusLabels[status]}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
    </FormDialog>
  );
}

export default function OpportunitiesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('opportunities:manage');
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dialogItem, setDialogItem] = useState<Opportunity | 'new' | null>(null);
  const [deleteItem, setDeleteItem] = useState<Opportunity | null>(null);

  const opportunitiesQuery = useQuery({
    queryKey: [...OPPORTUNITIES_KEY, 'list', page, query, statusFilter, categoryFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (query) params.set('q', query);
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      const response = await apiRequest<{ data: Opportunity[]; meta: PageMeta }>(
        `/api/admin/opportunities?${params}`,
      );
      return response;
    },
    enabled: canManage,
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: Record<string, unknown> }) => {
      const response = await apiRequest<{ data: { message: string } }>(
        id ? `/api/admin/opportunities/${encodeURIComponent(id)}` : '/api/admin/opportunities',
        {
          method: id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      void queryClient.invalidateQueries({ queryKey: OPPORTUNITIES_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The opportunity could not be saved.')),
  });
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/opportunities/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setDeleteItem(null);
      void queryClient.invalidateQueries({ queryKey: OPPORTUNITIES_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The opportunity could not be deleted.')),
  });

  const performSave = (
    id: string | undefined,
    payload: Record<string, unknown>,
    closeForm = false,
  ) => {
    saveMutation.mutate(
      { id, payload },
      {
        onSuccess: () => {
          if (closeForm) setDialogItem(null);
        },
      },
    );
  };

  if (!canManage) {
    return (
      <>
        <Seo title="Admin · Opportunities" noIndex />
        <PageHeader
          eyebrow="Programs"
          title="Opportunities"
          description="Manage external internships, scholarships, competitions and other opportunities."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the opportunities:manage permission.
          </p>
        </Card>
      </>
    );
  }

  const opportunities = opportunitiesQuery.data?.data ?? [];

  return (
    <>
      <Seo
        title="Admin · Opportunities"
        description="Manage SPEC opportunity listings and external application links."
        noIndex
      />
      <PageHeader
        eyebrow="Programs"
        title="Opportunities"
        description="Curate external opportunities and send members to the organization’s own application page."
        actions={
          <Button onClick={() => setDialogItem('new')}>
            <Plus className="size-4" />
            New opportunity
          </Button>
        }
      />

      <Card className="mb-6 p-4">
        <form
          className="grid gap-3 lg:grid-cols-[1fr_180px_210px_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title or organization"
            aria-label="Search opportunities"
          />
          <Select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {OPPORTUNITY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {opportunityStatusLabels[status]}
              </option>
            ))}
          </Select>
          <Select
            value={categoryFilter}
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {OPPORTUNITY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {opportunityCategoryLabels[category]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            <Search className="size-4" />
            Search
          </Button>
        </form>
      </Card>

      <div className="mb-5 flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        <ExternalLink className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          Members apply on the external organization’s website. This admin workspace does not
          receive or process applications.
        </p>
      </div>

      {opportunitiesQuery.isLoading ? (
        <LoadingState label="Loading opportunities" />
      ) : opportunitiesQuery.isError ? (
        <ErrorState
          title="Opportunities could not be loaded"
          description={messageFor(opportunitiesQuery.error, 'Check your connection and try again.')}
          onRetry={() => void opportunitiesQuery.refetch()}
        />
      ) : opportunities.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness className="size-6" />}
          title="No opportunities found"
          description="Create an opportunity or adjust the current filters."
          action={
            <Button onClick={() => setDialogItem('new')}>
              <Plus className="size-4" />
              New opportunity
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {opportunities.map((opportunity) => {
            const externalUrl = safeExternalUrl(opportunity.url);
            return (
              <Card key={opportunity.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={opportunity.status} />
                      <Badge variant="outline">
                        {opportunityCategoryLabels[opportunity.category as OpportunityCategory] ??
                          opportunity.category}
                      </Badge>
                      <Badge variant="muted">
                        <Bookmark className="size-3" />
                        {opportunity.bookmarkCount ?? 0} bookmarks
                      </Badge>
                    </div>
                    <h2 className="mt-3 font-display text-xl font-semibold tracking-tight">
                      {opportunity.title}
                    </h2>
                    <p className="mt-1 text-sm font-medium text-primary">
                      {opportunity.organization}
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                      {truncate(opportunity.description, 420)}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
                      <span>
                        Deadline:{' '}
                        <span className="font-medium text-foreground">
                          {opportunity.deadline
                            ? formatDate(opportunity.deadline)
                            : 'Not specified'}
                        </span>
                      </span>
                      {externalUrl && (
                        <a
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                        >
                          External listing <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {opportunity.status !== 'PUBLISHED' && (
                      <Button
                        size="sm"
                        onClick={() => performSave(opportunity.id, { status: 'PUBLISHED' })}
                      >
                        <Send className="size-4" />
                        Publish
                      </Button>
                    )}
                    {opportunity.status !== 'ARCHIVED' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => performSave(opportunity.id, { status: 'ARCHIVED' })}
                      >
                        <Archive className="size-4" />
                        Archive
                      </Button>
                    )}
                    {opportunity.status !== 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => performSave(opportunity.id, { status: 'DRAFT' })}
                      >
                        Move to draft
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDialogItem(opportunity)}
                      aria-label={`Edit ${opportunity.title}`}
                    >
                      <Pencil className="size-4" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteItem(opportunity)}
                      aria-label={`Delete ${opportunity.title}`}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {opportunitiesQuery.data && (
        <Pagination
          className="mt-7"
          page={opportunitiesQuery.data.meta.page}
          totalPages={opportunitiesQuery.data.meta.totalPages}
          onPageChange={setPage}
        />
      )}

      <OpportunityDialog
        open={dialogItem !== null}
        item={dialogItem && dialogItem !== 'new' ? dialogItem : undefined}
        onClose={() => {
          if (!saveMutation.isPending) setDialogItem(null);
        }}
        onSave={(payload) =>
          performSave(dialogItem && dialogItem !== 'new' ? dialogItem.id : undefined, payload, true)
        }
        pending={saveMutation.isPending}
      />
      <Dialog
        open={Boolean(deleteItem)}
        onOpenChange={(next) => {
          if (!next && !deleteMutation.isPending) setDeleteItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete opportunity?</DialogTitle>
            <DialogDescription>
              “{deleteItem?.title}” and its bookmark records will be permanently deleted. This
              action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteItem(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleteItem) deleteMutation.mutate(deleteItem.id);
              }}
              loading={deleteMutation.isPending}
            >
              Delete opportunity
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
