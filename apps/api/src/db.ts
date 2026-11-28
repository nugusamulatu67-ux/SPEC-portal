import { Prisma, PrismaClient } from '@prisma/client';
import { config } from './config';

export const prisma = new PrismaClient({
  log: config.isDevelopment ? ['warn', 'error'] : ['error'],
});

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;
export type DbClient = Db | Tx;
