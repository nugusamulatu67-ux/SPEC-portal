import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config';
import { logger } from '../logger';

let transporter: Transporter | null = null;

if (config.email.configured) {
  transporter = nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: config.email.secure,
    requireTLS: config.isProduction && !config.email.secure,
    auth: config.email.user ? { user: config.email.user, pass: config.email.pass } : undefined,
  });
}

export interface MailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(input: MailInput): Promise<boolean> {
  if (!transporter) {
    logger.warn(
      { to: input.to, subject: input.subject },
      'SMTP is not configured; email was not sent',
    );
    if (!config.isProduction) {
      logger.info({ body: input.text }, '[development email]');
    }
    return false;
  }

  try {
    await transporter.sendMail({
      from: config.email.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html ?? emailLayout(input.subject, input.text),
    });
    return true;
  } catch (error) {
    logger.error({ err: error, to: input.to }, 'Failed to send email');
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function emailLayout(
  title: string,
  body: string,
  cta?: { label: string; url: string },
): string {
  const paragraphs = body
    .split('\n')
    .filter(Boolean)
    .map(
      (line) => `<p style="margin:0 0 14px;line-height:1.6;color:#334155">${escapeHtml(line)}</p>`,
    )
    .join('');

  const button = cta
    ? `<p style="margin:26px 0"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">${escapeHtml(cta.label)}</a></p>
       <p style="margin:0;font-size:12px;color:#64748b;word-break:break-all">Or copy this link: ${escapeHtml(cta.url)}</p>`
    : '';

  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Inter,Arial,sans-serif;padding:28px">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;border:1px solid #e2e8f0">
      <p style="margin:0 0 8px;font-size:13px;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;font-weight:700">SPEC</p>
      <h1 style="margin:0 0 20px;font-size:22px;color:#0f172a">${escapeHtml(title)}</h1>
      ${paragraphs}
      ${button}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:26px 0 16px" />
      <p style="margin:0;font-size:12px;color:#94a3b8">Software Programming and Engineering Club · Jimma Institute of Technology</p>
    </div>
  </body></html>`;
}

export function verificationEmail(fullName: string, link: string): MailInput {
  return {
    to: '',
    subject: 'Verify your SPEC account',
    text: `Hi ${fullName},\n\nWelcome to SPEC. Verify your email address to activate your account:\n${link}\n\nThis link expires in 24 hours. If you did not create an account, you can ignore this email.`,
    html: emailLayout(
      'Verify your email',
      `Hi ${fullName},\nWelcome to SPEC. Verify your email address to activate your account.\nThis link expires in 24 hours.`,
      { label: 'Verify email', url: link },
    ),
  };
}

export function passwordResetEmail(fullName: string, link: string): MailInput {
  return {
    to: '',
    subject: 'Reset your SPEC password',
    text: `Hi ${fullName},\n\nWe received a request to reset your password:\n${link}\n\nThis link expires in 1 hour. If you did not request a reset, you can ignore this email.`,
    html: emailLayout(
      'Reset your password',
      `Hi ${fullName},\nWe received a request to reset your password. This link expires in 1 hour.\nIf you did not request a reset, you can ignore this email.`,
      { label: 'Reset password', url: link },
    ),
  };
}
