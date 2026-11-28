import 'dotenv/config';
import { PrismaClient, type Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { SETTINGS_DEFINITIONS } from '@spec/shared';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'DemoMember!2026';
const DEMO_DOMAIN = 'spec.local';
const isProduction = process.env.NODE_ENV === 'production';

async function seedSettings() {
  for (const field of SETTINGS_DEFINITIONS) {
    await prisma.clubSetting.upsert({
      where: { key: field.key },
      update: {},
      create: { key: field.key, value: field.defaultValue },
    });
  }
}

async function seedReferenceData() {
  const departments = [
    { name: 'Software Engineering', code: 'SWE', sortOrder: 1 },
    { name: 'Computer Science', code: 'CS', sortOrder: 2 },
    { name: 'Information Technology', code: 'IT', sortOrder: 3 },
    { name: 'Information Systems', code: 'IS', sortOrder: 4 },
    { name: 'Electrical and Computer Engineering', code: 'ECE', sortOrder: 5 },
    { name: 'Other', code: 'OTHER', sortOrder: 99 },
  ];
  for (const department of departments) {
    await prisma.department.upsert({
      where: { code: department.code },
      update: { name: department.name, sortOrder: department.sortOrder },
      create: department,
    });
  }

  const years = ['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Alumni'];
  for (const [index, label] of years.entries()) {
    await prisma.academicYear.upsert({
      where: { label },
      update: { sortOrder: index },
      create: { label, sortOrder: index },
    });
  }

  const categories = [
    'Programming fundamentals',
    'Python',
    'JavaScript',
    'TypeScript',
    'C++',
    'Java',
    'Web development',
    'Database systems',
    'Data structures and algorithms',
    'Software engineering',
    'Git and GitHub',
    'Cybersecurity',
    'Artificial intelligence and machine learning',
  ];
  for (const [index, name] of categories.entries()) {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    await prisma.learningCategory.upsert({
      where: { slug },
      update: { name, sortOrder: index },
      create: { name, slug, sortOrder: index },
    });
  }

  const achievements = [
    {
      code: 'FIRST_EVENT_ATTENDED',
      title: 'First event attended',
      description: 'Attended your first SPEC event.',
      icon: 'CalendarCheck',
    },
    {
      code: 'FIRST_LESSON_COMPLETED',
      title: 'First lesson completed',
      description: 'Completed your first learning lesson.',
      icon: 'BookOpenCheck',
    },
    {
      code: 'FIRST_PROJECT_COMPLETED',
      title: 'First project completed',
      description: 'Contributed to a project that reached completion.',
      icon: 'Rocket',
    },
    {
      code: 'HACKATHON_PARTICIPANT',
      title: 'Hackathon participant',
      description: 'Participated in a SPEC hackathon.',
      icon: 'Trophy',
    },
    {
      code: 'WORKSHOP_COMPLETED',
      title: 'Workshop completed',
      description: 'Completed a SPEC workshop.',
      icon: 'GraduationCap',
    },
    {
      code: 'CHALLENGE_ACCEPTED',
      title: 'Challenge accepted',
      description: 'Your programming challenge submission was accepted.',
      icon: 'Code2',
    },
  ];
  for (const achievement of achievements) {
    await prisma.achievement.upsert({
      where: { code: achievement.code },
      update: {
        title: achievement.title,
        description: achievement.description,
        icon: achievement.icon,
      },
      create: achievement,
    });
  }
}

async function seedSuperAdmin() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  const name = process.env.SEED_SUPER_ADMIN_NAME?.trim() || 'SPEC Super Administrator';

  if (!email || !password) {
    if (!isProduction) {
      console.log(
        '• Skipping super administrator creation (SEED_SUPER_ADMIN_EMAIL/PASSWORD not set).',
      );
    } else {
      console.warn(
        '! No super administrator was created. Set SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD, then run the seed once.',
      );
    }
    return null;
  }
  if (password.length < 10) {
    throw new Error('SEED_SUPER_ADMIN_PASSWORD must be at least 10 characters.');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'SUPER_ADMIN') {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: 'SUPER_ADMIN',
          membershipStatus: 'APPROVED',
          emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
        },
      });
      console.log(`• Upgraded existing account ${email} to SUPER_ADMIN.`);
    } else {
      console.log(`• Super administrator ${email} already exists; password left unchanged.`);
    }
    return existing;
  }

  const admin = await prisma.user.create({
    data: {
      email,
      fullName: name,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'SUPER_ADMIN',
      membershipStatus: 'APPROVED',
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`• Created super administrator ${email}.`);
  return admin;
}

async function seedDemo(adminId: string) {
  if (isProduction) {
    if (process.env.SEED_DEMO === 'true') {
      console.warn('! SEED_DEMO is ignored in production. Demo content was not created.');
    }
    return;
  }
  if (process.env.SEED_DEMO !== 'true') {
    console.log('• Demo data disabled (set SEED_DEMO=true to load it).');
    return;
  }

  const marker = await prisma.user.findUnique({ where: { email: `demo.hanna@${DEMO_DOMAIN}` } });
  if (marker) {
    console.log('• Demo data already present; skipping.');
    return;
  }

  const [swe, cs, it, is, ece] = await Promise.all([
    prisma.department.findUniqueOrThrow({ where: { code: 'SWE' } }),
    prisma.department.findUniqueOrThrow({ where: { code: 'CS' } }),
    prisma.department.findUniqueOrThrow({ where: { code: 'IT' } }),
    prisma.department.findUniqueOrThrow({ where: { code: 'IS' } }),
    prisma.department.findUniqueOrThrow({ where: { code: 'ECE' } }),
  ]);
  const year = async (label: string) => prisma.academicYear.findUniqueOrThrow({ where: { label } });
  const [y2, y3, y4] = await Promise.all([year('Year 2'), year('Year 3'), year('Year 4')]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const demoMembers: {
    email: string;
    fullName: string;
    departmentId: string;
    academicYearId: string;
    studentId: string;
    experienceLevel: Prisma.UserProfileCreateInput['experienceLevel'];
    skills: string[];
    languages: string[];
    interests: string[];
    membershipStatus: 'APPROVED' | 'PENDING' | 'REJECTED';
    bio: string;
  }[] = [
    {
      email: `demo.hanna@${DEMO_DOMAIN}`,
      fullName: 'Hanna Bekele',
      departmentId: swe.id,
      academicYearId: y3.id,
      studentId: 'DEMO-SWE-001',
      experienceLevel: 'INTERMEDIATE',
      skills: ['React', 'TypeScript', 'UI design'],
      languages: ['TypeScript', 'JavaScript', 'Python'],
      interests: ['Web development', 'Open source'],
      membershipStatus: 'APPROVED',
      bio: 'Frontend-focused software engineering student who enjoys building accessible interfaces.',
    },
    {
      email: `demo.dawit@${DEMO_DOMAIN}`,
      fullName: 'Dawit Tesfaye',
      departmentId: cs.id,
      academicYearId: y4.id,
      studentId: 'DEMO-CS-002',
      experienceLevel: 'ADVANCED',
      skills: ['Node.js', 'PostgreSQL', 'System design'],
      languages: ['JavaScript', 'Python', 'SQL'],
      interests: ['Backend engineering', 'Databases'],
      membershipStatus: 'APPROVED',
      bio: 'Backend developer interested in reliable APIs and relational data modelling.',
    },
    {
      email: `demo.meron@${DEMO_DOMAIN}`,
      fullName: 'Meron Alemu',
      departmentId: it.id,
      academicYearId: y2.id,
      studentId: 'DEMO-IT-003',
      experienceLevel: 'BEGINNER',
      skills: ['Python', 'Automation'],
      languages: ['Python'],
      interests: ['Automation', 'Artificial intelligence'],
      membershipStatus: 'APPROVED',
      bio: 'Information technology student exploring Python automation and community projects.',
    },
    {
      email: `demo.yonas@${DEMO_DOMAIN}`,
      fullName: 'Yonas Kebede',
      departmentId: swe.id,
      academicYearId: y4.id,
      studentId: 'DEMO-SWE-004',
      experienceLevel: 'INTERMEDIATE',
      skills: ['Flutter', 'Firebase'],
      languages: ['Dart', 'Java'],
      interests: ['Mobile development'],
      membershipStatus: 'APPROVED',
      bio: 'Mobile developer building tools for student life.',
    },
    {
      email: `demo.bethel@${DEMO_DOMAIN}`,
      fullName: 'Bethel Tadesse',
      departmentId: cs.id,
      academicYearId: y3.id,
      studentId: 'DEMO-CS-005',
      experienceLevel: 'INTERMEDIATE',
      skills: ['Algorithms', 'C++'],
      languages: ['C++', 'Python'],
      interests: ['Competitive programming', 'Data structures'],
      membershipStatus: 'APPROVED',
      bio: 'Competitive programming enthusiast and peer tutor.',
    },
    {
      email: `demo.samuel@${DEMO_DOMAIN}`,
      fullName: 'Samuel Girma',
      departmentId: ece.id,
      academicYearId: y2.id,
      studentId: 'DEMO-ECE-006',
      experienceLevel: 'BEGINNER',
      skills: ['Embedded C', 'Arduino'],
      languages: ['C', 'Python'],
      interests: ['Embedded systems', 'Internet of Things'],
      membershipStatus: 'APPROVED',
      bio: 'Electrical and computer engineering student interested in embedded systems.',
    },
    {
      email: `demo.rahel@${DEMO_DOMAIN}`,
      fullName: 'Rahel Mekonnen',
      departmentId: is.id,
      academicYearId: y3.id,
      studentId: 'DEMO-IS-007',
      experienceLevel: 'BEGINNER',
      skills: ['SQL', 'Excel'],
      languages: ['SQL'],
      interests: ['Data analysis', 'Databases'],
      membershipStatus: 'APPROVED',
      bio: 'Information systems student learning data analysis and SQL.',
    },
    {
      email: `demo.abel@${DEMO_DOMAIN}`,
      fullName: 'Abel Worku',
      departmentId: swe.id,
      academicYearId: y2.id,
      studentId: 'DEMO-SWE-008',
      experienceLevel: 'BEGINNER',
      skills: ['HTML', 'CSS'],
      languages: ['JavaScript'],
      interests: ['Web development'],
      membershipStatus: 'APPROVED',
      bio: 'Second-year student learning web development fundamentals.',
    },
    {
      email: `demo.liya@${DEMO_DOMAIN}`,
      fullName: 'Liya Haile',
      departmentId: cs.id,
      academicYearId: y2.id,
      studentId: 'DEMO-CS-009',
      experienceLevel: 'BEGINNER',
      skills: ['Python'],
      languages: ['Python'],
      interests: ['Artificial intelligence'],
      membershipStatus: 'PENDING',
      bio: 'Hopeful new member interested in machine learning.',
    },
    {
      email: `demo.nahom@${DEMO_DOMAIN}`,
      fullName: 'Nahom Assefa',
      departmentId: it.id,
      academicYearId: y3.id,
      studentId: 'DEMO-IT-010',
      experienceLevel: 'INTERMEDIATE',
      skills: ['Linux', 'Networking'],
      languages: ['Bash', 'Python'],
      interests: ['Cybersecurity'],
      membershipStatus: 'PENDING',
      bio: 'IT student interested in security operations.',
    },
    {
      email: `demo.kirubel@${DEMO_DOMAIN}`,
      fullName: 'Kirubel Desta',
      departmentId: swe.id,
      academicYearId: y2.id,
      studentId: 'DEMO-SWE-011',
      experienceLevel: 'BEGINNER',
      skills: [],
      languages: [],
      interests: ['Web development'],
      membershipStatus: 'REJECTED',
      bio: 'Demo application kept for testing the rejected state.',
    },
  ];

  const users: Record<string, string> = {};

  for (const member of demoMembers) {
    const created = await prisma.user.create({
      data: {
        email: member.email,
        fullName: member.fullName,
        passwordHash,
        emailVerifiedAt: new Date(),
        membershipStatus: member.membershipStatus,
        profile: {
          create: {
            studentId: member.studentId,
            departmentId: member.departmentId,
            academicYearId: member.academicYearId,
            bio: member.bio,
            skills: member.skills,
            languages: member.languages,
            programmingInterests: member.interests,
            experienceLevel: member.experienceLevel,
            visibility: 'PUBLIC',
          },
        },
      },
    });
    users[member.email.split('@')[0]!.replace('demo.', '')] = created.id;

    await prisma.membershipApplication.create({
      data: {
        userId: created.id,
        status: member.membershipStatus,
        submittedAt: new Date(Date.now() - 86400000 * 20),
        reviewedAt:
          member.membershipStatus === 'PENDING' ? null : new Date(Date.now() - 86400000 * 18),
        reviewedById: member.membershipStatus === 'PENDING' ? null : adminId,
        decisionNote:
          member.membershipStatus === 'REJECTED'
            ? 'Demo record: application details were incomplete.'
            : member.membershipStatus === 'APPROVED'
              ? 'Demo record: approved by club administration.'
              : null,
      },
    });
  }

  const organizer = await prisma.user.create({
    data: {
      email: `demo.organizer@${DEMO_DOMAIN}`,
      fullName: 'Demo Event Organizer',
      passwordHash,
      role: 'EVENT_ORGANIZER',
      membershipStatus: 'APPROVED',
      emailVerifiedAt: new Date(),
      profile: {
        create: {
          studentId: 'DEMO-ORG-001',
          departmentId: swe.id,
          academicYearId: y3.id,
          bio: 'Development-only account for testing the event organizer workspace.',
          skills: ['Event planning', 'Community programs'],
          languages: ['English', 'Amharic'],
          programmingInterests: ['Community'],
          experienceLevel: 'INTERMEDIATE',
          visibility: 'PUBLIC',
        },
      },
    },
  });
  users.organizer = organizer.id;
  await prisma.membershipApplication.create({
    data: {
      userId: organizer.id,
      status: 'APPROVED',
      submittedAt: new Date(Date.now() - 86400000 * 20),
      reviewedAt: new Date(Date.now() - 86400000 * 18),
      reviewedById: adminId,
      decisionNote: 'Demo record: approved event organizer account.',
    },
  });

  const hanna = users.hanna!;
  const dawit = users.dawit!;
  const meron = users.meron!;
  const yonas = users.yonas!;
  const bethel = users.bethel!;
  const samuel = users.samuel!;
  const abel = users.abel!;

  await prisma.leadershipProfile.createMany({
    data: [
      {
        userId: hanna,
        name: 'Hanna Bekele',
        position: 'President',
        bio: 'Development demo profile — replace with verified leadership information.',
        skills: ['Leadership', 'React', 'TypeScript'],
        sortOrder: 1,
        published: true,
      },
      {
        userId: dawit,
        name: 'Dawit Tesfaye',
        position: 'Vice President',
        bio: 'Development demo profile — replace with verified leadership information.',
        skills: ['Leadership', 'Node.js', 'PostgreSQL'],
        sortOrder: 2,
        published: true,
      },
      {
        userId: meron,
        name: 'Meron Alemu',
        position: 'Events Coordinator',
        bio: 'Development demo profile — replace with verified leadership information.',
        skills: ['Event planning', 'Python'],
        sortOrder: 3,
        published: true,
      },
    ],
  });

  const now = Date.now();
  const day = 86400000;
  const eventSeeds = [
    {
      slug: 'git-and-github-workshop',
      title: 'Git and GitHub Workshop',
      description:
        'A hands-on introduction to version control with Git and collaborative workflows on GitHub. Bring a laptop with Git installed.',
      type: 'WORKSHOP' as const,
      status: 'COMPLETED' as const,
      startsAt: new Date(now - day * 30),
      endsAt: new Date(now - day * 30 + 7200000),
      venue: 'JiT Main Campus, Computer Lab 2',
      capacity: 40,
      organizerId: hanna,
    },
    {
      slug: 'web-fundamentals-bootcamp',
      title: 'Web Fundamentals Bootcamp',
      description:
        'A practical bootcamp covering semantic HTML, modern CSS layout, and the fundamentals of JavaScript for the web.',
      type: 'TRAINING' as const,
      status: 'COMPLETED' as const,
      startsAt: new Date(now - day * 60),
      endsAt: new Date(now - day * 59),
      venue: 'JiT Main Campus, Lecture Hall 4',
      capacity: 60,
      organizerId: hanna,
    },
    {
      slug: 'spec-coding-night',
      title: 'SPEC Coding Night',
      description:
        'An informal evening of pair programming, code reviews, and problem solving with fellow club members.',
      type: 'CLUB_MEETING' as const,
      status: 'COMPLETED' as const,
      startsAt: new Date(now - day * 12),
      endsAt: new Date(now - day * 12 + 10800000),
      venue: 'Innovation Hub, JiT',
      capacity: 35,
      organizerId: meron,
    },
    {
      slug: 'react-and-typescript-workshop',
      title: 'React and TypeScript Workshop',
      description:
        'Build a small typed React application while learning component composition, hooks, and pragmatic TypeScript patterns.',
      type: 'WORKSHOP' as const,
      status: 'PUBLISHED' as const,
      startsAt: new Date(now + day * 7 + 3600000),
      endsAt: new Date(now + day * 7 + 10800000),
      venue: 'JiT Main Campus, Computer Lab 2',
      capacity: 40,
      registrationDeadline: new Date(now + day * 6),
      requirements: 'Bring a laptop with Node.js 20+ and a code editor installed.',
      organizerId: hanna,
    },
    {
      slug: 'dsa-problem-solving-session',
      title: 'DSA Problem Solving Session',
      description:
        'Work through data structures and algorithms problems in small groups, with peer explanations and complexity analysis.',
      type: 'WORKSHOP' as const,
      status: 'PUBLISHED' as const,
      startsAt: new Date(now + day * 4 + 7200000),
      endsAt: new Date(now + day * 4 + 10800000),
      venue: 'JiT Main Campus, Room 204',
      capacity: 30,
      registrationDeadline: new Date(now + day * 3),
      organizerId: bethel,
    },
    {
      slug: 'spring-hackathon-2026',
      title: 'Spring Hackathon 2026',
      description:
        'A weekend hackathon where multidisciplinary teams design and prototype software for student life on campus. Mentors and judges from the club will support teams.',
      type: 'HACKATHON' as const,
      status: 'PUBLISHED' as const,
      startsAt: new Date(now + day * 21),
      endsAt: new Date(now + day * 23),
      venue: 'JiT Innovation Hub',
      capacity: 50,
      registrationDeadline: new Date(now + day * 14),
      requirements: 'Teams of up to four. Individual applicants can be matched with a team.',
      organizerId: meron,
    },
    {
      slug: 'careers-in-software-engineering',
      title: 'Careers in Software Engineering',
      description:
        'A guest lecture and Q&A about internships, early-career roles, and building a credible portfolio while studying.',
      type: 'GUEST_LECTURE' as const,
      status: 'PUBLISHED' as const,
      startsAt: new Date(now + day * 12 + 3600000),
      endsAt: new Date(now + day * 12 + 7200000),
      venue: 'JiT Auditorium',
      capacity: 120,
      registrationDeadline: new Date(now + day * 11),
      organizerId: hanna,
    },
  ];

  const events: Record<string, string> = {};
  for (const event of eventSeeds) {
    const created = await prisma.event.create({ data: event });
    events[event.slug] = created.id;
  }

  await prisma.eventOrganizer.create({
    data: { eventId: events['react-and-typescript-workshop']!, userId: dawit },
  });
  await prisma.eventOrganizer.create({
    data: { eventId: events['spring-hackathon-2026']!, userId: hanna },
  });

  for (const eventId of Object.values(events)) {
    for (const userId of [hanna, dawit, meron, bethel]) {
      await prisma.eventRegistration.create({ data: { eventId, userId } });
    }
  }
  await prisma.eventRegistration.create({
    data: { eventId: events['react-and-typescript-workshop']!, userId: yonas },
  });

  for (const slug of [
    'git-and-github-workshop',
    'web-fundamentals-bootcamp',
    'spec-coding-night',
  ]) {
    for (const userId of [hanna, dawit]) {
      await prisma.eventAttendance.create({
        data: { eventId: events[slug]!, userId, markedById: adminId },
      });
    }
  }

  await prisma.eventUpdate.create({
    data: {
      eventId: events['react-and-typescript-workshop']!,
      authorId: hanna,
      title: 'Registration closes soon',
      body: 'Registration closes six days before the workshop. Add it to your calendar if you plan to attend.',
    },
  });

  const projectSeeds = [
    {
      slug: 'campus-navigator',
      title: 'Campus Navigator',
      summary: 'An accessible map and directory for navigating JiT campus buildings and services.',
      description:
        'Campus Navigator helps new students find lecture halls, labs, and student services. The team focused on fast search, keyboard navigation, and a mobile-first interface that works on low-bandwidth connections.',
      technologies: ['React', 'TypeScript', 'PostgreSQL', 'Tailwind CSS'],
      requiredSkills: [],
      category: 'Web application',
      visibility: 'PUBLIC' as const,
      status: 'COMPLETED' as const,
      leaderId: hanna,
      githubUrl: 'https://github.com/spec-club/campus-navigator',
      approvedAt: new Date(now - day * 200),
      completedAt: new Date(now - day * 60),
    },
    {
      slug: 'jit-course-planner',
      title: 'JiT Course Planner',
      summary:
        'A shared planner that helps students map prerequisites and plan their semester workload.',
      description:
        'Students often plan courses in spreadsheets. This project explores a collaborative planner with prerequisite checks, workload estimates, and exportable plans for advisors.',
      technologies: ['React', 'Node.js', 'Prisma', 'PostgreSQL'],
      requiredSkills: ['React', 'REST APIs'],
      category: 'Web application',
      visibility: 'PUBLIC' as const,
      status: 'IN_PROGRESS' as const,
      leaderId: dawit,
      githubUrl: 'https://github.com/spec-club/jit-course-planner',
      approvedAt: new Date(now - day * 90),
    },
    {
      slug: 'spec-community-bot',
      title: 'SPEC Community Bot',
      summary: 'A chat bot that shares club events, study resources, and office hours reminders.',
      description:
        'A lightweight bot for the club community chat. It posts upcoming events, answers common questions with curated resources, and helps members find teammates for projects.',
      technologies: ['Python', 'PostgreSQL', 'Telegram API'],
      requiredSkills: ['Python', 'API integration'],
      category: 'Automation',
      visibility: 'PUBLIC' as const,
      status: 'RECRUITING' as const,
      leaderId: meron,
      githubUrl: 'https://github.com/spec-club/community-bot',
      approvedAt: new Date(now - day * 30),
    },
    {
      slug: 'exam-prep-flashcards',
      title: 'Exam Prep Flashcards',
      summary:
        'A proposal for spaced-repetition flashcards tailored to first-year programming courses.',
      description:
        'The goal is a small flashcard tool with shared decks for introductory programming courses, built around spaced repetition and offline-friendly review sessions.',
      technologies: ['React', 'SQLite'],
      requiredSkills: ['Frontend development'],
      category: 'Education',
      visibility: 'PUBLIC' as const,
      status: 'PROPOSED' as const,
      leaderId: bethel,
    },
  ];

  const projects: Record<string, string> = {};
  for (const project of projectSeeds) {
    const created = await prisma.project.create({ data: project });
    projects[project.slug] = created.id;
  }

  const team: Record<string, string[]> = {
    'campus-navigator': [hanna, dawit, meron],
    'jit-course-planner': [dawit, hanna, bethel],
    'spec-community-bot': [meron, samuel],
    'exam-prep-flashcards': [bethel],
  };
  for (const [slug, memberIds] of Object.entries(team)) {
    for (const [index, userId] of memberIds.entries()) {
      await prisma.projectMember.create({
        data: {
          projectId: projects[slug]!,
          userId,
          role: index === 0 ? 'LEADER' : 'MEMBER',
        },
      });
    }
  }

  await prisma.projectApplication.create({
    data: {
      projectId: projects['spec-community-bot']!,
      userId: yonas,
      message:
        'I can help with the mobile experience and API integration. I have built two Flutter applications.',
    },
  });

  const navMilestones = await Promise.all([
    prisma.projectMilestone.create({
      data: {
        projectId: projects['campus-navigator']!,
        title: 'Discovery and content inventory',
        dueDate: new Date(now - day * 190),
        completedAt: new Date(now - day * 188),
        sortOrder: 1,
      },
    }),
    prisma.projectMilestone.create({
      data: {
        projectId: projects['campus-navigator']!,
        title: 'Interactive map prototype',
        dueDate: new Date(now - day * 150),
        completedAt: new Date(now - day * 146),
        sortOrder: 2,
      },
    }),
    prisma.projectMilestone.create({
      data: {
        projectId: projects['campus-navigator']!,
        title: 'Accessibility audit and release',
        dueDate: new Date(now - day * 65),
        completedAt: new Date(now - day * 60),
        sortOrder: 3,
      },
    }),
  ]);

  await prisma.projectTask.createMany({
    data: [
      {
        projectId: projects['campus-navigator']!,
        milestoneId: navMilestones[0]!.id,
        title: 'Collect building data',
        status: 'DONE',
        assigneeId: dawit,
      },
      {
        projectId: projects['campus-navigator']!,
        milestoneId: navMilestones[1]!.id,
        title: 'Build search index',
        status: 'DONE',
        assigneeId: dawit,
      },
      {
        projectId: projects['campus-navigator']!,
        milestoneId: navMilestones[1]!.id,
        title: 'Design mobile map view',
        status: 'DONE',
        assigneeId: hanna,
      },
      {
        projectId: projects['campus-navigator']!,
        milestoneId: navMilestones[2]!.id,
        title: 'Keyboard navigation review',
        status: 'DONE',
        assigneeId: meron,
      },
    ],
  });

  const plannerMilestones = await Promise.all([
    prisma.projectMilestone.create({
      data: {
        projectId: projects['jit-course-planner']!,
        title: 'Course catalogue import',
        dueDate: new Date(now + day * 14),
        sortOrder: 1,
      },
    }),
    prisma.projectMilestone.create({
      data: {
        projectId: projects['jit-course-planner']!,
        title: 'Plan builder beta',
        dueDate: new Date(now + day * 45),
        sortOrder: 2,
      },
    }),
  ]);

  await prisma.projectTask.createMany({
    data: [
      {
        projectId: projects['jit-course-planner']!,
        milestoneId: plannerMilestones[0]!.id,
        title: 'Model prerequisites',
        status: 'DONE',
        assigneeId: dawit,
      },
      {
        projectId: projects['jit-course-planner']!,
        milestoneId: plannerMilestones[0]!.id,
        title: 'Import sample courses',
        status: 'IN_PROGRESS',
        assigneeId: bethel,
      },
      {
        projectId: projects['jit-course-planner']!,
        milestoneId: plannerMilestones[0]!.id,
        title: 'Review import validation',
        status: 'IN_REVIEW',
        assigneeId: hanna,
      },
      {
        projectId: projects['jit-course-planner']!,
        milestoneId: plannerMilestones[1]!.id,
        title: 'Semester workload estimates',
        status: 'TODO',
        assigneeId: hanna,
      },
    ],
  });

  await prisma.projectUpdate.createMany({
    data: [
      {
        projectId: projects['campus-navigator']!,
        authorId: hanna,
        title: 'Released version 1.0',
        body: 'Campus Navigator 1.0 is complete with keyboard navigation, search, and a mobile-first layout. Thank you to everyone who tested the prototype.',
        createdAt: new Date(now - day * 60),
      },
      {
        projectId: projects['jit-course-planner']!,
        authorId: dawit,
        title: 'Catalogue import underway',
        body: 'We finished the prerequisite model and are importing a sample course catalogue before the beta.',
        createdAt: new Date(now - day * 3),
      },
    ],
  });

  const categoryMap = Object.fromEntries(
    (await prisma.learningCategory.findMany()).map((category) => [category.slug, category.id]),
  );

  const webTrack = await prisma.learningTrack.create({
    data: {
      slug: 'web-development-foundations',
      title: 'Web Development Foundations',
      description:
        'A practical introduction to building for the web: semantic HTML, responsive CSS, and modern JavaScript fundamentals.',
      categoryId: categoryMap['web-development']!,
      difficulty: 'BEGINNER',
      estimatedMinutes: 240,
      published: true,
      sortOrder: 1,
    },
  });
  const pythonTrack = await prisma.learningTrack.create({
    data: {
      slug: 'python-for-problem-solving',
      title: 'Python for Problem Solving',
      description:
        'Learn Python fundamentals by solving small, concrete problems with a focus on clear code and testing.',
      categoryId: categoryMap['python']!,
      difficulty: 'BEGINNER',
      estimatedMinutes: 180,
      published: true,
      sortOrder: 2,
    },
  });
  const dsaTrack = await prisma.learningTrack.create({
    data: {
      slug: 'data-structures-and-algorithms',
      title: 'Data Structures and Algorithms',
      description:
        'Build a working understanding of core data structures, algorithms, and complexity analysis with guided practice.',
      categoryId: categoryMap['data-structures-and-algorithms']!,
      difficulty: 'INTERMEDIATE',
      prerequisites: 'Comfortable with functions, loops, and arrays in any programming language.',
      estimatedMinutes: 300,
      published: true,
      sortOrder: 3,
    },
  });

  async function createCurriculum(
    trackId: string,
    modules: {
      title: string;
      description: string;
      lessons: { title: string; content: string; minutes: number }[];
    }[],
  ) {
    const lessonIds: string[] = [];
    for (const [moduleIndex, module] of modules.entries()) {
      const created = await prisma.learningModule.create({
        data: {
          trackId,
          title: module.title,
          description: module.description,
          sortOrder: moduleIndex + 1,
        },
      });
      for (const [lessonIndex, lesson] of module.lessons.entries()) {
        const createdLesson = await prisma.lesson.create({
          data: {
            moduleId: created.id,
            title: lesson.title,
            contentMarkdown: lesson.content,
            estimatedMinutes: lesson.minutes,
            sortOrder: lessonIndex + 1,
          },
        });
        lessonIds.push(createdLesson.id);
      }
    }
    return lessonIds;
  }

  const webLessons = await createCurriculum(webTrack.id, [
    {
      title: 'Structure and semantics',
      description: 'Building accessible documents with meaningful HTML.',
      lessons: [
        {
          title: 'Semantic HTML that scales',
          minutes: 25,
          content:
            '## Why semantics matter\n\nSemantic HTML describes the meaning of content, not its appearance. Screen readers, search engines, and future maintainers all benefit.\n\n```html\n<main>\n  <h1>Workshop schedule</h1>\n  <article>\n    <h2>React fundamentals</h2>\n    <time datetime="2026-11-07T09:00:00Z">7 November 2026</time>\n  </article>\n</main>\n```\n\nUse one `h1` per page, describe sections with headings, and prefer native elements such as `button` and `nav` before reaching for ARIA.',
        },
        {
          title: 'Forms and labels',
          minutes: 20,
          content:
            '## Accessible forms\n\nEvery input needs an associated label. Group related controls with `fieldset` and `legend`.\n\n```html\n<label for="email">Email</label>\n<input id="email" name="email" type="email" autocomplete="email" required />\n```\n\nValidation messages should be announced to assistive technology and should explain how to fix the problem.',
        },
      ],
    },
    {
      title: 'Responsive layout',
      description: 'Designing fluid layouts that work on small screens.',
      lessons: [
        {
          title: 'Modern layout with flexbox and grid',
          minutes: 30,
          content:
            '## Start mobile-first\n\nWrite base styles for small screens, then enhance with `min-width` media queries.\n\n```css\n.card-grid {\n  display: grid;\n  gap: 1rem;\n  grid-template-columns: 1fr;\n}\n\n@media (min-width: 48rem) {\n  .card-grid {\n    grid-template-columns: repeat(3, minmax(0, 1fr));\n  }\n}\n```\n\nAvoid fixed heights for text content, and test with long translations or large text settings.',
        },
      ],
    },
  ]);

  const pythonLessons = await createCurriculum(pythonTrack.id, [
    {
      title: 'Core Python',
      description: 'Values, control flow, and functions.',
      lessons: [
        {
          title: 'Functions and type hints',
          minutes: 25,
          content:
            '## Small, testable functions\n\nType hints document intent and unlock better editor support.\n\n```python\ndef average(values: list[float]) -> float:\n    if not values:\n        raise ValueError("average requires at least one value")\n    return sum(values) / len(values)\n```\n\nPrefer pure functions where possible. They are easier to test and reason about.',
        },
        {
          title: 'Working with files and JSON',
          minutes: 25,
          content:
            '## Reading structured data\n\nUse the `with` statement so files are always closed.\n\n```python\nimport json\n\nwith open("events.json", encoding="utf-8") as handle:\n    events = json.load(handle)\n```\n\nValidate data at the boundary and keep internal assumptions explicit.',
        },
      ],
    },
  ]);

  const dsaLessons = await createCurriculum(dsaTrack.id, [
    {
      title: 'Complexity',
      description: 'Reasoning about time and space.',
      lessons: [
        {
          title: 'Big-O in practice',
          minutes: 30,
          content:
            '## Growth rates\n\nBig-O describes how work grows as input grows. Two algorithms may both be valid while one becomes unusable at scale.\n\n| Input size | O(n) | O(n²) |\n| --- | --- | --- |\n| 10 | 10 | 100 |\n| 1,000 | 1,000 | 1,000,000 |\n\nWhen optimising, measure first and focus on the dominant operation.',
        },
      ],
    },
    {
      title: 'Arrays and hash maps',
      description: 'Choosing the right structure for lookups.',
      lessons: [
        {
          title: 'Hash map patterns',
          minutes: 35,
          content:
            '## Trade space for time\n\nHash maps provide average O(1) lookups. A common pattern stores values already seen while scanning once.\n\n```ts\nfunction twoSum(nums: number[], target: number): [number, number] | null {\n  const seen = new Map<number, number>();\n  for (let i = 0; i < nums.length; i += 1) {\n    const complement = target - nums[i]!;\n    if (seen.has(complement)) return [seen.get(complement)!, i];\n    seen.set(nums[i]!, i);\n  }\n  return null;\n}\n```',
        },
      ],
    },
  ]);

  for (const lessonId of webLessons) {
    await prisma.lessonProgress.create({
      data: { userId: hanna, lessonId, completedAt: new Date(now - day * 5) },
    });
  }
  await prisma.lessonProgress.create({
    data: { userId: hanna, lessonId: pythonLessons[0]!, completedAt: new Date(now - day * 2) },
  });
  await prisma.lessonProgress.create({
    data: { userId: dawit, lessonId: dsaLessons[0]!, completedAt: new Date(now - day * 8) },
  });

  await prisma.learningResource.createMany({
    data: [
      {
        title: 'MDN Web Docs',
        description: 'Authoritative reference for HTML, CSS, and JavaScript.',
        url: 'https://developer.mozilla.org/',
        type: 'DOCUMENTATION',
        category: 'Web development',
        trackId: webTrack.id,
        published: true,
        createdById: adminId,
      },
      {
        title: 'Python official tutorial',
        description: 'A guided tour of the Python language.',
        url: 'https://docs.python.org/3/tutorial/',
        type: 'DOCUMENTATION',
        category: 'Python',
        trackId: pythonTrack.id,
        published: true,
        createdById: adminId,
      },
      {
        title: 'NeetCode roadmap',
        description: 'A structured practice plan for data structures and algorithms.',
        url: 'https://neetcode.io/roadmap',
        type: 'OTHER',
        category: 'Data structures and algorithms',
        trackId: dsaTrack.id,
        published: true,
        createdById: adminId,
      },
      {
        title: 'Git reference',
        description: 'Concise documentation for everyday Git commands.',
        url: 'https://git-scm.com/docs',
        type: 'DOCUMENTATION',
        category: 'Git and GitHub',
        published: true,
        createdById: adminId,
      },
    ],
  });

  const challengeOne = await prisma.challenge.create({
    data: {
      slug: 'reverse-a-string',
      title: 'Reverse a String',
      description:
        'Write a function that reverses a string without using the built-in reverse helper. Explain the time and space complexity of your solution in the submission.',
      difficulty: 'BEGINNER',
      category: 'Algorithms',
      languages: ['JavaScript', 'TypeScript', 'Python'],
      inputOutputExamples:
        'Input: "spec"\nOutput: "ceps"\n\nInput: "a"\nOutput: "a"\n\nInput: ""\nOutput: ""',
      constraints: 'The input length is between 0 and 10,000 characters.',
      deadline: new Date(now + day * 10),
      points: 50,
      type: 'MANUAL',
      status: 'OPEN',
      createdById: adminId,
    },
  });
  const challengeTwo = await prisma.challenge.create({
    data: {
      slug: 'build-a-small-rest-api',
      title: 'Build a Small REST API',
      description:
        'Design and implement a small REST API for a personal reading list. Include validation, pagination, and at least three automated tests. Submit a repository link with a README.',
      difficulty: 'INTERMEDIATE',
      category: 'Backend',
      languages: ['TypeScript', 'Python', 'Java'],
      constraints: 'Use any framework, but document your setup commands.',
      deadline: new Date(now + day * 20),
      points: 120,
      type: 'MANUAL',
      status: 'OPEN',
      createdById: adminId,
    },
  });
  await prisma.challenge.create({
    data: {
      slug: 'sql-query-optimization',
      title: 'SQL Query Optimization',
      description:
        'Given a slow reporting query, identify the bottlenecks and propose an improved schema and query plan. Automated grading is not enabled; reviewers grade explanations manually.',
      difficulty: 'ADVANCED',
      category: 'Databases',
      languages: ['SQL'],
      constraints: 'Assume PostgreSQL 16.',
      points: 150,
      type: 'MANUAL',
      status: 'OPEN',
      createdById: adminId,
    },
  });

  const submissionOne = await prisma.challengeSubmission.create({
    data: {
      challengeId: challengeOne.id,
      userId: dawit,
      repoUrl: 'https://github.com/spec-club/demo-reverse-string',
      answerText:
        'Iterates from both ends and swaps characters. Time O(n), space O(n) for the character array.',
      status: 'ACCEPTED',
    },
  });
  await prisma.challengeReview.create({
    data: {
      submissionId: submissionOne.id,
      reviewerId: adminId,
      score: 50,
      feedback: 'Correct, clear explanation and tests included.',
    },
  });
  await prisma.challengeSubmission.create({
    data: {
      challengeId: challengeOne.id,
      userId: meron,
      repoUrl: 'https://github.com/spec-club/demo-reverse-string-meron',
      answerText: 'Implemented with a stack. Time O(n), space O(n).',
      status: 'SUBMITTED',
    },
  });
  await prisma.challengeSubmission.create({
    data: {
      challengeId: challengeTwo.id,
      userId: hanna,
      repoUrl: 'https://github.com/spec-club/demo-reading-list-api',
      status: 'UNDER_REVIEW',
    },
  });

  const threadOne = await prisma.discussionThread.create({
    data: {
      title: 'How do you structure a React project?',
      body: 'I am starting a new React project and I am unsure how to organise folders. Do you prefer feature folders or keeping components together by type? What has worked for you in real projects?',
      category: 'PROGRAMMING_HELP',
      authorId: abel,
      pinned: true,
    },
  });
  const replyOne = await prisma.discussionReply.create({
    data: {
      threadId: threadOne.id,
      authorId: hanna,
      body: 'For small projects, grouping by feature keeps related components and hooks together. Start simple and split when a folder becomes painful to navigate. Avoid premature abstraction.',
      isAnswer: true,
    },
  });
  await prisma.discussionReply.create({
    data: {
      threadId: threadOne.id,
      authorId: dawit,
      body: 'I also keep API access in a shared layer so features do not duplicate request logic.',
    },
  });
  await prisma.discussionThread.create({
    data: {
      title: 'Ideas for the next hackathon',
      body: 'What problem should we focus on for the next hackathon? I would love ideas that are useful for students and realistic to prototype in a weekend.',
      category: 'PROJECT_IDEAS',
      authorId: meron,
    },
  });
  await prisma.discussionThread.create({
    data: {
      title: 'Internship application tips',
      body: 'I am preparing my first internship application. What did you include in your portfolio, and how did you prepare for technical interviews?',
      category: 'CAREER',
      authorId: bethel,
    },
  });

  await prisma.contentReport.create({
    data: {
      reporterId: meron,
      targetType: 'REPLY',
      threadId: threadOne.id,
      replyId: replyOne.id,
      reason: 'Demo report created by the development seed to test the moderation queue.',
      status: 'OPEN',
    },
  });

  await prisma.opportunity.createMany({
    data: [
      {
        slug: 'demo-software-engineering-internship',
        title: 'Software Engineering Internship (demo)',
        organization: 'Demo Tech Company',
        description:
          'This is development demo content. A fictional internship listing used to test the opportunities board. Replace it with verified opportunities from club administration.',
        eligibility: 'Second-year and above students with a portfolio of small projects.',
        deadline: new Date(now + day * 30),
        url: 'https://example.com/opportunities/internship',
        category: 'INTERNSHIP',
        status: 'PUBLISHED',
        createdById: adminId,
      },
      {
        slug: 'demo-open-source-mentorship',
        title: 'Open Source Mentorship Program (demo)',
        organization: 'Demo Open Source Collective',
        description:
          'Development demo content. A fictional mentorship program listing used to test the opportunities board.',
        deadline: new Date(now + day * 45),
        url: 'https://example.com/opportunities/mentorship',
        category: 'OPEN_SOURCE',
        status: 'PUBLISHED',
        createdById: adminId,
      },
      {
        slug: 'demo-scholarship',
        title: 'Computing Scholarship (demo)',
        organization: 'Demo Foundation',
        description:
          'Development demo content. A fictional scholarship listing used to test the opportunities board.',
        eligibility: 'Students with demonstrated financial need and strong academic standing.',
        deadline: new Date(now + day * 60),
        url: 'https://example.com/opportunities/scholarship',
        category: 'SCHOLARSHIP',
        status: 'PUBLISHED',
        createdById: adminId,
      },
      {
        slug: 'demo-hackathon-opportunity',
        title: 'National Student Hackathon (demo)',
        organization: 'Demo Hackathon Network',
        description:
          'Development demo content. A fictional hackathon listing used to test the opportunities board.',
        deadline: new Date(now + day * 15),
        url: 'https://example.com/opportunities/hackathon',
        category: 'HACKATHON',
        status: 'PUBLISHED',
        createdById: adminId,
      },
    ],
  });
  const bookmarkOpportunity = await prisma.opportunity.findUniqueOrThrow({
    where: { slug: 'demo-software-engineering-internship' },
  });
  await prisma.opportunityBookmark.create({
    data: { opportunityId: bookmarkOpportunity.id, userId: hanna },
  });

  await prisma.announcement.createMany({
    data: [
      {
        title: 'Welcome to the SPEC Portal',
        body: 'The SPEC member portal is now live. Create an account, verify your email, and submit a membership application to join the community.',
        visibility: 'PUBLIC',
        publishedAt: new Date(now - day * 2),
        authorId: adminId,
        pinned: true,
      },
      {
        title: 'React and TypeScript workshop registration is open',
        body: 'Registration is open for the React and TypeScript workshop. Seats are limited, so reserve your place from the Events page.',
        visibility: 'MEMBERS',
        publishedAt: new Date(now - day),
        authorId: adminId,
      },
    ],
  });

  const achievementRows = await prisma.achievement.findMany();
  const achievement = (code: string) => achievementRows.find((row) => row.code === code)!;
  await prisma.userAchievement.createMany({
    data: [
      {
        userId: hanna,
        achievementId: achievement('FIRST_EVENT_ATTENDED').id,
        awardedAt: new Date(now - day * 30),
      },
      {
        userId: hanna,
        achievementId: achievement('WORKSHOP_COMPLETED').id,
        awardedAt: new Date(now - day * 30),
      },
      {
        userId: hanna,
        achievementId: achievement('FIRST_LESSON_COMPLETED').id,
        awardedAt: new Date(now - day * 5),
      },
      {
        userId: dawit,
        achievementId: achievement('FIRST_EVENT_ATTENDED').id,
        awardedAt: new Date(now - day * 30),
      },
      {
        userId: dawit,
        achievementId: achievement('CHALLENGE_ACCEPTED').id,
        awardedAt: new Date(now - day * 1),
      },
      {
        userId: hanna,
        achievementId: achievement('FIRST_PROJECT_COMPLETED').id,
        awardedAt: new Date(now - day * 60),
      },
    ],
  });

  await prisma.certificate.create({
    data: {
      code: 'SPEC-DEMO-2026',
      userId: hanna,
      recipientName: 'Hanna Bekele',
      activity: 'Web Fundamentals Bootcamp',
      issuedAt: new Date(now - day * 55),
      issuerName: 'Software Programming and Engineering Club (SPEC)',
      issuerRole: 'Club Administration',
      issuedById: adminId,
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: hanna,
        type: 'EVENT',
        title: 'Upcoming event: React and TypeScript Workshop',
        body: 'The workshop starts in one week. Registration closes six days before the event.',
        link: '/app/events',
      },
      {
        userId: hanna,
        type: 'CERTIFICATE',
        title: 'Certificate issued',
        body: 'Your Web Fundamentals Bootcamp certificate is available.',
        link: '/app/achievements',
        createdAt: new Date(now - day * 40),
        readAt: new Date(now - day * 39),
      },
    ],
  });

  await prisma.contactMessage.createMany({
    data: [
      {
        name: 'Demo Visitor',
        email: 'visitor@example.com',
        subject: 'Question about membership',
        message:
          'This is a demo contact message created by the development seed. Can second-year students join the club?',
        status: 'NEW',
      },
      {
        name: 'Another Visitor',
        email: 'visitor2@example.com',
        subject: 'Workshop recording',
        message: 'This is a demo contact message. Will workshop recordings be shared with members?',
        status: 'READ',
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorId: adminId,
        action: 'membership.approved',
        targetType: 'User',
        targetId: hanna,
        metadata: { demo: true },
        createdAt: new Date(now - day * 18),
      },
      {
        actorId: adminId,
        action: 'project.approved',
        targetType: 'Project',
        targetId: projects['spec-community-bot']!,
        metadata: { demo: true },
        createdAt: new Date(now - day * 30),
      },
      {
        actorId: adminId,
        action: 'certificate.issued',
        targetType: 'Certificate',
        targetId: 'SPEC-DEMO-2026',
        metadata: { demo: true },
        createdAt: new Date(now - day * 55),
      },
    ],
  });

  console.log('• Development demo content created:');
  console.log(`  - ${demoMembers.length} demo students (password: ${DEMO_PASSWORD})`);
  console.log(
    '  - leadership, events, projects, learning tracks, challenges, discussions, opportunities',
  );
  console.log('  - Demo data is for development only and should never be promoted to production.');
}

async function main() {
  console.log('Seeding SPEC portal…');
  await seedSettings();
  await seedReferenceData();
  const admin = await seedSuperAdmin();
  if (admin) await seedDemo(admin.id);
  console.log('Seed complete.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
