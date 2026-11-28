import { defaultSettings } from '@spec/shared';
import type { DbClient } from '../db';
import { prisma } from '../db';

export async function getSettingsMap(client: DbClient = prisma): Promise<Record<string, string>> {
  const rows = await client.clubSetting.findMany({ select: { key: true, value: true } });
  return {
    ...defaultSettings(),
    ...Object.fromEntries(rows.map((row) => [row.key, row.value])),
  };
}

export async function getSetting(client: DbClient, key: string): Promise<string> {
  const row = await client.clubSetting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? defaultSettings()[key] ?? '';
}
