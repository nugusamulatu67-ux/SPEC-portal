import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { leadershipSchema } from '@spec/shared';
import {
  Eye,
  EyeOff,
  Github,
  ImagePlus,
  Linkedin,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRound,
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
import { Switch } from '@/components/ui/toggle';
import { UserAvatar } from '@/components/ui/avatar';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { AdminMember } from '@/types/models';

interface LeadershipItem {
  id: string;
  userId: string | null;
  linkedUser: { id: string; fullName: string; email: string } | null;
  name: string;
  position: string;
  photoUrl: string | null;
  bio: string | null;
  skills: string[];
  githubUrl: string | null;
  linkedinUrl: string | null;
  sortOrder: number;
  published: boolean;
}

type Values = Record<string, unknown>;
type FormErrors = Record<string, string>;
type MemberOption = Pick<AdminMember, 'id' | 'fullName' | 'email'> &
  Partial<Pick<AdminMember, 'membershipStatus' | 'status'>>;

const LEADERSHIP_KEY = ['admin', 'leadership'] as const;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  return Object.fromEntries(
    issues.map((issue) => [issue.path.map(String).join('.'), issue.message]),
  );
}

function safeHttpUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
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

function MemberPicker({
  open,
  value,
  selectedMember,
  onChange,
  onManualChange,
  error,
}: {
  open: boolean;
  value: string;
  selectedMember: MemberOption | null;
  onChange: (member: AdminMember) => void;
  onManualChange: (value: string) => void;
  error?: string;
}) {
  const { hasPermission } = useAuth();
  const canSearchMembers = hasPermission('members:manage');
  const [search, setSearch] = useState('');
  const membersQuery = useQuery({
    queryKey: ['admin', 'members', 'leader-picker', search],
    queryFn: async () => {
      const params = new URLSearchParams({ page: '1', pageSize: '8' });
      if (search) params.set('q', search);
      const response = await apiRequest<{ data: AdminMember[] }>(`/api/admin/members?${params}`);
      return response.data;
    },
    enabled: open && canSearchMembers,
  });

  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <FormField
        label="Linked member"
        htmlFor="leader-user-id"
        error={error}
        hint={
          canSearchMembers
            ? 'Search below or enter an existing member ID'
            : 'Enter an existing member ID; the server validates it'
        }
      >
        <Input
          id="leader-user-id"
          value={value}
          onChange={(event) => onManualChange(event.target.value)}
          placeholder="Optional member ID"
          autoComplete="off"
          aria-invalid={Boolean(error)}
        />
      </FormField>
      {selectedMember && value === selectedMember.id && (
        <p className="rounded-lg bg-success/10 px-3 py-2 text-xs text-success">
          Selected: {selectedMember.fullName} · {selectedMember.email}
          {(selectedMember.membershipStatus || selectedMember.status) &&
            ` · ${[selectedMember.membershipStatus, selectedMember.status].filter(Boolean).join(' · ')}`}
        </p>
      )}
      {canSearchMembers && (
        <div>
          <label
            htmlFor="leader-member-search"
            className="text-xs font-medium text-muted-foreground"
          >
            Find a member
          </label>
          <div className="relative mt-1.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="leader-member-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, email or student ID"
              className="pl-9"
            />
          </div>
          {membersQuery.isLoading && (
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Searching members…
            </p>
          )}
          {membersQuery.isError && (
            <p className="mt-2 text-xs text-destructive">
              {messageFor(
                membersQuery.error,
                'Member search is unavailable. You can still enter a member ID.',
              )}
            </p>
          )}
          {membersQuery.data && membersQuery.data.length > 0 && (
            <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
              {membersQuery.data.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onChange(member)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent ${value === member.id ? 'bg-primary/10' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground">
                      {member.fullName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {member.email}
                    </span>
                  </span>
                  <Badge variant={member.status === 'ACTIVE' ? 'success' : 'destructive'}>
                    {member.status}
                  </Badge>
                </button>
              ))}
            </div>
          )}
          {membersQuery.data?.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">No members match this search.</p>
          )}
        </div>
      )}
    </div>
  );
}

function LeadershipDialog({
  open,
  item,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: LeadershipItem;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [selectedMember, setSelectedMember] = useState<MemberOption | null>(null);
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      const response = await apiRequest<{ data: { url: string } }>(
        '/api/uploads?purpose=leader-photo',
        { method: 'POST', body },
      );
      return response.data;
    },
    onSuccess: (data) => {
      setValues((current) => ({ ...current, photoUrl: data.url }));
      setErrors((current) => {
        const next = { ...current };
        delete next.photoUrl;
        return next;
      });
      toast.success('Photo uploaded. Save the profile to keep it.');
    },
    onError: (error) => toast.error(messageFor(error, 'The photo could not be uploaded.')),
  });
  useEffect(() => {
    if (!open) return;
    setValues(
      item
        ? {
            name: item.name,
            position: item.position,
            photoUrl: item.photoUrl ?? '',
            bio: item.bio ?? '',
            skills: item.skills.join(', '),
            githubUrl: item.githubUrl ?? '',
            linkedinUrl: item.linkedinUrl ?? '',
            userId: item.userId ?? '',
            sortOrder: item.sortOrder,
            published: item.published,
          }
        : {
            name: '',
            position: '',
            photoUrl: '',
            bio: '',
            skills: '',
            githubUrl: '',
            linkedinUrl: '',
            userId: '',
            sortOrder: 0,
            published: true,
          },
    );
    setSelectedMember(
      item?.linkedUser
        ? {
            id: item.linkedUser.id,
            fullName: item.linkedUser.fullName,
            email: item.linkedUser.email,
          }
        : null,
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
  const uploadPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('The image must be 2 MB or smaller.');
      return;
    }
    uploadMutation.mutate(file);
  };
  const submit = () => {
    if (uploadMutation.isPending) return;
    const skills = String(values.skills ?? '')
      .split(',')
      .map((skill) => skill.trim())
      .filter(Boolean);
    const result = leadershipSchema.safeParse({ ...values, userId: values.userId || null, skills });
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    onSave(result.data);
  };
  const photoUrl = safeHttpUrl(String(values.photoUrl ?? ''));

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={item ? 'Edit leadership profile' : 'New leadership profile'}
      description="Add a real club leader, optionally link their member account and upload a profile photo."
      onSubmit={submit}
      submitLabel={item ? 'Save profile' : 'Create profile'}
      pending={pending || uploadMutation.isPending}
      wide
    >
      <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted/40">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Leadership profile preview"
                className="size-full object-cover"
              />
            ) : (
              <UserAvatar name={String(values.name ?? 'Club leader')} className="size-20" />
            )}
          </div>
          <label
            htmlFor="leader-photo-file"
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-background/60 text-xs font-semibold transition-colors hover:border-primary/50 hover:bg-accent"
          >
            {uploadMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImagePlus className="size-4" />
            )}
            {uploadMutation.isPending ? 'Uploading…' : 'Upload photo'}
          </label>
          <input
            id="leader-photo-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploadMutation.isPending}
            onChange={(event) => {
              uploadPhoto(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            JPEG, PNG or WebP · max 2 MB
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Name" htmlFor="leader-name" required error={errors.name}>
            <Input
              id="leader-name"
              value={String(values.name ?? '')}
              onChange={(event) => set('name', event.target.value)}
              maxLength={120}
              aria-invalid={Boolean(errors.name)}
            />
          </FormField>
          <FormField label="Position" htmlFor="leader-position" required error={errors.position}>
            <Input
              id="leader-position"
              value={String(values.position ?? '')}
              onChange={(event) => set('position', event.target.value)}
              maxLength={120}
              aria-invalid={Boolean(errors.position)}
            />
          </FormField>
          <FormField
            label="Photo URL"
            htmlFor="leader-photo-url"
            error={errors.photoUrl}
            hint="Optional http(s) URL"
            className="sm:col-span-2"
          >
            <Input
              id="leader-photo-url"
              type="url"
              value={String(values.photoUrl ?? '')}
              onChange={(event) => set('photoUrl', event.target.value)}
              maxLength={600}
              placeholder="https://…"
              aria-invalid={Boolean(errors.photoUrl)}
            />
          </FormField>
          <FormField label="Bio" htmlFor="leader-bio" error={errors.bio} className="sm:col-span-2">
            <Textarea
              id="leader-bio"
              value={String(values.bio ?? '')}
              onChange={(event) => set('bio', event.target.value)}
              maxLength={2000}
              rows={4}
            />
          </FormField>
          <FormField
            label="Skills"
            htmlFor="leader-skills"
            error={errors.skills}
            hint="Comma-separated; maximum 20"
            className="sm:col-span-2"
          >
            <Input
              id="leader-skills"
              value={String(values.skills ?? '')}
              onChange={(event) => set('skills', event.target.value)}
              placeholder="TypeScript, Leadership, Public speaking"
            />
          </FormField>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="GitHub URL" htmlFor="leader-github" error={errors.githubUrl}>
          <Input
            id="leader-github"
            type="url"
            value={String(values.githubUrl ?? '')}
            onChange={(event) => set('githubUrl', event.target.value)}
            maxLength={600}
            placeholder="https://github.com/…"
          />
        </FormField>
        <FormField label="LinkedIn URL" htmlFor="leader-linkedin" error={errors.linkedinUrl}>
          <Input
            id="leader-linkedin"
            type="url"
            value={String(values.linkedinUrl ?? '')}
            onChange={(event) => set('linkedinUrl', event.target.value)}
            maxLength={600}
            placeholder="https://linkedin.com/in/…"
          />
        </FormField>
      </div>
      <MemberPicker
        open={open}
        value={String(values.userId ?? '')}
        selectedMember={selectedMember}
        onChange={(member) => {
          setSelectedMember(member);
          set('userId', member.id);
        }}
        onManualChange={(value) => {
          setSelectedMember(null);
          set('userId', value);
        }}
        error={errors.userId}
      />
      <div className="grid gap-5 sm:grid-cols-[180px_1fr] sm:items-center">
        <FormField label="Sort order" htmlFor="leader-order" error={errors.sortOrder}>
          <Input
            id="leader-order"
            type="number"
            min={0}
            max={1000}
            value={values.sortOrder == null ? '' : String(values.sortOrder)}
            onChange={(event) =>
              set('sortOrder', event.target.value === '' ? undefined : Number(event.target.value))
            }
          />
        </FormField>
        <div className="flex items-center gap-3">
          <Switch
            id="leader-published"
            checked={Boolean(values.published)}
            onCheckedChange={(checked) => set('published', checked)}
          />
          <label htmlFor="leader-published" className="text-sm font-medium">
            Published on the team page
          </label>
        </div>
      </div>
    </FormDialog>
  );
}

export default function LeadershipPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('content:manage');
  const queryClient = useQueryClient();
  const [dialogItem, setDialogItem] = useState<LeadershipItem | 'new' | null>(null);
  const [deleteItem, setDeleteItem] = useState<LeadershipItem | null>(null);

  const leadershipQuery = useQuery({
    queryKey: LEADERSHIP_KEY,
    queryFn: async () => {
      const response = await apiRequest<{ data: LeadershipItem[] }>('/api/admin/leadership');
      return response.data;
    },
    enabled: canManage,
  });
  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: Record<string, unknown> }) => {
      const response = await apiRequest<{ data: { message: string } }>(
        id ? `/api/admin/leadership/${encodeURIComponent(id)}` : '/api/admin/leadership',
        {
          method: id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      void queryClient.invalidateQueries({ queryKey: LEADERSHIP_KEY });
    },
    onError: (error) =>
      toast.error(messageFor(error, 'The leadership profile could not be saved.')),
  });
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/leadership/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setDeleteItem(null);
      void queryClient.invalidateQueries({ queryKey: LEADERSHIP_KEY });
    },
    onError: (error) =>
      toast.error(messageFor(error, 'The leadership profile could not be deleted.')),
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
        <Seo title="Admin · Leadership" noIndex />
        <PageHeader
          eyebrow="Community"
          title="Leadership"
          description="Manage the club leaders shown on the public team page."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the content:manage permission.
          </p>
        </Card>
      </>
    );
  }

  const leaders = leadershipQuery.data ?? [];

  return (
    <>
      <Seo
        title="Admin · Leadership"
        description="Manage SPEC leadership profiles and public team details."
        noIndex
      />
      <PageHeader
        eyebrow="Community"
        title="Leadership"
        description="Maintain accurate leader profiles, photos, skills and public ordering."
        actions={
          <Button onClick={() => setDialogItem('new')}>
            <Plus className="size-4" />
            New profile
          </Button>
        }
      />

      {leadershipQuery.isLoading ? (
        <LoadingState label="Loading leadership profiles" />
      ) : leadershipQuery.isError ? (
        <ErrorState
          title="Leadership profiles could not be loaded"
          description={messageFor(leadershipQuery.error, 'Check your connection and try again.')}
          onRetry={() => void leadershipQuery.refetch()}
        />
      ) : leaders.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title="No leadership profiles yet"
          description="Add a confirmed club leader to display on the public team page."
          action={
            <Button onClick={() => setDialogItem('new')}>
              <Plus className="size-4" />
              New profile
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {leaders.map((leader) => {
            const photoUrl = safeHttpUrl(leader.photoUrl);
            const githubUrl = safeHttpUrl(leader.githubUrl);
            const linkedinUrl = safeHttpUrl(leader.linkedinUrl);
            return (
              <Card key={leader.id} className="flex flex-col overflow-hidden">
                <div className="h-24 bg-gradient-to-br from-primary/15 via-secondary/10 to-transparent" />
                <div className="flex flex-1 flex-col px-5 pb-5">
                  <div className="-mt-10 mb-4">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={`${leader.name} profile`}
                        className="size-20 rounded-2xl border-4 border-card object-cover shadow-soft"
                      />
                    ) : (
                      <UserAvatar
                        name={leader.name}
                        className="size-20 rounded-2xl border-4 border-card"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={leader.published ? 'PUBLISHED' : 'DRAFT'} />
                    <Badge variant="outline">Order {leader.sortOrder}</Badge>
                  </div>
                  <h2 className="mt-3 font-display text-xl font-semibold tracking-tight">
                    {leader.name}
                  </h2>
                  <p className="mt-1 text-sm font-medium text-primary">{leader.position}</p>
                  <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-muted-foreground">
                    {leader.bio || 'No biography provided.'}
                  </p>
                  {leader.skills.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {leader.skills.map((skill) => (
                        <Badge key={skill} variant="muted">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {leader.linkedUser && (
                    <p className="mt-4 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                      <UserRound className="size-3.5" />
                      Linked to {leader.linkedUser.fullName}
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-1.5 pt-1">
                    {githubUrl && (
                      <Button variant="outline" size="sm" asChild>
                        <a
                          href={githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${leader.name} on GitHub`}
                        >
                          <Github className="size-4" />
                          GitHub
                        </a>
                      </Button>
                    )}
                    {linkedinUrl && (
                      <Button variant="outline" size="sm" asChild>
                        <a
                          href={linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${leader.name} on LinkedIn`}
                        >
                          <Linkedin className="size-4" />
                          LinkedIn
                        </a>
                      </Button>
                    )}
                    <div className="ml-auto flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => performSave(leader.id, { published: !leader.published })}
                        aria-label={`${leader.published ? 'Unpublish' : 'Publish'} ${leader.name}`}
                      >
                        {leader.published ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDialogItem(leader)}
                        aria-label={`Edit ${leader.name}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteItem(leader)}
                        aria-label={`Delete ${leader.name}`}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <LeadershipDialog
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
            <DialogTitle>Delete leadership profile?</DialogTitle>
            <DialogDescription>
              “{deleteItem?.name}” will be permanently removed from the team page and admin records.
              This action cannot be undone.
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
              Delete profile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
