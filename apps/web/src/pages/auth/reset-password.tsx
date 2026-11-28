import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { resetPasswordSchema } from '@spec/shared';
import { AlertTriangle, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { FormField } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';

interface ResetPasswordValues {
  token: string;
  password: string;
  confirmPassword: string;
}

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const [succeeded, setSucceeded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ password, confirmPassword }) => {
    setFormError('');
    try {
      await apiRequest<{ data: { message: string } }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      setValue('password', '', { shouldValidate: false });
      setValue('confirmPassword', '', { shouldValidate: false });
      setSucceeded(true);
    } catch (error) {
      setValue('password', '', { shouldValidate: false });
      setValue('confirmPassword', '', { shouldValidate: false });
      const errorsByField = fieldErrors(error);
      if (errorsByField.password)
        setError('password', { type: 'server', message: errorsByField.password });
      if (errorsByField.confirmPassword)
        setError('confirmPassword', { type: 'server', message: errorsByField.confirmPassword });
      setFormError(
        errorsByField.token
          ? 'This reset link is invalid. Request a new password reset link.'
          : !errorsByField.password && !errorsByField.confirmPassword
            ? error instanceof ApiError
              ? error.message
              : 'We could not update your password. Please try again.'
            : '',
      );
    }
  });

  if (!token) {
    return (
      <div className="py-4 sm:py-8">
        <Seo
          title="Reset password"
          description="Choose a new password for your SPEC account."
          noIndex
        />
        <div className="surface p-6 sm:p-8" role="alert">
          <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-warning/10 text-warning ring-1 ring-warning/15">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <h1 className="font-display text-3xl font-bold tracking-tight">Reset link missing</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            This page needs the token from your password reset email. Open the full reset link or
            request a new one.
          </p>
          <Button asChild className="mt-7 w-full" size="lg">
            <Link to="/forgot-password">
              Request a new reset link <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="ghost" className="mt-2 w-full">
            <Link to="/login">Back to sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (succeeded) {
    return (
      <div className="py-4 sm:py-8">
        <Seo
          title="Password updated"
          description="Your SPEC account password has been updated."
          noIndex
        />
        <div className="surface p-6 sm:p-8" role="status" aria-live="polite">
          <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success ring-1 ring-success/15">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Password reset complete
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Password updated</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Your password has been updated. Sign in with your new password.
          </p>
          <Button asChild className="mt-7 w-full" size="lg">
            <Link to="/login">
              Continue to sign in <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 sm:py-8">
      <Seo
        title="Reset password"
        description="Choose a new password for your SPEC account."
        noIndex
      />
      <div className="mb-8">
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Account recovery
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Choose a new password
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Use at least 10 characters, including a letter and a number.
        </p>
      </div>

      <div className="surface overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-primary via-primary/70 to-secondary" />
        <form
          className="space-y-5 p-6 sm:p-8"
          onSubmit={onSubmit}
          noValidate
          onChange={() => setFormError('')}
        >
          <input type="hidden" {...register('token')} />
          {errors.token && (
            <div
              className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              This reset link is invalid. Request a new one.
            </div>
          )}
          {formError && (
            <div
              className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              {formError}
            </div>
          )}

          <FormField
            label="New password"
            htmlFor="reset-password"
            error={errors.password?.message}
            hint="10+ characters"
            required
          >
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Create a new password"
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
            label="Confirm new password"
            htmlFor="reset-confirm-password"
            error={errors.confirmPassword?.message}
            required
          >
            <div className="relative">
              <Input
                id="reset-confirm-password"
                type={showConfirmation ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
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

          <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
            {isSubmitting ? 'Updating password' : 'Update password'}{' '}
            <ArrowRight aria-hidden="true" />
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Need another link?{' '}
        <Link
          to="/forgot-password"
          className="rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Request a reset email
        </Link>
      </p>
    </div>
  );
}
