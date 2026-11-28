import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, ImagePlus, Plus, Upload, X } from 'lucide-react';
import {
  createProjectSchema,
  PROJECT_VISIBILITIES,
  projectVisibilityLabels,
  type ProjectFormValues,
} from '@spec/shared';
import { toast } from 'sonner';
import { Seo } from '@/components/seo';
import { FormField, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';

interface ProjectDraft {
  title: string;
  summary: string;
  description: string;
  technologies: string[];
  requiredSkills: string[];
  category: string;
  coverImageUrl: string;
  visibility: 'PUBLIC' | 'MEMBERS' | 'PRIVATE';
  githubUrl: string;
  demoUrl: string;
}

const initialDraft: ProjectDraft = {
  title: '',
  summary: '',
  description: '',
  technologies: [],
  requiredSkills: [],
  category: '',
  coverImageUrl: '',
  visibility: 'PUBLIC',
  githubUrl: '',
  demoUrl: '',
};

function TagInput({
  id,
  label,
  values,
  onChange,
  placeholder,
  error,
  disabled,
}: {
  id: string;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  error?: string;
  disabled?: boolean;
}) {
  const [input, setInput] = useState('');
  const add = () => {
    const value = input.trim().replace(/,$/, '');
    if (!value || values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setInput('');
      return;
    }
    if (value.length > 40 || values.length >= 20) return;
    onChange([...values, value]);
    setInput('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add();
    }
    if (event.key === 'Backspace' && !input && values.length) onChange(values.slice(0, -1));
  };
  return (
    <FormField
      label={label}
      htmlFor={id}
      error={error}
      hint={`${values.length}/20 tags · 40 characters each`}
    >
      <div className="rounded-xl border border-input bg-background/70 p-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        {values.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {values.map((value) => (
              <Badge key={value} variant="secondary" className="pr-1">
                {value}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(values.filter((item) => item !== value))}
                  className="rounded-full p-0.5 hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Remove ${value}`}
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Input
            id={id}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            onBlur={add}
            placeholder={placeholder}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            className="h-9 border-0 bg-transparent px-1 shadow-none focus:ring-0"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={add}
            disabled={disabled || !input.trim()}
          >
            Add
          </Button>
        </div>
      </div>
    </FormField>
  );
}

function safeImageUrl(value: string) {
  if (!value) return null;
  if (value.startsWith('/uploads/')) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function NewProjectPage() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<ProjectDraft>(initialDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  };

  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiRequest<{ data: { url: string } }>('/api/uploads?purpose=project-cover', {
        method: 'POST',
        body,
      });
    },
    onSuccess: (response) => {
      set('coverImageUrl', response.data.url);
      toast.success('Project cover uploaded.');
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : 'The cover image could not be uploaded.',
      ),
  });

  const create = useMutation({
    mutationFn: (values: ProjectFormValues) =>
      apiRequest<{ data: { id: string; message: string } }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      navigate(`/app/projects/${response.data.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        setErrors((current) => ({ ...current, ...fieldErrors(error) }));
        toast.error(error.message);
      } else {
        toast.error('The project proposal could not be submitted.');
      }
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const values: ProjectFormValues = {
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      description: draft.description.trim(),
      technologies: draft.technologies,
      requiredSkills: draft.requiredSkills,
      category: draft.category.trim(),
      coverImageUrl: draft.coverImageUrl.trim(),
      visibility: draft.visibility,
      githubUrl: draft.githubUrl.trim(),
      demoUrl: draft.demoUrl.trim(),
    };
    const validation = createProjectSchema.safeParse(values);
    if (!validation.success) {
      const nextErrors = Object.fromEntries(
        validation.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
      );
      setErrors(nextErrors);
      toast.error('Check the highlighted fields before submitting.');
      return;
    }
    setErrors({});
    create.mutate(validation.data);
  };

  const chooseCover = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('The image must be 2 MB or smaller.');
      return;
    }
    upload.mutate(file);
  };

  const preview = safeImageUrl(draft.coverImageUrl);
  const busy = create.isPending || upload.isPending;
  const generalError = errors[''] ?? errors.root;

  return (
    <>
      <Seo
        title="Propose a project"
        description="Submit a collaborative project proposal to SPEC."
        noIndex
      />
      <Link
        to="/app/projects"
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to projects
      </Link>
      <PageHeader
        eyebrow="Start something meaningful"
        title="Propose a project"
        description="Describe the problem, the team you need, and what you plan to build. Club administrators review proposals before publication."
      />

      <form
        onSubmit={submit}
        noValidate
        className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]"
      >
        <div className="space-y-6">
          {generalError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive"
            >
              {generalError}
            </div>
          )}
          <Card className="space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl font-semibold">Project basics</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Give members a clear reason to join and follow your progress.
              </p>
            </div>
            <FormField
              label="Project title"
              htmlFor="project-title"
              required
              error={errors.title}
              hint={`${draft.title.length}/140`}
            >
              <Input
                id="project-title"
                value={draft.title}
                onChange={(event) => set('title', event.target.value)}
                required
                minLength={3}
                maxLength={140}
                placeholder="e.g. Campus event discovery platform"
                aria-invalid={Boolean(errors.title)}
              />
            </FormField>
            <FormField
              label="Short summary"
              htmlFor="project-summary"
              required
              error={errors.summary}
              hint={`${draft.summary.length}/300`}
            >
              <Textarea
                id="project-summary"
                value={draft.summary}
                onChange={(event) => set('summary', event.target.value)}
                required
                minLength={10}
                maxLength={300}
                rows={3}
                placeholder="A concise overview of the problem and intended outcome."
                aria-invalid={Boolean(errors.summary)}
              />
            </FormField>
            <FormField
              label="Detailed description"
              htmlFor="project-description"
              required
              error={errors.description ?? errors['description.0']}
              hint={`${draft.description.length}/20,000`}
            >
              <Textarea
                id="project-description"
                value={draft.description}
                onChange={(event) => set('description', event.target.value)}
                required
                minLength={20}
                maxLength={20000}
                rows={8}
                placeholder="Explain the goals, scope, users, and how the team will work together."
                aria-invalid={Boolean(errors.description)}
              />
            </FormField>
            <FormField
              label="Category"
              htmlFor="project-category"
              error={errors.category}
              hint="Optional"
            >
              <Input
                id="project-category"
                value={draft.category}
                onChange={(event) => set('category', event.target.value)}
                maxLength={60}
                placeholder="e.g. Web development, AI, mobile"
                aria-invalid={Boolean(errors.category)}
              />
            </FormField>
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl font-semibold">Team and technology</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Help potential teammates understand where they can contribute.
              </p>
            </div>
            <TagInput
              id="project-technologies"
              label="Technologies"
              values={draft.technologies}
              onChange={(value) => set('technologies', value)}
              placeholder="Type a technology and press Enter"
              error={errors.technologies ?? errors['technologies.0']}
              disabled={busy}
            />
            <TagInput
              id="project-skills"
              label="Required skills"
              values={draft.requiredSkills}
              onChange={(value) => set('requiredSkills', value)}
              placeholder="e.g. UI design, React, data analysis"
              error={errors.requiredSkills ?? errors['requiredSkills.0']}
              disabled={busy}
            />
            <FormField label="Visibility" htmlFor="project-visibility" error={errors.visibility}>
              <Select
                id="project-visibility"
                value={draft.visibility}
                onChange={(event) =>
                  set('visibility', event.target.value as ProjectDraft['visibility'])
                }
                aria-invalid={Boolean(errors.visibility)}
              >
                {PROJECT_VISIBILITIES.map((item) => (
                  <option key={item} value={item}>
                    {projectVisibilityLabels[item]}
                  </option>
                ))}
              </Select>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {draft.visibility === 'PUBLIC'
                  ? 'Anyone can view the approved project. Public projects require a detailed description.'
                  : draft.visibility === 'MEMBERS'
                    ? 'Approved SPEC members can view the project after approval.'
                    : 'Only the project team and administrators can view this project.'}
              </p>
            </FormField>
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl font-semibold">Cover and links</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Add visual context and connect the project’s code or live experience.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)]">
              <div className="flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/40">
                {preview ? (
                  <img
                    src={preview}
                    alt="Project cover preview"
                    className="size-full object-cover"
                  />
                ) : (
                  <ImagePlus className="size-8 text-muted-foreground" />
                )}
              </div>
              <div className="space-y-3">
                <label htmlFor="project-cover-file" className="text-sm font-medium">
                  Upload a cover image
                </label>
                <Input
                  id="project-cover-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    chooseCover(event.target.files?.[0]);
                    event.currentTarget.value = '';
                  }}
                />
                <p className="text-xs text-muted-foreground">JPEG, PNG, or WebP. Maximum 2 MB.</p>
                {upload.isPending && (
                  <p className="text-xs font-medium text-primary" role="status">
                    Uploading cover…
                  </p>
                )}
                {draft.coverImageUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => set('coverImageUrl', '')}
                    disabled={busy}
                  >
                    Remove cover
                  </Button>
                )}
              </div>
            </div>
            <FormField
              label="Cover image URL"
              htmlFor="project-cover-url"
              error={errors.coverImageUrl}
              hint="Optional alternative to upload"
            >
              <Input
                id="project-cover-url"
                type="url"
                value={draft.coverImageUrl}
                onChange={(event) => set('coverImageUrl', event.target.value)}
                placeholder="https://…"
                maxLength={600}
                aria-invalid={Boolean(errors.coverImageUrl)}
              />
            </FormField>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField label="Repository URL" htmlFor="project-github" error={errors.githubUrl}>
                <Input
                  id="project-github"
                  type="url"
                  value={draft.githubUrl}
                  onChange={(event) => set('githubUrl', event.target.value)}
                  placeholder="https://github.com/…"
                  maxLength={600}
                  aria-invalid={Boolean(errors.githubUrl)}
                />
              </FormField>
              <FormField label="Demo URL" htmlFor="project-demo" error={errors.demoUrl}>
                <Input
                  id="project-demo"
                  type="url"
                  value={draft.demoUrl}
                  onChange={(event) => set('demoUrl', event.target.value)}
                  placeholder="https://…"
                  maxLength={600}
                  aria-invalid={Boolean(errors.demoUrl)}
                />
              </FormField>
            </div>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" asChild>
              <Link to="/app/projects">Cancel</Link>
            </Button>
            <Button type="submit" loading={create.isPending} disabled={upload.isPending}>
              {upload.isPending ? 'Waiting for cover upload' : 'Submit proposal'}
            </Button>
          </div>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <Card className="p-5">
            <h2 className="font-display text-lg font-semibold">What happens next?</h2>
            <ol className="mt-4 space-y-4 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  1
                </span>
                <span>You submit the proposal as project leader.</span>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  2
                </span>
                <span>Club administrators review the scope and visibility.</span>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  3
                </span>
                <span>Once approved, recruit teammates and plan milestones.</span>
              </li>
            </ol>
          </Card>
          <Card className="border-primary/20 bg-primary/[0.04] p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Plus className="size-4 text-primary" />A strong proposal
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
              <li>Names a specific problem and intended users.</li>
              <li>Sets a realistic first milestone.</li>
              <li>Lists the skills the first teammates should bring.</li>
              <li>Explains what success will look like.</li>
            </ul>
          </Card>
          {upload.isPending && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
              <Upload className="size-4" />
              Your proposal can be submitted after the upload completes.
            </p>
          )}
        </aside>
      </form>
    </>
  );
}
