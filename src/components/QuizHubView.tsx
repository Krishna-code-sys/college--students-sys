import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  Chapter,
  QuizAttempt,
  QuizQuestion,
  Subject,
  UserProfile,
} from '../types/academic';
import { calculateCertificateEligibility } from '../utils/academicLogic';

interface QuizHubViewProps {
  subjects: Subject[];
  chapters: Chapter[];
  quizQuestions: QuizQuestion[];
  user: UserProfile | null;
  attempts: QuizAttempt[];
  initialSubjectId?: string;
  initialChapterId?: string;
  onAttemptSaved: (attempt: QuizAttempt) => void;
  onNavigateChapter: (subjectId: string, chapterId: string) => void;
  onRequireAuth: () => void;
}

type QuizScope =
  | 'recommended'
  | 'chapter'
  | 'subject'
  | 'semester'
  | 'pyq'
  | 'daily_challenge'
  | 'mock_test';

export function QuizHubView({
  subjects,
  chapters,
  quizQuestions,
  user,
  attempts,
  initialSubjectId = '',
  initialChapterId = '',
  onAttemptSaved,
  onNavigateChapter,
  onRequireAuth,
}: QuizHubViewProps) {
  const [scope, setScope] = useState<QuizScope>(initialChapterId ? 'chapter' : 'recommended');
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    initialSubjectId || subjects[0]?.id || ''
  );
  const [selectedChapterId, setSelectedChapterId] = useState(
    initialChapterId || chapters[0]?.id || ''
  );
  const [timedMode, setTimedMode] = useState(true);

  // Active quiz state
  const [activeQuestions, setActiveQuestions] = useState<QuizQuestion[]>([]);
  const [activeQuizTitle, setActiveQuizTitle] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [latestResult, setLatestResult] = useState<QuizAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);

  // AI generated practice preview
  const [aiQuizQuestions, setAiQuizQuestions] = useState<
    Array<{
      prompt: string;
      format: string;
      options: string[];
      correctAnswer: string;
      explanation: string;
    }>
  >([]);
  const [aiGenLoading, setAiGenLoading] = useState(false);

  // Certificate preview state
  const [certSubjectId, setCertSubjectId] = useState(subjects[0]?.id || '');

  useEffect(() => {
    if (initialSubjectId) setSelectedSubjectId(initialSubjectId);
    if (initialChapterId) {
      setSelectedChapterId(initialChapterId);
      setScope('chapter');
    }
  }, [initialSubjectId, initialChapterId]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      if (timedMode) {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [running, timedMode]);

  const recentChapterIds = user?.recentChapterIds || [];
  const recommendedQuestions = useMemo(() => {
    if (recentChapterIds.length > 0) {
      const matched = quizQuestions.filter((q) => recentChapterIds.includes(q.chapterId));
      if (matched.length > 0) return matched;
    }
    return quizQuestions.slice(0, 5);
  }, [quizQuestions, recentChapterIds]);

  const allWeakTopics = useMemo(() => {
    const counts = new Map<string, number>();
    attempts.forEach((a) => {
      a.weakTopics.forEach((wt) => counts.set(wt, (counts.get(wt) || 0) + 1));
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([topic, missed]) => ({ topic, missed }));
  }, [attempts]);

  const startQuiz = () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setError(null);
    let pool: QuizQuestion[] = [];
    let title = 'Smart Practice Quiz';

    if (scope === 'recommended') {
      pool = recommendedQuestions;
      title = 'Smart Recommended Quiz (Based on Recent Study)';
    } else if (scope === 'chapter') {
      pool = quizQuestions.filter((q) => q.chapterId === selectedChapterId);
      const ch = chapters.find((c) => c.id === selectedChapterId);
      title = `Chapter Quiz: ${ch?.title || 'Selected Chapter'}`;
    } else if (scope === 'subject') {
      pool = quizQuestions.filter((q) => q.subjectId === selectedSubjectId);
      const sub = subjects.find((s) => s.id === selectedSubjectId);
      title = `Subject Quiz: ${sub?.title || 'Selected Subject'}`;
    } else if (scope === 'semester') {
      const semSubjects = new Set(
        subjects.filter((s) => s.semester === (user?.semester || 3)).map((s) => s.id)
      );
      pool = quizQuestions.filter((q) => semSubjects.has(q.subjectId));
      title = `Semester ${user?.semester || 3} Assessment`;
    } else if (scope === 'pyq') {
      pool = quizQuestions.filter((q) => q.isPyq);
      title = 'Previous-Year University Question Drill';
    } else if (scope === 'daily_challenge') {
      pool = quizQuestions.slice(0, 4);
      title = 'Daily Engineering Challenge';
    } else {
      pool = quizQuestions;
      title = 'Full-Length Mock Test';
    }

    if (pool.length === 0) {
      pool = quizQuestions.slice(0, 4);
    }

    setActiveQuestions(pool);
    setActiveQuizTitle(title);
    setAnswers({});
    setLatestResult(null);
    setElapsedSeconds(0);
    setSecondsLeft(pool.length * 90);
    setRunning(true);
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitQuiz({
        title: activeQuizTitle,
        mode: scope,
        subjectId: selectedSubjectId,
        chapterId: selectedChapterId,
        questionIds: activeQuestions.map((q) => q.id),
        answers,
        durationSeconds: Math.max(1, elapsedSeconds),
      });
      setRunning(false);
      setLatestResult(res.attempt);
      onAttemptSaved(res.attempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quiz');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiPracticeGen = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setAiGenLoading(true);
    setError(null);
    const sub = subjects.find((s) => s.id === selectedSubjectId);
    const ch = chapters.find((c) => c.id === selectedChapterId);
    try {
      const res = await api.aiGenerateQuiz({
        subjectTitle: sub?.title || 'Data Structures and Algorithms',
        chapterTitle: ch?.title || 'Binary Search Trees',
        topic: ch?.topics[0]?.title || 'Core Concepts',
        count: 3,
      });
      setAiQuizQuestions(res.questions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI practice question generation failed');
    } finally {
      setAiGenLoading(false);
    }
  };

  // Certificate check
  const certSubject = subjects.find((s) => s.id === certSubjectId);
  const certChapterIds = chapters.filter((c) => c.subjectId === certSubjectId).map((c) => c.id);
  const bestSubjectScore = Math.max(
    0,
    ...attempts
      .filter((a) => a.subjectId === certSubjectId)
      .map((a) => a.percentage)
  );
  const certCheck = calculateCertificateEligibility(
    user?.completedChapterIds || [],
    certChapterIds,
    bestSubjectScore
  );

  const downloadCertificate = () => {
    if (!user || !certSubject || !certCheck.eligible) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" style="background:#f8fafc">
      <rect x="24" y="24" width="852" height="552" rx="16" fill="#ffffff" stroke="#2563eb" stroke-width="4"/>
      <text x="450" y="110" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="#7c3aed">LEARN AND PRACTICE EASILY</text>
      <text x="450" y="170" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="bold" fill="#0f172a">Certificate of Academic Completion</text>
      <text x="450" y="235" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#475569">Awarded to</text>
      <text x="450" y="290" text-anchor="middle" font-family="sans-serif" font-size="32" font-weight="bold" fill="#1d4ed8">${user.name.replace(/</g, '&lt;')}</text>
      <text x="450" y="355" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#334155">for completing ${certSubject.title.replace(/</g, '&lt;')} (${certSubject.code}) with ${bestSubjectScore}% peak quiz score.</text>
      <text x="450" y="470" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#64748b">Issued on ${new Date().toISOString().slice(0, 10)} · Verified Academic Achievement</text>
    </svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certificate-${certSubject.code.toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Quiz Launcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Smart Quiz & Practice Hub
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Adaptive topic recommendations · 5 question formats (MCQ, True/False, Fill-in-Blank, Numerical, Short Answer) · Weakness Detector
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={timedMode}
              onChange={(e) => setTimedMode(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>Timed Exam Mode</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['recommended', 'Smart Recommended'],
              ['chapter', 'Chapter-Wise'],
              ['subject', 'Subject-Wise'],
              ['semester', 'Semester-Wise'],
              ['pyq', 'Previous-Year PYQs'],
              ['daily_challenge', 'Daily Challenge'],
              ['mock_test', 'Full Mock Test'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setScope(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scope === key
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label htmlFor="quiz-sub" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Subject
            </label>
            <select
              id="quiz-sub"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="quiz-ch" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Chapter
            </label>
            <select
              id="quiz-ch"
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startQuiz}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-xs transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Quiz</span>
            </button>
            <button
              type="button"
              onClick={handleAiPracticeGen}
              disabled={aiGenLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 font-semibold px-3.5 py-2.5 text-xs hover:bg-purple-100 dark:hover:bg-purple-900/40 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiGenLoading ? 'Generating...' : 'AI Extra Drill'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Active Timed Quiz Form */}
      {running && activeQuestions.length > 0 && (
        <form
          onSubmit={handleSubmitQuiz}
          className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-white dark:bg-slate-900 p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {activeQuizTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeQuestions.length} questions · Answer all prompts below
              </p>
            </div>
            <div className="inline-flex items-center gap-2 font-mono tabular-nums text-sm font-semibold text-blue-700 dark:text-blue-300">
              <Clock className="w-4 h-4" />
              <span>
                {timedMode
                  ? `Time Left: ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
                  : `Elapsed: ${elapsedSeconds}s`}
              </span>
            </div>
          </div>

          <div className="space-y-5">
            {activeQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {idx + 1}. {q.prompt}
                  </p>
                  <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                    {q.format.replace('_', ' ')} · {q.marks}M
                  </span>
                </div>

                {(q.format === 'mcq' || q.format === 'true_false') && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt) => {
                      const chosen = answers[q.id] === opt;
                      return (
                        <label
                          key={opt}
                          className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                            chosen
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={opt}
                            checked={chosen}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className="text-blue-600"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div>
                    <label htmlFor={`ans-${q.id}`} className="sr-only">
                      Answer for question {idx + 1}
                    </label>
                    <input
                      id={`ans-${q.id}`}
                      type={q.format === 'numerical' ? 'text' : 'text'}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder={
                        q.format === 'numerical'
                          ? 'Enter numeric value (e.g. 15 or 0.6)'
                          : 'Type your concise answer...'
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setRunning(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 text-sm disabled:opacity-50"
            >
              {submitting ? 'Evaluating...' : 'Submit Quiz & View Analysis'}
            </button>
          </div>
        </form>
      )}

      {/* Latest Quiz Result */}
      {latestResult && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Quiz Evaluation: {latestResult.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Completed in {latestResult.durationSeconds}s
              </p>
            </div>
            <div className="flex items-center gap-6 font-mono tabular-nums">
              <div className="text-right">
                <p className="text-xs text-slate-500">Marks</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">
                  {latestResult.obtainedMarks} / {latestResult.totalMarks}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Score</p>
                <p className="text-lg font-bold text-blue-600 dark:text-blue-400">
                  {latestResult.percentage}%
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Accuracy</p>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {latestResult.correctCount}✓ / {latestResult.incorrectCount}✗
                </p>
              </div>
            </div>
          </div>

          {latestResult.weakTopics.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Weakness Detector · Topics Recommended for Revision
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                  {latestResult.weakTopics.join(' · ')}
                </p>
              </div>
              {latestResult.subjectId && latestResult.chapterId && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateChapter(latestResult.subjectId!, latestResult.chapterId!)
                  }
                  className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline whitespace-nowrap"
                >
                  Open Revision Chapter →
                </button>
              )}
            </div>
          )}

          <div className="space-y-3">
            {latestResult.breakdown.map((b, i) => (
              <div
                key={b.questionId}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {i + 1}. {b.prompt}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      b.isCorrect
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {b.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    <span>
                      {b.marksAwarded}/{b.maxMarks}M
                    </span>
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Your Answer: <span className="font-mono">{b.userAnswer}</span> · Correct Answer:{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {b.correctAnswer}
                  </span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Explanation: {b.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Generated Practice Drill */}
      {aiQuizQuestions.length > 0 && (
        <div className="rounded-2xl border border-purple-200 dark:border-purple-900 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            AI-Generated Extra Practice Questions
          </h2>
          <div className="space-y-3">
            {aiQuizQuestions.map((q, idx) => (
              <details
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4"
              >
                <summary className="cursor-pointer text-sm font-semibold text-slate-900 dark:text-white">
                  {idx + 1}. {q.prompt}
                </summary>
                <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {q.options?.length > 0 && <p>Options: {q.options.join(' | ')}</p>}
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Answer: {q.correctAnswer}
                  </p>
                  <p>{q.explanation}</p>
                </div>
              </details>
            ))}
          </div>
        </div>
      )}

      {/* Performance Dashboard, Weakness Detector & Certificate Eligibility */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Quiz History & Score Progress
          </h2>
          {attempts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete your first quiz above to view score history charts and weak-topic analytics.
            </p>
          ) : (
            <div className="space-y-3">
              {attempts.slice(0, 8).map((att) => (
                <div key={att.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[260px]">
                      {att.title}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {att.obtainedMarks}/{att.totalMarks} ({att.percentage}%) · {att.durationSeconds}s
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(4, att.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Weakness Detector
            </h2>
            {allWeakTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No recurring weak topics detected yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {allWeakTopics.slice(0, 5).map((wt) => (
                  <li key={wt.topic} className="py-2 flex items-center justify-between">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {wt.topic}
                    </span>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      Missed {wt.missed}x
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Course Completion Certificate
              </h2>
            </div>
            <div>
              <label htmlFor="cert-sub" className="sr-only">
                Select subject for certificate
              </label>
              <select
                id="cert-sub"
                value={certSubjectId}
                onChange={(e) => setCertSubjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.title}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">{certCheck.reason}</p>
            <button
              type="button"
              disabled={!certCheck.eligible}
              onClick={downloadCertificate}
              className="w-full rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold py-2 text-xs transition-colors"
            >
              {certCheck.eligible ? 'Download Certificate (SVG)' : 'Complete Criteria to Unlock'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
