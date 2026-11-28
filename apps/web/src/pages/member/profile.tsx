import { useEffect, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Plus, Save, UserRound, X } from 'lucide-react';
import type { z } from 'zod';
import { PROFILE_VISIBILITIES, updateProfileSchema, type ProfileVisibility } from '@spec/shared';
import { FormField, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Profile, RegistrationOptions } from '@/types/models';

const profileFormSchema = updateProfileSchema.required({
  fullName: true,
  bio: true,
  skills: true,
  languages: true,
  githubUrl: true,
  linkedinUrl: true,
  portfolioUrl: true,
  visibility: true,
  academicYearId: true,
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;
type ProfilePatch = Partial<ProfileFormValues> & { avatarUrl?: string };

interface ProfileResponse {
  data: { profile: Profile };
}

const visibilityDescriptions: Record<ProfileVisibility, string> = {
  PUBLIC: 'Anyone can view your profile.',
  MEMBERS: 'Only approved members can view your profile.',
  PRIVATE: 'Only you and club administrators can view your profile.',
};

const editableFields = [
  'fullName',
  'bio',
  'skills',
  'languages',
  'githubUrl',
  'linkedinUrl',
  'portfolioUrl',
  'visibility',
  'academicYearId',
] as const;

function toFormValues(profile: Profile): ProfileFormValues {
  return {
    fullName: profile.fullName,
    bio: profile.bio ?? '',
    skills: [...profile.skills],
    languages: [...profile.languages],
    githubUrl: profile.githubUrl ?? '',
    linkedinUrl: profile.linkedinUrl ?? '',
    portfolioUrl: profile.portfolioUrl ?? '',
    visibility: profile.visibility as ProfileVisibility,
    academicYearId: profile.academicYear?.id ?? '',
  };
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : fallback;
}

function TagEditor({
  id,
  label,
  hint,
  values,
  onChange,
  error,
  disabled,
}: {
  id: string;
  label: string;
  hint: string;
  values: string[];
  onChange: (values: string[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState('');
  const visibleError = error || localError;

  const addTag = () => {
    const value = draft.trim();
    if (!value) return;
    if (value.length > 40) {
      setLocalError('Each entry must be 40 characters or fewer.');
      return;
    }
    if (values.length >= 20) {
      setLocalError('You can add up to 20 entries.');
      return;
    }
    if (values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setDraft('');
      setLocalError('');
      return;
    }
    onChange([...values, value]);
    setDraft('');
    setLocalError('');
  };

  const removeTag = (index: number) => {
    onChange(values.filter((_, valueIndex) => valueIndex !== index));
    setLocalError('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag();
    } else if (event.key === 'Backspace' && !draft && values.length > 0) {
      removeTag(values.length - 1);
    }
  };

  return (
    <FormField label={label} htmlFor={id} error={visibleError} hint={`${values.length}/20 added`}>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setLocalError('');
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            if (draft.trim()) addTag();
          }}
          placeholder={label === 'Skills' ? 'e.g. TypeScript' : 'e.g. English'}
          maxLength={40}
          disabled={disabled}
          aria-invalid={Boolean(visibleError)}
          aria-describedby={`${id}-hint`}
        />
        <Button
          type="button"
          variant="outline"
          onClick={addTag}
          disabled={disabled || !draft.trim() || values.length >= 20}
          aria-label={`Add ${label.toLowerCase().replace(/s$/, '')}`}
        >
          <Plus aria-hidden="true" /> <span className="hidden sm:inline">Add</span>
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-2 pt-1" aria-label={`Selected ${label.toLowerCase()}`}>
          {values.map((value, index) => (
            <li
              key={`${value}-${index}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 py-1 pl-3 pr-1.5 text-xs font-medium"
            >
              {value}
              <button
                type="button"
                onClick={() => removeTag(index)}
                disabled={disabled}
                className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                aria-label={`Remove ${value}`}
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </FormField>
  );
}

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const { refresh } = useAuth();
  const [uploadError, setUploadError] = useState('');
  const [formError, setFormError] = useState('');

  const profileQuery = useQuery({
    queryKey: ['users', 'profile'],
    queryFn: async () => {
      const response = await apiRequest<ProfileResponse>('/api/users/me/profile');
      return response;
    },
  });

  const optionsQuery = useQuery({
    queryKey: ['public', 'options'],
    queryFn: async () => {
      const response = await apiRequest<{ data: RegistrationOptions }>('/api/public/options');
      return response.data;
    },
    staleTime: 10 * 60_000,
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      fullName: '',
      bio: '',
      skills: [],
      languages: [],
      githubUrl: '',
      linkedinUrl: '',
      portfolioUrl: '',
      visibility: 'MEMBERS',
      academicYearId: '',
    },
  });

  const profile = profileQuery.data?.data.profile;
  const skills = watch('skills');
  const languages = watch('languages');
  const visibility = watch('visibility');

  useEffect(() => {
    if (profile) reset(toFormValues(profile));
  }, [profile, reset]);

  const saveMutation = useMutation({
    mutationFn: (values: ProfilePatch) =>
      apiRequest<ProfileResponse>('/api/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(values),
      }),
    onSuccess: async (response, values) => {
      queryClient.setQueryData(['users', 'profile'], response);
      if ('fullName' in values) reset(toFormValues(response.data.profile));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['users', 'profile'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      await refresh();
      toast.success(
        values.avatarUrl !== undefined && !('fullName' in values)
          ? 'Profile photo updated.'
          : 'Profile changes saved.',
      );
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiRequest<{ data: { url: string } }>('/api/uploads?purpose=avatar', {
        method: 'POST',
        body,
      });
    },
  });

  const onAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setUploadError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      const message = 'Choose a JPEG, PNG, or WebP image.';
      setUploadError(message);
      toast.error(message);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      const message = 'The image must be 2 MB or smaller.';
      setUploadError(message);
      toast.error(message);
      return;
    }
    try {
      const uploaded = await uploadMutation.mutateAsync(file);
      await saveMutation.mutateAsync({ avatarUrl: uploaded.data.url });
    } catch (error) {
      const message = errorMessage(
        error,
        'We could not update your profile photo. Please try again.',
      );
      setUploadError(message);
      toast.error(message);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await saveMutation.mutateAsync(values);
    } catch (error) {
      const errorsByField = fieldErrors(error);
      let hasFieldError = false;
      for (const field of editableFields) {
        const message =
          errorsByField[field] ??
          Object.entries(errorsByField).find(([path]) => path.startsWith(`${field}.`))?.[1];
        if (message) {
          setError(field, { type: 'server', message });
          hasFieldError = true;
        }
      }
      const message = hasFieldError
        ? ''
        : errorMessage(error, 'We could not save your profile. Please try again.');
      setFormError(message);
      if (message) toast.error(message);
    }
  });

  const isSaving = saveMutation.isPending || isSubmitting;
  const academicYears = optionsQuery.data?.academicYears ?? [];
  const currentYearMissing = Boolean(
    optionsQuery.data &&
    profile?.academicYear &&
    !academicYears.some((year) => year.id === profile?.academicYear?.id),
  );

  return (
    <div className="space-y-6">
      <Seo
        title="My profile"
        description="Manage your SPEC member profile and visibility."
        noIndex
      />
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Keep your member details current and choose who can see your profile."
      />

      {profileQuery.isPending ? (
        <LoadingState label="Loading your profile" cards={3} />
      ) : profileQuery.isError || !profile ? (
        <ErrorState
          title="Profile unavailable"
          description={
            profileQuery.error instanceof Error
              ? profileQuery.error.message
              : 'We could not load your profile. Please try again.'
          }
          onRetry={() => void profileQuery.refetch()}
        />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <form
            className="space-y-6"
            onSubmit={onSubmit}
            noValidate
            onChange={() => setFormError('')}
          >
            <Card className="overflow-hidden">
              <div
                className="h-1 bg-gradient-to-r from-primary via-primary/70 to-secondary"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-5 border-b border-border p-6 sm:flex-row sm:items-center">
                <UserAvatar
                  name={profile.fullName}
                  src={profile.avatarUrl}
                  className="size-20 text-xl"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-bold">{profile.fullName}</h2>
                  <p className="mt-1 break-all text-sm text-muted-foreground">{profile.email}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge status={profile.membershipStatus} />
                    {profile.emailVerified && <Badge variant="success">Email verified</Badge>}
                  </div>
                </div>
              </div>
              <div className="space-y-3 p-6">
                <FormField
                  label="Profile photo"
                  htmlFor="profile-avatar"
                  error={uploadError}
                  hint="JPEG, PNG, or WebP · up to 2 MB"
                >
                  <Input
                    id="profile-avatar"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => void onAvatarChange(event)}
                    disabled={isSaving || uploadMutation.isPending || !profile.emailVerified}
                    className="file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary"
                  />
                </FormField>
                {!profile.emailVerified && (
                  <p className="text-xs text-warning">
                    Verify your email address before uploading a profile photo.
                  </p>
                )}
                {uploadMutation.isPending && (
                  <p className="text-xs text-muted-foreground" role="status">
                    Uploading your photo…
                  </p>
                )}
              </div>
            </Card>

            <Card className="p-6 sm:p-7">
              <div className="mb-6 flex items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <UserRound className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold">Personal details</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    These details are shown according to your profile visibility.
                  </p>
                </div>
              </div>
              {formError && (
                <div
                  className="mb-6 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                  role="alert"
                >
                  {formError}
                </div>
              )}
              <div className="space-y-5">
                <FormField
                  label="Full name"
                  htmlFor="profile-full-name"
                  error={errors.fullName?.message}
                  required
                >
                  <Input
                    id="profile-full-name"
                    autoComplete="name"
                    maxLength={80}
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.fullName)}
                    {...register('fullName')}
                  />
                </FormField>
                <FormField
                  label="Bio"
                  htmlFor="profile-bio"
                  error={errors.bio?.message}
                  hint={`${watch('bio')?.length ?? 0}/1000`}
                >
                  <Textarea
                    id="profile-bio"
                    rows={5}
                    maxLength={1000}
                    placeholder="Tell the club about your interests and goals"
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.bio)}
                    {...register('bio')}
                  />
                </FormField>
                <div className="grid gap-5 md:grid-cols-2">
                  <TagEditor
                    id="profile-skills"
                    label="Skills"
                    hint="Press Enter or comma to add a skill."
                    values={skills}
                    onChange={(values) =>
                      setValue('skills', values, { shouldDirty: true, shouldValidate: true })
                    }
                    error={errors.skills?.message}
                    disabled={isSaving}
                  />
                  <TagEditor
                    id="profile-languages"
                    label="Languages"
                    hint="Press Enter or comma to add a language."
                    values={languages}
                    onChange={(values) =>
                      setValue('languages', values, { shouldDirty: true, shouldValidate: true })
                    }
                    error={errors.languages?.message}
                    disabled={isSaving}
                  />
                </div>
              </div>
            </Card>

            <Card className="p-6 sm:p-7">
              <div className="mb-6">
                <h2 className="font-display text-lg font-semibold">Links and academic year</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add work or profile links and confirm your current academic year.
                </p>
              </div>
              <div className="space-y-5">
                <FormField
                  label="GitHub URL"
                  htmlFor="profile-github"
                  error={errors.githubUrl?.message}
                >
                  <Input
                    id="profile-github"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="https://github.com/username"
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.githubUrl)}
                    {...register('githubUrl')}
                  />
                </FormField>
                <FormField
                  label="LinkedIn URL"
                  htmlFor="profile-linkedin"
                  error={errors.linkedinUrl?.message}
                >
                  <Input
                    id="profile-linkedin"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="https://linkedin.com/in/username"
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.linkedinUrl)}
                    {...register('linkedinUrl')}
                  />
                </FormField>
                <FormField
                  label="Portfolio URL"
                  htmlFor="profile-portfolio"
                  error={errors.portfolioUrl?.message}
                >
                  <Input
                    id="profile-portfolio"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="https://your-portfolio.example"
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.portfolioUrl)}
                    {...register('portfolioUrl')}
                  />
                </FormField>
                <div className="grid gap-5 md:grid-cols-2">
                  <FormField
                    label="Academic year"
                    htmlFor="profile-academic-year"
                    error={errors.academicYearId?.message}
                    required
                  >
                    <Select
                      id="profile-academic-year"
                      disabled={isSaving || optionsQuery.isPending}
                      aria-invalid={Boolean(errors.academicYearId)}
                      {...register('academicYearId')}
                    >
                      <option value="">Select an academic year</option>
                      {currentYearMissing && profile.academicYear && (
                        <option value={profile.academicYear.id}>
                          {profile.academicYear.label} (no longer active)
                        </option>
                      )}
                      {academicYears.map((year) => (
                        <option key={year.id} value={year.id}>
                          {year.label}
                        </option>
                      ))}
                    </Select>
                    {currentYearMissing && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        This year is no longer active. You can keep it while updating other profile
                        fields, but you must choose an active year to change it.
                      </p>
                    )}
                  </FormField>
                  <FormField
                    label="Profile visibility"
                    htmlFor="profile-visibility"
                    error={errors.visibility?.message}
                    hint="Controls public profile access"
                  >
                    <Select
                      id="profile-visibility"
                      disabled={isSaving}
                      aria-invalid={Boolean(errors.visibility)}
                      {...register('visibility')}
                    >
                      {PROFILE_VISIBILITIES.map((value) => (
                        <option key={value} value={value}>
                          {value.charAt(0) + value.slice(1).toLowerCase()}
                        </option>
                      ))}
                    </Select>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {visibilityDescriptions[visibility]}
                    </p>
                  </FormField>
                </div>
                {optionsQuery.isError && (
                  <div
                    className="rounded-xl border border-warning/25 bg-warning/5 px-4 py-3 text-sm text-warning"
                    role="alert"
                  >
                    <p>
                      Academic years could not be loaded:{' '}
                      {optionsQuery.error instanceof Error
                        ? optionsQuery.error.message
                        : 'Please try again.'}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => void optionsQuery.refetch()}
                    >
                      Retry academic years
                    </Button>
                  </div>
                )}
              </div>
            </Card>

            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                {isDirty ? 'You have unsaved changes.' : 'Your profile is up to date.'}
              </p>
              <Button
                type="submit"
                size="lg"
                loading={isSaving}
                disabled={uploadMutation.isPending}
              >
                <Save className="size-4" /> Save changes
              </Button>
            </div>
          </form>

          <Card className="p-6 xl:sticky xl:top-24">
            <h2 className="font-display text-lg font-semibold">Account details</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              These registration details are read-only. Contact club administration if they need
              correction.
            </p>
            <dl className="mt-5 divide-y divide-border">
              {[
                ['Email', profile.email],
                ['Student ID', profile.studentId ?? 'Not provided'],
                ['Department', profile.department?.name ?? 'Not assigned'],
                ['Current academic year', profile.academicYear?.label ?? 'Not assigned'],
                [
                  'Programming experience',
                  profile.experienceLevel?.replaceAll('_', ' ') ?? 'Not provided',
                ],
                ['Account role', profile.role.replaceAll('_', ' ')],
                ['Account status', profile.status.replaceAll('_', ' ')],
                ['Email verification', profile.emailVerified ? 'Verified' : 'Not verified'],
                ['Member since', formatDate(profile.createdAt)],
              ].map(([label, value]) => (
                <div key={label} className="py-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            {profile.programmingInterests.length > 0 && (
              <div className="mt-5 border-t border-border pt-5">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Programming interests
                </h3>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {profile.programmingInterests.map((interest) => (
                    <Badge key={interest} variant="muted">
                      {interest}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
