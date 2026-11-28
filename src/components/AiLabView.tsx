import { useState } from 'react';
import {
  BrainCircuit,
  Calendar,
  FileText,
  Paperclip,
  Send,
  Sparkles,
  BookOpenCheck,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  Branch,
  Chapter,
  Course,
  StudyPlanEntry,
  Subject,
  UserProfile,
} from '../types/academic';

interface AiLabViewProps {
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  chapters: Chapter[];
  user: UserProfile | null;
  weakTopics: string[];
  onRequireAuth: () => void;
}

export function AiLabView({
  courses,
  branches,
  subjects,
  chapters,
  user,
  weakTopics,
  onRequireAuth,
}: AiLabViewProps) {
  const [mode, setMode] = useState<'chatbot' | 'summarizer' | 'planner' | 'assignment'>('chatbot');

  // Academic context selectors
  const [selectedCourseId, setSelectedCourseId] = useState(
    user?.courseId || courses[0]?.id || 'crs-btech'
  );
  const [selectedBranchId, setSelectedBranchId] = useState(
    user?.branchId || branches[0]?.id || 'br-cse'
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id || '');
  const [selectedChapterId, setSelectedChapterId] = useState(chapters[0]?.id || '');

  // Chatbot state
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([
    {
      role: 'assistant',
      text: 'Welcome to the AI Study Lab. Select your subject/chapter or upload an image, PDF, or study document, and ask any concept, math derivation, or code question.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [attachment, setAttachment] = useState<{
    mimeType: string;
    base64Data: string;
    fileName: string;
  } | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);

  // Summarizer state
  const [summaryText, setSummaryText] = useState('');
  const [summaryResult, setSummaryResult] = useState<{
    summary: string;
    keyFormulas: string[];
    examTips: string[];
  } | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Study Planner state
  const [dailyHours, setDailyHours] = useState(3);
  const [semester, setSemester] = useState(user?.semester || 3);
  const [timetable, setTimetable] = useState<StudyPlanEntry[]>([]);
  const [plannerLoading, setPlannerLoading] = useState(false);

  // Assignment Helper state
  const [assignmentPrompt, setAssignmentPrompt] = useState('');
  const [assignmentReply, setAssignmentReply] = useState('');
  const [assignmentLoading, setAssignmentLoading] = useState(false);

  const courseObj = courses.find((c) => c.id === selectedCourseId);
  const branchObj = branches.find((b) => b.id === selectedBranchId);
  const subjectObj = subjects.find((s) => s.id === selectedSubjectId);
  const chapterObj = chapters.find((c) => c.id === selectedChapterId);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setChatError('Please choose a file smaller than 4 MB for AI analysis.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setAttachment({
        mimeType: file.type || 'application/pdf',
        base64Data: base64,
        fileName: file.name,
      });
      setChatError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    setChatError(null);
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setChatLoading(true);
    try {
      const res = await api.aiChat({
        message: text,
        history: messages,
        courseName: courseObj?.name,
        branchName: branchObj?.name,
        semester,
        subjectTitle: subjectObj?.title,
        chapterTitle: chapterObj?.title,
        chapterContent: chapterObj
          ? `${chapterObj.overview}\n${chapterObj.shortNotes.join('\n')}`
          : undefined,
        attachment: attachment || undefined,
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
      setQuotaInfo({ remaining: res.remainingQuota, limit: res.dailyLimit });
      setAttachment(null);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to get AI response');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setChatError(null);
    setSummaryLoading(true);
    try {
      const rawText =
        summaryText.trim() ||
        (chapterObj ? `${chapterObj.overview}\n${chapterObj.detailedNotes.join('\n')}` : '');
      const res = await api.aiSummarize({
        subjectTitle: subjectObj?.title || 'Engineering Course',
        chapterTitle: chapterObj?.title || 'Study Notes',
        rawText,
      });
      setSummaryResult(res);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Summarization failed');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setChatError(null);
    setPlannerLoading(true);
    try {
      const relevantSubjects = subjects
        .filter((s) => !selectedBranchId || s.branchId === selectedBranchId)
        .map((s) => s.title);
      const res = await api.aiStudyPlanner({
        courseName: courseObj?.name || 'B.Tech',
        branchName: branchObj?.name || 'CSE',
        semester,
        dailyHours,
        weakTopics,
        subjects: relevantSubjects.length ? relevantSubjects : subjects.slice(0, 4).map((s) => s.title),
      });
      setTimetable(res.timetable || []);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Study planner failed');
    } finally {
      setPlannerLoading(false);
    }
  };

  const handleAssignmentHelp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignmentPrompt.trim()) return;
    setChatError(null);
    setAssignmentLoading(true);
    try {
      const res = await api.aiChat({
        message: `Assignment Helper Request (guide me step-by-step and explain the reasoning clearly without skipping steps):\n${assignmentPrompt}`,
        courseName: courseObj?.name,
        branchName: branchObj?.name,
        semester,
        subjectTitle: subjectObj?.title,
      });
      setAssignmentReply(res.reply);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Assignment helper failed');
    } finally {
      setAssignmentLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              AI Study Lab & Academic Assistant
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Grounded academic tutor · Document & image explanation · Chapter summariser · Personalized study timetable
            </p>
          </div>
          {quotaInfo && (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              AI Quota Remaining Today: {quotaInfo.remaining} / {quotaInfo.limit}
            </span>
          )}
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-fit">
          {(
            [
              ['chatbot', 'AI Tutor & Document Chat', BrainCircuit],
              ['summarizer', 'Chapter Summariser', FileText],
              ['planner', 'AI Study Planner', Calendar],
              ['assignment', 'Assignment Helper', BookOpenCheck],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setMode(key);
                setChatError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === key
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Context Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label htmlFor="ai-course" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Course
            </label>
            <select
              id="ai-course"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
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
            <label htmlFor="ai-branch" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Branch
            </label>
            <select
              id="ai-branch"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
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
            <label htmlFor="ai-subject" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Subject Context
            </label>
            <select
              id="ai-subject"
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
            <label htmlFor="ai-chapter" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Chapter Context
            </label>
            <select
              id="ai-chapter"
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {chatError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {chatError}
        </div>
      )}

      {mode === 'chatbot' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white ml-12'
                    : 'bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 mr-8'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              'Explain AVL LR double rotation step-by-step',
              'Solve a Round Robin CPU scheduling example',
              'Generate 3 exam questions on this chapter',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setChatInput(prompt)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendChat} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer hover:text-blue-600">
                <Paperclip className="w-4 h-4" />
                <span>
                  {attachment
                    ? `Attached: ${attachment.fileName}`
                    : 'Attach PDF, PNG, JPG, or TXT notes for AI explanation'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {attachment && (
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove file
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <label htmlFor="ai-chat-input" className="sr-only">
                Ask AI Study Chatbot
              </label>
              <input
                id="ai-chat-input"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a mathematical problem, code walkthrough, formula derivation, or question about your uploaded file..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>{chatLoading ? 'Solving...' : 'Send'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {mode === 'summarizer' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <form onSubmit={handleSummarize} className="space-y-4">
            <div>
              <label htmlFor="sum-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Paste Chapter Text or Leave Blank to Summarize Selected Chapter ({chapterObj?.title})
              </label>
              <textarea
                id="sum-input"
                rows={5}
                value={summaryText}
                onChange={(e) => setSummaryText(e.target.value)}
                placeholder="Paste lengthy lecture text or leave blank to condense the currently selected curriculum chapter..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={summaryLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{summaryLoading ? 'Summarizing...' : 'Generate Revision Summary'}</span>
            </button>
          </form>

          {summaryResult && (
            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Concise Revision Notes
                </h3>
                <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {summaryResult.summary}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <h4 className="font-display text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Essential Formulas & Rules
                  </h4>
                  <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {summaryResult.keyFormulas.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <h4 className="font-display text-xs font-semibold text-purple-600 dark:text-purple-400">
                    Exam Preparation Pointers
                  </h4>
                  <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {summaryResult.examTips.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'planner' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <form onSubmit={handleGeneratePlan} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="plan-hours" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Daily Study Hours
              </label>
              <input
                id="plan-hours"
                type="number"
                min={1}
                max={12}
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="plan-sem" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Semester
              </label>
              <select
                id="plan-sem"
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={plannerLoading}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-5 text-sm transition-colors disabled:opacity-50"
            >
              {plannerLoading ? 'Building Timetable...' : 'Generate Weekly Study Timetable'}
            </button>
          </form>

          {timetable.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-4 font-semibold">Day</th>
                    <th className="py-2.5 px-4 font-semibold">Time Slot</th>
                    <th className="py-2.5 px-4 font-semibold">Subject</th>
                    <th className="py-2.5 px-4 font-semibold">Focus Topic</th>
                    <th className="py-2.5 px-4 font-semibold">Activity</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {timetable.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{row.day}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400">{row.slot}</td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">{row.subject}</td>
                      <td className="py-2.5 px-4 text-blue-700 dark:text-blue-300">{row.focusTopic}</td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{row.activity}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.durationMinutes} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {mode === 'assignment' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <form onSubmit={handleAssignmentHelp} className="space-y-3">
            <label htmlFor="assign-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Paste Your Assignment Problem or Lab Task
            </label>
            <textarea
              id="assign-input"
              rows={4}
              value={assignmentPrompt}
              onChange={(e) => setAssignmentPrompt(e.target.value)}
              placeholder="e.g. Write and trace a C++ function to check if a binary tree is height-balanced (AVL property)..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={assignmentLoading}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-5 text-sm disabled:opacity-50"
            >
              {assignmentLoading ? 'Preparing Guided Walkthrough...' : 'Explain Assignment Step-by-Step'}
            </button>
          </form>

          {assignmentReply && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {assignmentReply}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
