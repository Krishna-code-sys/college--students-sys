import { useEffect, useState } from 'react';
import {
  LogOut,
  Menu,
  Moon,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { api, setAuthToken } from './services/api';
import type {
  Branch,
  Chapter,
  Course,
  QuizAttempt,
  QuizQuestion,
  SharedNote,
  StudyGroup,
  Subject,
  SubscriptionPlan,
  University,
  UserProfile,
} from './types/academic';
import { BrandLogo } from './components/BrandLogo';
import { AuthModal } from './components/AuthModal';
import { LandingView } from './components/LandingView';
import { LibraryView } from './components/LibraryView';
import { AiLabView } from './components/AiLabView';
import { QuizHubView } from './components/QuizHubView';
import { CommunityView } from './components/CommunityView';
import { DashboardView } from './components/DashboardView';
import { ContactView, PricingView } from './components/PricingContactViews';
import { AdminView } from './components/AdminView';

type AppView =
  | 'home'
  | 'library'
  | 'ai-lab'
  | 'quizzes'
  | 'community'
  | 'pricing'
  | 'dashboard'
  | 'contact'
  | 'admin';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Data state
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);

  // Auth & User state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot' | 'admin'>('login');

  // Deep navigation state
  const [libCourseId, setLibCourseId] = useState('');
  const [libBranchId, setLibBranchId] = useState('');
  const [libSubjectId, setLibSubjectId] = useState('');
  const [libChapterId, setLibChapterId] = useState('');
  const [quizSubjectId, setQuizSubjectId] = useState('');
  const [quizChapterId, setQuizChapterId] = useState('');

  // Global search state
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    subjects: Subject[];
    chapters: Chapter[];
    branches: Branch[];
    notes: SharedNote[];
    groups: StudyGroup[];
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const loadCurriculum = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.getCurriculum();
      setUniversities(data.universities);
      setCourses(data.courses);
      setBranches(data.branches);
      setSubjects(data.subjects);
      setChapters(data.chapters);
      setQuizQuestions(data.quizQuestions);
      setPlans(data.plans);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load academic catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCurriculum();
  }, []);

  useEffect(() => {
    if (user) {
      api
        .getQuizHistory()
        .then((res) => setAttempts(res.attempts))
        .catch(() => {});
    } else {
      setAttempts([]);
    }
  }, [user?.id]);

  // Debounced global search
  useEffect(() => {
    const q = globalQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      return;
    }
    const handle = setTimeout(() => {
      api
        .searchGlobal(q)
        .then((res) =>
          setSearchResults({
            subjects: res.subjects,
            chapters: res.chapters,
            branches: res.branches,
            notes: res.notes,
            groups: res.groups,
          })
        )
        .catch(() => {});
    }, 180);
    return () => clearTimeout(handle);
  }, [globalQuery]);

  const navigate = (next: AppView) => {
    setView(next);
    setMobileMenuOpen(false);
    setSearchResults(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenChapter = (subjectId: string, chapterId: string) => {
    setLibSubjectId(subjectId);
    setLibChapterId(chapterId);
    navigate('library');
  };

  const handleStartQuiz = (subjectId: string, chapterId: string) => {
    setQuizSubjectId(subjectId);
    setQuizChapterId(chapterId);
    navigate('quizzes');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    if (view === 'dashboard' || view === 'admin') {
      navigate('home');
    }
  };

  const allWeakTopics = Array.from(
    new Set(attempts.flatMap((a) => a.weakTopics))
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Strictly 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded-lg"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: 5 Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Primary Navigation">
            {(
              [
                ['library', 'Library'],
                ['ai-lab', 'AI Lab'],
                ['quizzes', 'Quizzes'],
                ['community', 'Community'],
                ['pricing', 'Pricing'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === key
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Drawer Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigate(user.role === 'Administrator' ? 'admin' : 'dashboard')}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 sm:px-4 py-1.5 sm:py-2 transition-colors whitespace-nowrap shrink-0"
              >
                {user.role === 'Administrator' ? 'Admin Panel' : 'Dashboard'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 sm:px-4 py-1.5 sm:py-2 transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
            {(
              [
                ['home', 'Home'],
                ['library', 'Course Library'],
                ['ai-lab', 'AI Study Lab'],
                ['quizzes', 'Smart Quizzes'],
                ['community', 'Notes & Study Groups'],
                ['pricing', 'Subscription Plans'],
                ['contact', 'Contact Us'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Workspace Search & Utility Strip */}
      <div className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              aria-label="Global academic search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search universities, B.Tech branches, subjects, chapters, notes, or study groups..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-3 space-y-2 max-h-80 overflow-y-auto">
                {searchResults.subjects.length === 0 &&
                searchResults.chapters.length === 0 &&
                searchResults.branches.length === 0 &&
                searchResults.notes.length === 0 ? (
                  <p className="text-xs text-slate-500">No matching academic items found.</p>
                ) : (
                  <>
                    {searchResults.branches.slice(0, 3).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setLibCourseId(b.courseId);
                          setLibBranchId(b.id);
                          setGlobalQuery('');
                          navigate('library');
                        }}
                        className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                      >
                        Branch: <span className="font-semibold">{b.name}</span>
                      </button>
                    ))}
                    {searchResults.subjects.slice(0, 4).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setLibSubjectId(s.id);
                          setGlobalQuery('');
                          navigate('library');
                        }}
                        className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                      >
                        Subject: <span className="font-semibold">{s.code} — {s.title}</span>
                      </button>
                    ))}
                    {searchResults.chapters.slice(0, 4).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setGlobalQuery('');
                          handleOpenChapter(c.subjectId, c.id);
                        }}
                        className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                      >
                        Chapter: <span className="font-semibold">{c.title}</span>
                      </button>
                    ))}
                    {searchResults.notes.slice(0, 3).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setGlobalQuery('');
                          navigate('community');
                        }}
                        className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                      >
                        Shared Note: <span className="font-semibold">{n.title}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => navigate('contact')}
              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 font-medium whitespace-nowrap shrink-0"
            >
              Contact
            </button>
            {user && user.role !== 'Administrator' && (
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="text-slate-600 dark:text-slate-300 hover:text-blue-600 font-medium whitespace-nowrap shrink-0"
              >
                {user.name}
              </button>
            )}
            {user?.role === 'Administrator' && (
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="text-slate-600 dark:text-slate-300 hover:text-blue-600 font-medium whitespace-nowrap shrink-0"
              >
                Student View
              </button>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 font-medium whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-8">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
            Loading Learn and Practice Easily curriculum...
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-8 text-center space-y-3">
            <p className="text-sm text-red-700 dark:text-red-300">{loadError}</p>
            <button
              type="button"
              onClick={loadCurriculum}
              className="rounded-xl bg-blue-600 text-white px-4 py-2 text-xs font-semibold"
            >
              Retry Loading
            </button>
          </div>
        ) : (
          <>
            {view === 'home' && (
              <LandingView
                courses={courses}
                branches={branches}
                subjects={subjects}
                onNavigate={(next) => navigate(next)}
                onSelectBranch={(courseId, branchId) => {
                  setLibCourseId(courseId);
                  setLibBranchId(branchId);
                  navigate('library');
                }}
                onSelectSubject={(subjectId) => {
                  setLibSubjectId(subjectId);
                  navigate('library');
                }}
                onOpenAuth={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
              />
            )}

            {view === 'library' && (
              <LibraryView
                universities={universities}
                courses={courses}
                branches={branches}
                subjects={subjects}
                chapters={chapters}
                user={user}
                initialCourseId={libCourseId}
                initialBranchId={libBranchId}
                initialSubjectId={libSubjectId}
                initialChapterId={libChapterId}
                onUserUpdated={setUser}
                onStartChapterQuiz={handleStartQuiz}
                onRequireAuth={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
                onGoPricing={() => navigate('pricing')}
              />
            )}

            {view === 'ai-lab' && (
              <AiLabView
                courses={courses}
                branches={branches}
                subjects={subjects}
                chapters={chapters}
                user={user}
                weakTopics={allWeakTopics}
                onRequireAuth={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
              />
            )}

            {view === 'quizzes' && (
              <QuizHubView
                subjects={subjects}
                chapters={chapters}
                quizQuestions={quizQuestions}
                user={user}
                attempts={attempts}
                initialSubjectId={quizSubjectId}
                initialChapterId={quizChapterId}
                onAttemptSaved={(att) => setAttempts((prev) => [att, ...prev])}
                onNavigateChapter={handleOpenChapter}
                onRequireAuth={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
              />
            )}

            {view === 'community' && (
              <CommunityView
                universities={universities}
                courses={courses}
                branches={branches}
                user={user}
                onUserUpdated={setUser}
                onRequireAuth={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
              />
            )}

            {view === 'pricing' && (
              <PricingView
                plans={plans}
                user={user}
                onUserUpdated={setUser}
                onRequireAuth={() => {
                  setAuthTab('login');
                  setAuthOpen(true);
                }}
              />
            )}

            {view === 'dashboard' && user && (
              <DashboardView
                user={user}
                universities={universities}
                courses={courses}
                branches={branches}
                subjects={subjects}
                chapters={chapters}
                attempts={attempts}
                onUserUpdated={setUser}
                onOpenChapter={handleOpenChapter}
                onStartQuiz={handleStartQuiz}
                onGoPricing={() => navigate('pricing')}
              />
            )}

            {view === 'contact' && <ContactView />}

            {view === 'admin' && user?.role === 'Administrator' && (
              <AdminView
                universities={universities}
                courses={courses}
                branches={branches}
                subjects={subjects}
                onRefreshCurriculum={loadCurriculum}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="space-y-1">
            <p className="font-display font-semibold text-slate-800 dark:text-slate-200">
              Learn and Practice Easily
            </p>
            <p>
              Support: <a href="tel:9977924203" className="hover:underline">9977924203</a> ·{' '}
              <a href="mailto:dpksinghbhadouriya879@gmail.com" className="hover:underline">
                dpksinghbhadouriya879@gmail.com
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigate('library')} className="hover:underline">
              Syllabus Library
            </button>
            <button type="button" onClick={() => navigate('pricing')} className="hover:underline">
              Subscription Plans
            </button>
            <button type="button" onClick={() => navigate('contact')} className="hover:underline">
              Contact Us
            </button>
            <button
              type="button"
              onClick={() => {
                if (user?.role === 'Administrator') {
                  navigate('admin');
                } else {
                  setAuthTab('admin');
                  setAuthOpen(true);
                }
              }}
              className="inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 font-medium"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin Portal</span>
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        initialTab={authTab}
        universities={universities}
        courses={courses}
        branches={branches}
        onClose={() => setAuthOpen(false)}
        onSuccess={(signedUser) => {
          setUser(signedUser);
          if (signedUser.role === 'Administrator') {
            navigate('admin');
          } else if (view === 'home') {
            navigate('dashboard');
          }
        }}
      />
    </div>
  );
}
