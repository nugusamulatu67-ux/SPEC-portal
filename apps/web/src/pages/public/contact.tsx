import { useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Github,
  Linkedin,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { contactSchema } from '@spec/shared';
import { FormField, PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { useSettings } from '@/features/content/hooks';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';
import type { z } from 'zod';

type ContactFormValues = z.infer<typeof contactSchema>;

interface ContactResponse {
  message: string;
}

function safeSocialUrl(value: string | undefined, platform: 'github' | 'linkedin' | 'telegram') {
  if (!value) return null;

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    const allowed =
      platform === 'github'
        ? hostname === 'github.com' || hostname === 'www.github.com'
        : platform === 'linkedin'
          ? hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')
          : hostname === 't.me' || hostname === 'telegram.me' || hostname === 'telegram.org';

    return url.protocol === 'https:' && allowed ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function ContactPage() {
  const settingsQuery = useSettings();
  const settings = settingsQuery.data;
  const successHeadingRef = useRef<HTMLHeadingElement>(null);

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', subject: '', message: '', website: '' },
    mode: 'onBlur',
  });

  const contactMutation = useMutation({
    mutationFn: async (values: ContactFormValues) => {
      const response = await apiRequest<{ data: ContactResponse }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Thank you. Your message has been received.');
      form.reset();
    },
    onError: (error) => {
      const serverErrors = fieldErrors(error);
      (Object.keys(serverErrors) as (keyof ContactFormValues)[]).forEach((field) => {
        form.setError(field, { type: 'server', message: serverErrors[field] });
      });
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Your message could not be sent. Please try again or contact the club directly.',
      );
    },
  });

  useEffect(() => {
    if (contactMutation.isSuccess) successHeadingRef.current?.focus();
  }, [contactMutation.isSuccess]);

  const contactEmail = (settings?.['contact.email'] || '').trim();
  const contactPhone = (settings?.['contact.phone'] || '').trim();
  const address = settings?.['contact.address']?.trim();
  const campus = settings?.['contact.campus']?.trim();
  const hours = settings?.['contact.hours']?.trim();
  const location = settings?.['site.location'] || 'Jimma, Ethiopia';
  const institution =
    settings?.['site.institution'] || 'Jimma Institute of Technology, Jimma University';
  const messageLength = form.watch('message')?.length ?? 0;

  const socialLinks = [
    {
      label: 'GitHub',
      href: safeSocialUrl(settings?.['social.github'], 'github'),
      icon: Github,
    },
    {
      label: 'LinkedIn',
      href: safeSocialUrl(settings?.['social.linkedin'], 'linkedin'),
      icon: Linkedin,
    },
    {
      label: 'Telegram',
      href: safeSocialUrl(settings?.['social.telegram'], 'telegram'),
      icon: Send,
    },
  ].filter((link): link is { label: string; href: string; icon: LucideIcon } => Boolean(link.href));

  const handleSendAnother = () => {
    contactMutation.reset();
    form.reset();
  };

  return (
    <>
      <Seo
        title="Contact"
        description="Contact the student-led Software Programming and Engineering Club at Jimma Institute of Technology about membership, events, projects, or portal support."
      />

      <div className="container-page py-10 sm:py-14">
        <PageHeader
          eyebrow="Start a conversation"
          title="Contact SPEC"
          description="Questions about the club, an event, a project, or your account? Send a message to the club administrators."
        />

        <div className="grid items-start gap-7 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            {contactMutation.isSuccess ? (
              <Card className="p-7 sm:p-9" role="status" aria-live="polite">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success">
                  <CheckCircle2 className="size-6" aria-hidden="true" />
                </span>
                <h2
                  ref={successHeadingRef}
                  tabIndex={-1}
                  className="mt-5 font-display text-2xl font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Message received
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {contactMutation.data?.message ||
                    'Thank you. Your message has been received by the club team.'}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Club administrators review contact messages and can follow up using the email
                  address you provided. Please do not send duplicate messages while you wait.
                </p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <Button onClick={handleSendAnother}>Send another message</Button>
                  <Button variant="outline" asChild>
                    <Link to="/">
                      Back to home <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="p-6 sm:p-8">
                <div className="mb-7 flex items-start gap-4 border-b border-border pb-6">
                  <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <MessageSquare className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-semibold">Send a message</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      All visible fields are required. We use your email to respond to this enquiry.
                    </p>
                  </div>
                </div>

                {contactMutation.isError && (
                  <div
                    className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                    role="alert"
                  >
                    <p className="font-semibold">Your message was not sent</p>
                    <p className="mt-1 leading-relaxed">
                      {contactMutation.error instanceof ApiError
                        ? contactMutation.error.message
                        : 'Check your connection and try again. If the problem continues, use a published direct contact option.'}
                    </p>
                  </div>
                )}

                <form
                  noValidate
                  aria-busy={contactMutation.isPending}
                  onSubmit={form.handleSubmit((values) => contactMutation.mutate(values))}
                  className="space-y-5"
                >
                  <fieldset disabled={contactMutation.isPending} className="min-w-0 space-y-5">
                    <legend className="sr-only">Contact form</legend>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <FormField
                        label="Your name"
                        htmlFor="contact-name"
                        required
                        error={form.formState.errors.name?.message}
                      >
                        <Input
                          id="contact-name"
                          autoComplete="name"
                          placeholder="Your full name"
                          maxLength={80}
                          required
                          aria-invalid={Boolean(form.formState.errors.name)}
                          {...form.register('name')}
                        />
                      </FormField>

                      <FormField
                        label="Email address"
                        htmlFor="contact-email"
                        required
                        error={form.formState.errors.email?.message}
                      >
                        <Input
                          id="contact-email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          required
                          aria-invalid={Boolean(form.formState.errors.email)}
                          {...form.register('email')}
                        />
                      </FormField>
                    </div>

                    <FormField
                      label="Subject"
                      htmlFor="contact-subject"
                      required
                      error={form.formState.errors.subject?.message}
                    >
                      <Input
                        id="contact-subject"
                        placeholder="What would you like to discuss?"
                        maxLength={160}
                        required
                        aria-invalid={Boolean(form.formState.errors.subject)}
                        {...form.register('subject')}
                      />
                    </FormField>

                    <FormField
                      label="Message"
                      htmlFor="contact-message"
                      required
                      hint={`${messageLength}/3000`}
                      error={form.formState.errors.message?.message}
                    >
                      <Textarea
                        id="contact-message"
                        placeholder="Share enough detail for the club team to understand your question."
                        rows={7}
                        maxLength={3000}
                        required
                        aria-invalid={Boolean(form.formState.errors.message)}
                        aria-describedby="contact-message-hint"
                        {...form.register('message')}
                      />
                      <span id="contact-message-hint" className="sr-only">
                        Enter between 10 and 3000 characters.
                      </span>
                    </FormField>

                    <div
                      className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
                      aria-hidden="true"
                    >
                      <label htmlFor="contact-website">Leave this field empty</label>
                      <Input
                        id="contact-website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        {...form.register('website')}
                      />
                    </div>

                    <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                        By sending this message, you agree that the club team may use these details
                        to respond. See our{' '}
                        <Link to="/privacy" className="font-medium text-primary hover:underline">
                          privacy notice
                        </Link>
                        .
                      </p>
                      <Button
                        type="submit"
                        loading={contactMutation.isPending}
                        className="shrink-0"
                      >
                        {contactMutation.isPending ? 'Sending…' : 'Send message'}
                        {!contactMutation.isPending && (
                          <Send className="size-4" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </fieldset>
                </form>
              </Card>
            )}
          </div>

          <aside className="space-y-6" aria-label="Contact information and guidance">
            <Card className="p-6">
              <h2 className="font-display text-xl font-semibold">Club contact</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{institution}</p>

              <dl className="mt-6 space-y-5">
                {contactEmail && (
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Mail className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Email
                      </dt>
                      <dd className="mt-1 break-words text-sm font-medium">
                        <a
                          href={`mailto:${contactEmail}`}
                          className="hover:text-primary hover:underline"
                        >
                          {contactEmail}
                        </a>
                      </dd>
                    </div>
                  </div>
                )}
                {contactPhone && (
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Phone className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Phone
                      </dt>
                      <dd className="mt-1 text-sm font-medium">
                        <a
                          href={`tel:${contactPhone.replace(/[^+\d]/g, '')}`}
                          className="hover:text-primary hover:underline"
                        >
                          {contactPhone}
                        </a>
                      </dd>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <MapPin className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Location
                    </dt>
                    <dd className="mt-1 text-sm font-medium">{location}</dd>
                    {address && (
                      <dd className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                        {address}
                      </dd>
                    )}
                  </div>
                </div>
                {hours && (
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Clock3 className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Contact hours
                      </dt>
                      <dd className="mt-1 text-sm font-medium">{hours}</dd>
                    </div>
                  </div>
                )}
              </dl>

              {campus && (
                <p className="mt-6 whitespace-pre-line border-t border-border pt-5 text-sm leading-relaxed text-muted-foreground">
                  {campus}
                </p>
              )}

              {!contactEmail && !contactPhone && (
                <p className="mt-6 rounded-xl border border-border bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
                  Direct contact details have not been published yet. The message form is the best
                  way to reach club administrators through this portal.
                </p>
              )}

              {socialLinks.length > 0 && (
                <div className="mt-6 border-t border-border pt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Club channels
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {socialLinks.map(({ label, href, icon: Icon }) => (
                      <a
                        key={label}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${label} (opens in a new tab)`}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary"
                      >
                        <Icon className="size-3.5" aria-hidden="true" /> {label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            <Card className="p-6">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-lg font-semibold">Help us help you</h2>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
                <li>
                  Do not include passwords, verification codes, payment details, or student ID
                  numbers.
                </li>
                <li>
                  For account help, include the email on your account and a short description of the
                  issue.
                </li>
                <li>
                  For certificate checks, use the verification page so the result is tied to the
                  official record.
                </li>
              </ul>
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                <Link to="/verify-certificate" className="text-primary hover:underline">
                  Verify a certificate
                </Link>
                <Link to="/login" className="text-primary hover:underline">
                  Member sign in
                </Link>
              </div>
            </Card>
          </aside>
        </div>
      </div>
    </>
  );
}
