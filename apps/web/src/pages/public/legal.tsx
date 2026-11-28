import type { ReactNode } from 'react';
import { Accessibility, FileText, HeartHandshake, Scale, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { PageHeader } from '@/components/common';
import { Seo } from '@/components/seo';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface LegalSection {
  id: string;
  title: string;
  content: ReactNode;
}

interface LegalPageContent {
  title: string;
  description: string;
  introduction: string;
  sections: LegalSection[];
}

const privacySections: LegalSection[] = [
  {
    id: 'information-we-collect',
    title: 'Information we collect',
    content: (
      <>
        <p>
          The portal collects information needed to create accounts, coordinate club activities, and
          keep the community safe. Depending on how you use SPEC, this may include:
        </p>
        <ul>
          <li>
            <strong>Account and profile details:</strong> your name, university email, student ID,
            department, academic year, biography, skills, interests, profile photo, and optional
            social or portfolio links.
          </li>
          <li>
            <strong>Membership information:</strong> application details, review status, decision
            notes, and club roles assigned by authorized administrators.
          </li>
          <li>
            <strong>Participation records:</strong> event registrations, project memberships and
            contributions, learning progress, challenge submissions, notifications, achievements,
            and certificate records.
          </li>
          <li>
            <strong>Content you provide:</strong> discussion posts, replies, project information,
            reports, uploaded files, and other material you choose to share through the portal.
          </li>
          <li>
            <strong>Contact enquiries:</strong> your name, email, subject, and message. Limited
            technical information, such as a hashed IP address, may be used for rate limiting, abuse
            prevention, and security records.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'how-we-use-information',
    title: 'How we use information',
    content: (
      <>
        <p>SPEC uses portal data to:</p>
        <ul>
          <li>authenticate accounts, maintain sessions, and verify university email addresses;</li>
          <li>review membership requests and manage member, mentor, and administrator roles;</li>
          <li>
            organize events, project teams, learning activities, challenges, and club
            communications;
          </li>
          <li>
            display member and leadership information according to the relevant visibility settings;
          </li>
          <li>issue, display, and verify participation certificates and achievements;</li>
          <li>
            respond to contact messages, enforce community rules, and investigate misuse or security
            issues.
          </li>
        </ul>
        <p>
          We do not use your account details for advertising profiles. Please avoid submitting
          information that is not needed for the activity you are joining.
        </p>
      </>
    ),
  },
  {
    id: 'cookies-and-sessions',
    title: 'Cookies and browser storage',
    content: (
      <>
        <p>
          The portal uses an essential session cookie named <code>spec_session</code> when you sign
          in. It keeps you authenticated and expires with your session. It is HTTP-only, so page
          scripts cannot read it.
        </p>
        <p>
          Your light or dark appearance preference is stored locally in your browser under{' '}
          <code>spec-theme</code>. The portal does not use advertising or cross-site tracking
          cookies. You can clear local browser data at any time, but signing out is the safest way
          to end an account session on a shared device.
        </p>
      </>
    ),
  },
  {
    id: 'sharing-and-visibility',
    title: 'Who can see member information',
    content: (
      <>
        <p>
          Authorized SPEC leaders and administrators can access information needed to run club
          activities. Public visitors can see published content such as events, projects,
          announcements, leadership profiles, and certificate verification results.
        </p>
        <p>
          Member profile visibility depends on the profile setting and the viewer’s access. Choose a
          visibility level you are comfortable with in <Link to="/app/profile">your profile</Link>.
          Public posts and project contributions may be visible beyond the club, so do not publish
          confidential or sensitive material.
        </p>
        <p>
          Service providers used for hosting, file storage, or email delivery may process limited
          data on SPEC’s behalf. Information may also be disclosed when necessary to protect users,
          investigate abuse, or meet applicable legal obligations.
        </p>
      </>
    ),
  },
  {
    id: 'uploads-and-contact-data',
    title: 'Uploads and contact enquiries',
    content: (
      <>
        <p>
          Upload only files you have the right to share. Profile photos, project covers, learning
          resources, and other uploads may be stored by the portal or its storage provider and shown
          according to the related content’s visibility.
        </p>
        <p>
          Contact form details are available to authorized club administrators so they can review
          and respond to your enquiry. Do not send passwords, verification codes, payment details,
          or sensitive identity documents through the contact form.
        </p>
      </>
    ),
  },
  {
    id: 'retention-and-deletion',
    title: 'Retention, choices, and account deletion',
    content: (
      <>
        <p>
          Information is kept for as long as it is reasonably needed to operate the portal, maintain
          activity records, verify issued certificates, resolve disputes, and meet applicable
          record-keeping obligations. There is no single retention period for every type of club
          record.
        </p>
        <p>
          You can review and update your profile, adjust its visibility, or sign out from your
          account settings. To request account deletion, sign in and use{' '}
          <Link to="/app/settings">account settings</Link>. Security and audit records may need to
          be retained after an account is closed.
        </p>
        <p>
          If you cannot access your account or have a question about your data,{' '}
          <Link to="/contact">contact SPEC</Link>. Do not send your password or a verification code.
        </p>
      </>
    ),
  },
  {
    id: 'security-and-changes',
    title: 'Security and privacy updates',
    content: (
      <>
        <p>
          Passwords are stored as hashes, access to member features is controlled on the server, and
          uploads and forms are subject to validation. No online service can guarantee absolute
          security, so protect your credentials and report suspicious activity promptly.
        </p>
        <p>
          This notice may be updated as the portal evolves. Material changes should be reflected on
          this page; continued use of the portal does not remove any rights you have under
          applicable law or university policy.
        </p>
      </>
    ),
  },
];

const termsSections: LegalSection[] = [
  {
    id: 'about-these-terms',
    title: 'About these terms',
    content: (
      <>
        <p>
          This portal supports the student-led Software Programming and Engineering Club (SPEC) at
          Jimma Institute of Technology, Jimma University. It provides tools for membership, events,
          projects, learning, community discussions, and certificates.
        </p>
        <p>
          These terms describe expectations for using the portal. They do not replace university
          rules, academic integrity requirements, or applicable Ethiopian law. Where another
          applicable requirement is stricter, follow that requirement.
        </p>
      </>
    ),
  },
  {
    id: 'accounts-and-eligibility',
    title: 'Accounts, eligibility, and membership',
    content: (
      <>
        <ul>
          <li>
            Provide accurate information and use an email address you are authorized to access.
          </li>
          <li>
            Verify your email when requested and keep your password private. Do not share an
            account.
          </li>
          <li>
            Registration does not automatically grant approved membership or access to every member
            feature.
          </li>
          <li>
            Membership, event registration, project participation, and leadership roles may have
            separate review or eligibility requirements.
          </li>
          <li>
            Tell club administrators if your account details change or you suspect unauthorized
            access.
          </li>
        </ul>
        <p>
          You can review privacy and deletion options on the <Link to="/privacy">privacy page</Link>
          .
        </p>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    content: (
      <>
        <p>When using the portal, you must not:</p>
        <ul>
          <li>harass, threaten, discriminate against, or deliberately exclude another person;</li>
          <li>
            impersonate someone else, misrepresent your identity, or share another person’s private
            information without permission;
          </li>
          <li>
            upload malware, attempt unauthorized access, bypass security controls, or disrupt the
            service;
          </li>
          <li>
            send spam, manipulate activity counts, or use automated methods to abuse forms or APIs;
          </li>
          <li>
            publish illegal, deceptive, infringing, sexually exploitative, or otherwise harmful
            material;
          </li>
          <li>
            cheat, plagiarize, submit work that is not yours, or misrepresent contributions to club
            activities;
          </li>
          <li>
            upload confidential university records, credentials, payment details, or sensitive
            personal documents.
          </li>
        </ul>
        <p>
          Be constructive when reviewing teammates’ work. Disagreement is allowed; personal attacks
          and bad-faith conduct are not.
        </p>
      </>
    ),
  },
  {
    id: 'content-and-uploads',
    title: 'User content and uploads',
    content: (
      <>
        <p>
          You are responsible for content you post or upload. Only share material you created or
          have permission to use, and credit sources and collaborators appropriately. Do not assume
          that material available online is free to reuse.
        </p>
        <p>
          Content may be visible to other members or the public depending on where it is posted.
          Authorized club administrators may review, restrict, or remove content that violates these
          terms, creates a safety concern, or is no longer appropriate. Removal does not guarantee
          that copies made by other users will disappear.
        </p>
      </>
    ),
  },
  {
    id: 'activities-and-certificates',
    title: 'Events, projects, learning, and certificates',
    content: (
      <>
        <p>
          Activity listings explain the available requirements, deadlines, capacity, and
          participation steps. Registering does not guarantee attendance, a project place, academic
          credit, employment, or an award. Follow the instructions provided by the activity
          organizers.
        </p>
        <p>
          Certificates are issued for recorded club participation and may be revoked if issued in
          error or if the underlying record is invalid. Do not alter, forge, or misrepresent a
          certificate. Anyone can check a code through the{' '}
          <Link to="/verify-certificate">certificate verification page</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'moderation-and-enforcement',
    title: 'Moderation and account action',
    content: (
      <>
        <p>
          Authorized administrators may investigate reports, remove content, restrict features,
          suspend access, or close accounts when needed to protect the community or enforce these
          terms. Serious concerns may also be referred to the appropriate university channel.
        </p>
        <p>
          Where practical, the club may explain an action and allow a member to respond. Enforcement
          decisions depend on the circumstances; no particular outcome is guaranteed. If you believe
          an action was made in error, <Link to="/contact">contact SPEC</Link> with relevant
          details.
        </p>
      </>
    ),
  },
  {
    id: 'external-resources-and-disclaimers',
    title: 'External resources and disclaimers',
    content: (
      <>
        <p>
          The portal may link to third-party websites, tools, repositories, or learning resources.
          Their content and practices are controlled by their owners, and a link is not an official
          endorsement. Review the relevant terms and protect your credentials before using an
          external service.
        </p>
        <p>
          Club resources are provided on a student-led, best-effort basis. SPEC does not promise
          that every resource will be available, error-free, suitable for a particular purpose, or
          lead to a specific academic or professional outcome.
        </p>
      </>
    ),
  },
  {
    id: 'changes-and-questions',
    title: 'Changes and questions',
    content: (
      <>
        <p>
          These terms may change as the portal and club activities develop. The current version is
          the version published on this page. For questions about an activity, account, or
          moderation decision, use the <Link to="/contact">contact page</Link> or speak with an
          identified club administrator.
        </p>
      </>
    ),
  },
];

const accessibilitySections: LegalSection[] = [
  {
    id: 'our-commitment',
    title: 'Our accessibility commitment',
    content: (
      <>
        <p>
          SPEC wants students with different abilities, devices, and access needs to be able to
          participate in club life. We work toward the principles of WCAG 2.2 Level AA and treat
          accessibility as an ongoing part of designing and maintaining the portal.
        </p>
        <p>
          The portal has not been represented as independently audited for full conformance. We
          welcome reports that help us identify barriers and improve the experience.
        </p>
      </>
    ),
  },
  {
    id: 'portal-features',
    title: 'Accessibility features in the portal',
    content: (
      <>
        <ul>
          <li>
            Keyboard-operable navigation, forms, buttons, menus, and certificate verification.
          </li>
          <li>A skip-to-content link and visible keyboard focus indicators.</li>
          <li>
            Semantic page headings, labelled form fields, and text descriptions for form errors.
          </li>
          <li>
            Light and dark themes that use shared foreground, background, and status color tokens.
          </li>
          <li>
            Responsive layouts that reflow on narrow screens and support browser text resizing.
          </li>
          <li>
            Alternative text or initials fallbacks for leadership photos and other meaningful
            images.
          </li>
          <li>
            Status messages for loading, contact submission, and certificate verification results.
          </li>
          <li>Reduced-motion support for visitors who prefer less animation.</li>
        </ul>
        <p>
          The appearance control in the site header lets you switch themes. Your browser or
          operating system settings remain the primary way to control zoom, text size, and motion
          preferences.
        </p>
      </>
    ),
  },
  {
    id: 'known-limitations',
    title: 'Content and third-party limitations',
    content: (
      <>
        <p>
          Accessibility can be affected by content outside the portal’s direct control, including
          uploaded documents, external learning resources, embedded media, and linked university or
          third-party systems. A student-uploaded file may not have an accessible text equivalent.
        </p>
        <p>
          Some older content or newly added features may still need accessibility review. If a page,
          form, or document prevents you from completing a task, contact us so we can look for an
          alternative way to help.
        </p>
      </>
    ),
  },
  {
    id: 'report-a-barrier',
    title: 'Report an accessibility barrier',
    content: (
      <>
        <p>
          Use the <Link to="/contact">contact page</Link> and choose a clear subject such as
          “Accessibility issue.” Where possible, include:
        </p>
        <ul>
          <li>the page address or page name;</li>
          <li>the task you were trying to complete and what happened;</li>
          <li>your device, browser, and any assistive technology you use;</li>
          <li>
            whether the issue also appears with keyboard-only use or at a different zoom level.
          </li>
        </ul>
        <p>
          You do not need to disclose a diagnosis or other sensitive medical information. Please do
          not include passwords, verification codes, or private student records.
        </p>
      </>
    ),
  },
  {
    id: 'alternative-access',
    title: 'Alternative access and support',
    content: (
      <>
        <p>
          If a portal feature is not accessible to you, contact SPEC to discuss another way to
          receive club information or complete the relevant task. For example, an administrator may
          be able to help with event registration, learning materials, or account information.
        </p>
        <p>
          Members can also review account and profile options from{' '}
          <Link to="/app/settings">account settings</Link>. If you are signed out,{' '}
          <Link to="/login">sign in</Link> first.
        </p>
      </>
    ),
  },
  {
    id: 'continuous-improvement',
    title: 'Continuous improvement',
    content: (
      <>
        <p>
          We aim to include accessibility checks when pages and forms are added or changed, and to
          prioritize fixes that block essential tasks. Feedback from disabled students and other
          users is an important part of that work.
        </p>
        <p>
          Related information is available in the <Link to="/privacy">privacy notice</Link> and{' '}
          <Link to="/terms">terms of use</Link>.
        </p>
      </>
    ),
  },
];

const pageContent: Record<string, LegalPageContent> = {
  '/privacy': {
    title: 'Privacy notice',
    description:
      'How SPEC handles account details, member data, uploads, contact enquiries, cookies, and account deletion.',
    introduction:
      'This notice explains how the student-led SPEC portal handles information. It applies to the portal, not to every service operated independently by Jimma University or a third party.',
    sections: privacySections,
  },
  '/terms': {
    title: 'Terms of use',
    description:
      'Expectations for accounts, acceptable use, uploads, club activities, certificates, and moderation in the SPEC portal.',
    introduction:
      'These terms help keep SPEC’s student-led community useful, respectful, and safe. Please read them before creating an account or contributing content.',
    sections: termsSections,
  },
  '/accessibility': {
    title: 'Accessibility',
    description:
      'SPEC’s accessibility commitment, portal features, known limitations, and how to report an accessibility barrier.',
    introduction:
      'Everyone should be able to find information and take part in club activities. This page describes our approach and how to ask for help.',
    sections: accessibilitySections,
  },
};

const legalNavigation = [
  { to: '/privacy', label: 'Privacy', icon: ShieldCheck },
  { to: '/terms', label: 'Terms', icon: Scale },
  { to: '/accessibility', label: 'Accessibility', icon: Accessibility },
];

function LegalBody({ section }: { section: LegalSection }) {
  return (
    <section id={section.id} className="scroll-mt-28 py-7 first:pt-0 last:pb-0">
      <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
        {section.title}
      </h2>
      <div className="mt-3 space-y-4 text-sm leading-7 text-muted-foreground [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-foreground [&_li]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {section.content}
      </div>
    </section>
  );
}

export default function LegalPage() {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  const page = pageContent[normalizedPath] || pageContent['/privacy'];
  const PageIcon =
    normalizedPath === '/terms'
      ? Scale
      : normalizedPath === '/accessibility'
        ? Accessibility
        : FileText;

  return (
    <>
      <Seo title={page.title} description={page.description} noIndex={false} />

      <div className="container-page py-10 sm:py-14">
        <PageHeader
          eyebrow="Portal guidelines"
          title={page.title}
          description={page.introduction}
          actions={
            <ButtonLink to="/contact">
              <HeartHandshake className="size-4" aria-hidden="true" /> Ask a question
            </ButtonLink>
          }
        />

        <div className="grid items-start gap-7 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-28">
            <nav aria-label="Legal pages" className="surface p-3">
              <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                On this site
              </p>
              <div className="space-y-1">
                {legalNavigation.map(({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    aria-current={normalizedPath === to ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      normalizedPath === to
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" /> {label}
                  </Link>
                ))}
              </div>
            </nav>

            <nav aria-label={`${page.title} sections`} className="mt-5 hidden px-3 lg:block">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                In this notice
              </p>
              <ul className="mt-3 space-y-1 border-l border-border">
                {page.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="-ml-px block border-l border-transparent py-1.5 pl-4 text-sm leading-snug text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <Card className="min-w-0 p-6 sm:p-9">
            <div className="flex items-start gap-4 border-b border-border pb-7">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <PageIcon className="size-5" aria-hidden="true" />
              </span>
              <p className="text-sm leading-7 text-muted-foreground">{page.introduction}</p>
            </div>
            <div className="mt-7 divide-y divide-border">
              {page.sections.map((section) => (
                <LegalBody key={section.id} section={section} />
              ))}
            </div>
            <div className="mt-8 rounded-xl border border-border bg-muted/40 p-5">
              <h2 className="font-display text-lg font-semibold">Need help with this notice?</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Contact SPEC for questions about your data, your account, community rules, or an
                accessibility barrier. University policies and applicable law continue to apply.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <ButtonLink to="/contact">Contact SPEC</ButtonLink>
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-xl px-3 text-sm font-semibold text-primary hover:underline"
                >
                  Create an account
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function ButtonLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-5 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-accent"
    >
      {children}
    </Link>
  );
}
