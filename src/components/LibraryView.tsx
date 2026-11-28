import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Circle,
  Lock,
  MessageSquare,
  RotateCw,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  Branch,
  Chapter,
  Course,
  MindMapNode,
  Subject,
  University,
  UserProfile,
} from '../types/academic';
import {
  buildFallbackMindMap,
  filterCurriculumSubjects,
} from '../utils/academicLogic';
import { MindMapCanvas } from './MindMapCanvas';

interface LibraryViewProps {
  universities: University[];
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  chapters: Chapter[];
  user: UserProfile | null;
  initialCourseId?: string;
  initialBranchId?: string;
  initialSubjectId?: string;
  initialChapterId?: string;
  onUserUpdated: (user: UserProfile) => void;
  onStartChapterQuiz: (subjectId: string, chapterId: string) => void;
  onRequireAuth: () => void;
  onGoPricing: () => void;
}

export function LibraryView({
  universities,
  courses,
  branches,
  subjects,
  chapters,
  user,
  initialCourseId = '',
  initialBranchId = '',
  initialSubjectId = '',
  initialChapterId = '',
  onUserUpdated,
  onStartChapterQuiz,
  onRequireAuth,
  onGoPricing,
}: LibraryViewProps) {
  const [universityId, setUniversityId] = useState('');
  const [courseId, setCourseId] = useState(initialCourseId);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [semester, setSemester] = useState<number | ''>('');
  const [query, setQuery] = useState('');

  const [selectedSubjectId, setSelectedSubjectId] = useState(
    initialSubjectId || subjects[0]?.id || ''
  );
  const [selectedChapterId, setSelectedChapterId] = useState(initialChapterId || '');
  const [activeTab, setActiveTab] = useState<
    'theory' | 'formulas' | 'pyqs' | 'mindmap' | 'flashcards'
  >('theory');
  const [contentTier, setContentTier] = useState<'free' | 'premium'>('free');

  // Flashcard state
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Mind Map AI override
  const [aiMindMaps, setAiMindMaps] = useState<Record<string, MindMapNode>>({});
  const [generatingMap, setGeneratingMap] = useState(false);

  // Ask AI About This Topic inline drawer
  const [askOpen, setAskOpen] = useState(false);
  const [askInput, setAskInput] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askHistory, setAskHistory] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);

  useEffect(() => {
    if (initialCourseId) setCourseId(initialCourseId);
    if (initialBranchId) setBranchId(initialBranchId);
    if (initialSubjectId) setSelectedSubjectId(initialSubjectId);
    if (initialChapterId) setSelectedChapterId(initialChapterId);
  }, [initialCourseId, initialBranchId, initialSubjectId, initialChapterId]);

  const availableBranches = useMemo(
    () => (courseId ? branches.filter((b) => b.courseId === courseId) : branches),
    [branches, courseId]
  );

  const filteredSubjects = useMemo(
    () =>
      filterCurriculumSubjects(subjects, chapters, {
        universityId: universityId || undefined,
        courseId: courseId || undefined,
        branchId: branchId || undefined,
        semester: semester === '' ? undefined : semester,
        query: query || undefined,
      }),
    [subjects, chapters, universityId, courseId, branchId, semester, query]
  );

  useEffect(() => {
    if (
      filteredSubjects.length > 0 &&
      !filteredSubjects.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId(filteredSubjects[0].id);
    }
  }, [filteredSubjects, selectedSubjectId]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || filteredSubjects[0] || null,
    [subjects, filteredSubjects, selectedSubjectId]
  );

  const subjectChapters = useMemo(
    () => (activeSubject ? chapters.filter((c) => c.subjectId === activeSubject.id) : []),
    [chapters, activeSubject]
  );

  useEffect(() => {
    if (
      subjectChapters.length > 0 &&
      !subjectChapters.some((c) => c.id === selectedChapterId)
    ) {
      setSelectedChapterId(subjectChapters[0].id);
      setCardIdx(0);
      setCardFlipped(false);
    }
  }, [subjectChapters, selectedChapterId]);

  const activeChapter = useMemo(
    () => subjectChapters.find((c) => c.id === selectedChapterId) || subjectChapters[0] || null,
    [subjectChapters, selectedChapterId]
  );

  // Track recently viewed chapter when signed in
  useEffect(() => {
    if (user && activeChapter) {
      api
        .logActivity('view_chapter', activeChapter.id)
        .then((res) => onUserUpdated(res.user))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter?.id]);

  const hasPremiumAccess =
    user?.role === 'Premium Student' ||
    user?.role === 'Administrator' ||
    user?.subscriptionStatus === 'active';

  const handleToggleComplete = async () => {
    if (!user || !activeChapter) {
      onRequireAuth();
      return;
    }
    const res = await api.logActivity('toggle_complete_chapter', activeChapter.id);
    onUserUpdated(res.user);
  };

  const handleToggleBookmark = async () => {
    if (!user || !activeChapter) {
      onRequireAuth();
      return;
    }
    const res = await api.logActivity('toggle_bookmark_chapter', activeChapter.id);
    onUserUpdated(res.user);
  };

  const handleAiMindMap = async () => {
    if (!activeSubject || !activeChapter) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setGeneratingMap(true);
    try {
      const res = await api.aiMindMap({
        subjectTitle: activeSubject.title,
        chapterTitle: activeChapter.title,
        content: [activeChapter.overview, ...activeChapter.shortNotes].join('\n'),
      });
      setAiMindMaps((prev) => ({ ...prev, [activeChapter.id]: res.mindMap }));
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to generate AI mind map');
    } finally {
      setGeneratingMap(false);
    }
  };

  const handleAskTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askInput.trim() || !activeChapter || !activeSubject) return;
    const question = askInput.trim();
    setAskInput('');
    setAskError(null);
    setAskHistory((prev) => [...prev, { role: 'user', text: question }]);
    setAskLoading(true);

    const courseObj = courses.find((c) => c.id === activeSubject.courseId);
    const branchObj = branches.find((b) => b.id === activeSubject.branchId);

    try {
      const res = await api.aiChat({
        message: question,
        history: askHistory,
        courseName: courseObj?.name,
        branchName: branchObj?.name,
        semester: activeSubject.semester,
        subjectTitle: activeSubject.title,
        chapterTitle: activeChapter.title,
        chapterContent: [
          activeChapter.overview,
          ...activeChapter.shortNotes,
          ...activeChapter.definitions.map((d) => `${d.term}: ${d.meaning}`),
        ].join('\n'),
      });
      setAskHistory((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'AI Tutor unavailable');
    } finally {
      setAskLoading(false);
    }
  };

  const isCompleted = activeChapter ? user?.completedChapterIds.includes(activeChapter.id) : false;
  const isBookmarked = activeChapter ? user?.bookmarkedChapterIds.includes(activeChapter.id) : false;

  const activeMindMap = activeChapter
    ? aiMindMaps[activeChapter.id] || buildFallbackMindMap(activeChapter)
    : null;

  return (
    <div className="space-y-6 pb-16">
      {/* Hierarchy Filter Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Academic Course & Subject Library
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              University → Course → Branch → Semester → Subject → Chapter · Sample curriculum labeled for practice
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredSubjects.length} subjects matched
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="lib-uni" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              University
            </label>
            <select
              id="lib-uni"
              value={universityId}
              onChange={(e) => setUniversityId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Universities</option>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.shortCode} — {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lib-course" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Course
            </label>
            <select
              id="lib-course"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setBranchId('');
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Courses ({courses.length})</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lib-branch" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Branch
            </label>
            <select
              id="lib-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Branches ({availableBranches.length})</option>
              {availableBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lib-sem" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Semester
            </label>
            <select
              id="lib-sem"
              value={semester}
              onChange={(e) => setSemester(e.target.value ? Number(e.target.value) : '')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>
                  Semester {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lib-search" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Search Subject / Topic
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="lib-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="AVL, Carnot, K-Map..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Subjects & Chapters */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Subjects
            </h2>
            {filteredSubjects.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No subjects match the current filter. Clear filters or ask an Administrator to upload the syllabus.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setUniversityId('');
                    setCourseId('');
                    setBranchId('');
                    setSemester('');
                    setQuery('');
                  }}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredSubjects.map((sub) => {
                  const active = activeSubject?.id === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedSubjectId(sub.id)}
                      className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-colors ${
                        active
                          ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700'
                          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {sub.code} · Sem {sub.semester} · {sub.credits} Cr
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {sub.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeSubject && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Chapters & Syllabus
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {subjectChapters.length} chapters
                </span>
              </div>

              <div className="space-y-1.5">
                {subjectChapters.map((ch) => {
                  const isSel = activeChapter?.id === ch.id;
                  const done = user?.completedChapterIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedChapterId(ch.id);
                        setCardIdx(0);
                        setCardFlipped(false);
                      }}
                      className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-colors flex items-start justify-between gap-2 ${
                        isSel
                          ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700'
                          : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Unit {ch.unitNumber} · {ch.estimatedMinutes} min
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {ch.title}
                        </p>
                      </div>
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />}
                    </button>
                  );
                })}
              </div>

              {activeSubject.syllabusUnits.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Unit Syllabus Outline
                  </p>
                  {activeSubject.syllabusUnits.map((u) => (
                    <div key={u.unitNumber} className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Unit {u.unitNumber}: {u.title}
                      </span>{' '}
                      — {u.topics.join(', ')}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Right Main Chapter Workspace */}
        <section className="lg:col-span-8 space-y-5">
          {!activeChapter || !activeSubject ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Select a subject and chapter from the curriculum list to start studying.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
              {/* Chapter Header */}
              <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeSubject.code} · {activeSubject.title} · Unit {activeChapter.unitNumber} ·{' '}
                    {activeChapter.isSampleContent ? 'Sample Academic Content' : 'Official Syllabus'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleBookmark}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {isBookmarked ? (
                        <BookmarkCheck className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" />
                      )}
                      <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleComplete}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        isCompleted
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Circle className="w-3.5 h-3.5" />
                      )}
                      <span>{isCompleted ? 'Completed' : 'Mark Complete'}</span>
                    </button>
                  </div>
                </div>

                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {activeChapter.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeChapter.overview}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {/* Workspace Section Tabs */}
                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    {(
                      [
                        ['theory', 'Theory & Notes'],
                        ['formulas', 'Formulas & Examples'],
                        ['pyqs', 'Exam & PYQs'],
                        ['mindmap', 'Mind Map'],
                        ['flashcards', 'Flashcards'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveTab(key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          activeTab === key
                            ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAskOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold px-3.5 py-2 transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Ask AI About This Topic</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartChapterQuiz(activeSubject.id, activeChapter.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Practice Chapter Quiz</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Inline "Ask AI About This Topic" Panel */}
              {askOpen && (
                <div className="rounded-xl border border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        Ask AI About: {activeChapter.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Automatically grounded in {activeSubject.title} (Sem {activeSubject.semester})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAskOpen(false)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Close
                    </button>
                  </div>

                  {askHistory.length > 0 && (
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {askHistory.map((m, i) => (
                        <div
                          key={i}
                          className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                            m.role === 'user'
                              ? 'bg-blue-600 text-white ml-8'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-4'
                          }`}
                        >
                          {m.text}
                        </div>
                      ))}
                    </div>
                  )}

                  {askError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{askError}</p>
                  )}

                  <form onSubmit={handleAskTopic} className="flex gap-2">
                    <label htmlFor="ask-topic-input" className="sr-only">
                      Ask AI a question about this chapter
                    </label>
                    <input
                      id="ask-topic-input"
                      type="text"
                      value={askInput}
                      onChange={(e) => setAskInput(e.target.value)}
                      placeholder="e.g. Explain LR rotation with an example or summarize key formulas"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={askLoading}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{askLoading ? 'Thinking...' : 'Ask AI'}</span>
                    </button>
                  </form>
                </div>
              )}

              {/* Tab Content */}
              {activeTab === 'theory' && (
                <div className="space-y-6">
                  {/* Free vs Premium Level Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setContentTier('free')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          contentTier === 'free'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Free Study Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => setContentTier('premium')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          contentTier === 'premium'
                            ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Premium Deep Dive
                      </button>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {hasPremiumAccess ? 'Premium Access Unlocked' : 'Free Plan View'}
                    </span>
                  </div>

                  {contentTier === 'free' ? (
                    <div className="space-y-6">
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-2.5">
                          Short Revision Notes
                        </h3>
                        <ul className="space-y-2 list-disc pl-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {activeChapter.shortNotes.map((note, idx) => (
                            <li key={idx}>{note}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-2.5">
                          Important Definitions
                        </h3>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                          {activeChapter.definitions.map((d, idx) => (
                            <div key={idx} className="p-3.5">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {d.term}
                              </p>
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                {d.meaning}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          Topic-Wise Theory
                        </h3>
                        {activeChapter.topics.map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                          >
                            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              {t.title}
                            </h4>
                            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                              {t.freeSummary}
                            </p>
                            <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">
                              Key Principle: {t.keyDefinition}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Real-World Application: {t.realWorldApplication}
                            </p>
                            {(t.advantages || t.disadvantages) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                                {t.advantages && (
                                  <div>
                                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      Advantages
                                    </p>
                                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 mt-1 space-y-0.5">
                                      {t.advantages.map((a, i) => (
                                        <li key={i}>{a}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {t.disadvantages && (
                                  <div>
                                    <p className="font-semibold text-amber-700 dark:text-amber-400">
                                      Limitations
                                    </p>
                                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 mt-1 space-y-0.5">
                                      {t.disadvantages.map((d, i) => (
                                        <li key={i}>{d}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : hasPremiumAccess ? (
                    <div className="space-y-6">
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-2.5">
                          Detailed Chapter Explanation
                        </h3>
                        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {activeChapter.detailedNotes.map((p, idx) => (
                            <p key={idx}>{p}</p>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-3">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          Advanced Technical Analysis
                        </h3>
                        {activeChapter.topics.map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/30 dark:bg-purple-950/20 p-4"
                          >
                            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              {t.title}
                            </h4>
                            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                              {t.premiumDeepDive}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-6 text-center space-y-3">
                      <Lock className="w-7 h-7 text-purple-600 mx-auto" />
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Unlock Detailed Premium Chapter Explanations & Solved Numericals
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                        Upgrade to Semester Pass (₹299) or Annual Scholar Pro (₹799) to unlock full derivations, advanced numericals, PYQ analysis, and downloadable notes.
                      </p>
                      <button
                        type="button"
                        onClick={onGoPricing}
                        className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold px-4 py-2.5"
                      >
                        <span>View Subscription Plans</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'formulas' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
                      Formula Library
                    </h3>
                    <div className="grid grid-cols-1 gap-3">
                      {activeChapter.formulas.map((f) => (
                        <div
                          key={f.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4"
                        >
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {f.title}
                          </p>
                          <p className="mt-1.5 font-mono text-sm font-semibold text-blue-700 dark:text-blue-300">
                            {f.expression}
                          </p>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                            Variables: {f.variables}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
                      Step-by-Step Solved Examples
                    </h3>
                    <div className="space-y-3">
                      {activeChapter.solvedExamples.map((ex) => {
                        const locked = ex.isPremium && !hasPremiumAccess;
                        return (
                          <div
                            key={ex.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {ex.problem}
                              </p>
                              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                                {ex.isPremium ? 'Premium Example' : 'Free Example'}
                              </span>
                            </div>
                            {locked ? (
                              <div className="flex items-center justify-between pt-2">
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  Full step-by-step numerical solution available on Premium Plan.
                                </span>
                                <button
                                  type="button"
                                  onClick={onGoPricing}
                                  className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                                >
                                  Unlock →
                                </button>
                              </div>
                            ) : (
                              <>
                                <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                                  {ex.steps.map((s, idx) => (
                                    <li key={idx}>{s}</li>
                                  ))}
                                </ol>
                                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 font-mono">
                                  Answer: {ex.finalAnswer}
                                </p>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'pyqs' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
                      Important Examination Questions
                    </h3>
                    <div className="space-y-3">
                      {activeChapter.importantQuestions.map((iq, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              {iq.question}
                            </p>
                            <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                              {iq.marks} Marks
                            </span>
                          </div>
                          {iq.isPremium && !hasPremiumAccess ? (
                            <p className="text-xs text-purple-600 dark:text-purple-400">
                              Detailed model answer unlocked in Premium Plan.
                            </p>
                          ) : (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {iq.answer}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
                      Previous-Year University Papers (Sample Reference)
                    </h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                      {activeChapter.previousYearQuestions.map((pyq, idx) => (
                        <div key={idx} className="p-4 flex items-start justify-between gap-4">
                          <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {pyq.university} · {pyq.year}
                            </p>
                            <p className="mt-1 text-sm text-slate-900 dark:text-white">
                              {pyq.question}
                            </p>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                            {pyq.marks}M
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'mindmap' && activeMindMap && (
                <MindMapCanvas
                  rootNode={activeMindMap}
                  chapterTitle={activeChapter.title}
                  canDownload={Boolean(hasPremiumAccess)}
                  onGenerateWithAi={handleAiMindMap}
                  isGenerating={generatingMap}
                  onRequestUpgrade={onGoPricing}
                />
              )}

              {activeTab === 'flashcards' && (
                <div className="space-y-4">
                  {activeChapter.flashcards.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No flashcards available for this chapter yet.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          Topic: {activeChapter.flashcards[cardIdx]?.topic}
                        </span>
                        <span className="tabular-nums font-mono">
                          Card {cardIdx + 1} / {activeChapter.flashcards.length}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCardFlipped((f) => !f)}
                        className="w-full min-h-[190px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-8 flex flex-col items-center justify-center text-center gap-3 hover:border-blue-400 transition-colors"
                      >
                        <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                          {cardFlipped ? 'Answer (Click to flip)' : 'Prompt (Click to reveal answer)'}
                        </span>
                        <p className="font-display text-lg font-semibold text-slate-900 dark:text-white max-w-lg">
                          {cardFlipped
                            ? activeChapter.flashcards[cardIdx]?.back
                            : activeChapter.flashcards[cardIdx]?.front}
                        </p>
                        <RotateCw className="w-4 h-4 text-slate-400" />
                      </button>

                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            setCardIdx((i) =>
                              i === 0 ? activeChapter.flashcards.length - 1 : i - 1
                            );
                            setCardFlipped(false);
                          }}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Previous Card
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCardIdx((i) => (i + 1) % activeChapter.flashcards.length);
                            setCardFlipped(false);
                          }}
                          className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold"
                        >
                          Next Card
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
