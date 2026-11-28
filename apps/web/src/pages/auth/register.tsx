import { useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { EXPERIENCE_LEVELS, registerSchema, type RegisterInput } from '@spec/shared';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Plus,
  UserPlus,
  X,
} from 'lucide-react';
import { ErrorState, FormField } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import type { RegistrationOptions } from '@/types/models';

const experienceLabels: Record<RegisterInput['experienceLevel'], string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

const serverFields = [
  'fullName',
  'email',
  'studentId',
  'departmentId',
  'academicYearId',
  'experienceLevel',
  'password',
  'confirmPassword',
] as const;

export default function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const [interestDraft, setInterestDraft] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState<{
    message: string;
    devVerificationUrl?: string;
  } | null>(null);
  const optionsQuery = useQuery<RegistrationOptions>({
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
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      studentId: '',
      departmentId: '',
      academicYearId: '',
      programmingInterests: [],
      experienceLevel: 'BEGINNER',
      password: '',
      confirmPassword: '',
    },
  });
  const interests = watch('programmingInterests') ?? [];

  const addInterest = (rawValue: string) => {
    const value = rawValue.trim();
    if (!value) return;
    if (value.length > 40) {
      setError('programmingInterests', {
        type: 'manual',
        message: 'Each interest must be 40 characters or fewer.',
      });
      return;
    }
    if (interests.length >= 10) {
      setError('programmingInterests', {
        type: 'manual',
        message: 'You can add up to 10 programming interests.',
      });
      return;
    }
    if (interests.some((interest) => interest.toLowerCase() === value.toLowerCase())) {
      setInterestDraft('');
      clearErrors('programmingInterests');
      return;
    }
    setValue('programmingInterests', [...interests, value], {
      shouldDirty: true,
      shouldValidate: true,
    });
    setInterestDraft('');
    clearErrors('programmingInterests');
  };

  const removeInterest = (index: number) => {
    setValue(
      'programmingInterests',
      interests.filter((_, interestIndex) => interestIndex !== index),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const onInterestKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addInterest(interestDraft);
    } else if (event.key === 'Backspace' && !interestDraft && interests.length > 0) {
      removeInterest(interests.length - 1);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      const result = await registerAccount(values);
      setConfirmation(result);
    } catch (error) {
      const errorsByField = fieldErrors(error);
      let hasFieldError = false;
      for (const field of serverFields) {
        if (errorsByField[field]) {
          setError(field, { type: 'server', message: errorsByField[field] });
          hasFieldError = true;
        }
      }
      const interestError = Object.entries(errorsByField).find(
        ([path]) => path === 'programmingInterests' || path.startsWith('programmingInterests.'),
      )?.[1];
      if (interestError) {
        setError('programmingInterests', { type: 'server', message: interestError });
        hasFieldError = true;
      }
      setFormError(
        hasFieldError
          ? ''
          : error instanceof ApiError
            ? error.message
            : 'We could not create your account. Please try again.',
      );
    }
  });

  return (
    <div className="py-4 sm:py-8">
      <Seo
        title="Create account"
        description="Create a SPEC club portal account and start your membership journey."
        noIndex
      />
      <div className="mb-7">
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <UserPlus className="size-5" aria-hidden="true" />
        </span>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Join the community
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Create your account
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Tell us a little about yourself. You can complete more profile details after signing in.
        </p>
      </div>

      <div
        className="mb-6 flex gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4"
        role="note"
      >
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-sm leading-relaxed text-muted-foreground">
          <strong className="font-semibold text-foreground">
            Account creation does not grant club membership.
          </strong>{' '}
          A separate membership approval follows, and you can follow the review from your membership
          status page.
        </p>
      </div>

      {optionsQuery.isLoading ? (
        <div
          className="surface flex items-center justify-center gap-3 px-6 py-12 text-sm text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" /> Loading
          registration options…
        </div>
      ) : optionsQuery.isError && !optionsQuery.data ? (
        <ErrorState
          title="Registration options unavailable"
          description="We could not load departments and academic years. Please try again."
          onRetry={() => void optionsQuery.refetch()}
        />
      ) : confirmation ? (
        <div className="surface p-6 sm:p-8" role="status" aria-live="polite">
          <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success ring-1 ring-success/15">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Registration complete
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight">Account created</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {confirmation.message}
          </p>
          <div className="mt-5 rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
            Creating an account does not grant club membership. A separate membership approval
            follows.
          </div>
          {confirmation.devVerificationUrl && (
            <div className="mt-5 rounded-xl border border-warning/25 bg-warning/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warning">
                Development only
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                The API returned this verification link because development authentication links are
                enabled. Use the emailed link outside development.
              </p>
              <a
                href={confirmation.devVerificationUrl}
                className="mt-3 block break-all rounded text-sm font-medium text-primary underline underline-offset-4"
              >
                {confirmation.devVerificationUrl}
              </a>
            </div>
          )}
          <Button asChild className="mt-7 w-full" size="lg">
            <Link to="/login">
              Continue to sign in <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      ) : (
        <form
          className="surface overflow-hidden"
          onSubmit={onSubmit}
          noValidate
          onChange={() => setFormError('')}
        >
          <div className="h-1 bg-gradient-to-r from-primary via-primary/70 to-secondary" />
          {formError && (
            <div
              className="mx-6 mt-6 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:mx-8"
              role="alert"
            >
              {formError}
            </div>
          )}

          <section
            className="space-y-5 border-b border-border p-6 sm:p-8"
            aria-labelledby="register-account-heading"
          >
            <div className="flex items-start gap-3">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                01
              </span>
              <div>
                <h2 id="register-account-heading" className="font-display text-lg font-semibold">
                  Account details
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Use your student email and club registration details.
                </p>
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Full name"
                htmlFor="register-full-name"
                error={errors.fullName?.message}
                required
              >
                <Input
                  id="register-full-name"
                  autoComplete="name"
                  placeholder="Your full name"
                  required
                  aria-invalid={Boolean(errors.fullName)}
                  {...register('fullName')}
                />
              </FormField>
              <FormField
                label="Email address"
                htmlFor="register-email"
                error={errors.email?.message}
                required
              >
                <Input
                  id="register-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  aria-invalid={Boolean(errors.email)}
                  {...register('email')}
                />
              </FormField>
              <FormField
                label="Student ID"
                htmlFor="register-student-id"
                error={errors.studentId?.message}
                hint="Letters, numbers, / or -"
                required
                className="sm:col-span-2"
              >
                <Input
                  id="register-student-id"
                  autoComplete="off"
                  placeholder="e.g. STU/1234/22"
                  required
                  aria-invalid={Boolean(errors.studentId)}
                  {...register('studentId')}
                />
              </FormField>
            </div>
          </section>

          <section
            className="space-y-5 border-b border-border p-6 sm:p-8"
            aria-labelledby="register-academic-heading"
          >
            <div className="flex items-start gap-3">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                02
              </span>
              <div>
                <h2 id="register-academic-heading" className="font-display text-lg font-semibold">
                  Academic information
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Select the options that match your current enrollment.
                </p>
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Department"
                htmlFor="register-department"
                error={errors.departmentId?.message}
                required
              >
                <Select
                  id="register-department"
                  defaultValue=""
                  required
                  aria-invalid={Boolean(errors.departmentId)}
                  disabled={optionsQuery.isFetching && !optionsQuery.data}
                  {...register('departmentId')}
                >
                  <option value="" disabled>
                    Select a department
                  </option>
                  {optionsQuery.data?.departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                      {department.code ? ` (${department.code})` : ''}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Academic year"
                htmlFor="register-academic-year"
                error={errors.academicYearId?.message}
                required
              >
                <Select
                  id="register-academic-year"
                  defaultValue=""
                  required
                  aria-invalid={Boolean(errors.academicYearId)}
                  disabled={optionsQuery.isFetching && !optionsQuery.data}
                  {...register('academicYearId')}
                >
                  <option value="" disabled>
                    Select an academic year
                  </option>
                  {optionsQuery.data?.academicYears.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.label}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Programming experience"
                htmlFor="register-experience"
                error={errors.experienceLevel?.message}
                required
                className="sm:col-span-2"
              >
                <Select
                  id="register-experience"
                  required
                  aria-invalid={Boolean(errors.experienceLevel)}
                  {...register('experienceLevel')}
                >
                  {EXPERIENCE_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {experienceLabels[level]}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          </section>

          <section
            className="space-y-4 border-b border-border p-6 sm:p-8"
            aria-labelledby="register-interests-heading"
          >
            <div className="flex items-start gap-3">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                03
              </span>
              <div>
                <h2 id="register-interests-heading" className="font-display text-lg font-semibold">
                  Programming interests
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Optional. Add up to 10 areas you want to explore.
                </p>
              </div>
            </div>
            <FormField
              label="Interests"
              htmlFor="register-interest-input"
              error={errors.programmingInterests?.message}
              hint={`${interests.length}/10 added`}
            >
              <div className="flex gap-2">
                <Input
                  id="register-interest-input"
                  value={interestDraft}
                  onChange={(event) => {
                    setInterestDraft(event.target.value);
                    clearErrors('programmingInterests');
                  }}
                  onKeyDown={onInterestKeyDown}
                  placeholder="e.g. Web development"
                  maxLength={40}
                  aria-describedby="register-interests-hint"
                  aria-invalid={Boolean(errors.programmingInterests)}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => addInterest(interestDraft)}
                  disabled={!interestDraft.trim() || interests.length >= 10}
                  aria-label="Add programming interest"
                >
                  <Plus aria-hidden="true" /> <span className="hidden sm:inline">Add</span>
                </Button>
              </div>
              <p id="register-interests-hint" className="text-xs text-muted-foreground">
                Press Enter or comma to add an interest.
              </p>
              {interests.length > 0 && (
                <ul
                  className="flex flex-wrap gap-2 pt-1"
                  aria-label="Selected programming interests"
                >
                  {interests.map((interest, index) => (
                    <li
                      key={interest}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 py-1 pl-3 pr-1.5 text-xs font-medium text-foreground"
                    >
                      {interest}
                      <button
                        type="button"
                        onClick={() => removeInterest(index)}
                        className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Remove ${interest}`}
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </FormField>
          </section>

          <section className="space-y-5 p-6 sm:p-8" aria-labelledby="register-password-heading">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                04
              </span>
              <div>
                <h2 id="register-password-heading" className="font-display text-lg font-semibold">
                  Create a password
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Use at least 10 characters with a letter and a number.
                </p>
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Password"
                htmlFor="register-password"
                error={errors.password?.message}
                required
              >
                <div className="relative">
                  <Input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Create a password"
                    required
                    className="pr-12"
                    aria-invalid={Boolean(errors.password)}
                    {...register('password')}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </FormField>
              <FormField
                label="Confirm password"
                htmlFor="register-confirm-password"
                error={errors.confirmPassword?.message}
                required
              >
                <div className="relative">
                  <Input
                    id="register-confirm-password"
                    type={showConfirmation ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    required
                    className="pr-12"
                    aria-invalid={Boolean(errors.confirmPassword)}
                    {...register('confirmPassword')}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1"
                    onClick={() => setShowConfirmation((visible) => !visible)}
                    aria-label={
                      showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'
                    }
                    aria-pressed={showConfirmation}
                  >
                    {showConfirmation ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </FormField>
            </div>
            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Code2 className="size-3.5 text-primary" aria-hidden="true" /> Membership approval
                is reviewed separately.
              </p>
              <Button type="submit" size="lg" loading={isSubmitting} disabled={!optionsQuery.data}>
                {isSubmitting ? 'Creating account' : 'Create account'}{' '}
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
          </section>
        </form>
      )}

      {!confirmation && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link
            to="/login"
            className="rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Sign in
          </Link>
        </p>
      )}
    </div>
  );
}
