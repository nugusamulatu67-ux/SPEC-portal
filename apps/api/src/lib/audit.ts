import type { Request } from 'express';
import { createHash } from 'node:crypto';
import { config } from '../config';
import { logger } from '../logger';
import type { DbClient } from '../db';
import { getIp } from './http';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  req?: Request;
}

function hashIp(ip: string): string {
  return createHash('sha256').update(`${config.session.secret}:${ip}`).digest('hex').slice(0, 32);
}

export async function writeAudit(client: DbClient, entry: AuditEntry): Promise<void> {
  try {
    await client.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata ? (entry.metadata as object) : undefined,
        ipHash: entry.req ? hashIp(getIp(entry.req)) : null,
      },
    });
  } catch (error) {
    logger.error({ err: error, action: entry.action }, 'Failed to write audit log');
  }
}
