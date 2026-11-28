import { Prisma } from '@prisma/client';
import { afterAll, beforeEach } from 'vitest';
import { prisma } from '../src/db';

const tables = Prisma.dmmf.datamodel.models
  .map((model) => `"${model.dbName ?? model.name}"`)
  .join(', ');

beforeEach(async () => {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
});

afterAll(async () => {
  await prisma.$disconnect();
});
