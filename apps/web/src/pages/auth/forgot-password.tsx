import { useState } from 'react';
import { Link } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { forgotPasswordSchema } from '@spec/shared';
import { ArrowLeft, ArrowRight, KeyRound, MailCheck } from 'lucide-react';
import { FormField } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api';

interface ForgotPasswordValues {
  email: string;
}

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError('');
    try {
      await apiRequest<{ data: { message: string } }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSent(true);
    } catch {
      setFormError('We could not send the reset link right now. Please try again.');
    }
  });

  if (sent) {
    return (
      <div className="py-4 sm:py-8">
        <Seo
          title="Check your email"
          description="Request a password reset link for your SPEC account."
          noIndex
        />
        <div className="surface p-6 sm:p-8" role="status" aria-live="polite">
          <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success ring-1 ring-success/15">
            <MailCheck className="size-5" aria-hidden="true" />
          </span>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Password reset
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Check your inbox</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            If an account with that email exists, a password reset link has been sent. Check your
            spam folder if it does not arrive.
          </p>
          <p className="mt-4 break-all text-sm font-medium text-foreground">{getValues('email')}</p>
          <Button asChild className="mt-7 w-full" size="lg">
            <Link to="/login">
              <ArrowLeft aria-hidden="true" /> Back to sign in
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="mt-2 w-full"
            onClick={() => setSent(false)}
          >
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 sm:py-8">
      <Seo
        title="Forgot password"
        description="Request a password reset link for your SPEC account."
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
          Forgot your password?
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Enter your account email and we will send a reset link if the account is eligible.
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
          {formError && (
            <div
              className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              {formError}
            </div>
          )}
          <FormField
            label="Email address"
            htmlFor="forgot-email"
            error={errors.email?.message}
            required
          >
            <Input
              id="forgot-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>
          <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
            {isSubmitting ? 'Sending reset link' : 'Send reset link'}{' '}
            <ArrowRight aria-hidden="true" />
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Remembered it?{' '}
        <Link
          to="/login"
          className="rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
