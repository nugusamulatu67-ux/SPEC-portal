import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  buildPageMeta,
  completeLessonSchema,
  createTrackSchema,
  learningCategorySchema,
  learningQuerySchema,
  lessonSchema,
  lessonUpdateSchema,
  moduleSchema,
  moduleUpdateSchema,
  resourceSchema,
  resourceUpdateSchema,
  updateTrackSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput } from '../lib/http';
import { conflict, forbidden, notFound } from '../lib/errors';
import { isStaff, requireMember, requirePermission } from '../middleware/session';
import { uniqueSlug } from '../lib/identifiers';
import { writeAudit } from '../lib/audit';
import { ACHIEVEMENT_CODES, awardAchievement } from '../lib/achievements';

export const learningRouter = Router();
export const adminLearningRouter = Router();

const trackInclude = {
  category: { select: { id: true, name: true, slug: true } },
  modules: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      lessons: {
        orderBy: { sortOrder: 'asc' as const },
        select: {
          id: true,
          title: true,
          estimatedMinutes: true,
          sortOrder: true,
          videoUrl: true,
        },
      },
    },
  },
} satisfies Prisma.LearningTrackInclude;

type TrackWithModules = Prisma.LearningTrackGetPayload<{ include: typeof trackInclude }>;

function totalLessons(track: { modules: { lessons: unknown[] }[] }): number {
  return track.modules.reduce((sum, module) => sum + module.lessons.length, 0);
}

function totalMinutes(track: TrackWithModules): number {
  return track.modules.reduce(
    (sum, module) =>
      sum +
      module.lessons.reduce((lessonSum, lesson) => lessonSum + (lesson.estimatedMinutes ?? 0), 0),
    0,
  );
}

async function completionMap(userId: string, lessonIds: string[]): Promise<Set<string>> {
  if (lessonIds.length === 0) return new Set();
  const rows = await prisma.lessonProgress.findMany({
    where: { userId, lessonId: { in: lessonIds }, completedAt: { not: null } },
    select: { lessonId: true },
  });
  return new Set(rows.map((row) => row.lessonId));
}

async function trackProgress(userId: string | undefined, track: TrackWithModules) {
  const lessonIds = track.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id));
  const completed = userId ? await completionMap(userId, lessonIds) : new Set<string>();
  const total = lessonIds.length;
  return {
    totalLessons: total,
    completedLessons: completed.size,
    percent: total === 0 ? 0 : Math.round((completed.size / total) * 100),
    completedLessonIds: [...completed],
  };
}

function serializeTrackSummary(
  track: Prisma.LearningTrackGetPayload<{
    include: { category: true; modules: { include: { lessons: { select: { id: true } } } } };
  }>,
) {
  return {
    id: track.id,
    slug: track.slug,
    title: track.title,
    description: track.description,
    difficulty: track.difficulty,
    prerequisites: track.prerequisites,
    estimatedMinutes: track.estimatedMinutes,
    published: track.published,
    sortOrder: track.sortOrder,
    coverImageUrl: track.coverImageUrl,
    category: track.category,
    moduleCount: track.modules.length,
    lessonCount: totalLessons(track),
  };
}

function serializeTrackDetail(
  track: TrackWithModules,
  progress: Awaited<ReturnType<typeof trackProgress>>,
  locked: boolean,
) {
  return {
    id: track.id,
    slug: track.slug,
    title: track.title,
    description: track.description,
    difficulty: track.difficulty,
    prerequisites: track.prerequisites,
    estimatedMinutes: track.estimatedMinutes ?? totalMinutes(track),
    published: track.published,
    coverImageUrl: track.coverImageUrl,
    category: track.category,
    modules: track.modules.map((module) => ({
      id: module.id,
      title: module.title,
      description: module.description,
      sortOrder: module.sortOrder,
      lessons: module.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        estimatedMinutes: lesson.estimatedMinutes,
        videoUrl: locked ? null : lesson.videoUrl,
        completed: progress.completedLessonIds.includes(lesson.id),
      })),
    })),
    progress: {
      totalLessons: progress.totalLessons,
      completedLessons: progress.completedLessons,
      percent: progress.percent,
    },
    locked,
  };
}

async function findTrackBySlugOrId(idOrSlug: string) {
  return prisma.learningTrack.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: trackInclude,
  });
}

async function loadTrack(idOrSlug: string): Promise<TrackWithModules> {
  const track = await findTrackBySlugOrId(idOrSlug);
  if (!track) throw notFound('Learning track not found.');
  return track;
}

learningRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.learningCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { tracks: { where: { published: true } } } } },
    });
    res.json({
      data: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        trackCount: category._count.tracks,
      })),
    });
  }),
);

learningRouter.get(
  '/tracks',
  asyncHandler(async (req, res) => {
    const query = parseInput(learningQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const staff = req.auth ? isStaff(req.auth) : false;

    const where: Prisma.LearningTrackWhereInput = {
      ...(staff ? {} : { published: true }),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, tracks] = await Promise.all([
      prisma.learningTrack.count({ where }),
      prisma.learningTrack.findMany({
        where,
        include: {
          category: true,
          modules: { include: { lessons: { select: { id: true } } } },
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        skip,
        take,
      }),
    ]);

    res.json({
      data: tracks.map(serializeTrackSummary),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

learningRouter.get(
  '/tracks/:trackId',
  asyncHandler(async (req, res) => {
    const track = await loadTrack(req.params.trackId);
    const staff = req.auth ? isStaff(req.auth) : false;
    if (!track.published && !staff) throw notFound('Learning track not found.');

    const memberView = Boolean(req.auth && (req.auth.membershipStatus === 'APPROVED' || staff));
    const progress = await trackProgress(memberView ? req.auth!.userId : undefined, track);

    res.json({ data: serializeTrackDetail(track, progress, !memberView) });
  }),
);

learningRouter.get(
  '/tracks/:trackId/lessons/:lessonId',
  requireMember,
  asyncHandler(async (req, res) => {
    const track = await loadTrack(req.params.trackId);
    const staff = isStaff(req.auth!);
    if (!track.published && !staff) throw notFound('Learning track not found.');

    const module = track.modules.find((item) =>
      item.lessons.some((lesson) => lesson.id === req.params.lessonId),
    );
    const lesson = module?.lessons.find((item) => item.id === req.params.lessonId);
    if (!module || !lesson) throw notFound('Lesson not found.');

    const [fullLesson, progress] = await Promise.all([
      prisma.lesson.findUnique({
        where: { id: lesson.id },
        select: {
          id: true,
          title: true,
          contentMarkdown: true,
          videoUrl: true,
          estimatedMinutes: true,
          sortOrder: true,
        },
      }),
      prisma.lessonProgress.findUnique({
        where: { userId_lessonId: { userId: req.auth!.userId, lessonId: lesson.id } },
      }),
    ]);

    res.json({
      data: {
        ...fullLesson!,
        module: { id: module.id, title: module.title },
        track: { id: track.id, slug: track.slug, title: track.title },
        completed: Boolean(progress?.completedAt),
        completedAt: progress?.completedAt?.toISOString() ?? null,
      },
    });
  }),
);

learningRouter.post(
  '/lessons/:lessonId/progress',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(completeLessonSchema, req.body);
    const lesson = await prisma.lesson.findUnique({
      where: { id: req.params.lessonId },
      include: { module: { include: { track: { select: { id: true, published: true } } } } },
    });
    if (!lesson) throw notFound('Lesson not found.');
    if (!lesson.module.track.published && !isStaff(req.auth!)) {
      throw forbidden('This lesson is not published yet.');
    }

    const userId = req.auth!.userId;
    if (data.completed) {
      await prisma.$transaction(async (tx) => {
        await tx.lessonProgress.upsert({
          where: { userId_lessonId: { userId, lessonId: lesson.id } },
          create: { userId, lessonId: lesson.id, completedAt: new Date() },
          update: { completedAt: new Date() },
        });
        await awardAchievement(tx, userId, ACHIEVEMENT_CODES.FIRST_LESSON, lesson.title);
      });
    } else {
      await prisma.lessonProgress.updateMany({
        where: { userId, lessonId: lesson.id },
        data: { completedAt: null },
      });
    }

    const track = await loadTrack(lesson.module.track.id);
    const progress = await trackProgress(userId, track);

    res.json({
      data: {
        completed: data.completed,
        progress: {
          totalLessons: progress.totalLessons,
          completedLessons: progress.completedLessons,
          percent: progress.percent,
        },
      },
    });
  }),
);

learningRouter.get(
  '/resources',
  requireMember,
  asyncHandler(async (req, res) => {
    const query = parseInput(learningQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const staff = isStaff(req.auth!);

    const where: Prisma.LearningResourceWhereInput = {
      ...(staff ? {} : { published: true }),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, resources] = await Promise.all([
      prisma.learningResource.count({ where }),
      prisma.learningResource.findMany({
        where,
        include: { track: { select: { id: true, slug: true, title: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: resources.map((resource) => ({
        id: resource.id,
        title: resource.title,
        description: resource.description,
        url: resource.url,
        type: resource.type,
        category: resource.category,
        published: resource.published,
        track: resource.track,
        createdAt: resource.createdAt.toISOString(),
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: categories                                                   */
/* ------------------------------------------------------------------ */

adminLearningRouter.get(
  '/categories',
  requirePermission('learning:manage'),
  asyncHandler(async (_req, res) => {
    const categories = await prisma.learningCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { tracks: true } } },
    });
    res.json({
      data: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        sortOrder: category.sortOrder,
        trackCount: category._count.tracks,
      })),
    });
  }),
);

adminLearningRouter.post(
  '/categories',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(learningCategorySchema, req.body);
    const slug = await uniqueSlug(data.name, async (candidate) => {
      const existing = await prisma.learningCategory.findFirst({
        where: { OR: [{ slug: candidate }, { name: data.name }] },
        select: { id: true },
      });
      return Boolean(existing);
    });
    const category = await prisma.learningCategory.create({
      data: {
        name: data.name,
        slug,
        description: data.description || null,
        sortOrder: data.sortOrder ?? 0,
      },
    });
    res.status(201).json({ data: { id: category.id, message: 'Category created.' } });
  }),
);

adminLearningRouter.patch(
  '/categories/:categoryId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(learningCategorySchema.partial(), req.body);
    const category = await prisma.learningCategory.findUnique({
      where: { id: req.params.categoryId },
    });
    if (!category) throw notFound('Category not found.');

    await prisma.learningCategory.update({
      where: { id: category.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });
    res.json({ data: { message: 'Category updated.' } });
  }),
);

adminLearningRouter.delete(
  '/categories/:categoryId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const category = await prisma.learningCategory.findUnique({
      where: { id: req.params.categoryId },
      include: { _count: { select: { tracks: true } } },
    });
    if (!category) throw notFound('Category not found.');
    if (category._count.tracks > 0) {
      throw conflict(
        'Move or delete the tracks in this category before removing it.',
        'CATEGORY_IN_USE',
      );
    }
    await prisma.learningCategory.delete({ where: { id: category.id } });
    res.json({ data: { message: 'Category deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: tracks                                                       */
/* ------------------------------------------------------------------ */

adminLearningRouter.get(
  '/tracks',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(learningQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.LearningTrackWhereInput = {
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
    };

    const [total, tracks] = await Promise.all([
      prisma.learningTrack.count({ where }),
      prisma.learningTrack.findMany({
        where,
        include: { category: true, modules: { include: { lessons: { select: { id: true } } } } },
        orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
        skip,
        take,
      }),
    ]);

    res.json({
      data: tracks.map(serializeTrackSummary),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminLearningRouter.get(
  '/tracks/:trackId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const track = await loadTrack(req.params.trackId);
    const progress = await trackProgress(undefined, track);
    const detail = serializeTrackDetail(track, progress, false);

    const lessons = await prisma.lesson.findMany({
      where: { module: { trackId: track.id } },
      select: { id: true, contentMarkdown: true },
    });
    const contentById = new Map(lessons.map((lesson) => [lesson.id, lesson.contentMarkdown]));

    res.json({
      data: {
        ...detail,
        modules: detail.modules.map((module) => ({
          ...module,
          lessons: module.lessons.map((lesson) => ({
            ...lesson,
            contentMarkdown: contentById.get(lesson.id) ?? '',
          })),
        })),
      },
    });
  }),
);

adminLearningRouter.post(
  '/tracks',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(createTrackSchema, req.body);
    const category = await prisma.learningCategory.findUnique({ where: { id: data.categoryId } });
    if (!category) throw conflict('Select a valid learning category.', 'INVALID_CATEGORY');

    const slug =
      data.slug ??
      (await uniqueSlug(data.title, async (candidate) => {
        const existing = await prisma.learningTrack.findUnique({
          where: { slug: candidate },
          select: { id: true },
        });
        return Boolean(existing);
      }));

    const track = await prisma.learningTrack.create({
      data: {
        slug,
        title: data.title,
        description: data.description,
        categoryId: data.categoryId,
        difficulty: data.difficulty,
        prerequisites: data.prerequisites || null,
        estimatedMinutes: data.estimatedMinutes ?? null,
        published: data.published,
        sortOrder: data.sortOrder ?? 0,
        coverImageUrl: data.coverImageUrl ?? null,
      },
    });

    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'learning.track.created',
      targetType: 'LearningTrack',
      targetId: track.id,
      metadata: { title: track.title },
      req,
    });

    res.status(201).json({ data: { id: track.id, slug: track.slug, message: 'Track created.' } });
  }),
);

adminLearningRouter.patch(
  '/tracks/:trackId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(updateTrackSchema, req.body);
    const track = await loadTrack(req.params.trackId);

    if (data.categoryId) {
      const category = await prisma.learningCategory.findUnique({ where: { id: data.categoryId } });
      if (!category) throw conflict('Select a valid learning category.', 'INVALID_CATEGORY');
    }

    await prisma.learningTrack.update({
      where: { id: track.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.slug !== undefined && data.slug ? { slug: data.slug } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
        ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
        ...(data.prerequisites !== undefined ? { prerequisites: data.prerequisites || null } : {}),
        ...(data.estimatedMinutes !== undefined
          ? { estimatedMinutes: data.estimatedMinutes ?? null }
          : {}),
        ...(data.published !== undefined ? { published: data.published } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.coverImageUrl !== undefined ? { coverImageUrl: data.coverImageUrl ?? null } : {}),
      },
    });

    res.json({ data: { message: 'Track updated.' } });
  }),
);

adminLearningRouter.delete(
  '/tracks/:trackId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const track = await loadTrack(req.params.trackId);
    await prisma.learningTrack.delete({ where: { id: track.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'learning.track.deleted',
      targetType: 'LearningTrack',
      targetId: track.id,
      metadata: { title: track.title },
      req,
    });
    res.json({ data: { message: 'Track deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: modules and lessons                                          */
/* ------------------------------------------------------------------ */

adminLearningRouter.post(
  '/modules',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(moduleSchema, req.body);
    const track = await prisma.learningTrack.findUnique({ where: { id: data.trackId } });
    if (!track) throw conflict('Select a valid track.', 'INVALID_TRACK');

    const module = await prisma.learningModule.create({
      data: {
        trackId: data.trackId,
        title: data.title,
        description: data.description || null,
        sortOrder: data.sortOrder ?? 0,
      },
    });
    res.status(201).json({ data: { id: module.id, message: 'Module created.' } });
  }),
);

adminLearningRouter.patch(
  '/modules/:moduleId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(moduleUpdateSchema, req.body);
    const module = await prisma.learningModule.findUnique({ where: { id: req.params.moduleId } });
    if (!module) throw notFound('Module not found.');

    if (data.trackId) {
      const track = await prisma.learningTrack.findUnique({ where: { id: data.trackId } });
      if (!track) throw conflict('Select a valid track.', 'INVALID_TRACK');
    }

    await prisma.learningModule.update({
      where: { id: module.id },
      data: {
        ...(data.trackId !== undefined ? { trackId: data.trackId } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });
    res.json({ data: { message: 'Module updated.' } });
  }),
);

adminLearningRouter.delete(
  '/modules/:moduleId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const module = await prisma.learningModule.findUnique({ where: { id: req.params.moduleId } });
    if (!module) throw notFound('Module not found.');
    await prisma.learningModule.delete({ where: { id: module.id } });
    res.json({ data: { message: 'Module deleted.' } });
  }),
);

adminLearningRouter.post(
  '/lessons',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(lessonSchema, req.body);
    const module = await prisma.learningModule.findUnique({ where: { id: data.moduleId } });
    if (!module) throw conflict('Select a valid module.', 'INVALID_MODULE');

    const lesson = await prisma.lesson.create({
      data: {
        moduleId: data.moduleId,
        title: data.title,
        contentMarkdown: data.contentMarkdown,
        videoUrl: data.videoUrl ?? null,
        estimatedMinutes: data.estimatedMinutes ?? null,
        sortOrder: data.sortOrder ?? 0,
      },
    });
    res.status(201).json({ data: { id: lesson.id, message: 'Lesson created.' } });
  }),
);

adminLearningRouter.patch(
  '/lessons/:lessonId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(lessonUpdateSchema, req.body);
    const lesson = await prisma.lesson.findUnique({ where: { id: req.params.lessonId } });
    if (!lesson) throw notFound('Lesson not found.');

    if (data.moduleId) {
      const module = await prisma.learningModule.findUnique({ where: { id: data.moduleId } });
      if (!module) throw conflict('Select a valid module.', 'INVALID_MODULE');
    }

    await prisma.lesson.update({
      where: { id: lesson.id },
      data: {
        ...(data.moduleId !== undefined ? { moduleId: data.moduleId } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.contentMarkdown !== undefined ? { contentMarkdown: data.contentMarkdown } : {}),
        ...(data.videoUrl !== undefined ? { videoUrl: data.videoUrl ?? null } : {}),
        ...(data.estimatedMinutes !== undefined
          ? { estimatedMinutes: data.estimatedMinutes ?? null }
          : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });
    res.json({ data: { message: 'Lesson updated.' } });
  }),
);

adminLearningRouter.delete(
  '/lessons/:lessonId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const lesson = await prisma.lesson.findUnique({ where: { id: req.params.lessonId } });
    if (!lesson) throw notFound('Lesson not found.');
    await prisma.lesson.delete({ where: { id: lesson.id } });
    res.json({ data: { message: 'Lesson deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: resources                                                    */
/* ------------------------------------------------------------------ */

adminLearningRouter.get(
  '/resources',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(learningQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const [total, resources] = await Promise.all([
      prisma.learningResource.count(),
      prisma.learningResource.findMany({
        include: { track: { select: { id: true, slug: true, title: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: resources.map((resource) => ({
        id: resource.id,
        title: resource.title,
        description: resource.description,
        url: resource.url,
        type: resource.type,
        category: resource.category,
        published: resource.published,
        track: resource.track,
        createdAt: resource.createdAt.toISOString(),
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminLearningRouter.post(
  '/resources',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(resourceSchema, req.body);
    if (data.trackId) {
      const track = await prisma.learningTrack.findUnique({ where: { id: data.trackId } });
      if (!track) throw conflict('Select a valid track.', 'INVALID_TRACK');
    }
    const resource = await prisma.learningResource.create({
      data: {
        title: data.title,
        description: data.description || null,
        url: data.url,
        type: data.type,
        category: data.category || null,
        trackId: data.trackId ?? null,
        published: data.published,
        createdById: req.auth!.userId,
      },
    });
    res.status(201).json({ data: { id: resource.id, message: 'Resource created.' } });
  }),
);

adminLearningRouter.patch(
  '/resources/:resourceId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(resourceUpdateSchema, req.body);
    const resource = await prisma.learningResource.findUnique({
      where: { id: req.params.resourceId },
    });
    if (!resource) throw notFound('Resource not found.');

    if (data.trackId) {
      const track = await prisma.learningTrack.findUnique({ where: { id: data.trackId } });
      if (!track) throw conflict('Select a valid track.', 'INVALID_TRACK');
    }

    await prisma.learningResource.update({
      where: { id: resource.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.url !== undefined ? { url: data.url } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.category !== undefined ? { category: data.category || null } : {}),
        ...(data.trackId !== undefined ? { trackId: data.trackId ?? null } : {}),
        ...(data.published !== undefined ? { published: data.published } : {}),
      },
    });
    res.json({ data: { message: 'Resource updated.' } });
  }),
);

adminLearningRouter.delete(
  '/resources/:resourceId',
  requirePermission('learning:manage'),
  asyncHandler(async (req, res) => {
    const resource = await prisma.learningResource.findUnique({
      where: { id: req.params.resourceId },
    });
    if (!resource) throw notFound('Resource not found.');
    await prisma.learningResource.delete({ where: { id: resource.id } });
    res.json({ data: { message: 'Resource deleted.' } });
  }),
);
