import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, Save, Settings2, ShieldCheck, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { SETTINGS_DEFINITIONS, type SettingsFieldDefinition } from '@spec/shared';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';

interface SettingsResponse {
  data: Record<string, string>;
}

interface SettingsSaveResponse {
  data: { message: string; values: Record<string, string> };
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function AdminSettingsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings:manage');
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const seo = (
    <Seo
      title="Site settings"
      description="Private super-administrator settings for published SPEC club content."
      noIndex
    />
  );

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => apiRequest<SettingsResponse>('/api/admin/settings'),
    enabled: canManage,
  });

  const groups = useMemo(() => {
    const grouped = new Map<string, SettingsFieldDefinition[]>();
    for (const field of SETTINGS_DEFINITIONS) {
      const fields = grouped.get(field.group) ?? [];
      fields.push(field);
      grouped.set(field.group, fields);
    }
    return Array.from(grouped.entries());
  }, []);

  useEffect(() => {
    if (settingsQuery.data && draft === null) setDraft({ ...settingsQuery.data.data });
  }, [settingsQuery.data, draft]);

  const settingsMutation = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      const response = await apiRequest<SettingsSaveResponse>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ values }),
      });
      return response.data;
    },
    onSuccess: async (data) => {
      queryClient.setQueryData(['admin', 'settings'], { data: data.values });
      setDraft({ ...data.values });
      toast.success(data.message || 'Settings saved.');
      await queryClient.invalidateQueries({ queryKey: ['public', 'settings'] });
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Settings could not be saved. Please try again.'));
    },
  });

  const savedValues = settingsQuery.data?.data ?? {};
  const changedKeys = draft
    ? SETTINGS_DEFINITIONS.filter(
        (field) => (draft[field.key] ?? '') !== (savedValues[field.key] ?? ''),
      ).map((field) => field.key)
    : [];

  const saveChanges = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || changedKeys.length === 0 || settingsMutation.isPending) return;
    const values = Object.fromEntries(changedKeys.map((key) => [key, draft[key] ?? '']));
    settingsMutation.mutate(values);
  };

  const discardChanges = () => {
    if (!settingsQuery.data) return;
    setDraft({ ...settingsQuery.data.data });
    settingsMutation.reset();
  };

  const reloadSettings = async () => {
    settingsMutation.reset();
    if (settingsQuery.data) setDraft({ ...settingsQuery.data.data });
    const result = await settingsQuery.refetch();
    if (result.data) setDraft({ ...result.data.data });
  };

  return (
    <div className="space-y-6">
      {seo}
      <PageHeader
        eyebrow="Administration"
        title="Site settings"
        description="Manage the published club content fields defined by SPEC. Reloading discards unsaved edits and restores the saved server values."
        actions={
          <Button
            variant="outline"
            onClick={() => void reloadSettings()}
            loading={settingsQuery.isFetching}
            disabled={!canManage}
          >
            <RefreshCw aria-hidden="true" /> Reload saved settings
          </Button>
        }
      />

      {!canManage ? (
        <EmptyState
          icon={<ShieldCheck className="size-6" aria-hidden="true" />}
          title="Super-administrator access required"
          description="Site settings are restricted to accounts with the settings:manage permission. The server enforces this restriction independently of the interface."
        />
      ) : settingsQuery.isError || !settingsQuery.data ? (
        <ErrorState
          title="Settings unavailable"
          description={errorMessage(
            settingsQuery.error,
            'Site settings could not be loaded. Please try again.',
          )}
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : settingsQuery.isPending || !draft ? (
        <LoadingState label="Loading site settings" cards={3} />
      ) : (
        <form onSubmit={saveChanges} className="space-y-5">
          <div className="flex gap-3 rounded-xl border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
            <Settings2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="font-semibold text-foreground">Published content only</p>
              <p className="mt-1 leading-relaxed">
                These fields control public club copy, contact details, site information, and
                certificate issuer text. Secrets, credentials, and environment variables are managed
                outside this portal and cannot be edited here.
              </p>
            </div>
          </div>

          {settingsMutation.isError && (
            <div
              className="flex gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Settings were not saved</p>
                <p className="mt-1">{errorMessage(settingsMutation.error, 'Please try again.')}</p>
              </div>
            </div>
          )}

          {groups.map(([group, fields], groupIndex) => (
            <section
              key={group}
              className="surface p-5 sm:p-6"
              aria-labelledby={`settings-group-${groupIndex}`}
            >
              <div className="border-b border-border pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    id={`settings-group-${groupIndex}`}
                    className="font-display text-xl font-semibold tracking-tight"
                  >
                    {group}
                  </h2>
                  <Badge variant="muted">
                    {fields.length} {fields.length === 1 ? 'field' : 'fields'}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Changes update the corresponding public content after saving.
                </p>
              </div>

              <div className="mt-5 grid gap-5 lg:grid-cols-2">
                {fields.map((field) => {
                  const inputId = `setting-${field.key}`;
                  const changed = changedKeys.includes(field.key);
                  return (
                    <div key={field.key} className={field.multiline ? 'lg:col-span-2' : undefined}>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor={inputId} className="text-sm font-medium">
                          {field.label}
                        </label>
                        {changed ? (
                          <Badge variant="warning">Changed</Badge>
                        ) : (
                          <code className="text-[11px] text-muted-foreground">{field.key}</code>
                        )}
                      </div>
                      {field.multiline ? (
                        <Textarea
                          id={inputId}
                          value={draft[field.key] ?? ''}
                          onChange={(event) =>
                            setDraft((current) =>
                              current ? { ...current, [field.key]: event.target.value } : current,
                            )
                          }
                          placeholder={field.placeholder ?? field.defaultValue}
                          maxLength={20000}
                          rows={5}
                          disabled={settingsMutation.isPending}
                          aria-describedby={`${inputId}-key`}
                        />
                      ) : (
                        <Input
                          id={inputId}
                          value={draft[field.key] ?? ''}
                          onChange={(event) =>
                            setDraft((current) =>
                              current ? { ...current, [field.key]: event.target.value } : current,
                            )
                          }
                          placeholder={field.placeholder ?? field.defaultValue}
                          maxLength={20000}
                          disabled={settingsMutation.isPending}
                          aria-describedby={`${inputId}-key`}
                        />
                      )}
                      <p id={`${inputId}-key`} className="mt-2 text-xs text-muted-foreground">
                        Setting key: <code>{field.key}</code> · Maximum 20,000 characters.
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-soft backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Save className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {changedKeys.length > 0 ? (
                  <>
                    <span className="font-semibold text-foreground">{changedKeys.length}</span>{' '}
                    unsaved {changedKeys.length === 1 ? 'change' : 'changes'}
                  </>
                ) : (
                  'All settings match the saved values.'
                )}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="ghost"
                onClick={discardChanges}
                disabled={changedKeys.length === 0 || settingsMutation.isPending}
              >
                <Undo2 aria-hidden="true" /> Discard changes
              </Button>
              <Button
                type="submit"
                loading={settingsMutation.isPending}
                disabled={changedKeys.length === 0}
              >
                <Save aria-hidden="true" />{' '}
                {changedKeys.length > 0
                  ? `Save ${changedKeys.length} ${changedKeys.length === 1 ? 'change' : 'changes'}`
                  : 'Save changes'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
