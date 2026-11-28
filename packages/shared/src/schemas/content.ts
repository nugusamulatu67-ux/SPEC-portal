import { z } from 'zod';
import { ANNOUNCEMENT_VISIBILITIES, ROLES } from '../enums';
import { emailSchema, idSchema, optionalUrlSchema, paginationQuerySchema } from './common';

const announcementBase = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(20000),
  visibility: z.enum(ANNOUNCEMENT_VISIBILITIES).default('MEMBERS'),
  roles: z.array(z.enum(ROLES)).max(4).default([]),
  pinned: z.boolean().default(false),
  published: z.boolean().default(false),
});

export const createAnnouncementSchema = announcementBase.superRefine((value, ctx) => {
  if (value.visibility === 'ROLES' && value.roles.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['roles'],
      message: 'Select at least one role',
    });
  }
});

export const updateAnnouncementSchema = announcementBase.partial();

export const announcementQuerySchema = paginationQuerySchema;

export const leadershipSchema = z.object({
  name: z.string().trim().min(2).max(120),
  position: z.string().trim().min(2).max(120),
  photoUrl: optionalUrlSchema,
  bio: z.string().trim().max(2000).optional().or(z.literal('')),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  githubUrl: optionalUrlSchema,
  linkedinUrl: optionalUrlSchema,
  userId: idSchema.nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  published: z.boolean().default(true),
});

export const leadershipUpdateSchema = leadershipSchema.partial();

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10, 'Add a little more detail').max(3000),
  website: z.string().max(0).optional().or(z.literal('')),
});

export const contactQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['NEW', 'READ', 'ARCHIVED']).default('NEW'),
});

export const contactStatusSchema = z.object({
  status: z.enum(['NEW', 'READ', 'ARCHIVED']),
});

export const issueCertificateSchema = z.object({
  userId: idSchema,
  activity: z.string().trim().min(3).max(160),
  recipientName: z.string().trim().min(2).max(120).optional(),
  issuerName: z.string().trim().max(160).optional(),
  issuerRole: z.string().trim().max(160).optional(),
});

export const certificateQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
});

export const certificateVerifySchema = z.object({
  code: z.string().trim().min(4).max(40),
});

export interface SettingsFieldDefinition {
  key: string;
  label: string;
  group: string;
  multiline: boolean;
  placeholder?: string;
  defaultValue: string;
}

export const SETTINGS_DEFINITIONS: SettingsFieldDefinition[] = [
  {
    key: 'hero.eyebrow',
    label: 'Hero eyebrow',
    group: 'Home page',
    multiline: false,
    defaultValue: 'Software Programming and Engineering Club',
  },
  {
    key: 'hero.headline',
    label: 'Hero headline',
    group: 'Home page',
    multiline: false,
    defaultValue: "Where Future Software Engineers Build What's Next.",
  },
  {
    key: 'hero.subheadline',
    label: 'Hero subheadline',
    group: 'Home page',
    multiline: true,
    defaultValue:
      'Learn, build, collaborate, and innovate with the Software Programming and Engineering Club at Jimma Institute of Technology.',
  },
  {
    key: 'about.mission',
    label: 'Mission',
    group: 'About page',
    multiline: true,
    defaultValue:
      'SPEC’s official mission statement has not been published yet. Club leadership can add the approved mission here from the admin dashboard.',
  },
  {
    key: 'about.vision',
    label: 'Vision',
    group: 'About page',
    multiline: true,
    defaultValue:
      'SPEC’s official vision statement has not been published yet. Club leadership can add the approved vision here from the admin dashboard.',
  },
  {
    key: 'about.history',
    label: 'Club history',
    group: 'About page',
    multiline: true,
    defaultValue:
      'The history of SPEC will be published here once it is confirmed by club leadership.',
  },
  {
    key: 'about.objectives',
    label: 'Objectives',
    group: 'About page',
    multiline: true,
    defaultValue:
      'Objective statements are maintained by club leadership. Add the approved objectives from the admin dashboard.',
  },
  {
    key: 'about.focus',
    label: 'Areas of focus',
    group: 'About page',
    multiline: true,
    defaultValue:
      'Workshops, collaborative software projects, hackathons, mentorship, and a welcoming technology community.',
  },
  {
    key: 'about.howItWorks',
    label: 'How the club works',
    group: 'About page',
    multiline: true,
    defaultValue:
      'Club operations, meeting cadence, and team structure will be documented here by club leadership.',
  },
  {
    key: 'about.benefits',
    label: 'Membership benefits',
    group: 'About page',
    multiline: true,
    defaultValue:
      'Members can join learning tracks, events, and project teams. Club leadership maintains the full list of benefits.',
  },
  {
    key: 'about.leadershipStructure',
    label: 'Leadership structure',
    group: 'About page',
    multiline: true,
    defaultValue:
      'Leadership roles and responsibilities are managed by club administration and shown on the Team page.',
  },
  {
    key: 'contact.email',
    label: 'Contact email',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'contact.phone',
    label: 'Contact phone',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'contact.address',
    label: 'Address',
    group: 'Contact & social',
    multiline: true,
    defaultValue: '',
  },
  {
    key: 'contact.campus',
    label: 'Campus information',
    group: 'Contact & social',
    multiline: true,
    defaultValue: '',
  },
  {
    key: 'contact.hours',
    label: 'Office hours',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'social.github',
    label: 'GitHub URL',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'social.linkedin',
    label: 'LinkedIn URL',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'social.instagram',
    label: 'Instagram URL',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'social.telegram',
    label: 'Telegram URL',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'social.x',
    label: 'X (Twitter) URL',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'social.youtube',
    label: 'YouTube URL',
    group: 'Contact & social',
    multiline: false,
    defaultValue: '',
  },
  {
    key: 'site.institution',
    label: 'Institution',
    group: 'Site',
    multiline: false,
    defaultValue: 'Jimma Institute of Technology, Jimma University',
  },
  {
    key: 'site.location',
    label: 'Location',
    group: 'Site',
    multiline: false,
    defaultValue: 'Jimma, Ethiopia',
  },
  {
    key: 'site.footerNote',
    label: 'Footer note',
    group: 'Site',
    multiline: true,
    defaultValue: '',
  },
  {
    key: 'seo.description',
    label: 'Default meta description',
    group: 'Site',
    multiline: true,
    defaultValue:
      'The Software Programming and Engineering Club at Jimma Institute of Technology: learn, build, collaborate, and innovate.',
  },
  {
    key: 'certificates.issuerName',
    label: 'Certificate issuer name',
    group: 'Certificates',
    multiline: false,
    defaultValue: 'Software Programming and Engineering Club (SPEC)',
  },
  {
    key: 'certificates.issuerRole',
    label: 'Certificate issuer role',
    group: 'Certificates',
    multiline: false,
    defaultValue: 'Club Administration',
  },
];

export const SETTING_KEYS = SETTINGS_DEFINITIONS.map((field) => field.key);

export const defaultSettings = (): Record<string, string> =>
  Object.fromEntries(SETTINGS_DEFINITIONS.map((field) => [field.key, field.defaultValue]));

export const settingsUpdateSchema = z.object({
  values: z.record(z.string(), z.string().max(20000)).superRefine((values, ctx) => {
    const allowed = new Set(SETTING_KEYS);
    for (const key of Object.keys(values)) {
      if (!allowed.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Unknown setting: ${key}`,
          path: [key],
        });
      }
    }
  }),
});

export const auditQuerySchema = paginationQuerySchema.extend({
  action: z.string().trim().max(80).optional(),
});

export const reportRangeSchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
});
