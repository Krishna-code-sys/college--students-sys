import { ArrowRight, BookOpen, BrainCircuit, CheckCircle2, Compass, Layers, Users } from 'lucide-react';
import type { Branch, Course, Subject } from '../types/academic';

interface LandingViewProps {
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  onNavigate: (view: 'library' | 'ai-lab' | 'quizzes' | 'community' | 'pricing' | 'contact') => void;
  onSelectBranch: (courseId: string, branchId: string) => void;
  onSelectSubject: (subjectId: string) => void;
  onOpenAuth: () => void;
}

export function LandingView({
  courses,
  branches,
  subjects,
  onNavigate,
  onSelectBranch,
  onSelectSubject,
  onOpenAuth,
}: LandingViewProps) {
  const btechBranches = branches.filter((b) => b.courseId === 'crs-btech');
  const otherCourses = courses.filter((c) => c.id !== 'crs-btech');

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Split */}
      <section className="pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 tracking-wide">
              B.Tech & University Academic Workspace · 16 Engineering Branches · 14 Degree Programs
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
              Learn, practice, and master every university semester in one place.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Navigate structured university syllabi, revise with interactive chapter mind maps, test yourself with adaptive quizzes, collaborate in study rooms, and ask our AI tutor directly inside any topic.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-3 text-sm transition-colors whitespace-nowrap shrink-0"
              >
                <span>Explore Course Library</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai-lab')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-semibold px-5 py-3 text-sm transition-colors whitespace-nowrap shrink-0"
              >
                <BrainCircuit className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Open AI Study Lab</span>
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Student Sign In</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-blue-50 to-purple-50 dark:from-slate-900 dark:to-indigo-950">
              <img
                src="/src/assets/images/hero_campus_study_1795834378088.jpg"
                alt="University engineering students collaborating in a modern sunlit study hub"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6">
                <p className="text-xs font-medium text-blue-200">
                  University → Course → Branch → Year → Semester → Subject → Chapter
                </p>
                <p className="mt-1 font-display text-base font-semibold text-white">
                  Structured theory, formulas, solved numericals, mind maps, and PYQ drills.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-Column Academic Capability Strip */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Layers,
              title: 'Full Syllabus Hierarchy',
              detail: `${courses.length} degree programs and ${branches.length} branches organized down to topic level.`,
              action: () => onNavigate('library'),
            },
            {
              icon: BrainCircuit,
              title: 'Ask AI About Any Topic',
              detail: 'Context-aware tutor plus PDF/image upload explanation and weekly study planner.',
              action: () => onNavigate('ai-lab'),
            },
            {
              icon: Compass,
              title: 'Interactive Mind Maps',
              detail: 'Expandable branch diagrams, quick revision toggle, and downloadable study exports.',
              action: () => onNavigate('library'),
            },
            {
              icon: CheckCircle2,
              title: 'Smart Quizzes & Weakness Lab',
              detail: 'MCQ, numerical, fill-in-blank, and timed mock tests with weak-topic detection.',
              action: () => onNavigate('quizzes'),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={item.action}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-3" />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.detail}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* B.Tech Branches + University Courses Directory */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Engineering & University Curriculum Directory
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Select your branch or university degree to open semester subjects, theory notes, and practice tests.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Browse full library →
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Bachelor of Technology (B.Tech) Branches
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {btechBranches.length} Branches
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {btechBranches.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => onSelectBranch('crs-btech', branch.id)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-left hover:bg-blue-50/60 dark:hover:bg-blue-950/30 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                >
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                    {branch.name}
                  </span>
                  <span className="text-xs font-mono text-blue-600 dark:text-blue-400 shrink-0">
                    {branch.code}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Other University Courses
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {otherCourses.length} Programs
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {otherCourses.map((course) => {
                const defaultBranch = branches.find((b) => b.courseId === course.id);
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => onSelectBranch(course.id, defaultBranch?.id || '')}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                      {course.name}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {course.durationYears} yrs
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Sample Subjects */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Featured Sample Subjects Ready to Study
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Sample academic modules include theory, formulas, solved examples, mind maps, flashcards, and quizzes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {subjects.slice(0, 4).map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onSelectSubject(sub.id)}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-purple-400 dark:hover:border-purple-700 transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {sub.code} · Sem {sub.semester} · Sample Content
                </p>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  {sub.title}
                </h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                  {sub.introduction}
                </p>
              </div>
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                Open chapters & mind map →
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Visual AI & Mind Map Showcase */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="aspect-4/3 bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <img
              src="/src/assets/images/feature_ai_tutor_1795834378921.jpg"
              alt="Technical isometric diagram of engineering equations, logic circuits, and structured knowledge blocks"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Context-Aware AI Tutor & Document Explainer
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Ask questions right from any chapter or upload class PDFs and whiteboard photos. Receive step-by-step derivations, code walkthroughs, and grounded exam guidance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai-lab')}
              className="self-start inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold px-4 py-2.5 hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>Try AI Study Lab</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="aspect-4/3 bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <img
              src="/src/assets/images/feature_mindmap_lab_1795834378632.jpg"
              alt="Clean technical mind map flowchart connecting engineering architecture concepts"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Visual Mind Maps & Collaborative Study Rooms
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Compress 40-page chapters into expandable visual hierarchies, share verified notes with your semester peers, and run timed group quiz sprints.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="self-start inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-semibold px-4 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>Join Study Community</span>
            </button>
          </div>
        </div>
      </section>

      {/* Student Outcomes */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Built for University Exam Clarity
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              How students use structured syllabi, weakness detection, and peer notes each semester.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pricing')}
            className="text-sm font-semibold text-purple-600 dark:text-purple-400 hover:underline whitespace-nowrap shrink-0"
          >
            Compare Free & Premium plans →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
            <img
              src="/src/assets/images/avatar_student_priya_1795834379229.jpg"
              alt="Priya Sharma, B.Tech CSE student"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
            <div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                "Before finals I struggled to connect AVL rotations with past AKTU questions. Reviewing the chapter mind map and weakness detector pushed my Data Structures quiz score from 58% to 92% in one week."
              </p>
              <p className="mt-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                Priya Sharma · B.Tech CSE, Semester 3 · Content Contributor
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
            <img
              src="/src/assets/images/avatar_student_arjun_1795834379154.jpg"
              alt="Arjun Verma, B.Tech CSE student"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
            <div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                "Having CPU scheduling formulas, step-by-step SRTF Gantt charts, and our semester study group chat in one workspace saved hours of searching scattered PDFs."
              </p>
              <p className="mt-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                Arjun Verma · B.Tech CSE, Semester 4 · Study Group Lead
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
