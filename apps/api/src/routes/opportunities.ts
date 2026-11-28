import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  buildPageMeta,
  createOpportunitySchema,
  opportunityQuerySchema,
  updateOpportunitySchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput } from '../lib/http';
import { notFound } from '../lib/errors';
import { isStaff, requireMember, requirePermission } from '../middleware/session';
import { uniqueSlug } from '../lib/identifiers';
import { writeAudit } from '../lib/audit';

export const opportunitiesRouter = Router();
export const adminOpportunitiesRouter = Router();

function serializeOpportunity(
  opportunity: Prisma.OpportunityGetPayload<Record<string, never>>,
  bookmarked: boolean,
) {
  return {
    id: opportunity.id,
    slug: opportunity.slug,
    title: opportunity.title,
    organization: opportunity.organization,
    description: opportunity.description,
    eligibility: opportunity.eligibility,
    deadline: opportunity.deadline?.toISOString() ?? null,
    url: opportunity.url,
    category: opportunity.category,
    status: opportunity.status,
    createdAt: opportunity.createdAt.toISOString(),
    bookmarked,
  };
}

opportunitiesRouter.get(
  '/',
  requireMember,
  asyncHandler(async (req, res) => {
    const query = parseInput(opportunityQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const staff = isStaff(req.auth!);

    const bookmarkFilter = query.bookmarked
      ? { bookmarks: { some: { userId: req.auth!.userId } } }
      : {};

    const where: Prisma.OpportunityWhereInput = {
      ...(staff && query.status ? { status: query.status } : {}),
      ...(staff ? {} : { status: 'PUBLISHED' }),
      ...(query.category ? { category: query.category } : {}),
      ...bookmarkFilter,
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { organization: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, opportunities] = await Promise.all([
      prisma.opportunity.count({ where }),
      prisma.opportunity.findMany({
        where,
        orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
    ]);

    const bookmarks = await prisma.opportunityBookmark.findMany({
      where: {
        userId: req.auth!.userId,
        opportunityId: { in: opportunities.map((item) => item.id) },
      },
      select: { opportunityId: true },
    });
    const bookmarked = new Set(bookmarks.map((bookmark) => bookmark.opportunityId));

    res.json({
      data: opportunities.map((opportunity) =>
        serializeOpportunity(opportunity, bookmarked.has(opportunity.id)),
      ),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

opportunitiesRouter.get(
  '/:opportunityId',
  requireMember,
  asyncHandler(async (req, res) => {
    const opportunity = await prisma.opportunity.findFirst({
      where: { OR: [{ id: req.params.opportunityId }, { slug: req.params.opportunityId }] },
    });
    if (!opportunity) throw notFound('Opportunity not found.');
    if (opportunity.status !== 'PUBLISHED' && !isStaff(req.auth!)) {
      throw notFound('Opportunity not found.');
    }
    const bookmark = await prisma.opportunityBookmark.findUnique({
      where: { userId_opportunityId: { userId: req.auth!.userId, opportunityId: opportunity.id } },
    });
    res.json({ data: serializeOpportunity(opportunity, Boolean(bookmark)) });
  }),
);

opportunitiesRouter.post(
  '/:opportunityId/bookmark',
  requireMember,
  asyncHandler(async (req, res) => {
    const opportunity = await prisma.opportunity.findFirst({
      where: { OR: [{ id: req.params.opportunityId }, { slug: req.params.opportunityId }] },
    });
    if (!opportunity) throw notFound('Opportunity not found.');
    if (opportunity.status !== 'PUBLISHED' && !isStaff(req.auth!)) {
      throw notFound('Opportunity not found.');
    }

    const existing = await prisma.opportunityBookmark.findUnique({
      where: { userId_opportunityId: { userId: req.auth!.userId, opportunityId: opportunity.id } },
    });

    if (existing) {
      await prisma.opportunityBookmark.delete({ where: { id: existing.id } });
      return res.json({ data: { bookmarked: false, message: 'Bookmark removed.' } });
    }

    await prisma.opportunityBookmark.create({
      data: { userId: req.auth!.userId, opportunityId: opportunity.id },
    });
    res.json({ data: { bookmarked: true, message: 'Opportunity saved.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin opportunities                                                 */
/* ------------------------------------------------------------------ */

adminOpportunitiesRouter.get(
  '/',
  requirePermission('opportunities:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(opportunityQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.OpportunityWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { organization: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, opportunities] = await Promise.all([
      prisma.opportunity.count({ where }),
      prisma.opportunity.findMany({
        where,
        include: { _count: { select: { bookmarks: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: opportunities.map((opportunity) => ({
        ...serializeOpportunity(opportunity, false),
        bookmarkCount: opportunity._count.bookmarks,
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminOpportunitiesRouter.post(
  '/',
  requirePermission('opportunities:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(createOpportunitySchema, req.body);
    const slug =
      data.slug ??
      (await uniqueSlug(data.title, async (candidate) => {
        const existing = await prisma.opportunity.findUnique({
          where: { slug: candidate },
          select: { id: true },
        });
        return Boolean(existing);
      }));

    const opportunity = await prisma.opportunity.create({
      data: {
        slug,
        title: data.title,
        organization: data.organization,
        description: data.description,
        eligibility: data.eligibility || null,
        deadline: data.deadline ? new Date(data.deadline) : null,
        url: data.url,
        category: data.category,
        status: data.status,
        createdById: req.auth!.userId,
      },
    });

    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'opportunity.created',
      targetType: 'Opportunity',
      targetId: opportunity.id,
      metadata: { title: opportunity.title },
      req,
    });

    res.status(201).json({
      data: { id: opportunity.id, slug: opportunity.slug, message: 'Opportunity created.' },
    });
  }),
);

adminOpportunitiesRouter.patch(
  '/:opportunityId',
  requirePermission('opportunities:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(updateOpportunitySchema, req.body);
    const opportunity = await prisma.opportunity.findFirst({
      where: { OR: [{ id: req.params.opportunityId }, { slug: req.params.opportunityId }] },
    });
    if (!opportunity) throw notFound('Opportunity not found.');

    await prisma.opportunity.update({
      where: { id: opportunity.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.slug !== undefined && data.slug ? { slug: data.slug } : {}),
        ...(data.organization !== undefined ? { organization: data.organization } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.eligibility !== undefined ? { eligibility: data.eligibility || null } : {}),
        ...(data.deadline !== undefined
          ? { deadline: data.deadline ? new Date(data.deadline) : null }
          : {}),
        ...(data.url !== undefined ? { url: data.url } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });

    res.json({ data: { message: 'Opportunity updated.' } });
  }),
);

adminOpportunitiesRouter.delete(
  '/:opportunityId',
  requirePermission('opportunities:manage'),
  asyncHandler(async (req, res) => {
    const opportunity = await prisma.opportunity.findFirst({
      where: { OR: [{ id: req.params.opportunityId }, { slug: req.params.opportunityId }] },
    });
    if (!opportunity) throw notFound('Opportunity not found.');
    await prisma.opportunity.delete({ where: { id: opportunity.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'opportunity.deleted',
      targetType: 'Opportunity',
      targetId: opportunity.id,
      metadata: { title: opportunity.title },
      req,
    });
    res.json({ data: { message: 'Opportunity deleted.' } });
  }),
);
