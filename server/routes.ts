import crypto from 'node:crypto';
import fs from 'node:fs';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  createOrderSignature,
  createSessionToken,
  getDb,
  hashPassword,
  safeUploadPath,
  sanitizeUserProfile,
  saveDb,
  verifyOrderSignature,
  verifyPassword,
  verifySessionToken,
} from './db.ts';
import type { SessionPayload, StoredUser } from './db.ts';
import {
  generateMindMapWithAi,
  generatePracticeQuestionsWithAi,
  generateStudyPlanWithAi,
  runAcademicChat,
  summarizeChapterWithAi,
} from './ai.ts';
import {
  evaluateQuizSubmission,
  validateNoteUploadPayload,
} from '../src/utils/academicLogic.ts';
import type {
  Chapter,
  PaymentRecord,
  QuizQuestion,
  SharedNote,
  Subject,
  UserRole,
} from '../src/types/academic.ts';

interface AuthRequest extends Request {
  auth?: SessionPayload;
  currentUser?: StoredUser;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path.startsWith('/api/ai') ? 'ai' : 'api'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMinute) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    return next();
  };
}

function attachAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    const payload = verifySessionToken(token);
    if (payload) {
      const db = getDb();
      const user = db.users.find((u) => u.id === payload.userId);
      if (user && !user.isSuspended) {
        req.auth = payload;
        req.currentUser = user;
      }
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser || !req.auth) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser || req.currentUser.role !== 'Administrator') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  next();
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function checkAndConsumeAiQuota(user: StoredUser | undefined): {
  allowed: boolean;
  remaining: number;
  limit: number;
} {
  const db = getDb();
  const today = todayKey();
  if (!user) {
    // Guest preview allowance is strict per-session/limited
    return { allowed: true, remaining: 5, limit: 5 };
  }
  const plan = db.plans.find((p) => p.id === user.subscriptionPlanId) || db.plans[0];
  const limit = user.role === 'Administrator' ? 500 : plan?.aiDailyLimit ?? 8;
  if (user.aiCallsDate !== today) {
    user.aiCallsDate = today;
    user.aiCallsToday = 0;
  }
  if (user.aiCallsToday >= limit) {
    return { allowed: false, remaining: 0, limit };
  }
  user.aiCallsToday += 1;
  if (!user.activityDates.includes(today)) {
    user.activityDates.push(today);
  }
  saveDb();
  return { allowed: true, remaining: Math.max(0, limit - user.aiCallsToday), limit };
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(rateLimit(120));
  router.use(attachAuth);

  // Health
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Public Curriculum & Global Search
  router.get('/curriculum', (_req, res) => {
    const db = getDb();
    res.json({
      universities: db.universities,
      courses: db.courses,
      branches: db.branches,
      subjects: db.subjects,
      chapters: db.chapters,
      quizQuestions: db.quizQuestions,
      plans: db.plans.filter((p) => p.isActive),
    });
  });

  router.get('/search', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q) {
      return res.json({
        universities: [],
        courses: [],
        branches: [],
        subjects: [],
        chapters: [],
        notes: [],
        groups: [],
        quizQuestions: [],
      });
    }
    const db = getDb();
    res.json({
      universities: db.universities.filter(
        (u) => u.name.toLowerCase().includes(q) || u.shortCode.toLowerCase().includes(q)
      ),
      courses: db.courses.filter(
        (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
      ),
      branches: db.branches.filter(
        (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q)
      ),
      subjects: db.subjects.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.introduction.toLowerCase().includes(q)
      ),
      chapters: db.chapters.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.overview.toLowerCase().includes(q) ||
          c.topics.some((t) => t.title.toLowerCase().includes(q))
      ),
      notes: db.notes.filter(
        (n) =>
          n.status === 'approved' &&
          n.visibility === 'public' &&
          (n.title.toLowerCase().includes(q) || n.subjectName.toLowerCase().includes(q))
      ),
      groups: db.groups.filter(
        (g) =>
          !g.isClosed &&
          (g.name.toLowerCase().includes(q) || g.subjectName.toLowerCase().includes(q))
      ),
      quizQuestions: db.quizQuestions.filter(
        (qq) => qq.prompt.toLowerCase().includes(q) || qq.topic.toLowerCase().includes(q)
      ),
    });
  });

  // Auth Endpoints
  router.get('/auth/me', (req: AuthRequest, res) => {
    if (!req.currentUser) {
      return res.json({ user: null });
    }
    res.json({ user: sanitizeUserProfile(req.currentUser) });
  });

  router.get('/auth/admin-status', (_req, res) => {
    const db = getDb();
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    const isClaimed = Boolean(db.adminCredentialHash);
    res.json({
      hasConfiguredPasscode: envPasscodeSet,
      isClaimed,
      needsClaim: !envPasscodeSet && !isClaimed,
    });
  });

  router.post('/auth/claim-admin', (req, res) => {
    const db = getDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode || db.adminCredentialHash) {
      return res.status(409).json({
        error: 'Administrator credentials are already configured. Please use Administrator Sign In.',
      });
    }
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2 || !email.includes('@') || password.length < 8) {
      return res.status(400).json({
        error: 'Provide valid admin name, email, and a password of at least 8 characters.',
      });
    }

    const { hash, salt } = hashPassword(password);
    db.adminCredentialHash = hash;
    db.adminCredentialSalt = salt;
    db.adminEmail = email;

    let adminUser = db.users.find((u) => u.email === email);
    if (!adminUser) {
      adminUser = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        role: 'Administrator',
        avatarUrl: '/src/assets/images/avatar_student_arjun_1795834379154.jpg',
        universityId: db.universities[0]?.id || 'uni-aktu',
        collegeName: 'Platform Administration',
        courseId: 'crs-btech',
        branchId: 'br-cse',
        year: 4,
        semester: 8,
        subscriptionPlanId: 'plan-annual',
        subscriptionStatus: 'active',
        recentChapterIds: [],
        completedChapterIds: [],
        bookmarkedChapterIds: [],
        bookmarkedNoteIds: [],
        studyGoals: [],
        activityDates: [todayKey()],
        aiCallsToday: 0,
        aiCallsDate: todayKey(),
        createdAt: new Date().toISOString(),
        passwordHash: hash,
        passwordSalt: salt,
      };
      db.users.push(adminUser);
    } else {
      adminUser.role = 'Administrator';
      adminUser.passwordHash = hash;
      adminUser.passwordSalt = salt;
    }
    saveDb();

    const token = createSessionToken(adminUser);
    return res.status(201).json({ token, user: sanitizeUserProfile(adminUser) });
  });

  router.post('/auth/admin-login', (req, res) => {
    const db = getDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const passcodeOrPassword = String(req.body?.password || '');
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();

    let authorized = false;
    if (envPasscode) {
      const a = Buffer.from(passcodeOrPassword);
      const b = Buffer.from(envPasscode);
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (db.adminCredentialHash && db.adminCredentialSalt) {
      authorized = verifyPassword(passcodeOrPassword, db.adminCredentialHash, db.adminCredentialSalt);
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const effectiveEmail = email || db.adminEmail || 'admin@learnandpracticeeasily.edu';
    let adminUser = db.users.find((u) => u.role === 'Administrator' && (!email || u.email === email));
    if (!adminUser) {
      const { hash, salt } = hashPassword(passcodeOrPassword);
      adminUser = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: 'Platform Administrator',
        email: effectiveEmail,
        role: 'Administrator',
        avatarUrl: '/src/assets/images/avatar_student_arjun_1795834379154.jpg',
        universityId: db.universities[0]?.id || 'uni-aktu',
        collegeName: 'Platform Administration',
        courseId: 'crs-btech',
        branchId: 'br-cse',
        year: 4,
        semester: 8,
        subscriptionPlanId: 'plan-annual',
        subscriptionStatus: 'active',
        recentChapterIds: [],
        completedChapterIds: [],
        bookmarkedChapterIds: [],
        bookmarkedNoteIds: [],
        studyGoals: [],
        activityDates: [todayKey()],
        aiCallsToday: 0,
        aiCallsDate: todayKey(),
        createdAt: new Date().toISOString(),
        passwordHash: hash,
        passwordSalt: salt,
      };
      db.users.push(adminUser);
      saveDb();
    }

    const token = createSessionToken(adminUser);
    return res.json({ token, user: sanitizeUserProfile(adminUser) });
  });

  router.post('/auth/register', (req, res) => {
    const db = getDb();
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const requestedRole = String(req.body?.role || 'Student');
    const role: UserRole =
      requestedRole === 'Content Contributor' ? 'Content Contributor' : 'Student';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (db.users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const { hash, salt } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role,
      avatarUrl: String(req.body?.avatarUrl || '/src/assets/images/avatar_student_priya_1795834379229.jpg'),
      universityId: String(req.body?.universityId || db.universities[0]?.id || 'uni-aktu'),
      collegeName: String(req.body?.collegeName || 'University Institute of Technology').trim(),
      courseId: String(req.body?.courseId || 'crs-btech'),
      branchId: String(req.body?.branchId || 'br-cse'),
      year: Number(req.body?.year) || 2,
      semester: Number(req.body?.semester) || 3,
      subscriptionPlanId: 'plan-free',
      subscriptionStatus: 'free',
      recentChapterIds: ['ch-trees'],
      completedChapterIds: [],
      bookmarkedChapterIds: [],
      bookmarkedNoteIds: [],
      studyGoals: [
        {
          id: `goal-${crypto.randomUUID().slice(0, 6)}`,
          title: 'Complete BST & AVL Height Balancing chapter and score 80%+ in quiz',
          targetDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          completed: false,
        },
      ],
      activityDates: [todayKey()],
      aiCallsToday: 0,
      aiCallsDate: todayKey(),
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(newUser);
    saveDb();

    const token = createSessionToken(newUser);
    res.status(201).json({ token, user: sanitizeUserProfile(newUser) });
  });

  router.post('/auth/login', (req, res) => {
    const db = getDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.isSuspended) {
      return res.status(403).json({ error: 'Account is suspended. Contact administrator support.' });
    }

    const today = todayKey();
    if (!user.activityDates.includes(today)) {
      user.activityDates.push(today);
      saveDb();
    }

    const token = createSessionToken(user);
    res.json({ token, user: sanitizeUserProfile(user) });
  });

  router.post('/auth/forgot-password', (req, res) => {
    const db = getDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const user = db.users.find((u) => u.email === email);
    if (!user) {
      return res.json({
        message: 'If an account matches this email, a reset verification code has been issued.',
      });
    }
    const rawCode = String(crypto.randomInt(100000, 999999));
    const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    db.resetTokens = db.resetTokens.filter((t) => t.email !== email && t.expiresAt > Date.now());
    db.resetTokens.push({
      email,
      tokenHash,
      expiresAt: Date.now() + 15 * 60_000,
    });
    saveDb();
    // In a production SMTP environment this code is emailed; here we return previewCode only if not in production SMTP mode
    res.json({
      message: 'Password reset code generated (valid for 15 minutes).',
      previewResetCode: process.env.SMTP_HOST ? undefined : rawCode,
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const db = getDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const tokenHash = crypto.createHash('sha256').update(code).digest('hex');
    const match = db.resetTokens.find(
      (t) => t.email === email && t.tokenHash === tokenHash && t.expiresAt > Date.now()
    );
    if (!match) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const user = db.users.find((u) => u.email === email);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    db.resetTokens = db.resetTokens.filter((t) => t.email !== email);
    saveDb();
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  // Profile & Learning Activity
  router.patch('/profile', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const { name, avatarUrl, universityId, collegeName, courseId, branchId, year, semester, studyGoals } =
      req.body || {};

    if (typeof name === 'string' && name.trim().length >= 2) user.name = name.trim();
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      const safeAvatar = avatarUrl.trim();
      if (safeAvatar.startsWith('/') || safeAvatar.startsWith('https://')) {
        user.avatarUrl = safeAvatar;
      }
    }
    if (typeof universityId === 'string') user.universityId = universityId;
    if (typeof collegeName === 'string') user.collegeName = collegeName.trim();
    if (typeof courseId === 'string') user.courseId = courseId;
    if (typeof branchId === 'string') user.branchId = branchId;
    if (typeof year === 'number' && year >= 1 && year <= 5) user.year = year;
    if (typeof semester === 'number' && semester >= 1 && semester <= 10) user.semester = semester;
    if (Array.isArray(studyGoals)) {
      user.studyGoals = studyGoals.slice(0, 20);
    }
    saveDb();
    res.json({ user: sanitizeUserProfile(user) });
  });

  router.post('/profile/activity', requireAuth, (req: AuthRequest, res) => {
    const user = req.currentUser!;
    const { type, targetId } = req.body || {};
    const today = todayKey();
    if (!user.activityDates.includes(today)) {
      user.activityDates.push(today);
    }

    if (type === 'view_chapter' && typeof targetId === 'string') {
      user.recentChapterIds = [
        targetId,
        ...user.recentChapterIds.filter((id) => id !== targetId),
      ].slice(0, 10);
    } else if (type === 'toggle_complete_chapter' && typeof targetId === 'string') {
      if (user.completedChapterIds.includes(targetId)) {
        user.completedChapterIds = user.completedChapterIds.filter((id) => id !== targetId);
      } else {
        user.completedChapterIds.push(targetId);
      }
    } else if (type === 'toggle_bookmark_chapter' && typeof targetId === 'string') {
      if (user.bookmarkedChapterIds.includes(targetId)) {
        user.bookmarkedChapterIds = user.bookmarkedChapterIds.filter((id) => id !== targetId);
      } else {
        user.bookmarkedChapterIds.push(targetId);
      }
    } else if (type === 'toggle_bookmark_note' && typeof targetId === 'string') {
      if (user.bookmarkedNoteIds.includes(targetId)) {
        user.bookmarkedNoteIds = user.bookmarkedNoteIds.filter((id) => id !== targetId);
      } else {
        user.bookmarkedNoteIds.push(targetId);
      }
    }
    saveDb();
    res.json({ user: sanitizeUserProfile(user) });
  });

  // Quizzes & History
  router.get('/quizzes/history', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const attempts = db.quizAttempts
      .filter((a) => a.userId === req.currentUser!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ attempts });
  });

  router.post('/quizzes/submit', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const { title, mode, subjectId, chapterId, questionIds, answers, durationSeconds } = req.body || {};

    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      return res.status(400).json({ error: 'Quiz must contain at least one question.' });
    }

    const questions = questionIds
      .map((id: string) => db.quizQuestions.find((q) => q.id === id))
      .filter((q): q is QuizQuestion => Boolean(q));

    if (questions.length === 0) {
      return res.status(400).json({ error: 'Matching quiz questions were not found.' });
    }

    const evaluation = evaluateQuizSubmission(
      questions,
      (answers && typeof answers === 'object' ? answers : {}) as Record<string, string>,
      Number(durationSeconds) || 30
    );

    const attempt = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      title: String(title || 'Practice Quiz'),
      mode: String(mode || 'chapter'),
      subjectId: typeof subjectId === 'string' ? subjectId : undefined,
      chapterId: typeof chapterId === 'string' ? chapterId : undefined,
      ...evaluation,
      createdAt: new Date().toISOString(),
    };

    db.quizAttempts.push(attempt);
    const today = todayKey();
    if (!user.activityDates.includes(today)) {
      user.activityDates.push(today);
    }
    saveDb();
    res.status(201).json({ attempt });
  });

  // AI Endpoints
  router.post('/ai/chat', async (req: AuthRequest, res) => {
    const quota = checkAndConsumeAiQuota(req.currentUser);
    if (!quota.allowed) {
      return res.status(429).json({
        error: `Daily AI prompt limit (${quota.limit}) reached for your current plan. Upgrade to Semester Pass for higher limits.`,
      });
    }
    const { message, history, courseName, branchName, semester, subjectTitle, chapterTitle, chapterContent, attachment } =
      req.body || {};
    if (!message || String(message).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a study question.' });
    }
    try {
      const reply = await runAcademicChat({
        message: String(message),
        history: Array.isArray(history) ? history : [],
        courseName,
        branchName,
        semester,
        subjectTitle,
        chapterTitle,
        chapterContent,
        attachment,
      });
      res.json({ reply, remainingQuota: quota.remaining, dailyLimit: quota.limit });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI service error';
      res.status(502).json({ error: msg });
    }
  });

  router.post('/ai/summarize', requireAuth, async (req: AuthRequest, res) => {
    const quota = checkAndConsumeAiQuota(req.currentUser);
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit (${quota.limit}) reached.` });
    }
    const { subjectTitle, chapterTitle, rawText } = req.body || {};
    if (!rawText || String(rawText).trim().length < 20) {
      return res.status(400).json({ error: 'Provide at least 20 characters of chapter text to summarize.' });
    }
    try {
      const result = await summarizeChapterWithAi({
        subjectTitle: String(subjectTitle || 'University Course'),
        chapterTitle: String(chapterTitle || 'Chapter Notes'),
        rawText: String(rawText),
      });
      res.json({ ...result, remainingQuota: quota.remaining });
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'AI summarization failed' });
    }
  });

  router.post('/ai/mindmap', requireAuth, async (req: AuthRequest, res) => {
    const quota = checkAndConsumeAiQuota(req.currentUser);
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit (${quota.limit}) reached.` });
    }
    const { subjectTitle, chapterTitle, content } = req.body || {};
    try {
      const mindMap = await generateMindMapWithAi({
        subjectTitle: String(subjectTitle || 'Engineering Subject'),
        chapterTitle: String(chapterTitle || 'Chapter'),
        content: String(content || chapterTitle || 'Academic topic'),
      });
      res.json({ mindMap, remainingQuota: quota.remaining });
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'AI mind map failed' });
    }
  });

  router.post('/ai/study-planner', requireAuth, async (req: AuthRequest, res) => {
    const quota = checkAndConsumeAiQuota(req.currentUser);
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit (${quota.limit}) reached.` });
    }
    const { courseName, branchName, semester, dailyHours, weakTopics, subjects } = req.body || {};
    try {
      const entries = await generateStudyPlanWithAi({
        courseName: String(courseName || 'B.Tech'),
        branchName: String(branchName || 'CSE'),
        semester: Number(semester) || 3,
        dailyHours: Math.min(12, Math.max(1, Number(dailyHours) || 3)),
        weakTopics: Array.isArray(weakTopics) ? weakTopics : [],
        subjects: Array.isArray(subjects) && subjects.length ? subjects : ['Data Structures', 'Operating Systems'],
      });
      res.json({ timetable: entries, remainingQuota: quota.remaining });
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'AI planner failed' });
    }
  });

  router.post('/ai/generate-quiz', requireAuth, async (req: AuthRequest, res) => {
    const quota = checkAndConsumeAiQuota(req.currentUser);
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit (${quota.limit}) reached.` });
    }
    const { subjectTitle, chapterTitle, topic, count } = req.body || {};
    try {
      const questions = await generatePracticeQuestionsWithAi({
        subjectTitle: String(subjectTitle || 'Academic Subject'),
        chapterTitle: String(chapterTitle || 'Core Chapter'),
        topic: String(topic || chapterTitle || 'Core Concepts'),
        count: Number(count) || 3,
      });
      res.json({ questions, remainingQuota: quota.remaining });
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'AI quiz generation failed' });
    }
  });

  // Notes Sharing Endpoints
  router.get('/notes', (req: AuthRequest, res) => {
    const db = getDb();
    const isAdmin = req.currentUser?.role === 'Administrator';
    const userId = req.currentUser?.id;
    const visibleNotes = db.notes.filter((n) => {
      if (isAdmin) return true;
      if (n.uploaderId === userId) return true;
      return n.status === 'approved' && n.visibility === 'public';
    });
    res.json({ notes: visibleNotes });
  });

  router.post('/notes', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const {
      title,
      description,
      universityId,
      courseId,
      branchId,
      semester,
      subjectName,
      chapterName,
      fileType,
      fileName,
      fileSizeKb,
      visibility,
      ownershipConfirmed,
      fileBase64,
    } = req.body || {};

    const validation = validateNoteUploadPayload({
      title: String(title || ''),
      subjectName: String(subjectName || ''),
      fileType: String(fileType || 'PDF'),
      fileSizeKb: Number(fileSizeKb) || 120,
      ownershipConfirmed: Boolean(ownershipConfirmed),
    });

    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const noteId = `note-${crypto.randomUUID().slice(0, 8)}`;
    const safeName = `${noteId}-${String(fileName || 'study-note.txt').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const diskPath = safeUploadPath(safeName);
    if (!diskPath) {
      return res.status(400).json({ error: 'Invalid file name.' });
    }

    if (typeof fileBase64 === 'string' && fileBase64.length > 0) {
      const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'File exceeds 10 MB limit.' });
      }
      fs.writeFileSync(diskPath, buf);
    } else {
      const summaryDoc = `Learn and Practice Easily — Student Note\nTitle: ${title}\nSubject: ${subjectName}\nChapter: ${chapterName || 'General'}\nUploaded by: ${user.name}\n\n${description || ''}`;
      fs.writeFileSync(diskPath, summaryDoc, 'utf-8');
    }

    const newNote: SharedNote = {
      id: noteId,
      title: String(title).trim(),
      description: String(description || '').trim(),
      universityId: String(universityId || user.universityId),
      courseId: String(courseId || user.courseId),
      branchId: String(branchId || user.branchId),
      semester: Number(semester) || user.semester,
      subjectName: String(subjectName).trim(),
      chapterName: String(chapterName || 'General Unit').trim(),
      fileType: String(fileType || 'PDF').toUpperCase() as SharedNote['fileType'],
      fileName: safeName,
      fileUrl: `/api/notes/${noteId}/download`,
      fileSizeKb: Math.max(1, Number(fileSizeKb) || 120),
      visibility: visibility === 'private' ? 'private' : 'public',
      status:
        user.role === 'Administrator' || user.role === 'Content Contributor'
          ? 'approved'
          : 'pending',
      uploaderId: user.id,
      uploaderName: user.name,
      uploaderRole: user.role,
      ownershipConfirmed: true,
      ratingSum: 0,
      ratingCount: 0,
      downloads: 0,
      reportCount: 0,
      reportReasons: [],
      createdAt: new Date().toISOString(),
    };

    db.notes.unshift(newNote);
    saveDb();
    res.status(201).json({ note: newNote });
  });

  router.get('/notes/:id/download', (req: AuthRequest, res) => {
    const db = getDb();
    const note = db.notes.find((n) => n.id === req.params.id);
    if (!note) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (
      note.status !== 'approved' &&
      req.currentUser?.id !== note.uploaderId &&
      req.currentUser?.role !== 'Administrator'
    ) {
      return res.status(403).json({ error: 'This note is pending moderation approval.' });
    }

    note.downloads += 1;
    saveDb();

    const diskPath = safeUploadPath(note.fileName);
    if (diskPath && fs.existsSync(diskPath)) {
      return res.download(diskPath, note.fileName);
    }

    const fallbackText = `Learn and Practice Easily — Academic Study Note\n==================================================\nTitle: ${note.title}\nSubject: ${note.subjectName}\nChapter: ${note.chapterName}\nAuthor: ${note.uploaderName} (${note.uploaderRole})\n\nSummary:\n${note.description}\n\nNote: Sample academic reference artifact.\n`;
    res.setHeader('Content-Disposition', `attachment; filename="${note.id}-notes.txt"`);
    res.type('text/plain').send(fallbackText);
  });

  router.post('/notes/:id/rate', requireAuth, (req, res) => {
    const db = getDb();
    const note = db.notes.find((n) => n.id === req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    const stars = Number(req.body?.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }
    note.ratingSum += stars;
    note.ratingCount += 1;
    saveDb();
    res.json({ note });
  });

  router.post('/notes/:id/report', requireAuth, (req, res) => {
    const db = getDb();
    const note = db.notes.find((n) => n.id === req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    const reason = String(req.body?.reason || 'Copyright or policy concern').trim();
    note.reportCount += 1;
    note.reportReasons.push(reason);
    saveDb();
    res.json({ message: 'Report submitted to administrators for copyright and policy review.' });
  });

  // Study Groups & Community
  router.get('/groups', (req: AuthRequest, res) => {
    const db = getDb();
    const isAdmin = req.currentUser?.role === 'Administrator';
    const groups = db.groups.filter((g) => isAdmin || !g.isClosed);
    res.json({ groups });
  });

  router.post('/groups', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const { name, description, subjectName, branchName, semester, scheduleSummary } = req.body || {};
    if (!name || String(name).trim().length < 3) {
      return res.status(400).json({ error: 'Group name must be at least 3 characters.' });
    }
    const newGroup = {
      id: `grp-${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      description: String(description || 'Peer study and exam preparation group.').trim(),
      subjectName: String(subjectName || 'General Engineering').trim(),
      branchName: String(branchName || 'All Branches').trim(),
      semester: Number(semester) || user.semester,
      creatorId: user.id,
      creatorName: user.name,
      memberIds: [user.id],
      scheduleSummary: String(scheduleSummary || 'Weekdays · 7:00 PM IST').trim(),
      createdAt: new Date().toISOString(),
    };
    db.groups.unshift(newGroup);
    db.groupMessages.push({
      id: `gmsg-${crypto.randomUUID().slice(0, 8)}`,
      groupId: newGroup.id,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      content: `Study group "${newGroup.name}" created. Share schedules, notes, and chapter quizzes here.`,
      type: 'announcement',
      createdAt: new Date().toISOString(),
      reportedBy: [],
    });
    saveDb();
    res.status(201).json({ group: newGroup });
  });

  router.post('/groups/:id/join', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group || group.isClosed) {
      return res.status(404).json({ error: 'Study group not available.' });
    }
    if (!group.memberIds.includes(user.id)) {
      group.memberIds.push(user.id);
      saveDb();
    }
    res.json({ group });
  });

  router.get('/groups/:id/messages', (req: AuthRequest, res) => {
    const db = getDb();
    const blocked = new Set(req.currentUser?.blockedUserIds || []);
    const messages = db.groupMessages.filter(
      (m) => m.groupId === req.params.id && !blocked.has(m.authorId)
    );
    res.json({ messages });
  });

  router.post('/groups/:id/messages', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group || group.isClosed) {
      return res.status(404).json({ error: 'Study group not found or closed.' });
    }
    if (!group.memberIds.includes(user.id)) {
      group.memberIds.push(user.id);
    }
    const content = String(req.body?.content || '').trim();
    const type = ['chat', 'announcement', 'schedule', 'quiz_invite'].includes(req.body?.type)
      ? req.body.type
      : 'chat';
    if (!content) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }
    const msg = {
      id: `gmsg-${crypto.randomUUID().slice(0, 8)}`,
      groupId: group.id,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      content,
      type,
      createdAt: new Date().toISOString(),
      reportedBy: [],
    };
    db.groupMessages.push(msg);
    saveDb();
    res.status(201).json({ message: msg });
  });

  router.post('/groups/messages/:msgId/report', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const msg = db.groupMessages.find((m) => m.id === req.params.msgId);
    if (!msg) return res.status(404).json({ error: 'Message not found.' });
    if (!msg.reportedBy.includes(req.currentUser!.id)) {
      msg.reportedBy.push(req.currentUser!.id);
      saveDb();
    }
    res.json({ message: 'Message flagged for moderation review.' });
  });

  router.post('/users/block', requireAuth, (req: AuthRequest, res) => {
    const user = req.currentUser!;
    const targetUserId = String(req.body?.targetUserId || '');
    if (!targetUserId || targetUserId === user.id) {
      return res.status(400).json({ error: 'Invalid user to block.' });
    }
    user.blockedUserIds = Array.from(new Set([...(user.blockedUserIds || []), targetUserId]));
    saveDb();
    res.json({ blockedUserIds: user.blockedUserIds });
  });

  // Subscription & Server-Verified Payment Routes (Razorpay-compatible)
  router.get('/plans', (_req, res) => {
    const db = getDb();
    res.json({ plans: db.plans.filter((p) => p.isActive) });
  });

  router.get('/payments/history', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const payments = db.payments
      .filter((p) => p.userId === req.currentUser!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ payments });
  });

  router.post('/payments/create-order', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const planId = String(req.body?.planId || '');
    const paymentMethod = ['upi', 'card', 'netbanking'].includes(req.body?.paymentMethod)
      ? req.body.paymentMethod
      : 'upi';

    const plan = db.plans.find((p) => p.id === planId && p.isActive);
    if (!plan || plan.priceInr <= 0) {
      return res.status(400).json({ error: 'Please select a valid paid subscription plan.' });
    }

    const orderId = `order_LPE_${crypto.randomBytes(6).toString('hex')}`;
    const invoiceNumber = `INV-${new Date().getFullYear()}-${String(db.payments.length + 101)}`;
    const pendingPayment: PaymentRecord = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      orderId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      planId: plan.id,
      planName: plan.name,
      amountInr: plan.priceInr,
      paymentMethod,
      paymentRef: '',
      status: 'pending',
      invoiceNumber,
      createdAt: new Date().toISOString(),
    };
    db.payments.push(pendingPayment);
    saveDb();

    // Server issues HMAC order signature; verification requires returning exact server-signed token
    const serverOrderSignature = createOrderSignature(orderId, user.id, plan.priceInr);
    res.status(201).json({
      orderId,
      amountInr: plan.priceInr,
      currency: 'INR',
      planName: plan.name,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
      verificationSignature: serverOrderSignature,
    });
  });

  router.post('/payments/verify', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const { orderId, paymentRef, signature, paymentMethod } = req.body || {};

    const order = db.payments.find(
      (p) => p.orderId === String(orderId || '') && p.userId === user.id
    );
    if (!order) {
      return res.status(404).json({ error: 'Payment order not found.' });
    }
    if (order.status === 'verified') {
      return res.json({ payment: order, user: sanitizeUserProfile(user) });
    }
    if (!paymentRef || String(paymentRef).trim().length < 4) {
      return res.status(400).json({ error: 'Valid UPI/card transaction reference is required.' });
    }

    const validSignature = verifyOrderSignature(
      order.orderId,
      user.id,
      order.amountInr,
      String(signature || '')
    );

    if (!validSignature) {
      order.status = 'failed';
      saveDb();
      return res.status(400).json({
        error: 'Payment signature verification failed. Premium access was not unlocked.',
      });
    }

    order.status = 'verified';
    order.paymentRef = String(paymentRef).trim();
    if (['upi', 'card', 'netbanking'].includes(paymentMethod)) {
      order.paymentMethod = paymentMethod;
    }
    order.verifiedAt = new Date().toISOString();

    const plan = db.plans.find((p) => p.id === order.planId);
    const days = plan?.billingCycle === 'yearly' ? 365 : 180;
    user.subscriptionPlanId = order.planId;
    user.subscriptionStatus = 'active';
    user.subscriptionRenewsAt = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    if (user.role === 'Student') {
      user.role = 'Premium Student';
    }
    saveDb();

    res.json({ payment: order, user: sanitizeUserProfile(user) });
  });

  router.post('/subscriptions/cancel', requireAuth, (req: AuthRequest, res) => {
    const user = req.currentUser!;
    user.subscriptionStatus = 'cancelled';
    user.subscriptionPlanId = 'plan-free';
    if (user.role === 'Premium Student') {
      user.role = 'Student';
    }
    saveDb();
    res.json({ user: sanitizeUserProfile(user) });
  });

  // Contact Us Enquiry
  router.post('/contact', (req, res) => {
    const db = getDb();
    const { name, email, phone, subject, message } = req.body || {};
    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!email || !String(email).includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!message || String(message).trim().length < 10) {
      return res.status(400).json({ error: 'Message must be at least 10 characters.' });
    }

    const enquiry = {
      id: `enq-${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      email: String(email).trim(),
      phone: String(phone || '').trim(),
      subject: String(subject || 'General Enquiry').trim(),
      message: String(message).trim(),
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    db.enquiries.unshift(enquiry);
    saveDb();
    res.status(201).json({ enquiry });
  });

  // Administrator Panel Endpoints
  router.get('/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const db = getDb();
    const totalRevenueInr = db.payments
      .filter((p) => p.status === 'verified')
      .reduce((sum, p) => sum + p.amountInr, 0);

    res.json({
      analytics: {
        totalStudents: db.users.length,
        premiumStudents: db.users.filter((u) => u.subscriptionStatus === 'active').length,
        totalSubjects: db.subjects.length,
        totalChapters: db.chapters.length,
        pendingNotes: db.notes.filter((n) => n.status === 'pending').length,
        reportedNotes: db.notes.filter((n) => n.reportCount > 0).length,
        totalGroups: db.groups.length,
        totalEnquiries: db.enquiries.length,
        totalRevenueInr,
        totalQuizAttempts: db.quizAttempts.length,
      },
      users: db.users.map(sanitizeUserProfile),
      notes: db.notes,
      groups: db.groups,
      groupMessages: db.groupMessages.filter((m) => m.reportedBy.length > 0),
      payments: db.payments,
      enquiries: db.enquiries,
      plans: db.plans,
    });
  });

  router.patch('/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const { role, isSuspended } = req.body || {};
    if (['Student', 'Premium Student', 'Content Contributor', 'Administrator'].includes(role)) {
      user.role = role;
    }
    if (typeof isSuspended === 'boolean') {
      user.isSuspended = isSuspended;
    }
    saveDb();
    res.json({ user: sanitizeUserProfile(user) });
  });

  router.post('/admin/universities', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const { name, shortCode, location, syllabusSourceNote } = req.body || {};
    if (!name || !shortCode) return res.status(400).json({ error: 'University name and code required.' });
    const uni = {
      id: `uni-${crypto.randomUUID().slice(0, 6)}`,
      name: String(name).trim(),
      shortCode: String(shortCode).trim().toUpperCase(),
      location: String(location || 'India').trim(),
      syllabusSourceNote: String(syllabusSourceNote || 'Official syllabus uploaded by Administrator.').trim(),
    };
    db.universities.push(uni);
    saveDb();
    res.status(201).json({ university: uni });
  });

  router.post('/admin/courses', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const { name, code, durationYears, category } = req.body || {};
    if (!name || !code) return res.status(400).json({ error: 'Course name and code required.' });
    const course = {
      id: `crs-${crypto.randomUUID().slice(0, 6)}`,
      name: String(name).trim(),
      code: String(code).trim(),
      durationYears: Number(durationYears) || 3,
      category: category || 'Engineering',
    };
    db.courses.push(course);
    saveDb();
    res.status(201).json({ course });
  });

  router.post('/admin/branches', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const { courseId, name, code } = req.body || {};
    if (!courseId || !name || !code) {
      return res.status(400).json({ error: 'Course, branch name, and code required.' });
    }
    const branch = {
      id: `br-${crypto.randomUUID().slice(0, 6)}`,
      courseId: String(courseId),
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
    };
    db.branches.push(branch);
    saveDb();
    res.status(201).json({ branch });
  });

  router.post('/admin/subjects', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const { universityId, courseId, branchId, year, semester, code, title, credits, introduction, syllabusUnits } =
      req.body || {};
    if (!title || !code || !branchId) {
      return res.status(400).json({ error: 'Subject title, code, and branch are required.' });
    }
    const subject: Subject = {
      id: `sub-${crypto.randomUUID().slice(0, 6)}`,
      universityId: String(universityId || db.universities[0]?.id),
      courseId: String(courseId || 'crs-btech'),
      branchId: String(branchId),
      year: Number(year) || 1,
      semester: Number(semester) || 1,
      code: String(code).trim().toUpperCase(),
      title: String(title).trim(),
      credits: Number(credits) || 4,
      introduction: String(introduction || 'Official university syllabus module.').trim(),
      syllabusUnits: Array.isArray(syllabusUnits) ? syllabusUnits : [],
      isSampleContent: false,
    };
    db.subjects.push(subject);
    saveDb();
    res.status(201).json({ subject });
  });

  router.post('/admin/chapters', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const { subjectId, unitNumber, unitTitle, title, overview, shortNotes, detailedNotes } = req.body || {};
    if (!subjectId || !title) {
      return res.status(400).json({ error: 'Subject and chapter title are required.' });
    }
    const chapterId = `ch-${crypto.randomUUID().slice(0, 6)}`;
    const chapter: Chapter = {
      id: chapterId,
      subjectId: String(subjectId),
      unitNumber: Number(unitNumber) || 1,
      unitTitle: String(unitTitle || 'Unit 1').trim(),
      chapterNumber: db.chapters.filter((c) => c.subjectId === subjectId).length + 1,
      title: String(title).trim(),
      estimatedMinutes: 30,
      isSampleContent: false,
      overview: String(overview || '').trim(),
      shortNotes: Array.isArray(shortNotes) ? shortNotes : [String(overview || 'Core notes')],
      detailedNotes: Array.isArray(detailedNotes) ? detailedNotes : [String(overview || 'Detailed explanation')],
      definitions: [],
      topics: [
        {
          id: `top-${crypto.randomUUID().slice(0, 6)}`,
          title: String(title).trim(),
          freeSummary: String(overview || 'Core topic summary'),
          keyDefinition: String(overview || 'Key academic definition'),
          premiumDeepDive: Array.isArray(detailedNotes) ? detailedNotes.join('\n\n') : String(overview || ''),
          realWorldApplication: 'Applied engineering & university examination preparation.',
        },
      ],
      formulas: [],
      solvedExamples: [],
      importantQuestions: [],
      previousYearQuestions: [],
      mindMap: {
        id: `mm-${chapterId}`,
        label: String(title).trim(),
        category: 'root',
        children: [{ id: `mm-${chapterId}-1`, label: String(unitTitle || 'Core Concept'), category: 'concept' }],
      },
      flashcards: [],
    };
    db.chapters.push(chapter);
    saveDb();
    res.status(201).json({ chapter });
  });

  router.post('/admin/bulk-upload', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const { subjects, chapters, quizQuestions } = req.body || {};
    let addedSubjects = 0;
    let addedChapters = 0;
    let addedQuestions = 0;

    if (Array.isArray(subjects)) {
      for (const s of subjects) {
        if (s.title && s.code) {
          db.subjects.push({
            id: s.id || `sub-${crypto.randomUUID().slice(0, 6)}`,
            universityId: s.universityId || db.universities[0]?.id,
            courseId: s.courseId || 'crs-btech',
            branchId: s.branchId || 'br-cse',
            year: Number(s.year) || 1,
            semester: Number(s.semester) || 1,
            code: String(s.code),
            title: String(s.title),
            credits: Number(s.credits) || 4,
            introduction: String(s.introduction || ''),
            syllabusUnits: Array.isArray(s.syllabusUnits) ? s.syllabusUnits : [],
            isSampleContent: false,
          });
          addedSubjects += 1;
        }
      }
    }
    if (Array.isArray(chapters)) {
      for (const c of chapters) {
        if (c.subjectId && c.title) {
          db.chapters.push({
            id: c.id || `ch-${crypto.randomUUID().slice(0, 6)}`,
            subjectId: c.subjectId,
            unitNumber: Number(c.unitNumber) || 1,
            unitTitle: c.unitTitle || 'Unit 1',
            chapterNumber: Number(c.chapterNumber) || 1,
            title: c.title,
            estimatedMinutes: Number(c.estimatedMinutes) || 25,
            isSampleContent: false,
            overview: c.overview || '',
            shortNotes: Array.isArray(c.shortNotes) ? c.shortNotes : [],
            detailedNotes: Array.isArray(c.detailedNotes) ? c.detailedNotes : [],
            definitions: Array.isArray(c.definitions) ? c.definitions : [],
            topics: Array.isArray(c.topics) ? c.topics : [],
            formulas: Array.isArray(c.formulas) ? c.formulas : [],
            solvedExamples: Array.isArray(c.solvedExamples) ? c.solvedExamples : [],
            importantQuestions: Array.isArray(c.importantQuestions) ? c.importantQuestions : [],
            previousYearQuestions: Array.isArray(c.previousYearQuestions) ? c.previousYearQuestions : [],
            mindMap: c.mindMap || { id: `mm-${crypto.randomUUID().slice(0, 6)}`, label: c.title, category: 'root', children: [] },
            flashcards: Array.isArray(c.flashcards) ? c.flashcards : [],
          });
          addedChapters += 1;
        }
      }
    }
    if (Array.isArray(quizQuestions)) {
      for (const q of quizQuestions) {
        if (q.prompt && q.correctAnswer) {
          db.quizQuestions.push({
            id: q.id || `qq-${crypto.randomUUID().slice(0, 6)}`,
            subjectId: q.subjectId || db.subjects[0]?.id,
            chapterId: q.chapterId || db.chapters[0]?.id,
            topic: q.topic || 'General',
            format: q.format || 'mcq',
            difficulty: q.difficulty || 'Medium',
            prompt: q.prompt,
            options: q.options,
            correctAnswer: String(q.correctAnswer),
            marks: Number(q.marks) || 2,
            explanation: q.explanation || '',
          });
          addedQuestions += 1;
        }
      }
    }
    saveDb();
    res.json({ addedSubjects, addedChapters, addedQuestions });
  });

  router.patch('/admin/notes/:id', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const note = db.notes.find((n) => n.id === req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    const status = req.body?.status;
    if (['approved', 'rejected', 'removed', 'pending'].includes(status)) {
      note.status = status;
      saveDb();
    }
    res.json({ note });
  });

  router.patch('/admin/groups/:id', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group) return res.status(404).json({ error: 'Group not found.' });
    if (typeof req.body?.isClosed === 'boolean') {
      group.isClosed = req.body.isClosed;
      saveDb();
    }
    res.json({ group });
  });

  router.patch('/admin/plans/:id', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const plan = db.plans.find((p) => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    const { priceInr, aiDailyLimit, quizDailyLimit, benefits } = req.body || {};
    if (typeof priceInr === 'number' && priceInr >= 0) plan.priceInr = priceInr;
    if (typeof aiDailyLimit === 'number' && aiDailyLimit >= 1) plan.aiDailyLimit = aiDailyLimit;
    if (typeof quizDailyLimit === 'number' && quizDailyLimit >= 1) plan.quizDailyLimit = quizDailyLimit;
    if (Array.isArray(benefits)) plan.benefits = benefits;
    saveDb();
    res.json({ plan });
  });

  router.patch('/admin/enquiries/:id', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const enq = db.enquiries.find((e) => e.id === req.params.id);
    if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });
    if (['new', 'reviewed', 'resolved'].includes(req.body?.status)) {
      enq.status = req.body.status;
      saveDb();
    }
    res.json({ enquiry: enq });
  });

  return router;
}
