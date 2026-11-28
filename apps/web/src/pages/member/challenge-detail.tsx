import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileText,
  GitBranch,
  Send,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import {
  challengeStatusLabels,
  challengeTypeLabels,
  difficultyLabels,
  submissionSchema,
  submissionStatusLabels,
} from '@spec/shared';
import { Seo } from '@/components/seo';
import { ErrorState, FormField, LoadingState, PageHeader } from '@/components/common';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ChallengeDetail } from '@/types/models';

interface SubmissionValues {
  repoUrl?: string;
  fileUrl?: string;
  answerText?: string;
}

const emptySubmission: SubmissionValues = { repoUrl: '', fileUrl: '', answerText: '' };

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function ChallengeDetailPage() {
  const { challengeId = '' } = useParams();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<SubmissionValues>(emptySubmission);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const challengeQuery = useQuery({
    queryKey: ['challenges', 'detail', challengeId],
    queryFn: () =>
      apiRequest<{ data: ChallengeDetail }>(
        `/api/challenges/${encodeURIComponent(challengeId)}`,
      ).then((response) => response.data),
  });

  const submission = useMutation({
    mutationFn: (payload: SubmissionValues) =>
      apiRequest<{ data: { id: string; status: string; message: string } }>(
        `/api/challenges/${encodeURIComponent(challengeId)}/submissions`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: async (response) => {
      setErrors({});
      setValues(emptySubmission);
      toast.success(response.data.message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['challenges', 'detail', challengeId] }),
        queryClient.invalidateQueries({ queryKey: ['challenges', 'member'] }),
        queryClient.invalidateQueries({ queryKey: ['challenges', 'leaderboard'] }),
      ]);
    },
    onError: (error) => {
      const serverFields = fieldErrors(error);
      const nextErrors = Object.keys(serverFields).length
        ? serverFields
        : { '': messageFor(error, 'Your submission could not be saved. Please try again.') };
      setErrors(nextErrors);
      toast.error(messageFor(error, 'Your submission could not be saved. Please try again.'));
    },
  });

  const setField = (key: keyof SubmissionValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      delete next[''];
      return next;
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submission.isPending) return;
    const result = submissionSchema.safeParse({
      repoUrl: values.repoUrl?.trim() ?? '',
      fileUrl: values.fileUrl?.trim() ?? '',
      answerText: values.answerText?.trim() ?? '',
    });
    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.length > 0 ? issue.path.join('.') : '';
        nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    submission.mutate(result.data);
  };

  if (challengeQuery.isPending) {
    return (
      <>
        <Seo title="Challenge" noIndex />
        <LoadingState label="Loading challenge" cards={2} />
      </>
    );
  }

  if (challengeQuery.isError || !challengeQuery.data) {
    return (
      <>
        <Seo title="Challenge unavailable" noIndex />
        <ErrorState
          title="Challenge not available"
          description={
            challengeQuery.error instanceof ApiError
              ? challengeQuery.error.message
              : 'We could not load this challenge. Please try again.'
          }
          onRetry={() => void challengeQuery.refetch()}
        />
      </>
    );
  }

  const challenge = challengeQuery.data;
  const mySubmission = challenge.mySubmission;
  const reviewed = mySubmission?.review != null;
  const rejected = mySubmission?.status === 'REJECTED';
  const blockedByReview = mySubmission?.status === 'UNDER_REVIEW' || reviewed;
  const canSubmit = challenge.isOpen && !blockedByReview;
  const submissionHeading = mySubmission
    ? mySubmission.status === 'SUBMITTED'
      ? 'Update your submission'
      : 'Your submission'
    : 'Submit your work';

  return (
    <>
      <Seo title={challenge.title} description={challenge.description} noIndex />
      <Link
        to="/app/challenges"
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to challenges
      </Link>

      <PageHeader
        eyebrow="Programming challenge"
        title={challenge.title}
        description={challenge.description}
        actions={
          <Button variant="outline" asChild>
            <Link to="/app/challenges">
              <Trophy className="size-4" /> View leaderboard
            </Link>
          </Button>
        }
      />

      <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-7">
          <Card className="p-5 sm:p-7">
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                status={challenge.status}
                label={
                  challengeStatusLabels[challenge.status as keyof typeof challengeStatusLabels] ??
                  challenge.status
                }
              />
              <Badge variant="outline">{challenge.category}</Badge>
              <Badge
                variant={
                  challenge.difficulty === 'BEGINNER'
                    ? 'success'
                    : challenge.difficulty === 'INTERMEDIATE'
                      ? 'warning'
                      : 'secondary'
                }
              >
                {difficultyLabels[challenge.difficulty as keyof typeof difficultyLabels] ??
                  challenge.difficulty}
              </Badge>
              <Badge variant="muted">
                {challengeTypeLabels[challenge.type as keyof typeof challengeTypeLabels] ??
                  challenge.type}
              </Badge>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {challenge.languages.map((language) => (
                <Badge key={language} variant="secondary">
                  {language}
                </Badge>
              ))}
            </div>

            {challenge.inputOutputExamples && (
              <section className="mt-7" aria-labelledby="challenge-examples">
                <h2 id="challenge-examples" className="font-display text-lg font-semibold">
                  Input and output examples
                </h2>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-border bg-muted/50 p-4 font-mono text-xs leading-6 text-foreground">
                  {challenge.inputOutputExamples}
                </pre>
              </section>
            )}

            {challenge.constraints && (
              <section className="mt-7" aria-labelledby="challenge-constraints">
                <h2 id="challenge-constraints" className="font-display text-lg font-semibold">
                  Constraints
                </h2>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                  {challenge.constraints}
                </p>
              </section>
            )}

            {challenge.type === 'AUTOMATED' && (
              <div className="mt-7 flex items-start gap-3 rounded-xl border border-warning/25 bg-warning/5 p-4 text-sm leading-relaxed text-muted-foreground">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                <p>
                  Automated execution is not enabled. Submissions for this challenge are reviewed
                  manually; do not expect instant test results.
                </p>
              </div>
            )}
          </Card>

          {mySubmission && (
            <Card className="p-5 sm:p-7" aria-labelledby="current-submission">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                    Submission status
                  </p>
                  <h2 id="current-submission" className="mt-1 font-display text-xl font-semibold">
                    {submissionStatusLabels[
                      mySubmission.status as keyof typeof submissionStatusLabels
                    ] ?? mySubmission.status}
                  </h2>
                </div>
                <StatusBadge
                  status={mySubmission.status}
                  label={
                    submissionStatusLabels[
                      mySubmission.status as keyof typeof submissionStatusLabels
                    ] ?? mySubmission.status
                  }
                />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Last submitted {formatDateTime(mySubmission.submittedAt)}.
                {mySubmission.status === 'SUBMITTED' && !reviewed
                  ? ' You can replace it with an updated submission while the challenge is open.'
                  : ' This submission can no longer be replaced.'}
              </p>

              <div className="mt-5 space-y-3">
                {mySubmission.repoUrl && (
                  <a
                    href={mySubmission.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm font-medium text-primary hover:border-primary/40"
                  >
                    <GitBranch className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 break-all">
                      Repository: {mySubmission.repoUrl}
                    </span>
                    <ExternalLink className="size-4 shrink-0" />
                  </a>
                )}
                {mySubmission.fileUrl && (
                  <a
                    href={mySubmission.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm font-medium text-primary hover:border-primary/40"
                  >
                    <FileText className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 break-all">File: {mySubmission.fileUrl}</span>
                    <ExternalLink className="size-4 shrink-0" />
                  </a>
                )}
                {mySubmission.answerText && (
                  <div className="rounded-xl border border-border bg-muted/30 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Written answer
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7">
                      {mySubmission.answerText}
                    </p>
                  </div>
                )}
              </div>

              {mySubmission.review && (
                <div
                  className={`mt-5 rounded-xl border p-4 ${
                    rejected
                      ? 'border-destructive/30 bg-destructive/5'
                      : 'border-primary/20 bg-primary/[0.04]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold">Reviewer feedback</h3>
                    <Badge variant={rejected ? 'destructive' : 'secondary'}>
                      {rejected ? (
                        <XCircle className="size-3.5" />
                      ) : (
                        <CheckCircle2 className="size-3.5" />
                      )}
                      Score: {mySubmission.review.score}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Reviewed {formatDateTime(mySubmission.review.reviewedAt)}
                  </p>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                    {mySubmission.review.feedback ||
                      (rejected
                        ? 'The reviewer did not accept this submission. No additional comments were provided.'
                        : 'The reviewer accepted this submission without additional comments.')}
                  </p>
                </div>
              )}
            </Card>
          )}

          <Card className="p-5 sm:p-7" aria-labelledby="submission-form-title">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Send className="size-5" />
              </span>
              <div>
                <h2 id="submission-form-title" className="font-display text-xl font-semibold">
                  {submissionHeading}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Provide a repository, a publicly accessible file, or a written answer of at least
                  10 characters.
                </p>
              </div>
            </div>

            {!canSubmit && (
              <div
                className="mt-5 rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground"
                role="status"
              >
                {!challenge.isOpen
                  ? 'This challenge is not currently accepting submissions.'
                  : mySubmission?.status === 'UNDER_REVIEW'
                    ? 'Your submission is under review. Wait for the reviewer decision before submitting again.'
                    : reviewed
                      ? rejected
                        ? 'Your submission was rejected and is final. Review the feedback before trying another challenge.'
                        : 'Your submission has been reviewed and is now final.'
                      : 'Submissions are unavailable for this challenge.'}
              </div>
            )}

            {canSubmit && (
              <form className="mt-6 space-y-5" onSubmit={submit} noValidate>
                {errors[''] && (
                  <div
                    className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                    role="alert"
                  >
                    {errors['']}
                  </div>
                )}
                <FormField
                  label="Repository URL"
                  htmlFor="challenge-repository"
                  error={errors.repoUrl}
                  hint="Optional"
                >
                  <Input
                    id="challenge-repository"
                    type="url"
                    value={values.repoUrl ?? ''}
                    onChange={(event) => setField('repoUrl', event.target.value)}
                    placeholder="https://github.com/…"
                    maxLength={600}
                    disabled={submission.isPending}
                    aria-invalid={Boolean(errors.repoUrl)}
                  />
                </FormField>
                <FormField
                  label="File URL"
                  htmlFor="challenge-file"
                  error={errors.fileUrl}
                  hint="Optional HTTP(S) link"
                >
                  <Input
                    id="challenge-file"
                    type="url"
                    value={values.fileUrl ?? ''}
                    onChange={(event) => setField('fileUrl', event.target.value)}
                    placeholder="https://…"
                    maxLength={600}
                    disabled={submission.isPending}
                    aria-invalid={Boolean(errors.fileUrl)}
                  />
                </FormField>
                <FormField
                  label="Written answer"
                  htmlFor="challenge-answer"
                  error={errors.answerText}
                  hint={`${values.answerText?.length ?? 0}/20,000`}
                >
                  <Textarea
                    id="challenge-answer"
                    value={values.answerText ?? ''}
                    onChange={(event) => setField('answerText', event.target.value)}
                    placeholder="Explain your approach, decisions, and results."
                    rows={8}
                    maxLength={20000}
                    disabled={submission.isPending}
                    aria-invalid={Boolean(errors.answerText)}
                  />
                </FormField>
                <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
                    Submitting an updated entry replaces your previous unreviewed submission.
                    Reviewers grade manually after the deadline or when they begin review.
                  </p>
                  <Button type="submit" loading={submission.isPending}>
                    <Send className="size-4" />
                    {mySubmission?.status === 'SUBMITTED' ? 'Update submission' : 'Submit work'}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-24" aria-label="Challenge summary">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-primary/15 to-secondary/10 p-6">
              <Trophy className="size-7 text-primary" />
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Available points
              </p>
              <p className="mt-1 font-display text-4xl font-bold tabular-nums">
                {challenge.points}
              </p>
            </div>
            <dl className="divide-y divide-border px-5 text-sm">
              <div className="flex items-start justify-between gap-4 py-4">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <CalendarClock className="size-4 shrink-0" /> Deadline
                </dt>
                <dd className="text-right font-medium">
                  {challenge.deadline ? formatDateTime(challenge.deadline) : 'No deadline'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Users className="size-4 shrink-0" /> Submissions
                </dt>
                <dd className="font-medium tabular-nums">{challenge.submissionCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Code2 className="size-4 shrink-0" /> Languages
                </dt>
                <dd className="text-right font-medium">
                  {challenge.languages.length > 0 ? challenge.languages.join(', ') : 'Any'}
                </dd>
              </div>
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="font-display text-lg font-semibold">How review works</h2>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li>1. Submit your work before the challenge closes.</li>
              <li>2. A club reviewer checks the solution and assigns a score.</li>
              <li>3. Accepted submissions contribute to the community leaderboard.</li>
            </ol>
          </Card>
        </aside>
      </div>
    </>
  );
}
