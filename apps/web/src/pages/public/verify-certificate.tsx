import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeCheck,
  FileCheck2,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  UserRound,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { certificateVerifySchema } from '@spec/shared';
import { ErrorState, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

interface CertificateResult {
  valid: boolean;
  code: string;
  recipientName: string | null;
  activity: string;
  issuedAt: string;
  issuerName: string;
  issuerRole: string;
  revokedAt: string | null;
}

function normalizeCode(value: string | null) {
  return value?.trim().toUpperCase() ?? '';
}

function CertificateFacts({ certificate }: { certificate: CertificateResult }) {
  return (
    <dl className="mt-7 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
      {[
        { label: 'Certificate code', value: certificate.code, mono: true },
        { label: 'Recipient', value: certificate.recipientName || 'Not provided' },
        { label: 'Activity', value: certificate.activity },
        { label: 'Date issued', value: formatDate(certificate.issuedAt) },
        { label: 'Issued by', value: certificate.issuerName },
        { label: 'Issuer role', value: certificate.issuerRole },
      ].map((item) => (
        <div key={item.label} className="bg-card p-4 sm:p-5">
          <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {item.label}
          </dt>
          <dd
            className={cn('mt-1.5 text-sm font-medium leading-relaxed', item.mono && 'font-mono')}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function VerifyCertificatePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryCode = normalizeCode(searchParams.get('code'));
  const [code, setCode] = useState(queryCode);
  const [activeCode, setActiveCode] = useState(queryCode);
  const [formError, setFormError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const nextCode = normalizeCode(searchParams.get('code'));
    setCode(nextCode);
    setActiveCode(nextCode);
    setFormError('');
  }, [searchParams]);

  const parsedCode = certificateVerifySchema.safeParse({ code: activeCode });
  const canVerify = parsedCode.success;

  const verificationQuery = useQuery({
    queryKey: ['public', 'certificate', activeCode],
    queryFn: async () => {
      const response = await apiRequest<{ data: CertificateResult }>(
        `/api/public/certificates/${encodeURIComponent(activeCode)}`,
      );
      return response.data;
    },
    enabled: canVerify,
    staleTime: 5 * 60_000,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && (error.status === 400 || error.status === 404)) &&
      failureCount < 1,
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = certificateVerifySchema.safeParse({ code });

    if (!result.success) {
      setFormError(result.error.issues[0]?.message || 'Enter a valid certificate code.');
      inputRef.current?.focus();
      return;
    }

    const normalized = normalizeCode(result.data.code);
    setCode(normalized);
    setActiveCode(normalized);
    setFormError('');

    if (normalized === activeCode && canVerify) {
      void verificationQuery.refetch();
      return;
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('code', normalized);
    setSearchParams(nextParams, { replace: true });
  };

  const renderResult = () => {
    if (!activeCode) {
      return (
        <Card className="p-6 sm:p-8">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileCheck2 className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-display text-xl font-semibold">
            Check an official certificate record
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
            Enter the verification code exactly as it appears on the certificate. The checker
            confirms whether SPEC issued the record and whether it is still valid. Revoked or
            missing records do not expose recipient information.
          </p>
          <div className="mt-6 grid gap-4 border-t border-border pt-6 sm:grid-cols-3">
            {[
              { icon: Search, title: 'Enter the code', text: 'Codes are not case-sensitive.' },
              {
                icon: ShieldCheck,
                title: 'Check the record',
                text: 'We compare it with the portal database.',
              },
              { icon: BadgeCheck, title: 'Read the result', text: 'Valid, revoked, or not found.' },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon className="size-4 text-primary" aria-hidden="true" />
                <h3 className="mt-2 text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </Card>
      );
    }

    if (!canVerify) {
      return (
        <Card className="border-warning/30 p-6 sm:p-8" role="status" aria-live="polite">
          <div className="flex items-start gap-4">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </span>
            <div>
              <Badge variant="warning">Invalid code</Badge>
              <h2 className="mt-3 font-display text-xl font-semibold">
                We could not check this code
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {parsedCode.success
                  ? 'Enter a certificate code and try again.'
                  : parsedCode.error.issues[0]?.message || 'Enter a valid certificate code.'}
              </p>
            </div>
          </div>
        </Card>
      );
    }

    if (verificationQuery.isFetching) {
      return (
        <Card className="flex items-center gap-4 p-6 sm:p-8" role="status" aria-live="polite">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Search className="size-5 animate-pulse" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold">Checking certificate…</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Looking up the record for{' '}
              <span className="font-mono font-medium text-foreground">{activeCode}</span>.
            </p>
          </div>
        </Card>
      );
    }

    if (verificationQuery.isError) {
      const error = verificationQuery.error;
      const isMissing = error instanceof ApiError && (error.status === 404 || error.status === 400);

      if (isMissing) {
        return (
          <Card className="border-destructive/30 p-6 sm:p-8" role="status" aria-live="polite">
            <div className="flex items-start gap-4">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                <ShieldX className="size-5" aria-hidden="true" />
              </span>
              <div>
                <Badge variant="destructive">Not found</Badge>
                <h2 className="mt-3 font-display text-xl font-semibold">
                  No certificate matches this code
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Check for typing errors and try again. No recipient information is shown when a
                  certificate cannot be found.
                </p>
              </div>
            </div>
          </Card>
        );
      }

      return (
        <ErrorState
          title="Verification is temporarily unavailable"
          description={
            error instanceof ApiError
              ? error.message
              : 'We could not reach the verification service. Check your connection and try again.'
          }
          onRetry={() => void verificationQuery.refetch()}
        />
      );
    }

    const certificate = verificationQuery.data;
    if (!certificate) return null;

    const revoked = certificate.revokedAt !== null || !certificate.valid;

    if (revoked) {
      return (
        <Card className="border-destructive/30 p-6 sm:p-8" role="status" aria-live="polite">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <ShieldX className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <Badge variant="destructive">Revoked</Badge>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight">
                This certificate is no longer valid
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                The record was found but has been revoked. Recipient details are withheld for
                privacy. Contact SPEC if you believe this status is incorrect.
              </p>
              <dl className="mt-6 grid gap-4 rounded-xl border border-border bg-muted/40 p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Code
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-medium">{certificate.code}</dd>
                </div>
                {certificate.revokedAt && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Revoked on
                    </dt>
                    <dd className="mt-1 text-sm font-medium">
                      {formatDate(certificate.revokedAt)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </Card>
      );
    }

    return (
      <Card className="border-success/30 p-6 sm:p-8" role="status" aria-live="polite">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-success/10 text-success">
            <BadgeCheck className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <Badge variant="success">Verified</Badge>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight">
              Certificate verified
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              This certificate was issued by SPEC and is not recorded as revoked.
            </p>
            <CertificateFacts certificate={certificate} />
          </div>
        </div>
      </Card>
    );
  };

  return (
    <>
      <Seo
        title="Verify Certificate"
        description="Verify a Software Programming and Engineering Club certificate using its official verification code."
      />

      <div className="container-page py-10 sm:py-14">
        <PageHeader
          eyebrow="Certificate authenticity"
          title="Verify a certificate"
          description="Check whether a certificate code matches a valid SPEC record. No sign-in is required."
        />

        <div className="grid items-start gap-7 lg:grid-cols-[0.85fr_1.15fr]">
          <Card className="p-6 sm:p-7">
            <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-xl font-semibold">Enter the verification code</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Find the code printed on the certificate or shared by the recipient. Letter case does
              not matter.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="certificate-code" className="text-sm font-medium text-foreground">
                  Certificate code{' '}
                  <span className="ml-1 text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <Input
                  ref={inputRef}
                  id="certificate-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Enter certificate code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={40}
                  required
                  aria-invalid={Boolean(formError)}
                  aria-describedby={cn(
                    'certificate-code-hint',
                    formError && 'certificate-code-error',
                  )}
                  className="mt-2 font-mono uppercase tracking-wide"
                />
                <p
                  id="certificate-code-hint"
                  className="mt-2 text-xs leading-relaxed text-muted-foreground"
                >
                  Use the complete code. Leading and trailing spaces are ignored.
                </p>
                {formError && (
                  <p
                    id="certificate-code-error"
                    className="mt-2 text-xs font-medium text-destructive"
                  >
                    {formError}
                  </p>
                )}
              </div>
              <Button
                type="submit"
                loading={verificationQuery.isFetching && canVerify}
                className="w-full"
              >
                {verificationQuery.isFetching && canVerify ? 'Checking…' : 'Verify certificate'}
                {!(verificationQuery.isFetching && canVerify) && (
                  <ArrowRight className="size-4" aria-hidden="true" />
                )}
              </Button>
            </form>

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-semibold">Looking for your own certificates?</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Signed-in members can view certificates linked to their account.
              </p>
              <Button variant="link" asChild className="mt-2 h-auto px-0 py-0">
                <Link to="/login">Sign in to your account</Link>
              </Button>
            </div>
          </Card>

          <div aria-busy={verificationQuery.isFetching}>{renderResult()}</div>
        </div>

        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-border bg-muted/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <UserRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-muted-foreground">
              If a code cannot be verified, ask the recipient to check it or contact SPEC for help.
            </p>
          </div>
          <Button variant="outline" asChild className="shrink-0">
            <Link to="/contact">Contact SPEC</Link>
          </Button>
        </div>
      </div>
    </>
  );
}
