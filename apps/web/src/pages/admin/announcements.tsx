import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ANNOUNCEMENT_VISIBILITIES,
  ROLES,
  announcementVisibilityLabels,
  createAnnouncementSchema,
  roleLabels,
  type AnnouncementVisibility,
  type Role,
} from '@spec/shared';
import {
  Bell,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Search,
  Send,
  Trash2,
  UsersRound,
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
import { Checkbox, Switch } from '@/components/ui/toggle';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDateTime, truncate } from '@/lib/format';
import type { AnnouncementItem, PageMeta } from '@/types/models';

interface AnnouncementPayload {
  title: string;
  body: string;
  visibility: AnnouncementVisibility;
  roles: Role[];
  pinned: boolean;
  published: boolean;
}

interface PublishCandidate {
  id?: string;
  payload: Record<string, unknown>;
  title: string;
  body: string;
  visibility: AnnouncementVisibility;
  roles: Role[];
}

type Values = Record<string, unknown>;
type FormErrors = Record<string, string>;

const ANNOUNCEMENTS_KEY = ['admin', 'announcements'] as const;
const PAGE_SIZE = 10;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  return Object.fromEntries(
    issues.map((issue) => [issue.path.map(String).join('.'), issue.message]),
  );
}

function FormDialog({
  open,
  onClose,
  title,
  description,
  onSubmit,
  submitLabel,
  pending,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  onSubmit: () => void;
  submitLabel: string;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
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

function AnnouncementDialog({
  open,
  item,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: AnnouncementItem;
  onClose: () => void;
  onSave: (payload: AnnouncementPayload) => void;
  pending: boolean;
}) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [showPreview, setShowPreview] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValues(
      item
        ? {
            title: item.title,
            body: item.body,
            visibility: item.visibility,
            roles: item.roles,
            pinned: item.pinned,
            published: item.publishedAt !== null,
          }
        : {
            title: '',
            body: '',
            visibility: 'MEMBERS',
            roles: [],
            pinned: false,
            published: false,
          },
    );
    setErrors({});
    setShowPreview(false);
  }, [open, item]);
  const set = (key: string, value: unknown) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const visibility = String(values.visibility ?? 'MEMBERS') as AnnouncementVisibility;
  const roles = Array.isArray(values.roles) ? (values.roles as Role[]) : [];
  const published = Boolean(values.published);
  const toggleRole = (role: Role) => {
    set(
      'roles',
      roles.includes(role) ? roles.filter((itemRole) => itemRole !== role) : [...roles, role],
    );
  };
  const submit = () => {
    const result = createAnnouncementSchema.safeParse(values);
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
      title={item ? 'Edit announcement' : 'New announcement'}
      description="Compose the message, choose its audience and preview it before publishing."
      onSubmit={submit}
      submitLabel={published ? 'Save announcement' : 'Save draft'}
      pending={pending}
    >
      <FormField label="Title" htmlFor="announcement-title" required error={errors.title}>
        <Input
          id="announcement-title"
          value={String(values.title ?? '')}
          onChange={(event) => set('title', event.target.value)}
          maxLength={160}
          aria-invalid={Boolean(errors.title)}
        />
      </FormField>
      <FormField
        label="Body"
        htmlFor="announcement-body"
        required
        error={errors.body}
        hint={`${String(values.body ?? '').length}/20000`}
      >
        <Textarea
          id="announcement-body"
          value={String(values.body ?? '')}
          onChange={(event) => set('body', event.target.value)}
          maxLength={20000}
          rows={8}
          aria-invalid={Boolean(errors.body)}
        />
      </FormField>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Visibility"
          htmlFor="announcement-visibility"
          required
          error={errors.visibility}
        >
          <Select
            id="announcement-visibility"
            value={visibility}
            onChange={(event) => {
              const next = event.target.value as AnnouncementVisibility;
              setValues((current) => ({
                ...current,
                visibility: next,
                roles: next === 'ROLES' ? current.roles : [],
              }));
              setErrors((current) => {
                const nextErrors = { ...current };
                delete nextErrors.visibility;
                delete nextErrors.roles;
                return nextErrors;
              });
            }}
          >
            {ANNOUNCEMENT_VISIBILITIES.map((itemVisibility) => (
              <option key={itemVisibility} value={itemVisibility}>
                {announcementVisibilityLabels[itemVisibility]}
              </option>
            ))}
          </Select>
        </FormField>
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-3">
            <Switch
              id="announcement-pinned"
              checked={Boolean(values.pinned)}
              onCheckedChange={(checked) => set('pinned', checked)}
            />
            <label htmlFor="announcement-pinned" className="text-sm font-medium">
              Pin announcement
            </label>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              id="announcement-published"
              checked={published}
              onCheckedChange={(checked) => set('published', checked)}
            />
            <label htmlFor="announcement-published" className="text-sm font-medium">
              Publish
            </label>
          </div>
        </div>
      </div>

      {visibility === 'ROLES' && (
        <fieldset className="rounded-xl border border-border p-4">
          <legend className="px-1 text-sm font-medium">Roles that can see this announcement</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {ROLES.map((role) => (
              <div key={role} className="flex items-center gap-3">
                <Checkbox
                  id={`announcement-role-${role}`}
                  checked={roles.includes(role)}
                  onCheckedChange={() => toggleRole(role)}
                />
                <label htmlFor={`announcement-role-${role}`} className="text-sm text-foreground">
                  {roleLabels[role]}
                </label>
              </div>
            ))}
          </div>
          {errors.roles && (
            <p className="mt-3 text-xs font-medium text-destructive">{errors.roles}</p>
          )}
        </fieldset>
      )}

      <div
        className={`rounded-xl border p-4 text-sm leading-relaxed ${published && visibility !== 'PUBLIC' ? 'border-warning/40 bg-warning/10 text-warning' : 'border-border bg-muted/40 text-muted-foreground'}`}
        role="note"
      >
        <div className="flex items-start gap-3">
          <Bell className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold text-foreground">Audience and notifications</p>
            {!published && (
              <p className="mt-1">
                This will be saved as a draft. No audience notification is sent until it is first
                published.
              </p>
            )}
            {published && visibility === 'PUBLIC' && (
              <p className="mt-1">
                This will be visible on the public website. Public announcements do not send in-app
                audience notifications.
              </p>
            )}
            {published && visibility === 'MEMBERS' && (
              <p className="mt-1">
                First publication notifies all active, approved members in the portal, except the
                publisher. Republishing after edits does not resend notifications.
              </p>
            )}
            {published && visibility === 'ROLES' && (
              <p className="mt-1">
                First publication notifies active users in the selected roles, except the publisher.
                Select every role that should receive it.
              </p>
            )}
          </div>
        </div>
      </div>

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowPreview((current) => !current)}
          aria-expanded={showPreview}
        >
          <Eye className="size-4" />
          {showPreview ? 'Hide preview' : 'Preview announcement'}
        </Button>
        {showPreview && (
          <Card
            className="mt-3 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-5"
            aria-label="Announcement preview"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{announcementVisibilityLabels[visibility]}</Badge>
              {Boolean(values.pinned) && (
                <Badge variant="secondary">
                  <Pin className="size-3" />
                  Pinned
                </Badge>
              )}
              {published ? <StatusBadge status="PUBLISHED" /> : <StatusBadge status="DRAFT" />}
            </div>
            <h3 className="mt-4 font-display text-2xl font-bold tracking-tight">
              {String(values.title ?? '').trim() || 'Untitled announcement'}
            </h3>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {String(values.body ?? '').trim() || 'The announcement body will appear here.'}
            </p>
            {visibility === 'ROLES' && (
              <p className="mt-4 text-xs font-medium text-primary">
                Visible to:{' '}
                {roles.length
                  ? roles.map((role) => roleLabels[role]).join(', ')
                  : 'No roles selected'}
              </p>
            )}
          </Card>
        )}
      </div>
    </FormDialog>
  );
}

function PublishConfirmation({
  candidate,
  onClose,
  onConfirm,
  pending,
}: {
  candidate: PublishCandidate | null;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
}) {
  const audience =
    candidate?.visibility === 'MEMBERS'
      ? 'all active, approved members'
      : candidate?.visibility === 'ROLES'
        ? candidate.roles.map((role) => roleLabels[role]).join(', ')
        : 'the public website';
  return (
    <Dialog
      open={Boolean(candidate)}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirm publication</DialogTitle>
          <DialogDescription>
            Review the audience before making this announcement live.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm leading-relaxed text-warning">
          <p className="font-semibold text-foreground">This is the first publication</p>
          <p className="mt-1">
            {candidate?.visibility === 'PUBLIC'
              ? 'The announcement will be public. No in-app notification is sent for this audience.'
              : `In-app notifications will be sent to ${audience || 'the selected roles'}, excluding the publisher. This cannot be undone from this screen.`}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <p className="font-semibold text-foreground">{candidate?.title}</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {candidate ? truncate(candidate.body, 500) : ''}
          </p>
          <p className="mt-3 text-xs font-medium text-primary">Audience: {audience}</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Go back
          </Button>
          <Button onClick={onConfirm} loading={pending}>
            <Send className="size-4" />
            Publish now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AnnouncementsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('announcements:manage');
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [dialogItem, setDialogItem] = useState<AnnouncementItem | 'new' | null>(null);
  const [deleteItem, setDeleteItem] = useState<AnnouncementItem | null>(null);
  const [publishCandidate, setPublishCandidate] = useState<PublishCandidate | null>(null);

  const announcementsQuery = useQuery({
    queryKey: [...ANNOUNCEMENTS_KEY, 'list', page, query],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (query) params.set('q', query);
      const response = await apiRequest<{ data: AnnouncementItem[]; meta: PageMeta }>(
        `/api/admin/announcements?${params}`,
      );
      return response;
    },
    enabled: canManage,
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: Record<string, unknown> }) => {
      const response = await apiRequest<{ data: { message: string } }>(
        id ? `/api/admin/announcements/${encodeURIComponent(id)}` : '/api/admin/announcements',
        {
          method: id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      void queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The announcement could not be saved.')),
  });
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/announcements/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setDeleteItem(null);
      void queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The announcement could not be deleted.')),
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
  const saveFromForm = (payload: AnnouncementPayload) => {
    const id = dialogItem && dialogItem !== 'new' ? dialogItem.id : undefined;
    if (
      payload.published &&
      (!dialogItem || dialogItem === 'new' || dialogItem.publishedAt === null)
    ) {
      setPublishCandidate({
        id,
        payload: { ...payload },
        title: payload.title,
        body: payload.body,
        visibility: payload.visibility,
        roles: payload.roles,
      });
      setDialogItem(null);
      return;
    }
    performSave(id, { ...payload }, true);
  };
  const quickPublish = (item: AnnouncementItem) => {
    setPublishCandidate({
      id: item.id,
      payload: { published: true },
      title: item.title,
      body: item.body,
      visibility: item.visibility as AnnouncementVisibility,
      roles: item.roles as Role[],
    });
  };

  if (!canManage) {
    return (
      <>
        <Seo title="Admin · Announcements" noIndex />
        <PageHeader
          eyebrow="Community"
          title="Announcements"
          description="Publish news to the public site or portal audiences."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the announcements:manage permission.
          </p>
        </Card>
      </>
    );
  }

  const announcements = announcementsQuery.data?.data ?? [];

  return (
    <>
      <Seo
        title="Admin · Announcements"
        description="Create and publish SPEC announcements."
        noIndex
      />
      <PageHeader
        eyebrow="Community"
        title="Announcements"
        description="Draft, preview and publish updates with a clearly defined audience."
        actions={
          <Button onClick={() => setDialogItem('new')}>
            <Plus className="size-4" />
            New announcement
          </Button>
        }
      />

      <Card className="mb-6 p-4">
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search announcements by title"
            aria-label="Search announcements"
          />
          <Button type="submit" variant="outline" className="sm:shrink-0">
            <Search className="size-4" />
            Search
          </Button>
          {query && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearch('');
                setQuery('');
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
        </form>
      </Card>

      {announcementsQuery.isLoading ? (
        <LoadingState label="Loading announcements" />
      ) : announcementsQuery.isError ? (
        <ErrorState
          title="Announcements could not be loaded"
          description={messageFor(announcementsQuery.error, 'Check your connection and try again.')}
          onRetry={() => void announcementsQuery.refetch()}
        />
      ) : announcements.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title={query ? 'No matching announcements' : 'No announcements yet'}
          description={
            query
              ? 'Try a different title search.'
              : 'Create a draft or publish your first club update.'
          }
          action={
            !query ? (
              <Button onClick={() => setDialogItem('new')}>
                <Plus className="size-4" />
                New announcement
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((announcement) => {
            const published = announcement.publishedAt !== null;
            return (
              <Card key={announcement.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={published ? 'PUBLISHED' : 'DRAFT'} />
                      <Badge variant="outline">
                        <UsersRound className="size-3" />
                        {announcementVisibilityLabels[
                          announcement.visibility as AnnouncementVisibility
                        ] ?? announcement.visibility}
                      </Badge>
                      {announcement.pinned && (
                        <Badge variant="secondary">
                          <Pin className="size-3" />
                          Pinned
                        </Badge>
                      )}
                    </div>
                    <h2 className="mt-3 font-display text-xl font-semibold tracking-tight">
                      {announcement.title}
                    </h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                      {truncate(announcement.body, 400)}
                    </p>
                    {announcement.visibility === 'ROLES' && (
                      <p className="mt-3 text-xs text-primary">
                        Roles:{' '}
                        {announcement.roles
                          .map((role) => roleLabels[role as Role] ?? role)
                          .join(', ') || 'None selected'}
                      </p>
                    )}
                    <p className="mt-4 text-xs text-muted-foreground">
                      {announcement.author.fullName} ·{' '}
                      {published && announcement.publishedAt
                        ? `Published ${formatDateTime(announcement.publishedAt)}`
                        : `Created ${formatDateTime(announcement.createdAt)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!published && (
                      <Button size="sm" onClick={() => quickPublish(announcement)}>
                        <Send className="size-4" />
                        Publish
                      </Button>
                    )}
                    {published && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => performSave(announcement.id, { published: false })}
                      >
                        <EyeOff className="size-4" />
                        Unpublish
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => performSave(announcement.id, { pinned: !announcement.pinned })}
                    >
                      <Pin className="size-4" />
                      {announcement.pinned ? 'Unpin' : 'Pin'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDialogItem(announcement)}
                      aria-label={`Edit ${announcement.title}`}
                    >
                      <Pencil className="size-4" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteItem(announcement)}
                      aria-label={`Delete ${announcement.title}`}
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

      {announcementsQuery.data && (
        <Pagination
          className="mt-7"
          page={announcementsQuery.data.meta.page}
          totalPages={announcementsQuery.data.meta.totalPages}
          onPageChange={setPage}
        />
      )}

      <AnnouncementDialog
        open={dialogItem !== null}
        item={dialogItem && dialogItem !== 'new' ? dialogItem : undefined}
        onClose={() => {
          if (!saveMutation.isPending) setDialogItem(null);
        }}
        onSave={saveFromForm}
        pending={saveMutation.isPending}
      />
      <PublishConfirmation
        candidate={publishCandidate}
        onClose={() => {
          if (!saveMutation.isPending) setPublishCandidate(null);
        }}
        onConfirm={() => {
          if (publishCandidate) {
            saveMutation.mutate(
              { id: publishCandidate.id, payload: publishCandidate.payload },
              { onSuccess: () => setPublishCandidate(null) },
            );
          }
        }}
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
            <DialogTitle>Delete announcement?</DialogTitle>
            <DialogDescription>
              “{deleteItem?.title}” will be permanently removed. This action cannot be undone.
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
              Delete announcement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
