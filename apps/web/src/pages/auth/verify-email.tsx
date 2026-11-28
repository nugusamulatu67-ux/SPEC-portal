import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { resendVerificationSchema, verifyEmailSchema } from '@spec/shared';
import { AlertTriangle, ArrowRight, CheckCircle2, Loader2, MailWarning, Send } from 'lucide-react';
import { FormField } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api';

interface ResendVerificationValues {
  email: string;
}

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const tokenIsValid = verifyEmailSchema.safeParse({ token }).success;
  const attemptedToken = useRef<string | null>(null);
  const { user, refresh } = useAuth();
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResendVerificationValues>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: { email: user?.email ?? '' },
  });

  const {
    mutate: verifyEmail,
    status: verifyStatus,
    variables: verifyingToken,
    isSuccess,
    isError,
  } = useMutation({
    mutationFn: (verificationToken: string) =>
      apiRequest<{ data: { user: unknown } }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verificationToken }),
      }),
    onSuccess: async () => {
      await refresh();
    },
  });

  useEffect(() => {
    if (!token) {
      attemptedToken.current = null;
      return;
    }
    if (!tokenIsValid || attemptedToken.current === token) return;
    attemptedToken.current = token;
    verifyEmail(token);
  }, [token, tokenIsValid, verifyEmail]);

  const resend = handleSubmit(async ({ email }) => {
    setResendError('');
    setResendSent(false);
    try {
      await apiRequest<{ data: { message: string } }>('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setResendSent(true);
    } catch {
      setResendError('We could not send a verification link right now. Please try again.');
    }
  });

  const verifying =
    Boolean(token) &&
    tokenIsValid &&
    (verifyStatus === 'idle' || (verifyStatus === 'pending' && verifyingToken === token));
  const verified = isSuccess && verifyingToken === token;
  const verificationFailed =
    Boolean(token) && (!tokenIsValid || (isError && verifyingToken === token));

  return (
    <div className="py-4 sm:py-8">
      <Seo
        title="Verify email"
        description="Verify the email address for your SPEC account."
        noIndex
      />

      {verifying && (
        <div
          className="surface flex flex-col items-center px-6 py-12 text-center"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="mb-6 size-8 animate-spin text-primary" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold tracking-tight">Verifying your email</h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Please wait while we confirm your verification link.
          </p>
        </div>
      )}

      {verified && (
        <div className="surface p-6 sm:p-8" role="status" aria-live="polite">
          <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success ring-1 ring-success/15">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Verification complete
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Email verified</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Your email address is verified. You can continue to the member portal.
          </p>
          <Button asChild className="mt-7 w-full" size="lg">
            <Link to="/app">
              Continue to member portal <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}

      {!verifying && !verified && (
        <div className="surface p-6 sm:p-8" role={verificationFailed ? 'alert' : undefined}>
          <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-warning/10 text-warning ring-1 ring-warning/15">
            {verificationFailed ? (
              <AlertTriangle className="size-5" aria-hidden="true" />
            ) : (
              <MailWarning className="size-5" aria-hidden="true" />
            )}
          </span>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Email verification
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {verificationFailed ? 'Verification link unavailable' : 'Verify your email'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {verificationFailed
              ? 'We could not verify this link. It may be invalid, expired, or already used. Request a new verification link below.'
              : token
                ? 'Use the verification link sent to your email address, or request a new link below.'
                : 'This page is missing its verification token. Open the full link from your email or request a new one below.'}
          </p>

          <div className="mt-7 border-t border-border pt-6">
            <h2 className="text-sm font-semibold">Request a new verification link</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              If the account exists and still needs verification, a new link will be sent.
            </p>
            <form
              className="mt-4 space-y-4"
              onSubmit={resend}
              noValidate
              onChange={() => {
                setResendError('');
                setResendSent(false);
              }}
            >
              {resendSent && (
                <div
                  className="rounded-xl border border-success/25 bg-success/5 px-4 py-3 text-sm text-success"
                  role="status"
                  aria-live="polite"
                >
                  If that account exists and still needs verification, a new verification link has
                  been sent.
                </div>
              )}
              {resendError && (
                <div
                  className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                  role="alert"
                >
                  {resendError}
                </div>
              )}
              <FormField
                label="Account email"
                htmlFor="resend-verification-email"
                error={errors.email?.message}
                required
              >
                <Input
                  id="resend-verification-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  disabled={verifying}
                  aria-invalid={Boolean(errors.email)}
                  {...register('email')}
                />
              </FormField>
              <Button type="submit" className="w-full" loading={isSubmitting} disabled={verifying}>
                {isSubmitting ? 'Sending verification link' : 'Send verification link'}{' '}
                <Send aria-hidden="true" />
              </Button>
            </form>
          </div>

          <Button asChild variant="ghost" className="mt-4 w-full">
            <Link to="/login">Back to sign in</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
