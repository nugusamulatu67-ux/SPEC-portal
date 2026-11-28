import { randomBytes } from 'node:crypto';

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'item';
}

export async function uniqueSlug(
  base: string,
  exists: (slug: string) => Promise<boolean>,
): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let suffix = 2;
  while (await exists(candidate)) {
    candidate = `${root}-${suffix}`;
    suffix += 1;
    if (suffix > 200) {
      candidate = `${root}-${randomBytes(3).toString('hex')}`;
      break;
    }
  }
  return candidate;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCertificateCode(): string {
  const bytes = randomBytes(8);
  let text = '';
  for (let i = 0; i < 8; i += 1) {
    text += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return `SPEC-${text.slice(0, 4)}-${text.slice(4)}`;
}
