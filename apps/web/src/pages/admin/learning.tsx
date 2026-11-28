import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  DIFFICULTIES,
  RESOURCE_TYPES,
  createTrackSchema,
  difficultyLabels,
  learningCategorySchema,
  lessonSchema,
  moduleSchema,
  resourceSchema,
  resourceTypeLabels,
  type Difficulty,
  type ResourceType,
} from '@spec/shared';
import {
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderTree,
  Layers3,
  Link2,
  Pencil,
  Plus,
  Search,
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
import { Switch } from '@/components/ui/toggle';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { truncate } from '@/lib/format';
import type { LearningResource, LearningTrackListItem, PageMeta } from '@/types/models';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  trackCount: number;
}

interface LessonItem {
  id: string;
  title: string;
  estimatedMinutes: number | null;
  videoUrl: string | null;
  sortOrder?: number;
  contentMarkdown?: string;
  completed: boolean;
}

interface ModuleItem {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  lessons: LessonItem[];
}

interface TrackDetail {
  id: string;
  title: string;
  modules: ModuleItem[];
}

type Entity = 'categories' | 'tracks' | 'modules' | 'lessons' | 'resources';
type Tab = Entity;
type Values = Record<string, unknown>;
type FormErrors = Record<string, string>;
type Item = CategoryItem | LearningTrackListItem | ModuleItem | LessonItem | LearningResource;

interface DialogState {
  entity: Entity;
  item?: Item;
  defaultModuleId?: string;
}

interface DeleteTarget {
  entity: Entity;
  id: string;
  label: string;
}

const LEARNING_KEY = ['admin', 'learning'] as const;
const PAGE_SIZE = 10;

function queryString(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value));
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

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

function ConfirmDelete({
  target,
  onClose,
  onConfirm,
  pending,
}: {
  target: DeleteTarget | null;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
}) {
  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {target ? singularLabels[target.entity] : 'item'}?</DialogTitle>
          <DialogDescription>
            “{target?.label}” will be permanently deleted. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} loading={pending}>
            Delete permanently
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TrackSelectField({
  id,
  label,
  value,
  onChange,
  error,
  required,
  allowNone = false,
  fallbackLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  allowNone?: boolean;
  fallbackLabel?: string;
}) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('learning:manage');
  const [search, setSearch] = useState('');
  const tracksQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'track-options', search],
    queryFn: async () => {
      const response = await apiRequest<{ data: LearningTrackListItem[]; meta: PageMeta }>(
        `/api/admin/learning/tracks${queryString({ page: 1, pageSize: 20, q: search })}`,
      );
      return response.data;
    },
    enabled: canManage,
  });
  const tracks = tracksQuery.data ?? [];
  const selectedMissing = value && !tracks.some((track) => track.id === value);

  return (
    <div className="space-y-2">
      <FormField label={label} htmlFor={id} required={required} error={error}>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search tracks by title"
          aria-label={`Search ${label.toLowerCase()} options`}
        />
        <Select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={required}
          aria-invalid={Boolean(error)}
          disabled={tracksQuery.isLoading || tracksQuery.isError}
        >
          <option value="">{allowNone ? 'No linked track' : 'Select a track'}</option>
          {selectedMissing && (
            <option value={value}>{fallbackLabel ?? `Selected track (${value})`}</option>
          )}
          {tracks.map((track) => (
            <option key={track.id} value={track.id}>
              {track.title}
            </option>
          ))}
        </Select>
      </FormField>
      {tracksQuery.isError && (
        <div
          className="rounded-lg border border-warning/25 bg-warning/5 px-3 py-2 text-xs text-warning"
          role="alert"
        >
          <p>{messageFor(tracksQuery.error, 'Track options could not be loaded.')}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => void tracksQuery.refetch()}
          >
            Retry track options
          </Button>
        </div>
      )}
      {tracksQuery.isSuccess && tracks.length === 0 && search && (
        <p className="text-xs text-muted-foreground">No tracks match “{search}”.</p>
      )}
    </div>
  );
}

function CategoryDialog({
  open,
  item,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: CategoryItem;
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
        ? { name: item.name, description: item.description ?? '', sortOrder: item.sortOrder }
        : { name: '', description: '', sortOrder: 0 },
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
    const result = learningCategorySchema.safeParse(values);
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
      title={item ? 'Edit category' : 'New category'}
      description="Categories organize learning tracks. Slugs are generated by the server."
      onSubmit={submit}
      submitLabel={item ? 'Save category' : 'Create category'}
      pending={pending}
    >
      {item && (
        <p className="rounded-xl bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Slug: <span className="font-mono text-foreground">{item.slug}</span>
        </p>
      )}
      <FormField label="Name" htmlFor="category-name" required error={errors.name}>
        <Input
          id="category-name"
          value={String(values.name ?? '')}
          onChange={(event) => set('name', event.target.value)}
          maxLength={80}
          aria-invalid={Boolean(errors.name)}
        />
      </FormField>
      <FormField label="Description" htmlFor="category-description" error={errors.description}>
        <Textarea
          id="category-description"
          value={String(values.description ?? '')}
          onChange={(event) => set('description', event.target.value)}
          maxLength={500}
          rows={3}
        />
      </FormField>
      <FormField
        label="Sort order"
        htmlFor="category-order"
        error={errors.sortOrder}
        hint="Lower numbers appear first"
      >
        <Input
          id="category-order"
          type="number"
          min={0}
          max={1000}
          value={values.sortOrder == null ? '' : String(values.sortOrder)}
          onChange={(event) =>
            set('sortOrder', event.target.value === '' ? undefined : Number(event.target.value))
          }
          aria-invalid={Boolean(errors.sortOrder)}
        />
      </FormField>
    </FormDialog>
  );
}

function TrackDialog({
  open,
  item,
  categories,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: LearningTrackListItem;
  categories: CategoryItem[];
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
            description: item.description,
            categoryId: item.category.id,
            difficulty: item.difficulty,
            prerequisites: item.prerequisites ?? '',
            estimatedMinutes: item.estimatedMinutes ?? undefined,
            published: item.published,
            sortOrder: item.sortOrder,
            coverImageUrl: item.coverImageUrl ?? '',
          }
        : {
            title: '',
            slug: '',
            description: '',
            categoryId: '',
            difficulty: 'BEGINNER',
            prerequisites: '',
            estimatedMinutes: undefined,
            published: false,
            sortOrder: 0,
            coverImageUrl: '',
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
    const payload = { ...values };
    if (!String(payload.slug ?? '').trim()) delete payload.slug;
    const result = createTrackSchema.safeParse(payload);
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
      title={item ? 'Edit track' : 'New learning track'}
      description="Set the curriculum details, category and publication state."
      onSubmit={submit}
      submitLabel={item ? 'Save track' : 'Create track'}
      pending={pending}
      wide
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Title"
          htmlFor="track-title"
          required
          error={errors.title}
          className="sm:col-span-2"
        >
          <Input
            id="track-title"
            value={String(values.title ?? '')}
            onChange={(event) => set('title', event.target.value)}
            maxLength={140}
            aria-invalid={Boolean(errors.title)}
          />
        </FormField>
        <FormField
          label="Slug"
          htmlFor="track-slug"
          error={errors.slug}
          hint="Optional; lowercase with hyphens"
        >
          <Input
            id="track-slug"
            value={String(values.slug ?? '')}
            onChange={(event) => set('slug', event.target.value)}
            maxLength={120}
            placeholder="Generated from title if blank"
            aria-invalid={Boolean(errors.slug)}
          />
        </FormField>
        <FormField label="Category" htmlFor="track-category" required error={errors.categoryId}>
          <Select
            id="track-category"
            value={String(values.categoryId ?? '')}
            onChange={(event) => set('categoryId', event.target.value)}
            aria-invalid={Boolean(errors.categoryId)}
          >
            <option value="">Select a category</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Description"
          htmlFor="track-description"
          required
          error={errors.description}
          className="sm:col-span-2"
        >
          <Textarea
            id="track-description"
            value={String(values.description ?? '')}
            onChange={(event) => set('description', event.target.value)}
            maxLength={3000}
            rows={4}
            aria-invalid={Boolean(errors.description)}
          />
        </FormField>
        <FormField label="Difficulty" htmlFor="track-difficulty" required error={errors.difficulty}>
          <Select
            id="track-difficulty"
            value={String(values.difficulty ?? 'BEGINNER')}
            onChange={(event) => set('difficulty', event.target.value)}
          >
            {DIFFICULTIES.map((difficulty) => (
              <option key={difficulty} value={difficulty}>
                {difficultyLabels[difficulty]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Estimated minutes"
          htmlFor="track-minutes"
          error={errors.estimatedMinutes}
        >
          <Input
            id="track-minutes"
            type="number"
            min={0}
            max={100000}
            value={values.estimatedMinutes == null ? '' : String(values.estimatedMinutes)}
            onChange={(event) =>
              set('estimatedMinutes', event.target.value === '' ? null : Number(event.target.value))
            }
          />
        </FormField>
        <FormField
          label="Prerequisites"
          htmlFor="track-prerequisites"
          error={errors.prerequisites}
          className="sm:col-span-2"
        >
          <Textarea
            id="track-prerequisites"
            value={String(values.prerequisites ?? '')}
            onChange={(event) => set('prerequisites', event.target.value)}
            maxLength={1000}
            rows={3}
          />
        </FormField>
        <FormField
          label="Cover image URL"
          htmlFor="track-cover"
          error={errors.coverImageUrl}
          hint="Optional http(s) URL"
          className="sm:col-span-2"
        >
          <Input
            id="track-cover"
            type="url"
            value={String(values.coverImageUrl ?? '')}
            onChange={(event) => set('coverImageUrl', event.target.value)}
            maxLength={600}
            placeholder="https://…"
            aria-invalid={Boolean(errors.coverImageUrl)}
          />
        </FormField>
        <FormField label="Sort order" htmlFor="track-order" error={errors.sortOrder}>
          <Input
            id="track-order"
            type="number"
            min={0}
            max={1000}
            value={values.sortOrder == null ? '' : String(values.sortOrder)}
            onChange={(event) =>
              set('sortOrder', event.target.value === '' ? undefined : Number(event.target.value))
            }
          />
        </FormField>
        <div className="flex items-end gap-3 pb-2">
          <Switch
            id="track-published"
            checked={Boolean(values.published)}
            onCheckedChange={(checked) => set('published', checked)}
          />
          <label htmlFor="track-published" className="text-sm font-medium">
            Published
          </label>
        </div>
      </div>
    </FormDialog>
  );
}

function ModuleDialog({
  open,
  item,
  defaultTrackId,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: ModuleItem;
  defaultTrackId?: string;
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
            trackId: defaultTrackId ?? '',
            title: item.title,
            description: item.description ?? '',
            sortOrder: item.sortOrder,
          }
        : { trackId: defaultTrackId ?? '', title: '', description: '', sortOrder: 0 },
    );
    setErrors({});
  }, [open, item, defaultTrackId]);
  const set = (key: string, value: unknown) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const submit = () => {
    const result = moduleSchema.safeParse(values);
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
      title={item ? 'Edit module' : 'New module'}
      description="Modules group lessons within a learning track."
      onSubmit={submit}
      submitLabel={item ? 'Save module' : 'Create module'}
      pending={pending}
    >
      <TrackSelectField
        id="module-track"
        label="Track"
        required
        value={String(values.trackId ?? '')}
        onChange={(value) => set('trackId', value)}
        error={errors.trackId}
      />
      <FormField label="Title" htmlFor="module-title" required error={errors.title}>
        <Input
          id="module-title"
          value={String(values.title ?? '')}
          onChange={(event) => set('title', event.target.value)}
          maxLength={140}
          aria-invalid={Boolean(errors.title)}
        />
      </FormField>
      <FormField label="Description" htmlFor="module-description" error={errors.description}>
        <Textarea
          id="module-description"
          value={String(values.description ?? '')}
          onChange={(event) => set('description', event.target.value)}
          maxLength={1000}
          rows={3}
        />
      </FormField>
      <FormField label="Sort order" htmlFor="module-order" error={errors.sortOrder}>
        <Input
          id="module-order"
          type="number"
          min={0}
          max={1000}
          value={values.sortOrder == null ? '' : String(values.sortOrder)}
          onChange={(event) =>
            set('sortOrder', event.target.value === '' ? undefined : Number(event.target.value))
          }
        />
      </FormField>
    </FormDialog>
  );
}

function LessonDialog({
  open,
  item,
  defaultTrackId,
  defaultModuleId,
  initialModules,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: LessonItem;
  defaultTrackId?: string;
  defaultModuleId?: string;
  initialModules: ModuleItem[];
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('learning:manage');
  const [values, setValues] = useState<Values>({});
  const [trackId, setTrackId] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const detailQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'track-detail', trackId],
    queryFn: async () => {
      const response = await apiRequest<{ data: TrackDetail }>(
        `/api/admin/learning/tracks/${encodeURIComponent(trackId)}`,
      );
      return response.data;
    },
    enabled: canManage && open && Boolean(trackId) && trackId !== defaultTrackId,
  });
  const modules = trackId === defaultTrackId ? initialModules : (detailQuery.data?.modules ?? []);
  useEffect(() => {
    if (!open) return;
    const nextTrack = defaultTrackId ?? '';
    setTrackId(nextTrack);
    setValues(
      item
        ? {
            moduleId: defaultModuleId ?? '',
            title: item.title,
            contentMarkdown: item.contentMarkdown ?? '',
            videoUrl: item.videoUrl ?? '',
            estimatedMinutes: item.estimatedMinutes ?? undefined,
            sortOrder: item.sortOrder,
          }
        : {
            moduleId: defaultModuleId ?? '',
            title: '',
            contentMarkdown: '',
            videoUrl: '',
            estimatedMinutes: undefined,
            sortOrder: 0,
          },
    );
    setErrors({});
  }, [open, item, defaultTrackId, defaultModuleId]);
  const set = (key: string, value: unknown) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const submit = () => {
    const result = lessonSchema.safeParse({ ...values, moduleId: values.moduleId });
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
      title={item ? 'Edit lesson' : 'New lesson'}
      description="Write lesson content in Markdown. Video and image links must use http(s)."
      onSubmit={submit}
      submitLabel={item ? 'Save lesson' : 'Create lesson'}
      pending={pending}
      wide
    >
      <TrackSelectField
        id="lesson-track"
        label="Track"
        required
        value={trackId}
        fallbackLabel={defaultTrackId ? 'Current track' : undefined}
        onChange={(value) => {
          setTrackId(value);
          set('moduleId', '');
        }}
        error={errors.trackId}
      />
      <FormField label="Module" htmlFor="lesson-module" required error={errors.moduleId}>
        <Select
          id="lesson-module"
          value={String(values.moduleId ?? '')}
          onChange={(event) => set('moduleId', event.target.value)}
          disabled={!trackId || detailQuery.isLoading}
          aria-invalid={Boolean(errors.moduleId)}
        >
          <option value="">Select a module</option>
          {modules.map((module) => (
            <option key={module.id} value={module.id}>
              {module.title}
            </option>
          ))}
        </Select>
        {trackId !== defaultTrackId && modules.length === 0 && !detailQuery.isLoading && (
          <p className="text-xs text-muted-foreground">
            This track has no modules. Create a module first.
          </p>
        )}
      </FormField>
      <FormField label="Title" htmlFor="lesson-title" required error={errors.title}>
        <Input
          id="lesson-title"
          value={String(values.title ?? '')}
          onChange={(event) => set('title', event.target.value)}
          maxLength={160}
          aria-invalid={Boolean(errors.title)}
        />
      </FormField>
      <FormField
        label="Markdown content"
        htmlFor="lesson-content"
        error={errors.contentMarkdown}
        hint={`${String(values.contentMarkdown ?? '').length}/50000`}
      >
        <Textarea
          id="lesson-content"
          value={String(values.contentMarkdown ?? '')}
          onChange={(event) => set('contentMarkdown', event.target.value)}
          maxLength={50000}
          rows={12}
          className="font-mono text-xs"
          placeholder="# Lesson title&#10;&#10;Write the lesson content using Markdown."
          aria-invalid={Boolean(errors.contentMarkdown)}
        />
      </FormField>
      <div className="grid gap-5 sm:grid-cols-3">
        <FormField
          label="Video URL"
          htmlFor="lesson-video"
          error={errors.videoUrl}
          className="sm:col-span-2"
        >
          <Input
            id="lesson-video"
            type="url"
            value={String(values.videoUrl ?? '')}
            onChange={(event) => set('videoUrl', event.target.value)}
            maxLength={600}
            placeholder="https://…"
          />
        </FormField>
        <FormField label="Minutes" htmlFor="lesson-minutes" error={errors.estimatedMinutes}>
          <Input
            id="lesson-minutes"
            type="number"
            min={0}
            max={1000}
            value={values.estimatedMinutes == null ? '' : String(values.estimatedMinutes)}
            onChange={(event) =>
              set('estimatedMinutes', event.target.value === '' ? null : Number(event.target.value))
            }
          />
        </FormField>
      </div>
      <FormField
        label="Sort order"
        htmlFor="lesson-order"
        error={errors.sortOrder}
        hint={
          item && item.sortOrder === undefined
            ? 'Not returned by the detail API; leave blank to keep the current value'
            : 'Lower numbers appear first'
        }
      >
        <Input
          id="lesson-order"
          type="number"
          min={0}
          max={1000}
          value={values.sortOrder == null ? '' : String(values.sortOrder)}
          onChange={(event) =>
            set('sortOrder', event.target.value === '' ? undefined : Number(event.target.value))
          }
        />
      </FormField>
    </FormDialog>
  );
}

function ResourceDialog({
  open,
  item,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  item?: LearningResource;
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
            description: item.description ?? '',
            url: item.url,
            type: item.type,
            category: item.category ?? '',
            trackId: item.track?.id ?? '',
            published: item.published,
          }
        : {
            title: '',
            description: '',
            url: '',
            type: 'ARTICLE',
            category: '',
            trackId: '',
            published: true,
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
    const payload = { ...values, trackId: values.trackId || null };
    const result = resourceSchema.safeParse(payload);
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
      title={item ? 'Edit resource' : 'New resource'}
      description="Link an external learning resource and optionally connect it to a track."
      onSubmit={submit}
      submitLabel={item ? 'Save resource' : 'Create resource'}
      pending={pending}
    >
      <FormField label="Title" htmlFor="resource-title" required error={errors.title}>
        <Input
          id="resource-title"
          value={String(values.title ?? '')}
          onChange={(event) => set('title', event.target.value)}
          maxLength={160}
          aria-invalid={Boolean(errors.title)}
        />
      </FormField>
      <FormField label="Description" htmlFor="resource-description" error={errors.description}>
        <Textarea
          id="resource-description"
          value={String(values.description ?? '')}
          onChange={(event) => set('description', event.target.value)}
          maxLength={2000}
          rows={3}
        />
      </FormField>
      <FormField
        label="Resource URL"
        htmlFor="resource-url"
        required
        error={errors.url}
        hint="http(s) only"
      >
        <Input
          id="resource-url"
          type="url"
          value={String(values.url ?? '')}
          onChange={(event) => set('url', event.target.value)}
          maxLength={600}
          placeholder="https://…"
          aria-invalid={Boolean(errors.url)}
        />
      </FormField>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Type" htmlFor="resource-type" required error={errors.type}>
          <Select
            id="resource-type"
            value={String(values.type ?? 'ARTICLE')}
            onChange={(event) => set('type', event.target.value)}
          >
            {RESOURCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {resourceTypeLabels[type]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Category label" htmlFor="resource-category" error={errors.category}>
          <Input
            id="resource-category"
            value={String(values.category ?? '')}
            onChange={(event) => set('category', event.target.value)}
            maxLength={60}
            placeholder="Optional label"
          />
        </FormField>
      </div>
      <TrackSelectField
        id="resource-track"
        label="Linked track"
        value={String(values.trackId ?? '')}
        onChange={(value) => set('trackId', value)}
        error={errors.trackId}
        allowNone
        fallbackLabel={item?.track?.title}
      />
      <div className="flex items-center gap-3">
        <Switch
          id="resource-published"
          checked={Boolean(values.published)}
          onCheckedChange={(checked) => set('published', checked)}
        />
        <label htmlFor="resource-published" className="text-sm font-medium">
          Published
        </label>
      </div>
    </FormDialog>
  );
}

const entityLabels: Record<Entity, string> = {
  categories: 'Categories',
  tracks: 'Tracks',
  modules: 'Modules',
  lessons: 'Lessons',
  resources: 'Resources',
};

const singularLabels: Record<Entity, string> = {
  categories: 'category',
  tracks: 'track',
  modules: 'module',
  lessons: 'lesson',
  resources: 'resource',
};

export default function AdminLearningPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('learning:manage');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('categories');
  const [page, setPage] = useState(1);
  const [resourcePage, setResourcePage] = useState(1);
  const [trackSearch, setTrackSearch] = useState('');
  const [trackQuery, setTrackQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [moduleTrackId, setModuleTrackId] = useState('');
  const [lessonTrackId, setLessonTrackId] = useState('');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const categoriesQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'categories'],
    queryFn: async () => {
      const response = await apiRequest<{ data: CategoryItem[] }>('/api/admin/learning/categories');
      return response.data;
    },
    enabled: canManage,
  });
  const tracksQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'tracks', page, trackQuery, categoryFilter, difficultyFilter],
    queryFn: async () => {
      const response = await apiRequest<{ data: LearningTrackListItem[]; meta: PageMeta }>(
        `/api/admin/learning/tracks${queryString({ page, pageSize: PAGE_SIZE, q: trackQuery, categoryId: categoryFilter, difficulty: difficultyFilter })}`,
      );
      return response;
    },
    enabled: canManage && tab === 'tracks',
  });
  const resourcesQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'resources', resourcePage],
    queryFn: async () => {
      const response = await apiRequest<{ data: LearningResource[]; meta: PageMeta }>(
        `/api/admin/learning/resources${queryString({ page: resourcePage, pageSize: PAGE_SIZE })}`,
      );
      return response;
    },
    enabled: canManage && tab === 'resources',
  });
  const moduleTrackQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'track-detail', moduleTrackId],
    queryFn: async () => {
      const response = await apiRequest<{ data: TrackDetail }>(
        `/api/admin/learning/tracks/${encodeURIComponent(moduleTrackId)}`,
      );
      return response.data;
    },
    enabled: canManage && tab === 'modules' && Boolean(moduleTrackId),
  });
  const lessonTrackQuery = useQuery({
    queryKey: [...LEARNING_KEY, 'track-detail', lessonTrackId],
    queryFn: async () => {
      const response = await apiRequest<{ data: TrackDetail }>(
        `/api/admin/learning/tracks/${encodeURIComponent(lessonTrackId)}`,
      );
      return response.data;
    },
    enabled: canManage && tab === 'lessons' && Boolean(lessonTrackId),
  });

  const saveMutation = useMutation({
    mutationFn: async ({
      entity,
      id,
      payload,
    }: {
      entity: Entity;
      id?: string;
      payload: Record<string, unknown>;
    }) => {
      const base = `/api/admin/learning/${entity}`;
      const response = await apiRequest<{ data: { message: string } }>(
        id ? `${base}/${encodeURIComponent(id)}` : base,
        {
          method: id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      void queryClient.invalidateQueries({ queryKey: LEARNING_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The learning content could not be saved.')),
  });
  const deleteMutation = useMutation({
    mutationFn: async ({ entity, id }: DeleteTarget) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/learning/${entity}/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      void queryClient.invalidateQueries({ queryKey: LEARNING_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The item could not be deleted.')),
  });

  const editingId = dialog?.item?.id;
  const openCreate = (entity: Entity, defaultModuleId?: string) =>
    setDialog({ entity, defaultModuleId });
  const openEdit = (entity: Entity, item: Item) => setDialog({ entity, item });
  const closeDialog = () => {
    if (!saveMutation.isPending) setDialog(null);
  };
  const save = (payload: Record<string, unknown>) => {
    if (!dialog) return;
    saveMutation.mutate(
      { entity: dialog.entity, id: editingId, payload },
      { onSuccess: () => setDialog(null) },
    );
  };
  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget, { onSuccess: () => setDeleteTarget(null) });
  };
  const togglePublished = (
    entity: 'tracks' | 'resources',
    item: LearningTrackListItem | LearningResource,
  ) => {
    saveMutation.mutate({ entity, id: item.id, payload: { published: !item.published } });
  };

  if (!canManage) {
    return (
      <>
        <Seo title="Admin · Learning" noIndex />
        <PageHeader
          eyebrow="Programs"
          title="Learning content"
          description="Manage the learning library and curriculum."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the learning:manage permission.
          </p>
        </Card>
      </>
    );
  }

  const categories = categoriesQuery.data ?? [];
  const dialogProps = {
    open: Boolean(dialog),
    onClose: closeDialog,
    onSave: save,
    pending: saveMutation.isPending,
  };

  return (
    <>
      <Seo
        title="Admin · Learning"
        description="Manage SPEC learning categories, tracks, modules, lessons and resources."
        noIndex
      />
      <PageHeader
        eyebrow="Programs"
        title="Learning content"
        description="Build the curriculum, organize lessons and publish resources from one workspace."
        actions={
          <Button onClick={() => openCreate(tab)}>
            <Plus className="size-4" />
            New {singularLabels[tab]}
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList
          className="flex h-auto w-full justify-start overflow-x-auto p-1 sm:w-auto"
          aria-label="Learning content types"
        >
          {(
            [
              ['categories', FolderTree],
              ['tracks', BookOpen],
              ['modules', Layers3],
              ['lessons', FileText],
              ['resources', Link2],
            ] as const
          ).map(([value, Icon]) => (
            <TabsTrigger key={value} value={value} className="gap-2">
              <Icon className="size-4" />
              {entityLabels[value]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="categories">
          {categoriesQuery.isLoading ? (
            <LoadingState label="Loading categories" cards={2} />
          ) : categoriesQuery.isError ? (
            <ErrorState
              title="Categories could not be loaded"
              description={messageFor(
                categoriesQuery.error,
                'Check your connection and try again.',
              )}
              onRetry={() => void categoriesQuery.refetch()}
            />
          ) : categories.length === 0 ? (
            <EmptyState
              icon={<FolderTree className="size-6" />}
              title="No categories yet"
              description="Create a category before adding learning tracks."
              action={
                <Button onClick={() => openCreate('categories')}>
                  <Plus className="size-4" />
                  Create category
                </Button>
              }
            />
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Tracks</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((category) => (
                    <TableRow key={category.id}>
                      <TableCell>
                        <p className="font-semibold text-foreground">{category.name}</p>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">
                          {category.slug}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-md text-muted-foreground">
                        {category.description ? truncate(category.description, 120) : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{category.trackCount}</Badge>
                      </TableCell>
                      <TableCell>{category.sortOrder}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit('categories', category)}
                            aria-label={`Edit ${category.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={category.trackCount > 0}
                            title={
                              category.trackCount > 0
                                ? 'Move or delete its tracks first'
                                : undefined
                            }
                            onClick={() =>
                              setDeleteTarget({
                                entity: 'categories',
                                id: category.id,
                                label: category.name,
                              })
                            }
                            aria-label={`Delete ${category.name}`}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="tracks">
          <Card className="mb-5 p-4">
            <form
              className="grid gap-3 lg:grid-cols-[1fr_220px_190px_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                setPage(1);
                setTrackQuery(trackSearch.trim());
              }}
            >
              <Input
                value={trackSearch}
                onChange={(event) => setTrackSearch(event.target.value)}
                placeholder="Search tracks by title"
                aria-label="Search tracks"
              />
              <Select
                value={categoryFilter}
                onChange={(event) => {
                  setCategoryFilter(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter by category"
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
              <Select
                value={difficultyFilter}
                onChange={(event) => {
                  setDifficultyFilter(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter by difficulty"
              >
                <option value="">All difficulties</option>
                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>
                    {difficultyLabels[difficulty]}
                  </option>
                ))}
              </Select>
              <Button type="submit" variant="outline">
                <Search className="size-4" />
                Search
              </Button>
            </form>
          </Card>
          {tracksQuery.isLoading ? (
            <LoadingState label="Loading tracks" />
          ) : tracksQuery.isError ? (
            <ErrorState
              title="Tracks could not be loaded"
              description={messageFor(tracksQuery.error, 'Check your connection and try again.')}
              onRetry={() => void tracksQuery.refetch()}
            />
          ) : (tracksQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-6" />}
              title="No tracks found"
              description="Create a track or adjust the current filters."
              action={
                <Button onClick={() => openCreate('tracks')}>
                  <Plus className="size-4" />
                  Create track
                </Button>
              }
            />
          ) : (
            <>
              <Card>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Track</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Curriculum</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Order</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tracksQuery.data?.data.map((track) => (
                      <TableRow key={track.id}>
                        <TableCell className="max-w-sm">
                          <p className="font-semibold text-foreground">{track.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {truncate(track.description, 100)}
                          </p>
                        </TableCell>
                        <TableCell>{track.category.name}</TableCell>
                        <TableCell>
                          <span className="whitespace-nowrap text-muted-foreground">
                            {track.moduleCount} modules · {track.lessonCount} lessons
                          </span>
                          <p className="mt-1 text-xs font-medium text-primary">
                            {difficultyLabels[track.difficulty as Difficulty] ?? track.difficulty}
                          </p>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={track.published ? 'PUBLISHED' : 'DRAFT'} />
                        </TableCell>
                        <TableCell>{track.sortOrder}</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => togglePublished('tracks', track)}
                              aria-label={`${track.published ? 'Unpublish' : 'Publish'} ${track.title}`}
                              title={track.published ? 'Unpublish' : 'Publish'}
                            >
                              {track.published ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit('tracks', track)}
                              aria-label={`Edit ${track.title}`}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setDeleteTarget({
                                  entity: 'tracks',
                                  id: track.id,
                                  label: track.title,
                                })
                              }
                              aria-label={`Delete ${track.title}`}
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
              {tracksQuery.data && (
                <Pagination
                  className="mt-6"
                  page={tracksQuery.data.meta.page}
                  totalPages={tracksQuery.data.meta.totalPages}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="modules">
          <Card className="mb-5 p-5">
            <TrackSelectField
              id="modules-track"
              label="Choose a track"
              value={moduleTrackId}
              onChange={setModuleTrackId}
            />
          </Card>
          {!moduleTrackId ? (
            <EmptyState
              icon={<Layers3 className="size-6" />}
              title="Select a track"
              description="Choose a track to view and manage its modules."
            />
          ) : moduleTrackQuery.isLoading ? (
            <LoadingState label="Loading modules" cards={2} />
          ) : moduleTrackQuery.isError ? (
            <div
              className="rounded-xl border border-warning/25 bg-warning/5 p-5 text-sm text-warning"
              role="alert"
            >
              <p className="font-semibold">Modules for the selected track could not be loaded.</p>
              <p className="mt-1">
                {messageFor(moduleTrackQuery.error, 'Try loading the track again.')}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => void moduleTrackQuery.refetch()}
              >
                Retry modules
              </Button>
            </div>
          ) : (moduleTrackQuery.data?.modules.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Layers3 className="size-6" />}
              title="No modules in this track"
              description="Add the first module to start organizing lessons."
              action={
                <Button onClick={() => openCreate('modules')}>
                  <Plus className="size-4" />
                  Create module
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {moduleTrackQuery.data?.modules.map((module) => (
                <Card key={module.id} className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-lg font-semibold">{module.title}</h2>
                        <Badge variant="outline">Order {module.sortOrder}</Badge>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {module.description || 'No module description.'}
                      </p>
                      <p className="mt-3 text-xs font-medium text-primary">
                        {module.lessons.length} lessons
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit('modules', module)}
                        aria-label={`Edit ${module.title}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setDeleteTarget({ entity: 'modules', id: module.id, label: module.title })
                        }
                        aria-label={`Delete ${module.title}`}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setLessonTrackId(moduleTrackId);
                      setTab('lessons');
                    }}
                  >
                    Manage lessons
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="lessons">
          <Card className="mb-5 p-5">
            <TrackSelectField
              id="lessons-track"
              label="Choose a track"
              value={lessonTrackId}
              onChange={setLessonTrackId}
            />
          </Card>
          {!lessonTrackId ? (
            <EmptyState
              icon={<FileText className="size-6" />}
              title="Select a track"
              description="Choose a track to view and manage all of its lessons."
            />
          ) : lessonTrackQuery.isLoading ? (
            <LoadingState label="Loading lessons" cards={2} />
          ) : lessonTrackQuery.isError ? (
            <ErrorState
              title="Lessons could not be loaded"
              description={messageFor(lessonTrackQuery.error, 'Try loading the track again.')}
              onRetry={() => void lessonTrackQuery.refetch()}
            />
          ) : (lessonTrackQuery.data?.modules.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Layers3 className="size-6" />}
              title="No modules in this track"
              description="Create a module before adding lessons."
              action={
                <Button
                  onClick={() => {
                    setModuleTrackId(lessonTrackId);
                    setTab('modules');
                  }}
                >
                  Go to modules
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">
              {lessonTrackQuery.data?.modules.map((module) => (
                <Card key={module.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-4">
                    <div>
                      <h2 className="font-display text-lg font-semibold">{module.title}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {module.lessons.length} lessons · module order {module.sortOrder}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openCreate('lessons', module.id)}
                    >
                      <Plus className="size-4" />
                      Add lesson
                    </Button>
                  </div>
                  {module.lessons.length === 0 ? (
                    <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                      No lessons in this module yet.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Lesson</TableHead>
                          <TableHead>Content</TableHead>
                          <TableHead>Minutes</TableHead>
                          <TableHead>Order</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {module.lessons.map((lesson) => (
                          <TableRow key={lesson.id}>
                            <TableCell className="max-w-xs">
                              <p className="font-semibold text-foreground">{lesson.title}</p>
                              {lesson.videoUrl && (
                                <a
                                  href={lesson.videoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                >
                                  Video <ExternalLink className="size-3" />
                                </a>
                              )}
                            </TableCell>
                            <TableCell className="max-w-md text-muted-foreground">
                              {lesson.contentMarkdown
                                ? truncate(lesson.contentMarkdown, 110)
                                : 'No content'}
                            </TableCell>
                            <TableCell>{lesson.estimatedMinutes ?? '—'}</TableCell>
                            <TableCell>{lesson.sortOrder ?? 'Not provided'}</TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEdit('lessons', lesson)}
                                  aria-label={`Edit ${lesson.title}`}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    setDeleteTarget({
                                      entity: 'lessons',
                                      id: lesson.id,
                                      label: lesson.title,
                                    })
                                  }
                                  aria-label={`Delete ${lesson.title}`}
                                >
                                  <Trash2 className="size-4 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="resources">
          {resourcesQuery.isLoading ? (
            <LoadingState label="Loading resources" />
          ) : resourcesQuery.isError ? (
            <ErrorState
              title="Resources could not be loaded"
              description={messageFor(resourcesQuery.error, 'Check your connection and try again.')}
              onRetry={() => void resourcesQuery.refetch()}
            />
          ) : (resourcesQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Link2 className="size-6" />}
              title="No resources yet"
              description="Add an article, video, repository or other external learning resource."
              action={
                <Button onClick={() => openCreate('resources')}>
                  <Plus className="size-4" />
                  Create resource
                </Button>
              }
            />
          ) : (
            <>
              <Card>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Resource</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Track</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resourcesQuery.data?.data.map((resource) => (
                      <TableRow key={resource.id}>
                        <TableCell className="max-w-md">
                          <a
                            href={resource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary"
                          >
                            {resource.title}
                            <ExternalLink className="size-3.5" />
                          </a>
                          <p className="mt-1 text-muted-foreground">
                            {resource.description
                              ? truncate(resource.description, 100)
                              : resource.url}
                          </p>
                          {resource.category && (
                            <Badge variant="outline" className="mt-2">
                              {resource.category}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {resourceTypeLabels[resource.type as ResourceType] ?? resource.type}
                        </TableCell>
                        <TableCell>{resource.track?.title ?? 'Unlinked'}</TableCell>
                        <TableCell>
                          <StatusBadge status={resource.published ? 'PUBLISHED' : 'DRAFT'} />
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => togglePublished('resources', resource)}
                              aria-label={`${resource.published ? 'Unpublish' : 'Publish'} ${resource.title}`}
                            >
                              {resource.published ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit('resources', resource)}
                              aria-label={`Edit ${resource.title}`}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setDeleteTarget({
                                  entity: 'resources',
                                  id: resource.id,
                                  label: resource.title,
                                })
                              }
                              aria-label={`Delete ${resource.title}`}
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
              {resourcesQuery.data && (
                <Pagination
                  className="mt-6"
                  page={resourcesQuery.data.meta.page}
                  totalPages={resourcesQuery.data.meta.totalPages}
                  onPageChange={setResourcePage}
                />
              )}
            </>
          )}
        </TabsContent>
      </Tabs>

      {dialog?.entity === 'categories' && (
        <CategoryDialog {...dialogProps} item={dialog.item as CategoryItem | undefined} />
      )}
      {dialog?.entity === 'tracks' && (
        <TrackDialog
          {...dialogProps}
          item={dialog.item as LearningTrackListItem | undefined}
          categories={categories}
        />
      )}
      {dialog?.entity === 'modules' && (
        <ModuleDialog
          {...dialogProps}
          item={dialog.item as ModuleItem | undefined}
          defaultTrackId={
            moduleTrackId ||
            (dialog.item ? (dialog.item as ModuleItem & { trackId?: string }).trackId : undefined)
          }
        />
      )}
      {dialog?.entity === 'lessons' && (
        <LessonDialog
          {...dialogProps}
          item={dialog.item as LessonItem | undefined}
          defaultTrackId={lessonTrackId}
          defaultModuleId={
            dialog.defaultModuleId ??
            (dialog.item
              ? lessonTrackQuery.data?.modules.find((module) =>
                  module.lessons.some((lesson) => lesson.id === dialog.item?.id),
                )?.id
              : undefined)
          }
          initialModules={lessonTrackQuery.data?.modules ?? []}
        />
      )}
      {dialog?.entity === 'resources' && (
        <ResourceDialog {...dialogProps} item={dialog.item as LearningResource | undefined} />
      )}
      <ConfirmDelete
        target={deleteTarget}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
        pending={deleteMutation.isPending}
      />
    </>
  );
}
