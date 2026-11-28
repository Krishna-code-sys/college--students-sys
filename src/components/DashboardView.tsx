import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Flame,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  Branch,
  Chapter,
  Course,
  QuizAttempt,
  Subject,
  University,
  UserProfile,
} from '../types/academic';
import { computeStudyStreak } from '../utils/academicLogic';

interface DashboardViewProps {
  user: UserProfile;
  universities: University[];
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  chapters: Chapter[];
  attempts: QuizAttempt[];
  onUserUpdated: (user: UserProfile) => void;
  onOpenChapter: (subjectId: string, chapterId: string) => void;
  onStartQuiz: (subjectId: string, chapterId: string) => void;
  onGoPricing: () => void;
}

export function DashboardView({
  user,
  universities,
  courses,
  branches,
  subjects,
  chapters,
  attempts,
  onUserUpdated,
  onOpenChapter,
  onStartQuiz,
  onGoPricing,
}: DashboardViewProps) {
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profName, setProfName] = useState(user.name);
  const [profCollege, setProfCollege] = useState(user.collegeName);
  const [profUni, setProfUni] = useState(user.universityId);
  const [profCourse, setProfCourse] = useState(user.courseId);
  const [profBranch, setProfBranch] = useState(user.branchId);
  const [profSem, setProfSem] = useState(user.semester);
  const [profAvatar, setProfAvatar] = useState(user.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);

  const uniObj = universities.find((u) => u.id === user.universityId);
  const courseObj = courses.find((c) => c.id === user.courseId);
  const branchObj = branches.find((b) => b.id === user.branchId);

  const streak = computeStudyStreak(user.activityDates, new Date().toISOString());
  const completionPct =
    chapters.length > 0
      ? Math.round((user.completedChapterIds.length / chapters.length) * 100)
      : 0;
  const avgQuiz =
    attempts.length > 0
      ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length)
      : 0;

  const recentChapters = user.recentChapterIds
    .map((id) => chapters.find((c) => c.id === id))
    .filter((c): c is Chapter => Boolean(c));

  const bookmarkedChapters = user.bookmarkedChapterIds
    .map((id) => chapters.find((c) => c.id === id))
    .filter((c): c is Chapter => Boolean(c));

  const recommendedChapter = recentChapters[0] || chapters[0];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        name: profName,
        collegeName: profCollege,
        universityId: profUni,
        courseId: profCourse,
        branchId: profBranch,
        semester: profSem,
        avatarUrl: profAvatar,
      });
      onUserUpdated(res.user);
      setEditingProfile(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    const updatedGoals = [
      ...user.studyGoals,
      {
        id: `goal-${Date.now()}`,
        title: newGoalTitle.trim(),
        targetDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        completed: false,
      },
    ];
    const res = await api.updateProfile({ studyGoals: updatedGoals });
    onUserUpdated(res.user);
    setNewGoalTitle('');
  };

  const handleToggleGoal = async (goalId: string) => {
    const updatedGoals = user.studyGoals.map((g) =>
      g.id === goalId ? { ...g, completed: !g.completed } : g
    );
    const res = await api.updateProfile({ studyGoals: updatedGoals });
    onUserUpdated(res.user);
  };

  const handleDeleteGoal = async (goalId: string) => {
    const updatedGoals = user.studyGoals.filter((g) => g.id !== goalId);
    const res = await api.updateProfile({ studyGoals: updatedGoals });
    onUserUpdated(res.user);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Student Profile Summary */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
            />
            <div>
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                {user.role} · Subscription: {user.subscriptionStatus === 'active' ? 'Premium Active' : 'Free Plan'}
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {user.name}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {uniObj?.shortCode || 'University'} · {user.collegeName} · {courseObj?.code} ({branchObj?.code}) · Semester {user.semester}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingProfile((v) => !v)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {editingProfile ? 'Cancel Edit' : 'Edit Profile'}
            </button>
            {user.subscriptionStatus !== 'active' && (
              <button
                type="button"
                onClick={onGoPricing}
                className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 text-xs font-semibold"
              >
                Upgrade to Premium
              </button>
            )}
          </div>
        </div>

        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Name
              </label>
              <input
                id="prof-name"
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="prof-college" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                College
              </label>
              <input
                id="prof-college"
                value={profCollege}
                onChange={(e) => setProfCollege(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="prof-uni" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                University
              </label>
              <select
                id="prof-uni"
                value={profUni}
                onChange={(e) => setProfUni(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {universities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.shortCode} — {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-course" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Course
              </label>
              <select
                id="prof-course"
                value={profCourse}
                onChange={(e) => setProfCourse(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-branch" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Branch
              </label>
              <select
                id="prof-branch"
                value={profBranch}
                onChange={(e) => setProfBranch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-sem" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Semester & Portrait
              </label>
              <div className="flex gap-2">
                <select
                  id="prof-sem"
                  value={profSem}
                  onChange={(e) => setProfSem(Number(e.target.value))}
                  className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Sem {s}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Profile portrait"
                  value={profAvatar}
                  onChange={(e) => setProfAvatar(e.target.value)}
                  className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="/src/assets/images/avatar_student_priya_1795834379229.jpg">
                    Portrait A
                  </option>
                  <option value="/src/assets/images/avatar_student_arjun_1795834379154.jpg">
                    Portrait B
                  </option>
                </select>
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-5 py-2"
              >
                {savingProfile ? 'Saving...' : 'Save Academic Profile'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Daily Learning Streak</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <span>{streak} {streak === 1 ? 'Day' : 'Days'}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Chapter Completion</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {completionPct}% ({user.completedChapterIds.length}/{chapters.length})
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Quiz Average Score</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {avgQuiz}% ({attempts.length} {attempts.length === 1 ? 'quiz' : 'quizzes'})
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Saved Resources</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {user.bookmarkedChapterIds.length} Chapters · {user.bookmarkedNoteIds.length} Notes
          </p>
        </div>
      </div>

      {/* Continue Learning + Recommended Quiz */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Continue Learning & Recently Studied
          </h2>
          {recentChapters.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open any chapter in the Course Library to track your recent progress here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentChapters.map((ch) => {
                const sub = subjects.find((s) => s.id === ch.subjectId);
                return (
                  <div key={ch.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {sub?.code} · {sub?.title}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ch.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenChapter(ch.subjectId, ch.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 shrink-0"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {recommendedChapter && (
            <div className="rounded-xl border border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-purple-700 dark:text-purple-300">
                  Personalized Recommended Quiz
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {recommendedChapter.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onStartQuiz(recommendedChapter.subjectId, recommendedChapter.id)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold px-4 py-2 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Start Quiz</span>
              </button>
            </div>
          )}
        </div>

        {/* Upcoming Study Goals + Bookmarks */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Upcoming Study Goals
            </h2>
            <form onSubmit={handleAddGoal} className="flex gap-2">
              <input
                type="text"
                aria-label="New study goal"
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="Add goal (e.g. Revise K-Maps tonight)..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                aria-label="Add study goal"
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
            <div className="space-y-2">
              {user.studyGoals.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleGoal(g.id)}
                    className="flex items-center gap-2 text-left flex-1"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        g.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                    <span
                      className={`text-xs ${
                        g.completed
                          ? 'line-through text-slate-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {g.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGoal(g.id)}
                    aria-label={`Delete goal ${g.title}`}
                    className="text-slate-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Bookmarked Chapters
            </h2>
            {bookmarkedChapters.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bookmark chapters inside the Library for quick exam-night access.
              </p>
            ) : (
              <div className="space-y-2">
                {bookmarkedChapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onOpenChapter(ch.subjectId, ch.id)}
                    className="w-full text-left rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {ch.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
