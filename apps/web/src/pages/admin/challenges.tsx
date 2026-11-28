import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Check,
  Code2,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHALLENGE_STATUSES,
  CHALLENGE_TYPES,
  DIFFICULTIES,
  SUBMISSION_STATUSES,
  challengeStatusLabels,
  challengeTypeLabels,
  createChallengeSchema,
  difficultyLabels,
  reviewSubmissionSchema,
  submissionStatusLabels,
  updateChallengeSchema,
  type ChallengeStatus,
  type ChallengeType,
  type Difficulty,
  type SubmissionStatus,
} from '@spec/shared';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserAvatar } from '@/components/ui/avatar';
import { Pagination } from '@/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { useAuth } from '@/features/auth/auth-provider';
import type { ChallengeDetail, ChallengeListItem, PageMeta } from '@/types/models';

const PAGE_SIZE = 10;

interface ChallengeSubmission {
  id: string;
  status: SubmissionStatus;
  repoUrl: string | null;
  fileUrl: string | null;
  answerText: string | null;
  submittedAt: string;
  user: { id: string; fullName: string; email: string };
  challenge: { id: string; title: string; points: number };
  review: {
    score: number;
    feedback: string | null;
    reviewedAt: string;
  } | null;
}

interface ChallengeFormState {
  title: string;
  slug: string;
  description: string;
  difficulty: Difficulty;
  category: string;
  languages: string;
  inputOutputExamples: string;
  constraints: string;
  deadline: string;
  points: string;
  type: ChallengeType;
  status: ChallengeStatus;
  automatedConfig: string;
}

interface ChallengePayload {
  title: string;
  slug?: string;
  description: string;
  difficulty: Difficulty;
  category: string;
  languages: string[];
  inputOutputExamples: string;
  constraints: string;
  deadline: string;
  points: number;
  type: ChallengeType;
  status: ChallengeStatus;
  automatedConfig: string;
}

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function queryString(values: Record<string, string | number>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    const text = String(value);
    if (text.trim()) params.set(key, text);
  }
  return params.toString();
}

function safeExternalUrl(value: string | null | undefined) {
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function isoToLocalInput(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function localInputToIso(value: string) {
  return value ? new Date(value).toISOString() : '';
}

function initialChallengeForm(challenge: ChallengeDetail | null): ChallengeFormState {
  return {
    title: challenge?.title ?? '',
    slug: challenge?.slug ?? '',
    description: challenge?.description ?? '',
    difficulty: (challenge?.difficulty as Difficulty) ?? 'BEGINNER',
    category: challenge?.category ?? '',
    languages: challenge?.languages.join(', ') ?? '',
    inputOutputExamples: challenge?.inputOutputExamples ?? '',
    constraints: challenge?.constraints ?? '',
    deadline: isoToLocalInput(challenge?.deadline ?? null),
    points: challenge ? String(challenge.points) : '100',
    type: (challenge?.type as ChallengeType) ?? 'MANUAL',
    status: (challenge?.status as ChallengeStatus) ?? 'DRAFT',
    automatedConfig: challenge?.automatedConfig ?? '',
  };
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) onCancel();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="inline-flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-5" />
          </span>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SubmissionArtifacts({ submission }: { submission: ChallengeSubmission }) {
  const repoUrl = safeExternalUrl(submission.repoUrl);
  const fileUrl = safeExternalUrl(submission.fileUrl);
  return (
    <div className="flex flex-wrap gap-2">
      {repoUrl && (
        <Button asChild variant="outline" size="sm">
          <a href={repoUrl} target="_blank" rel="noreferrer noopener">
            <Code2 className="size-4" /> Repository
            <ExternalLink className="size-3.5" />
          </a>
        </Button>
      )}
      {fileUrl && (
        <Button asChild variant="outline" size="sm">
          <a href={fileUrl} target="_blank" rel="noreferrer noopener">
            <FileText className="size-4" /> File
            <ExternalLink className="size-3.5" />
          </a>
        </Button>
      )}
      {!repoUrl && !fileUrl && (
        <p className="text-sm text-muted-foreground">No valid external artifact links.</p>
      )}
    </div>
  );
}

function ChallengeForm({
  challenge,
  onClose,
  onSaved,
}: {
  challenge: ChallengeDetail | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(challenge);
  const [form, setForm] = useState<ChallengeFormState>(() => initialChallengeForm(challenge));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof ChallengeFormState>(key: K, value: ChallengeFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const saveChallenge = useMutation({
    mutationFn: (payload: ChallengePayload) =>
      apiRequest<{ data: { id: string; message?: string } }>(
        isEditing
          ? `/api/admin/challenges/${encodeURIComponent(challenge!.id)}`
          : '/api/admin/challenges',
        {
          method: isEditing ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (response) => {
      toast.success(
        response.data.message ?? (isEditing ? 'Challenge updated.' : 'Challenge created.'),
      );
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'challenges'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'challenge-options'],
      });
      onSaved();
    },
    onError: (error) => {
      const nextErrors = fieldErrors(error);
      if (Object.keys(nextErrors).length) setErrors(nextErrors);
      toast.error(messageFor(error, 'The challenge could not be saved.'));
    },
  });

  const submit = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    const payload: ChallengePayload = {
      title: form.title.trim(),
      slug: form.slug.trim() || undefined,
      description: form.description.trim(),
      difficulty: form.difficulty,
      category: form.category.trim(),
      languages: Array.from(
        new Set(
          form.languages
            .split(',')
            .map((language) => language.trim())
            .filter(Boolean),
        ),
      ),
      inputOutputExamples: form.inputOutputExamples.trim(),
      constraints: form.constraints.trim(),
      deadline: localInputToIso(form.deadline),
      points: Number(form.points),
      type: form.type,
      status: form.status,
      automatedConfig: form.automatedConfig.trim(),
    };
    const parsed = isEditing
      ? updateChallengeSchema.safeParse(payload)
      : createChallengeSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        nextErrors[String(issue.path[0] ?? 'form')] = issue.message;
      }
      setErrors(nextErrors);
      toast.error(Object.values(nextErrors)[0] ?? 'Check the challenge details.');
      return;
    }
    saveChallenge.mutate(payload);
  };

  return (
    <form onSubmit={submit} className="space-y-7" noValidate>
      <section className="space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold">Challenge details</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Define the problem, accepted languages, and review settings.
          </p>
        </div>
        <FormField label="Title" htmlFor="challenge-title" required error={errors.title}>
          <Input
            id="challenge-title"
            value={form.title}
            onChange={(changeEvent) => set('title', changeEvent.target.value)}
            minLength={3}
            maxLength={160}
            aria-invalid={Boolean(errors.title)}
            placeholder="e.g. Build a balanced bracket validator"
          />
        </FormField>
        <FormField
          label="Slug"
          htmlFor="challenge-slug"
          error={errors.slug}
          hint="Optional; generated from the title when blank"
        >
          <Input
            id="challenge-slug"
            value={form.slug}
            onChange={(changeEvent) => set('slug', changeEvent.target.value)}
            maxLength={120}
            aria-invalid={Boolean(errors.slug)}
            placeholder="balanced-bracket-validator"
          />
        </FormField>
        <FormField
          label="Description"
          htmlFor="challenge-description"
          required
          error={errors.description}
          hint={`${form.description.length}/30,000`}
        >
          <Textarea
            id="challenge-description"
            value={form.description}
            onChange={(changeEvent) => set('description', changeEvent.target.value)}
            minLength={20}
            maxLength={30000}
            rows={7}
            aria-invalid={Boolean(errors.description)}
            placeholder="Explain the problem, expected output, and submission format."
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Difficulty"
            htmlFor="challenge-difficulty"
            required
            error={errors.difficulty}
          >
            <Select
              id="challenge-difficulty"
              value={form.difficulty}
              onChange={(changeEvent) => set('difficulty', changeEvent.target.value as Difficulty)}
            >
              {DIFFICULTIES.map((difficulty) => (
                <option key={difficulty} value={difficulty}>
                  {difficultyLabels[difficulty]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Category" htmlFor="challenge-category" required error={errors.category}>
            <Input
              id="challenge-category"
              value={form.category}
              onChange={(changeEvent) => set('category', changeEvent.target.value)}
              minLength={2}
              maxLength={60}
              aria-invalid={Boolean(errors.category)}
              placeholder="Algorithms"
            />
          </FormField>
        </div>
        <FormField
          label="Languages"
          htmlFor="challenge-languages"
          error={errors.languages}
          hint="Comma-separated, up to 15"
        >
          <Input
            id="challenge-languages"
            value={form.languages}
            onChange={(changeEvent) => set('languages', changeEvent.target.value)}
            aria-invalid={Boolean(errors.languages)}
            placeholder="TypeScript, Python, Java"
          />
        </FormField>
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <div>
          <h3 className="font-display text-lg font-semibold">Rules & schedule</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Examples and constraints are shown as plain text to members.
          </p>
        </div>
        <FormField
          label="Input / output examples"
          htmlFor="challenge-examples"
          error={errors.inputOutputExamples}
          hint={`${form.inputOutputExamples.length}/5,000`}
        >
          <Textarea
            id="challenge-examples"
            value={form.inputOutputExamples}
            onChange={(changeEvent) => set('inputOutputExamples', changeEvent.target.value)}
            maxLength={5000}
            rows={5}
            aria-invalid={Boolean(errors.inputOutputExamples)}
            placeholder={'Input: ...\nOutput: ...'}
          />
        </FormField>
        <FormField
          label="Constraints"
          htmlFor="challenge-constraints"
          error={errors.constraints}
          hint={`${form.constraints.length}/5,000`}
        >
          <Textarea
            id="challenge-constraints"
            value={form.constraints}
            onChange={(changeEvent) => set('constraints', changeEvent.target.value)}
            maxLength={5000}
            rows={4}
            aria-invalid={Boolean(errors.constraints)}
            placeholder="Time limit, memory limit, and allowed libraries"
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Deadline"
            htmlFor="challenge-deadline"
            error={errors.deadline}
            hint="Your local time"
          >
            <Input
              id="challenge-deadline"
              type="datetime-local"
              value={form.deadline}
              onChange={(changeEvent) => set('deadline', changeEvent.target.value)}
              aria-invalid={Boolean(errors.deadline)}
            />
          </FormField>
          <FormField
            label="Points"
            htmlFor="challenge-points"
            required
            error={errors.points}
            hint="10–1,000"
          >
            <Input
              id="challenge-points"
              type="number"
              min={10}
              max={1000}
              step={1}
              value={form.points}
              onChange={(changeEvent) => set('points', changeEvent.target.value)}
              aria-invalid={Boolean(errors.points)}
            />
          </FormField>
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <div>
          <h3 className="font-display text-lg font-semibold">Review configuration</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Challenge availability and evaluation settings.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Type" htmlFor="challenge-type" error={errors.type}>
            <Select
              id="challenge-type"
              value={form.type}
              onChange={(changeEvent) => set('type', changeEvent.target.value as ChallengeType)}
            >
              {CHALLENGE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {challengeTypeLabels[type]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Status" htmlFor="challenge-status" error={errors.status}>
            <Select
              id="challenge-status"
              value={form.status}
              onChange={(changeEvent) => set('status', changeEvent.target.value as ChallengeStatus)}
            >
              {CHALLENGE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {challengeStatusLabels[status]}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          <Settings2 className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong>Configuration only.</strong> Automated configuration is stored for future use;
            the server does not execute automated tests. Every submission still requires an
            administrator review.
          </p>
        </div>
        <FormField
          label="Automated configuration"
          htmlFor="challenge-automated-config"
          error={errors.automatedConfig}
          hint={`${form.automatedConfig.length}/3,000`}
        >
          <Textarea
            id="challenge-automated-config"
            value={form.automatedConfig}
            onChange={(changeEvent) => set('automatedConfig', changeEvent.target.value)}
            maxLength={3000}
            rows={5}
            aria-invalid={Boolean(errors.automatedConfig)}
            placeholder="Optional configuration text; not executed by the server"
          />
        </FormField>
      </section>

      {errors.form && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={saveChallenge.isPending}
        >
          Cancel
        </Button>
        <Button type="submit" loading={saveChallenge.isPending}>
          {isEditing ? 'Save changes' : 'Create challenge'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ChallengeFormDialog({
  challenge,
  onClose,
  onSaved,
}: {
  challenge: ChallengeListItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const detail = useQuery({
    queryKey: ['challenge-detail', challenge?.id],
    queryFn: () =>
      apiRequest<{ data: ChallengeDetail }>(
        `/api/challenges/${encodeURIComponent(challenge!.id)}`,
      ).then((response) => response.data),
    enabled: Boolean(challenge),
  });

  return (
    <Dialog open onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{challenge ? 'Edit challenge' : 'Create challenge'}</DialogTitle>
          <DialogDescription>
            {challenge
              ? 'Update the challenge brief, rules, availability, and review configuration.'
              : 'Create a draft challenge for members. Required fields are marked.'}
          </DialogDescription>
        </DialogHeader>
        {challenge && detail.isPending ? (
          <LoadingState label="Loading challenge details" cards={1} />
        ) : challenge && detail.isError ? (
          <ErrorState
            title="Challenge details unavailable"
            description={messageFor(detail.error, 'The challenge could not be loaded for editing.')}
            onRetry={() => void detail.refetch()}
          />
        ) : (
          <ChallengeForm
            key={challenge?.id ?? 'new-challenge'}
            challenge={detail.data ?? null}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ReviewSubmissionDialog({
  submission,
  onClose,
  onReviewed,
}: {
  submission: ChallengeSubmission;
  onClose: () => void;
  onReviewed: () => void;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [score, setScore] = useState(String(submission.challenge.points));
  const [feedback, setFeedback] = useState('');
  const review = useMutation({
    mutationFn: (values: { status: 'ACCEPTED' | 'REJECTED'; score: number; feedback: string }) =>
      apiRequest<{ data: { message: string } }>(
        `/api/admin/challenges/submissions/${encodeURIComponent(submission.id)}/review`,
        { method: 'POST', body: JSON.stringify(values) },
      ),
    onSuccess: (response) => {
      toast.success(response.data.message);
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'challenge-submissions'],
      });
      onReviewed();
    },
    onError: (error) => toast.error(messageFor(error, 'The submission review could not be saved.')),
  });

  const submit = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    const parsed = reviewSubmissionSchema.safeParse({
      status,
      score: Number(score),
      feedback,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Check the review details.');
      return;
    }
    if (parsed.data.score > submission.challenge.points) {
      toast.error(`Score cannot exceed ${submission.challenge.points} points.`);
      return;
    }
    review.mutate({
      status: parsed.data.status,
      score: parsed.data.score,
      feedback: parsed.data.feedback ?? '',
    });
  };

  return (
    <Dialog open onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Review submission</DialogTitle>
          <DialogDescription>
            {submission.user.fullName} · {submission.challenge.title}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusBadge status={submission.status} />
            <span className="text-sm text-muted-foreground">
              Maximum {submission.challenge.points} points
            </span>
          </div>
          <div className="mt-4">
            <SubmissionArtifacts submission={submission} />
          </div>
          {submission.answerText && (
            <div className="mt-4 border-t border-border pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Written answer
              </p>
              <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                {submission.answerText}
              </p>
            </div>
          )}
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Decision" htmlFor="submission-review-status" required>
              <Select
                id="submission-review-status"
                value={status}
                onChange={(changeEvent) =>
                  setStatus(changeEvent.target.value as 'ACCEPTED' | 'REJECTED')
                }
              >
                <option value="ACCEPTED">Accept</option>
                <option value="REJECTED">Reject</option>
              </Select>
            </FormField>
            <FormField
              label="Score"
              htmlFor="submission-review-score"
              required
              hint={`0–${submission.challenge.points}`}
            >
              <Input
                id="submission-review-score"
                type="number"
                min={0}
                max={submission.challenge.points}
                step={1}
                value={score}
                onChange={(changeEvent) => setScore(changeEvent.target.value)}
                required
              />
            </FormField>
          </div>
          <FormField
            label="Feedback"
            htmlFor="submission-review-feedback"
            hint={`${feedback.length}/3,000`}
          >
            <Textarea
              id="submission-review-feedback"
              value={feedback}
              onChange={(changeEvent) => setFeedback(changeEvent.target.value)}
              maxLength={3000}
              rows={5}
              placeholder="Optional feedback for the submitter"
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={review.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={review.isPending}>
              Save review
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ChallengesPanel({
  canManage,
  onEdit,
  onDelete,
}: {
  canManage: boolean;
  onEdit: (challenge: ChallengeListItem) => void;
  onDelete: (challenge: ChallengeListItem) => void;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [category, setCategory] = useState('');
  const [categoryDraft, setCategoryDraft] = useState('');
  const [page, setPage] = useState(1);
  const challenges = useQuery({
    queryKey: ['admin', 'challenges', 'list', query, status, difficulty, category, page],
    queryFn: () =>
      apiRequest<{ data: ChallengeListItem[]; meta: PageMeta }>(
        `/api/admin/challenges?${queryString({
          q: query,
          status,
          difficulty,
          category,
          page: String(page),
          pageSize: String(PAGE_SIZE),
        })}`,
      ),
  });

  const applyFilters = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    setQuery(search.trim());
    setCategory(categoryDraft.trim());
    setPage(1);
  };
  const clearFilters = () => {
    setSearch('');
    setCategoryDraft('');
    setQuery('');
    setCategory('');
    setStatus('');
    setDifficulty('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <form
          onSubmit={applyFilters}
          className="grid gap-3 lg:grid-cols-[1fr_170px_170px_180px_auto]"
        >
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(changeEvent) => setSearch(changeEvent.target.value)}
              className="pl-10"
              aria-label="Search challenges"
              placeholder="Search title or category"
            />
          </div>
          <Select
            value={status}
            onChange={(changeEvent) => {
              setStatus(changeEvent.target.value);
              setPage(1);
            }}
            aria-label="Filter challenges by status"
          >
            <option value="">All statuses</option>
            {CHALLENGE_STATUSES.map((item) => (
              <option key={item} value={item}>
                {challengeStatusLabels[item]}
              </option>
            ))}
          </Select>
          <Select
            value={difficulty}
            onChange={(changeEvent) => {
              setDifficulty(changeEvent.target.value);
              setPage(1);
            }}
            aria-label="Filter challenges by difficulty"
          >
            <option value="">All difficulties</option>
            {DIFFICULTIES.map((item) => (
              <option key={item} value={item}>
                {difficultyLabels[item]}
              </option>
            ))}
          </Select>
          <Input
            value={categoryDraft}
            onChange={(changeEvent) => setCategoryDraft(changeEvent.target.value)}
            aria-label="Filter by exact challenge category"
            placeholder="Exact category"
            maxLength={60}
          />
          <Button type="submit" variant="outline">
            Apply
          </Button>
        </form>
        {(query || status || difficulty || category) && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <X className="size-4" /> Clear filters
            </Button>
          </div>
        )}
      </Card>

      {challenges.isPending ? (
        <LoadingState label="Loading challenges" cards={3} />
      ) : challenges.isError ? (
        <ErrorState
          title="Challenges unavailable"
          description={messageFor(
            challenges.error,
            'The admin challenge list could not be loaded.',
          )}
          onRetry={() => void challenges.refetch()}
        />
      ) : challenges.data.data.length === 0 ? (
        <EmptyState
          icon={<Code2 className="size-6" />}
          title="No challenges match these filters"
          description="Try clearing the filters or create a new challenge."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
            {challenges.data.meta.total} challenge
            {challenges.data.meta.total === 1 ? '' : 's'}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Challenge</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Difficulty</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Points</TableHead>
                <TableHead>Deadline</TableHead>
                <TableHead>Submissions</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {challenges.data.data.map((challenge) => (
                <TableRow key={challenge.id}>
                  <TableCell className="min-w-64">
                    <p className="font-medium text-foreground">{challenge.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {challenge.description}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">/{challenge.slug}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{challenge.category}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        challenge.difficulty === 'BEGINNER'
                          ? 'success'
                          : challenge.difficulty === 'INTERMEDIATE'
                            ? 'warning'
                            : 'destructive'
                      }
                    >
                      {difficultyLabels[challenge.difficulty as Difficulty] ?? challenge.difficulty}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm">
                      {challenge.type === 'AUTOMATED'
                        ? 'Automated · config only'
                        : (challengeTypeLabels[challenge.type as ChallengeType] ?? challenge.type)}
                    </p>
                  </TableCell>
                  <TableCell className="font-medium">{challenge.points}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {challenge.deadline ? formatDate(challenge.deadline) : 'No deadline'}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{challenge.submissionCount}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">total</p>
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={challenge.status}
                      label={
                        challengeStatusLabels[challenge.status as ChallengeStatus] ??
                        challenge.status
                      }
                    />
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex justify-end gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => onEdit(challenge)}>
                          <Pencil className="size-4" /> Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          aria-label={`Delete ${challenge.title}`}
                          title={
                            challenge.submissionCount > 0
                              ? 'Close this challenge instead; submissions already exist.'
                              : `Delete ${challenge.title}`
                          }
                          disabled={challenge.submissionCount > 0}
                          onClick={() => onDelete(challenge)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                      {challenge.submissionCount > 0 && (
                        <p className="mt-1 text-right text-[11px] text-muted-foreground">
                          Close instead of deleting
                        </p>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            className="mt-8"
            page={challenges.data.meta.page}
            totalPages={challenges.data.meta.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}

function SubmissionsPanel({
  challenges,
  canManage,
}: {
  challenges: ChallengeListItem[];
  canManage: boolean;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [page, setPage] = useState(1);
  const [reviewTarget, setReviewTarget] = useState<ChallengeSubmission | null>(null);
  const submissions = useQuery({
    queryKey: ['admin', 'challenge-submissions', query, status, challengeId, page],
    queryFn: () =>
      apiRequest<{ data: ChallengeSubmission[]; meta: PageMeta }>(
        `/api/admin/challenges/submissions?${queryString({
          q: query,
          status,
          challengeId,
          page: String(page),
          pageSize: String(PAGE_SIZE),
        })}`,
      ),
  });

  const applySearch = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    setQuery(search.trim());
    setPage(1);
  };
  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setStatus('');
    setChallengeId('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <form onSubmit={applySearch} className="grid gap-3 lg:grid-cols-[1fr_190px_240px_auto]">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(changeEvent) => setSearch(changeEvent.target.value)}
              className="pl-10"
              aria-label="Search submissions"
              placeholder="Search member or challenge"
            />
          </div>
          <Select
            value={challengeId}
            onChange={(changeEvent) => {
              setChallengeId(changeEvent.target.value);
              setPage(1);
            }}
            aria-label="Filter submissions by challenge"
          >
            <option value="">All challenges</option>
            {challenges.map((challenge) => (
              <option key={challenge.id} value={challenge.id}>
                {challenge.title}
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(changeEvent) => {
              setStatus(changeEvent.target.value);
              setPage(1);
            }}
            aria-label="Filter submissions by status"
          >
            <option value="">All statuses</option>
            {SUBMISSION_STATUSES.map((item) => (
              <option key={item} value={item}>
                {submissionStatusLabels[item]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Apply
          </Button>
        </form>
        {(query || status || challengeId) && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <X className="size-4" /> Clear filters
            </Button>
          </div>
        )}
      </Card>

      {submissions.isPending ? (
        <LoadingState label="Loading submissions" cards={3} />
      ) : submissions.isError ? (
        <ErrorState
          title="Submissions unavailable"
          description={messageFor(submissions.error, 'The submission queue could not be loaded.')}
          onRetry={() => void submissions.refetch()}
        />
      ) : submissions.data.data.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-6" />}
          title="No submissions match these filters"
          description="Try another challenge, status, or search."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
            {submissions.data.meta.total} submission
            {submissions.data.meta.total === 1 ? '' : 's'}
          </p>
          <div className="space-y-4">
            {submissions.data.data.map((submission) => (
              <Card key={submission.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <UserAvatar name={submission.user.fullName} className="size-11" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-semibold">
                          {submission.challenge.title}
                        </h2>
                        <StatusBadge
                          status={submission.status}
                          label={submissionStatusLabels[submission.status] ?? submission.status}
                        />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {submission.user.fullName} · {submission.user.email}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Submitted {formatDateTime(submission.submittedAt)} · Maximum{' '}
                        {submission.challenge.points} points
                      </p>
                    </div>
                  </div>
                  {canManage && !submission.review && (
                    <Button size="sm" onClick={() => setReviewTarget(submission)}>
                      <Check className="size-4" /> Review
                    </Button>
                  )}
                </div>
                <div className="mt-5">
                  <SubmissionArtifacts submission={submission} />
                </div>
                {submission.answerText && (
                  <div className="mt-5 rounded-xl border border-border bg-muted/30 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Written answer
                    </p>
                    <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                      {submission.answerText}
                    </p>
                  </div>
                )}
                {submission.review && (
                  <div className="mt-5 rounded-xl border border-success/25 bg-success/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-success">
                        Reviewed · {submission.review.score}/{submission.challenge.points} points
                      </p>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(submission.review.reviewedAt)}
                      </span>
                    </div>
                    {submission.review.feedback && (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                        {submission.review.feedback}
                      </p>
                    )}
                  </div>
                )}
              </Card>
            ))}
          </div>
          <Pagination
            className="mt-8"
            page={submissions.data.meta.page}
            totalPages={submissions.data.meta.totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      {reviewTarget && (
        <ReviewSubmissionDialog
          submission={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onReviewed={() => setReviewTarget(null)}
        />
      )}
    </div>
  );
}

export default function AdminChallengesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('challenges:manage');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'challenges' | 'submissions'>('challenges');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ChallengeListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChallengeListItem | null>(null);
  const challengeOptions = useQuery({
    queryKey: ['admin', 'challenge-options'],
    queryFn: () =>
      apiRequest<{ data: ChallengeListItem[]; meta: PageMeta }>(
        '/api/admin/challenges?page=1&pageSize=100',
      ),
  });
  const deleteChallenge = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ data: { message: string } }>(`/api/admin/challenges/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'challenges'] });
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'challenge-options'],
      });
    },
    onError: (error) => toast.error(messageFor(error, 'The challenge could not be deleted.')),
  });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (challenge: ChallengeListItem) => {
    setEditing(challenge);
    setFormOpen(true);
  };
  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  return (
    <>
      <Seo
        title="Admin · Challenges"
        description="Manage SPEC coding challenges and review member submissions."
        noIndex
      />
      <PageHeader
        eyebrow="Programs"
        title="Challenges"
        description="Create and maintain challenges, configure future automation, and review member submissions with bounded scores."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="size-4" /> Create challenge
            </Button>
          ) : undefined
        }
      />
      <Tabs value={tab} onValueChange={(value) => setTab(value as 'challenges' | 'submissions')}>
        <TabsList className="mb-6 h-auto flex-wrap justify-start gap-1 p-1.5">
          <TabsTrigger value="challenges">Challenges</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
        </TabsList>
        <TabsContent value="challenges">
          <ChallengesPanel canManage={canManage} onEdit={openEdit} onDelete={setDeleteTarget} />
        </TabsContent>
        <TabsContent value="submissions">
          <SubmissionsPanel challenges={challengeOptions.data?.data ?? []} canManage={canManage} />
        </TabsContent>
      </Tabs>

      {formOpen && (
        <ChallengeFormDialog challenge={editing} onClose={closeForm} onSaved={closeForm} />
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this challenge?"
        description={
          deleteTarget
            ? `“${deleteTarget.title}” will be permanently deleted. This action is only available when the challenge has no submissions.`
            : ''
        }
        confirmLabel="Delete challenge"
        pending={deleteChallenge.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteChallenge.mutate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
