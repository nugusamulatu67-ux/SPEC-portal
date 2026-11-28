import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { loginSchema, type AuthUser } from '@spec/shared';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { FormField } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError } from '@/lib/api';

interface LoginValues {
  email: string;
  password: string;
}

function defaultLoginPath(user: AuthUser) {
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return '/admin';
  if (user.role === 'EVENT_ORGANIZER') return '/organizer/events';
  return '/app';
}

function postLoginPath(from: unknown, user: AuthUser) {
  if (
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//') &&
    !from.includes('\\')
  ) {
    try {
      const url = new URL(from, window.location.origin);
      const isMemberPath = url.pathname === '/app' || url.pathname.startsWith('/app/');
      const isStaffPath = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
      const isOrganizerPath =
        url.pathname === '/organizer' || url.pathname.startsWith('/organizer/');
      if (
        url.origin === window.location.origin &&
        (isMemberPath || isStaffPath || isOrganizerPath)
      ) {
        return `${url.pathname}${url.search}${url.hash}`;
      }
    } catch {
      return defaultLoginPath(user);
    }
  }
  return defaultLoginPath(user);
}

export default function LoginPage() {
  const { login, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError('');
    try {
      const user = await login(email, password);
      const from = (location.state as { from?: unknown } | null)?.from;
      navigate(postLoginPath(from, user), { replace: true });
    } catch (error) {
      setValue('password', '', { shouldValidate: false });
      setFormError(
        error instanceof ApiError && error.code === 'EMAIL_UNVERIFIED'
          ? 'Verify your email address before signing in, then try again.'
          : 'We could not sign you in. Check your email and password and try again.',
      );
    }
  });

  return (
    <div className="py-4 sm:py-8">
      <Seo title="Sign in" description="Sign in to your SPEC club portal account." noIndex />
      <div className="mb-8">
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </span>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Member portal
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Welcome back</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Sign in to manage your club activities, applications, and learning.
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
              <p>{formError}</p>
              {formError.startsWith('Verify your email') && (
                <Link
                  to="/verify-email"
                  className="mt-1 inline-block font-semibold underline underline-offset-4"
                >
                  Open email verification
                </Link>
              )}
            </div>
          )}

          <FormField
            label="Email address"
            htmlFor="login-email"
            error={errors.email?.message}
            required
          >
            <Input
              id="login-email"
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
            label="Password"
            htmlFor="login-password"
            error={errors.password?.message}
            required
          >
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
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

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="rounded text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={isSubmitting}
            disabled={authLoading}
          >
            {isSubmitting ? 'Signing in' : 'Sign in'} <ArrowRight aria-hidden="true" />
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to SPEC?{' '}
        <Link
          to="/register"
          className="rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
