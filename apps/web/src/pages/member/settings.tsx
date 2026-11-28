import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { changePasswordSchema } from '@spec/shared';
import { FormField, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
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
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { useTheme } from '@/lib/theme';

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const passwordFields = ['currentPassword', 'newPassword', 'confirmPassword'] as const;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : fallback;
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onChangePassword = handleSubmit(async (values) => {
    setPasswordError('');
    try {
      const response = await apiRequest<{ data: { message: string } }>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify(values),
        },
      );
      reset();
      toast.success(response.data.message);
      try {
        await logout();
      } catch (error) {
        toast.error(
          messageFor(
            error,
            'Your password changed, but the local session could not be cleared. Please sign out manually.',
          ),
        );
      }
      navigate('/login', { replace: true });
    } catch (error) {
      const errorsByField = fieldErrors(error);
      let hasFieldError = false;
      for (const field of passwordFields) {
        const message = errorsByField[field];
        if (message) {
          setError(field, { type: 'server', message });
          hasFieldError = true;
        }
      }
      const message = hasFieldError
        ? ''
        : messageFor(error, 'We could not change your password. Please try again.');
      setPasswordError(message);
      if (message) toast.error(message);
    }
  });

  const onDeleteDialogChange = (open: boolean) => {
    if (deleting) return;
    setDeleteOpen(open);
    if (!open) {
      setDeletePassword('');
      setDeleteConfirmed(false);
      setDeleteError('');
    }
  };

  const onDeleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deleteConfirmed || !deletePassword || deleting) return;
    setDeleteError('');
    setDeleting(true);
    try {
      const response = await apiRequest<{ data: { message: string } }>('/api/users/me', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      queryClient.clear();
      toast.success(response.data.message);
      try {
        await logout();
      } catch (error) {
        toast.error(
          messageFor(
            error,
            'Your account was deleted, but the local session could not be cleared.',
          ),
        );
      }
      navigate('/', { replace: true });
    } catch (error) {
      const message = messageFor(error, 'We could not delete your account. Please try again.');
      setDeleteError(message);
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Seo
        title="Account settings"
        description="Manage your SPEC password, appearance, and account."
        noIndex
      />
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Manage your sign-in security, appearance, and account lifecycle."
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Card className="p-6 sm:p-7">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <KeyRound className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold">Change password</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Use at least 10 characters with at least one letter and one number.
                </p>
              </div>
            </div>
            <form
              className="mt-6 space-y-5"
              onSubmit={onChangePassword}
              noValidate
              onChange={() => setPasswordError('')}
            >
              {passwordError && (
                <div
                  className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                  role="alert"
                >
                  {passwordError}
                </div>
              )}
              <FormField
                label="Current password"
                htmlFor="settings-current-password"
                error={errors.currentPassword?.message}
                required
              >
                <div className="relative">
                  <Input
                    id="settings-current-password"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="pr-12"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.currentPassword)}
                    {...register('currentPassword')}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1"
                    onClick={() => setShowCurrent((visible) => !visible)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    aria-pressed={showCurrent}
                  >
                    {showCurrent ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </FormField>
              <div className="grid gap-5 md:grid-cols-2">
                <FormField
                  label="New password"
                  htmlFor="settings-new-password"
                  error={errors.newPassword?.message}
                  required
                >
                  <div className="relative">
                    <Input
                      id="settings-new-password"
                      type={showNew ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="pr-12"
                      disabled={isSubmitting}
                      aria-invalid={Boolean(errors.newPassword)}
                      {...register('newPassword')}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1"
                      onClick={() => setShowNew((visible) => !visible)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                      aria-pressed={showNew}
                    >
                      {showNew ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                </FormField>
                <FormField
                  label="Confirm new password"
                  htmlFor="settings-confirm-password"
                  error={errors.confirmPassword?.message}
                  required
                >
                  <div className="relative">
                    <Input
                      id="settings-confirm-password"
                      type={showConfirmation ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="pr-12"
                      disabled={isSubmitting}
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
                        showConfirmation
                          ? 'Hide password confirmation'
                          : 'Show password confirmation'
                      }
                      aria-pressed={showConfirmation}
                    >
                      {showConfirmation ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                </FormField>
              </div>
              <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Changing your password signs out all server sessions. You will need to sign in
                  again.
                </p>
                <Button type="submit" loading={isSubmitting}>
                  <KeyRound className="size-4" /> Update password
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-6 sm:p-7">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                <Palette className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold">Appearance</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Your theme preference is stored in this browser.
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? (
                  <Moon className="size-5 text-primary" />
                ) : (
                  <Sun className="size-5 text-primary" />
                )}
                <div>
                  <p className="text-sm font-semibold">
                    {theme === 'dark' ? 'Dark theme' : 'Light theme'}
                  </p>
                  <p className="text-xs text-muted-foreground">Currently applied to the portal.</p>
                </div>
              </div>
              <Button type="button" variant="outline" onClick={toggleTheme}>
                Switch to {theme === 'dark' ? 'light' : 'dark'} theme
              </Button>
            </div>
          </Card>

          <Card className="border-destructive/30 p-6 sm:p-7">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                <Trash2 className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold">Delete account</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Permanently delete your account after confirming your password and reviewing the
                  safeguards below.
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-4 rounded-xl border border-destructive/20 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                Deletion cannot be undone. Project leadership and event ownership can block
                self-service deletion.
              </p>
              <Button type="button" variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="size-4" /> Delete account
              </Button>
            </div>
          </Card>
        </div>

        <Card className="p-6 xl:sticky xl:top-24">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="font-display text-lg font-semibold">Security notes</h2>
          </div>
          <ul className="mt-5 space-y-4 text-sm leading-relaxed text-muted-foreground">
            <li>Passwords are stored as bcrypt hashes, not as plain text.</li>
            <li>Sessions are tracked on the server and identified by an HTTP-only cookie.</li>
            <li>Changing your password revokes every active session for your account.</li>
            <li>Deleting your account also deletes its server sessions.</li>
          </ul>
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Signed in as
            </p>
            <p className="mt-2 break-all text-sm font-medium">{user?.email ?? 'Your account'}</p>
          </div>
        </Card>
      </div>

      <Dialog open={deleteOpen} onOpenChange={onDeleteDialogChange}>
        <DialogContent aria-describedby="delete-account-description">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" /> Delete account permanently?
            </DialogTitle>
            <DialogDescription id="delete-account-description">
              This removes your account and profile data and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-warning/25 bg-warning/5 p-4">
            <h3 className="text-sm font-semibold">Ownership safeguards</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                Self-service deletion is blocked while you lead a project or are recorded as an
                event creator.
              </li>
              <li>
                Contact club administration for help with those records; this portal does not
                provide a self-service transfer or reassignment workflow.
              </li>
              <li>The last active super administrator cannot delete their account.</li>
            </ul>
          </div>
          <form className="space-y-5" onSubmit={onDeleteAccount} noValidate>
            <FormField
              label="Current password"
              htmlFor="delete-account-password"
              error={deleteError}
              required
            >
              <Input
                id="delete-account-password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(event) => {
                  setDeletePassword(event.target.value);
                  setDeleteError('');
                }}
                disabled={deleting}
                aria-invalid={Boolean(deleteError)}
              />
            </FormField>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm leading-relaxed">
              <input
                type="checkbox"
                checked={deleteConfirmed}
                onChange={(event) => setDeleteConfirmed(event.target.checked)}
                disabled={deleting}
                className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]"
              />
              <span>
                I understand that account deletion is permanent and that project leadership or event
                ownership can block self-service deletion.
              </span>
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onDeleteDialogChange(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                loading={deleting}
                disabled={!deleteConfirmed || !deletePassword}
              >
                <Trash2 className="size-4" /> Permanently delete account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
