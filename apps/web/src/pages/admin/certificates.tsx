import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { issueCertificateSchema } from '@spec/shared';
import {
  ArrowUpRight,
  Award,
  FileCheck2,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  ShieldX,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Badge } from '@/components/ui/badge';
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
import { Pagination } from '@/components/ui/pagination';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { AdminMember, CertificateItem, PageMeta } from '@/types/models';

type Values = Record<string, unknown>;
type FormErrors = Record<string, string>;
type MemberOption = Pick<AdminMember, 'id' | 'fullName' | 'email'> &
  Partial<Pick<AdminMember, 'membershipStatus' | 'status'>>;

const CERTIFICATES_KEY = ['admin', 'certificates'] as const;
const PAGE_SIZE = 10;

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  return Object.fromEntries(
    issues.map((issue) => [issue.path.map(String).join('.'), issue.message]),
  );
}

function FormDialog({
  open,
  onClose,
  title,
  description,
  onSubmit,
  submitLabel,
  pending,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  onSubmit: () => void;
  submitLabel: string;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          aria-busy={pending}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className="space-y-5"
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MemberPicker({
  open,
  value,
  selectedMember,
  onChange,
  onManualChange,
  error,
}: {
  open: boolean;
  value: string;
  selectedMember: MemberOption | null;
  onChange: (member: AdminMember) => void;
  onManualChange: (value: string) => void;
  error?: string;
}) {
  const { hasPermission } = useAuth();
  const canSearchMembers = hasPermission('members:manage');
  const [search, setSearch] = useState('');
  const membersQuery = useQuery({
    queryKey: ['admin', 'members', 'certificate-picker', search],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: '1',
        pageSize: '8',
        membership: 'APPROVED',
        status: 'ACTIVE',
      });
      if (search) params.set('q', search);
      const response = await apiRequest<{ data: AdminMember[] }>(`/api/admin/members?${params}`);
      return response.data;
    },
    enabled: open && canSearchMembers,
  });

  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <FormField
        label="Recipient member"
        htmlFor="certificate-user-id"
        required
        error={error}
        hint={
          canSearchMembers
            ? 'Search eligible members or enter an exact member ID'
            : 'Enter an exact member ID; the server validates eligibility'
        }
      >
        <Input
          id="certificate-user-id"
          value={value}
          onChange={(event) => onManualChange(event.target.value)}
          placeholder="Member ID"
          autoComplete="off"
          aria-invalid={Boolean(error)}
        />
      </FormField>
      {selectedMember && value === selectedMember.id && (
        <div className="rounded-lg bg-success/10 px-3 py-2 text-xs text-success">
          <p className="font-medium">
            {selectedMember.fullName} · {selectedMember.email}
          </p>
          {(selectedMember.membershipStatus || selectedMember.status) && (
            <p className="mt-0.5">
              {[selectedMember.membershipStatus, selectedMember.status].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      )}
      {canSearchMembers && (
        <div>
          <label
            htmlFor="certificate-member-search"
            className="text-xs font-medium text-muted-foreground"
          >
            Find an eligible member
          </label>
          <div className="relative mt-1.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="certificate-member-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, email or student ID"
              className="pl-9"
            />
          </div>
          {membersQuery.isLoading && (
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Searching members…
            </p>
          )}
          {membersQuery.isError && (
            <p className="mt-2 text-xs text-destructive">
              {messageFor(
                membersQuery.error,
                'Member search is unavailable. You can still enter an exact member ID.',
              )}
            </p>
          )}
          {membersQuery.data && membersQuery.data.length > 0 && (
            <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
              {membersQuery.data.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onChange(member)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent ${value === member.id ? 'bg-primary/10' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground">
                      {member.fullName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {member.email}
                    </span>
                  </span>
                  <Badge variant="success">Eligible</Badge>
                </button>
              ))}
            </div>
          )}
          {membersQuery.data?.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              No active, approved members match this search.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function IssueCertificateDialog({
  open,
  onClose,
  onIssue,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  onIssue: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [selectedMember, setSelectedMember] = useState<MemberOption | null>(null);
  useEffect(() => {
    if (!open) return;
    setValues({ userId: '', activity: '', recipientName: '', issuerName: '', issuerRole: '' });
    setSelectedMember(null);
    setErrors({});
  }, [open]);
  const set = (key: string, value: unknown) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const submit = () => {
    const result = issueCertificateSchema.safeParse({
      userId: values.userId,
      activity: values.activity,
      recipientName: String(values.recipientName ?? '').trim() || undefined,
      issuerName: String(values.issuerName ?? '').trim() || undefined,
      issuerRole: String(values.issuerRole ?? '').trim() || undefined,
    });
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    onIssue(result.data);
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Issue certificate"
      description="Create an official verification record for an active, approved member."
      onSubmit={submit}
      submitLabel="Issue certificate"
      pending={pending}
    >
      <MemberPicker
        open={open}
        value={String(values.userId ?? '')}
        selectedMember={selectedMember}
        onChange={(member) => {
          setSelectedMember(member);
          set('userId', member.id);
        }}
        onManualChange={(value) => {
          setSelectedMember(null);
          set('userId', value);
        }}
        error={errors.userId}
      />
      <FormField
        label="Activity or achievement"
        htmlFor="certificate-activity"
        required
        error={errors.activity}
      >
        <Input
          id="certificate-activity"
          value={String(values.activity ?? '')}
          onChange={(event) => set('activity', event.target.value)}
          maxLength={160}
          placeholder="e.g. Web Development Bootcamp"
          aria-invalid={Boolean(errors.activity)}
        />
      </FormField>
      <FormField
        label="Recipient name"
        htmlFor="certificate-recipient"
        error={errors.recipientName}
        hint="Optional; defaults to the member’s full name"
      >
        <Input
          id="certificate-recipient"
          value={String(values.recipientName ?? '')}
          onChange={(event) => set('recipientName', event.target.value)}
          maxLength={120}
        />
      </FormField>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Issuer name"
          htmlFor="certificate-issuer"
          error={errors.issuerName}
          hint="Optional; uses club settings"
        >
          <Input
            id="certificate-issuer"
            value={String(values.issuerName ?? '')}
            onChange={(event) => set('issuerName', event.target.value)}
            maxLength={160}
          />
        </FormField>
        <FormField
          label="Issuer role"
          htmlFor="certificate-issuer-role"
          error={errors.issuerRole}
          hint="Optional; uses club settings"
        >
          <Input
            id="certificate-issuer-role"
            value={String(values.issuerRole ?? '')}
            onChange={(event) => set('issuerRole', event.target.value)}
            maxLength={160}
          />
        </FormField>
      </div>
      <p className="rounded-xl border border-border bg-muted/40 p-4 text-xs leading-relaxed text-muted-foreground">
        Issuing creates a verification code and notifies the member. This workspace does not
        generate PDF files.
      </p>
    </FormDialog>
  );
}

export default function CertificatesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('certificates:manage');
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [issueOpen, setIssueOpen] = useState(false);
  const [revokeItem, setRevokeItem] = useState<CertificateItem | null>(null);

  const certificatesQuery = useQuery({
    queryKey: [...CERTIFICATES_KEY, 'list', page, query],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (query) params.set('q', query);
      const response = await apiRequest<{ data: CertificateItem[]; meta: PageMeta }>(
        `/api/admin/certificates?${params}`,
      );
      return response;
    },
    enabled: canManage,
  });
  const issueMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const response = await apiRequest<{ data: { id: string; code: string; message: string } }>(
        '/api/admin/certificates',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(`${data.message} Code: ${data.code}`);
      setIssueOpen(false);
      void queryClient.invalidateQueries({ queryKey: CERTIFICATES_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The certificate could not be issued.')),
  });
  const revokeMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest<{ data: { message: string } }>(
        `/api/admin/certificates/${encodeURIComponent(id)}/revoke`,
        {
          method: 'PATCH',
        },
      );
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setRevokeItem(null);
      void queryClient.invalidateQueries({ queryKey: CERTIFICATES_KEY });
    },
    onError: (error) => toast.error(messageFor(error, 'The certificate could not be revoked.')),
  });

  if (!canManage) {
    return (
      <>
        <Seo title="Admin · Certificates" noIndex />
        <PageHeader
          eyebrow="Community"
          title="Certificates"
          description="Issue and manage official certificate verification records."
        />
        <Card className="p-8 text-center">
          <h2 className="font-display text-xl font-semibold">Permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the certificates:manage permission.
          </p>
        </Card>
      </>
    );
  }

  const certificates = certificatesQuery.data?.data ?? [];

  return (
    <>
      <Seo
        title="Admin · Certificates"
        description="Issue, verify and revoke SPEC certificate records."
        noIndex
      />
      <PageHeader
        eyebrow="Community"
        title="Certificates"
        description="Issue official verification records and manage their validity."
        actions={
          <Button onClick={() => setIssueOpen(true)}>
            <Plus className="size-4" />
            Issue certificate
          </Button>
        }
      />

      <Card className="mb-6 p-4">
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search code, recipient or activity"
            aria-label="Search certificates"
          />
          <Button type="submit" variant="outline" className="sm:shrink-0">
            <Search className="size-4" />
            Search
          </Button>
          {query && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearch('');
                setQuery('');
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
        </form>
      </Card>

      <div className="mb-5 flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        <FileCheck2 className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          Certificates are verified by code on the public verification page. No PDF generation
          endpoint is available in this workspace.
        </p>
      </div>

      {certificatesQuery.isLoading ? (
        <LoadingState label="Loading certificates" />
      ) : certificatesQuery.isError ? (
        <ErrorState
          title="Certificates could not be loaded"
          description={messageFor(certificatesQuery.error, 'Check your connection and try again.')}
          onRetry={() => void certificatesQuery.refetch()}
        />
      ) : certificates.length === 0 ? (
        <EmptyState
          icon={<Award className="size-6" />}
          title={query ? 'No matching certificates' : 'No certificates issued yet'}
          description={
            query
              ? 'Try another code, recipient name or activity.'
              : 'Issue the first certificate for an eligible member.'
          }
          action={
            !query ? (
              <Button onClick={() => setIssueOpen(true)}>
                <Plus className="size-4" />
                Issue certificate
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {certificates.map((certificate) => {
            const revoked = certificate.revokedAt !== null;
            return (
              <Card key={certificate.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {revoked ? (
                        <Badge variant="destructive">
                          <ShieldX className="size-3.5" />
                          Revoked
                        </Badge>
                      ) : (
                        <Badge variant="success">
                          <ShieldCheck className="size-3.5" />
                          Valid
                        </Badge>
                      )}
                      <Badge variant="outline" className="font-mono tracking-wide">
                        {certificate.code}
                      </Badge>
                    </div>
                    <h2 className="mt-3 font-display text-xl font-semibold tracking-tight">
                      {certificate.activity}
                    </h2>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {certificate.recipientName}
                    </p>
                    {certificate.user && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <UserRound className="size-3.5" />
                        {certificate.user.fullName} · {certificate.user.email}
                      </p>
                    )}
                    <dl className="mt-4 grid gap-x-6 gap-y-2 text-xs text-muted-foreground sm:grid-cols-2">
                      <div>
                        <dt className="inline font-medium">Issued: </dt>
                        <dd className="inline text-foreground">
                          {formatDate(certificate.issuedAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-medium">Issuer: </dt>
                        <dd className="inline text-foreground">
                          {certificate.issuerName} · {certificate.issuerRole}
                        </dd>
                      </div>
                      {certificate.revokedAt && (
                        <div>
                          <dt className="inline font-medium">Revoked: </dt>
                          <dd className="inline text-destructive">
                            {formatDate(certificate.revokedAt)}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/verify-certificate?code=${encodeURIComponent(certificate.code)}`}>
                        Verification page <ArrowUpRight className="size-3.5" />
                      </Link>
                    </Button>
                    {!revoked && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => setRevokeItem(certificate)}
                      >
                        <ShieldX className="size-4" />
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {certificatesQuery.data && (
        <Pagination
          className="mt-7"
          page={certificatesQuery.data.meta.page}
          totalPages={certificatesQuery.data.meta.totalPages}
          onPageChange={setPage}
        />
      )}

      <IssueCertificateDialog
        open={issueOpen}
        onClose={() => {
          if (!issueMutation.isPending) setIssueOpen(false);
        }}
        onIssue={(payload) => issueMutation.mutate(payload)}
        pending={issueMutation.isPending}
      />
      <Dialog
        open={Boolean(revokeItem)}
        onOpenChange={(next) => {
          if (!next && !revokeMutation.isPending) setRevokeItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Permanently revoke certificate?</DialogTitle>
            <DialogDescription>
              Revoke {revokeItem?.code} for {revokeItem?.recipientName}. This action is permanent
              and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm leading-relaxed text-destructive">
            <p className="font-semibold">
              The verification record will remain publicly visible as invalid.
            </p>
            <p className="mt-1">
              The recipient’s name is withheld from public verification. The code, activity, issue
              date and issuer details remain visible with the invalid status.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRevokeItem(null)}
              disabled={revokeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (revokeItem) revokeMutation.mutate(revokeItem.id);
              }}
              loading={revokeMutation.isPending}
            >
              <ShieldX className="size-4" />
              Revoke permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
