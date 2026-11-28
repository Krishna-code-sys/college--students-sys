import type {
  Chapter,
  MindMapNode,
  QuizAttempt,
  QuizQuestion,
  Subject,
} from '../types/academic';

export interface QuizSubmissionResult {
  totalMarks: number;
  obtainedMarks: number;
  correctCount: number;
  incorrectCount: number;
  percentage: number;
  durationSeconds: number;
  weakTopics: string[];
  breakdown: QuizAttempt['breakdown'];
}

export function normalizeAnswerText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isQuestionAnswerCorrect(
  question: QuizQuestion,
  rawAnswer: string
): boolean {
  const answer = normalizeAnswerText(rawAnswer || '');
  if (!answer) return false;

  const expected = normalizeAnswerText(question.correctAnswer);

  if (question.format === 'mcq' || question.format === 'true_false') {
    return answer === expected;
  }

  if (question.format === 'fill_blank') {
    if (answer === expected) return true;
    const keywords = question.acceptedKeywords || [];
    return keywords.some((kw) => normalizeAnswerText(kw) === answer);
  }

  if (question.format === 'numerical') {
    const parsedUser = Number(answer.replace(/[^0-9.\-+eE]/g, ''));
    const parsedExpected = Number(expected.replace(/[^0-9.\-+eE]/g, ''));
    if (Number.isNaN(parsedUser) || Number.isNaN(parsedExpected)) {
      return false;
    }
    const tolerance = question.numericTolerance ?? 0.05;
    return Math.abs(parsedUser - parsedExpected) <= tolerance;
  }

  // short_answer: exact match or covers >= 50% of acceptedKeywords (min 1)
  if (answer === expected) return true;
  const keywords = (question.acceptedKeywords || [])
    .map((kw) => normalizeAnswerText(kw))
    .filter(Boolean);
  if (keywords.length === 0) {
    return answer.includes(expected) || expected.includes(answer);
  }
  const matched = keywords.filter((kw) => answer.includes(kw)).length;
  return matched >= Math.max(1, Math.ceil(keywords.length * 0.5));
}

export function evaluateQuizSubmission(
  questions: QuizQuestion[],
  answers: Record<string, string>,
  durationSeconds: number
): QuizSubmissionResult {
  let totalMarks = 0;
  let obtainedMarks = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  const topicStats = new Map<string, { total: number; missed: number }>();

  const breakdown: QuizAttempt['breakdown'] = questions.map((q) => {
    const userAnswer = (answers[q.id] ?? '').trim();
    const isCorrect = isQuestionAnswerCorrect(q, userAnswer);
    const marksAwarded = isCorrect ? q.marks : 0;

    totalMarks += q.marks;
    obtainedMarks += marksAwarded;
    if (isCorrect) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }

    const prev = topicStats.get(q.topic) || { total: 0, missed: 0 };
    topicStats.set(q.topic, {
      total: prev.total + 1,
      missed: prev.missed + (isCorrect ? 0 : 1),
    });

    return {
      questionId: q.id,
      prompt: q.prompt,
      topic: q.topic,
      userAnswer: userAnswer || '(Unanswered)',
      correctAnswer: q.correctAnswer,
      isCorrect,
      marksAwarded,
      maxMarks: q.marks,
      explanation: q.explanation,
    };
  });

  const percentage =
    totalMarks > 0 ? Math.round((obtainedMarks / totalMarks) * 100) : 0;

  const weakTopics = Array.from(topicStats.entries())
    .filter(([, stat]) => stat.missed > 0)
    .sort((a, b) => b[1].missed / b[1].total - a[1].missed / a[1].total)
    .map(([topic]) => topic);

  return {
    totalMarks,
    obtainedMarks,
    correctCount,
    incorrectCount,
    percentage,
    durationSeconds: Math.max(1, Math.round(durationSeconds)),
    weakTopics,
    breakdown,
  };
}

export interface CurriculumFilter {
  universityId?: string;
  courseId?: string;
  branchId?: string;
  year?: number;
  semester?: number;
  query?: string;
}

export function filterCurriculumSubjects(
  subjects: Subject[],
  chapters: Chapter[],
  filter: CurriculumFilter
): Subject[] {
  const q = normalizeAnswerText(filter.query || '');
  return subjects.filter((sub) => {
    if (filter.universityId && sub.universityId !== filter.universityId) return false;
    if (filter.courseId && sub.courseId !== filter.courseId) return false;
    if (filter.branchId && sub.branchId !== filter.branchId) return false;
    if (filter.year && sub.year !== filter.year) return false;
    if (filter.semester && sub.semester !== filter.semester) return false;

    if (!q) return true;
    const subjectMatch =
      normalizeAnswerText(sub.title).includes(q) ||
      normalizeAnswerText(sub.code).includes(q) ||
      normalizeAnswerText(sub.introduction).includes(q) ||
      sub.syllabusUnits.some(
        (u) =>
          normalizeAnswerText(u.title).includes(q) ||
          u.topics.some((t) => normalizeAnswerText(t).includes(q))
      );
    if (subjectMatch) return true;

    const subChapters = chapters.filter((c) => c.subjectId === sub.id);
    return subChapters.some(
      (c) =>
        normalizeAnswerText(c.title).includes(q) ||
        c.topics.some((t) => normalizeAnswerText(t.title).includes(q))
    );
  });
}

export function computeStudyStreak(
  activityDates: string[],
  referenceDateIso: string
): number {
  if (!activityDates.length) return 0;
  const uniqueDays = new Set(
    activityDates.map((d) => d.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  );
  if (uniqueDays.size === 0) return 0;

  const refDay = referenceDateIso.slice(0, 10);
  const parseDay = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const formatDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  let cursor = parseDay(refDay);
  if (!uniqueDays.has(formatDay(cursor))) {
    // Allow yesterday if user hasn't logged activity today yet
    const yesterday = cursor - 86400000;
    if (!uniqueDays.has(formatDay(yesterday))) {
      return 0;
    }
    cursor = yesterday;
  }

  let streak = 0;
  while (uniqueDays.has(formatDay(cursor))) {
    streak += 1;
    cursor -= 86400000;
  }
  return streak;
}

export function calculateCertificateEligibility(
  completedChapterIds: string[],
  subjectChapterIds: string[],
  bestQuizPercentage: number
): { eligible: boolean; completionPct: number; reason: string } {
  if (subjectChapterIds.length === 0) {
    return {
      eligible: false,
      completionPct: 0,
      reason: 'No chapters are enrolled for this subject yet.',
    };
  }
  const completedSet = new Set(completedChapterIds);
  const doneCount = subjectChapterIds.filter((id) => completedSet.has(id)).length;
  const completionPct = Math.round((doneCount / subjectChapterIds.length) * 100);

  if (completionPct < 70) {
    return {
      eligible: false,
      completionPct,
      reason: `Complete at least 70% of subject chapters (currently ${completionPct}%).`,
    };
  }
  if (bestQuizPercentage < 60) {
    return {
      eligible: false,
      completionPct,
      reason: `Score at least 60% on a subject quiz (best score: ${bestQuizPercentage}%).`,
    };
  }
  return {
    eligible: true,
    completionPct,
    reason: 'Eligible for verified completion certificate.',
  };
}

const ALLOWED_NOTE_TYPES = new Set(['PDF', 'DOCX', 'PPTX', 'JPG', 'PNG']);

export function validateNoteUploadPayload(input: {
  title: string;
  subjectName: string;
  fileType: string;
  fileSizeKb: number;
  ownershipConfirmed: boolean;
}): { valid: boolean; error?: string } {
  if (!input.title || input.title.trim().length < 4) {
    return { valid: false, error: 'Note title must be at least 4 characters.' };
  }
  if (!input.subjectName || input.subjectName.trim().length < 2) {
    return { valid: false, error: 'Please specify the subject name.' };
  }
  const normalizedType = input.fileType.toUpperCase();
  if (!ALLOWED_NOTE_TYPES.has(normalizedType)) {
    return {
      valid: false,
      error: 'Unsupported file format. Allowed: PDF, DOCX, PPTX, JPG, PNG.',
    };
  }
  if (input.fileSizeKb <= 0 || input.fileSizeKb > 10240) {
    return { valid: false, error: 'File size must be between 1 KB and 10 MB.' };
  }
  if (!input.ownershipConfirmed) {
    return {
      valid: false,
      error: 'You must confirm ownership or distribution rights before uploading.',
    };
  }
  return { valid: true };
}

export function buildFallbackMindMap(chapter: Chapter): MindMapNode {
  if (chapter.mindMap && chapter.mindMap.children && chapter.mindMap.children.length > 0) {
    return chapter.mindMap;
  }
  return {
    id: `mm-${chapter.id}`,
    label: chapter.title,
    category: 'root',
    summary: chapter.overview,
    children: [
      {
        id: `mm-topics-${chapter.id}`,
        label: 'Core Topics',
        category: 'concept',
        children: chapter.topics.map((t) => ({
          id: `mm-topic-${t.id}`,
          label: t.title,
          category: 'concept',
          summary: t.freeSummary,
        })),
      },
      {
        id: `mm-defs-${chapter.id}`,
        label: 'Key Definitions',
        category: 'definition',
        children: chapter.definitions.map((d, idx) => ({
          id: `mm-def-${chapter.id}-${idx}`,
          label: d.term,
          category: 'definition',
          summary: d.meaning,
        })),
      },
      {
        id: `mm-formulas-${chapter.id}`,
        label: 'Formulas & Rules',
        category: 'formula',
        children: chapter.formulas.map((f) => ({
          id: `mm-form-${f.id}`,
          label: f.title,
          category: 'formula',
          summary: f.expression,
        })),
      },
    ],
  };
}
