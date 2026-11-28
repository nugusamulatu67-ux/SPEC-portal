import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Copy,
  FileCheck2,
  Search,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { Seo } from '@/components/seo';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common';
import { StatCard } from '@/components/cards/content-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { CertificateItem } from '@/types/models';

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function MemberCertificatesPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const certificatesQuery = useQuery({
    queryKey: ['certificates', 'me'],
    queryFn: () =>
      apiRequest<{ data: CertificateItem[] }>('/api/certificates/me').then(
        (response) => response.data,
      ),
  });

  const certificates = certificatesQuery.data ?? [];
  const visibleCertificates = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return certificates;
    return certificates.filter((certificate) =>
      [certificate.code, certificate.activity, certificate.recipientName, certificate.issuerName]
        .join(' ')
        .toLowerCase()
        .includes(normalized),
    );
  }, [certificates, query]);
  const validCount = certificates.filter((certificate) => certificate.revokedAt === null).length;
  const revokedCount = certificates.length - validCount;

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(search.trim());
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Verification code copied.');
    } catch {
      toast.error('The code could not be copied. Select and copy it manually.');
    }
  };

  return (
    <>
      <Seo
        title="Certificates"
        description="View and publicly verify certificates issued to your SPEC member account."
        noIndex
      />
      <PageHeader
        eyebrow="Verified recognition"
        title="Certificates"
        description="Each certificate has a unique verification code. Share the public verification link with employers, institutions, or event organizers."
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Valid certificates"
          value={validCount}
          icon={<ShieldCheck className="size-5" />}
        />
        <StatCard label="Revoked" value={revokedCount} icon={<ShieldX className="size-5" />} />
        <StatCard
          label="Total records"
          value={certificates.length}
          icon={<FileCheck2 className="size-5" />}
        />
      </div>

      {certificatesQuery.isPending ? (
        <LoadingState label="Loading certificates" cards={3} />
      ) : certificatesQuery.isError ? (
        <ErrorState
          title="Certificates could not be loaded"
          description={messageFor(
            certificatesQuery.error,
            'We could not load your certificates. Please try again.',
          )}
          onRetry={() => void certificatesQuery.refetch()}
        />
      ) : (
        <>
          {certificates.length > 0 && (
            <Card className="mb-7 p-4 sm:p-5">
              <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitSearch}>
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pl-10"
                    placeholder="Search code, activity, recipient, or issuer"
                    aria-label="Search your certificates"
                  />
                </div>
                <Button type="submit" variant="outline">
                  <Search className="size-4" /> Search
                </Button>
                {query && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setSearch('');
                      setQuery('');
                    }}
                  >
                    Clear
                  </Button>
                )}
              </form>
            </Card>
          )}

          {visibleCertificates.length === 0 ? (
            <EmptyState
              icon={<Award className="size-6" />}
              title={query ? 'No matching certificates' : 'No certificates issued yet'}
              description={
                query
                  ? 'Try a different code, activity, recipient name, or issuer.'
                  : 'Certificates issued by club administrators will appear here with their verification codes. Completing an activity does not automatically create a certificate.'
              }
              action={
                query ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setQuery('');
                    }}
                  >
                    Clear search
                  </Button>
                ) : (
                  <Button variant="outline" asChild>
                    <Link to="/app/achievements">View achievements</Link>
                  </Button>
                )
              }
            />
          ) : (
            <div className="space-y-5">
              {visibleCertificates.map((certificate) => {
                const revoked = certificate.revokedAt !== null;
                return (
                  <Card key={certificate.id} className="overflow-hidden">
                    <div className="flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={revoked ? 'destructive' : 'success'}>
                            {revoked ? (
                              <ShieldX className="size-3.5" />
                            ) : (
                              <ShieldCheck className="size-3.5" />
                            )}
                            {revoked ? 'Revoked' : 'Valid'}
                          </Badge>
                          <Badge variant="outline" className="font-mono tracking-wide">
                            {certificate.code}
                          </Badge>
                        </div>
                        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">
                          {certificate.activity}
                        </h2>
                        <p className="mt-2 flex items-center gap-2 text-sm font-medium">
                          <CheckCircle2 className="size-4 text-primary" />
                          Issued to {certificate.recipientName}
                        </p>
                        <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                              Issue date
                            </dt>
                            <dd className="mt-1 font-medium">{formatDate(certificate.issuedAt)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                              Issuer
                            </dt>
                            <dd className="mt-1 font-medium">
                              {certificate.issuerName} · {certificate.issuerRole}
                            </dd>
                          </div>
                          {certificate.revokedAt && (
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-destructive">
                                Revoked on
                              </dt>
                              <dd className="mt-1 font-medium text-destructive">
                                {formatDate(certificate.revokedAt)}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-56 lg:flex-col">
                        <Button variant="outline" asChild>
                          <Link
                            to={`/verify-certificate?code=${encodeURIComponent(certificate.code)}`}
                          >
                            <ArrowUpRight className="size-4" /> Verify publicly
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => void copyCode(certificate.code)}
                        >
                          <Copy className="size-4" /> Copy code
                        </Button>
                      </div>
                    </div>
                    {revoked && (
                      <div className="border-t border-destructive/20 bg-destructive/5 px-5 py-3 text-sm leading-relaxed text-destructive sm:px-7">
                        This certificate has been revoked and no longer verifies as valid. The
                        public record remains available with the recipient name withheld.
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
