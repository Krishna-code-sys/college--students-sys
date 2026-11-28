import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type {
  Branch,
  ContactEnquiry,
  Course,
  PaymentRecord,
  SharedNote,
  StudyGroup,
  Subject,
  SubscriptionPlan,
  University,
  UserProfile,
} from '../types/academic';

interface AdminViewProps {
  universities: University[];
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  onRefreshCurriculum: () => Promise<void>;
}

export function AdminView({
  universities,
  courses,
  branches,
  subjects,
  onRefreshCurriculum,
}: AdminViewProps) {
  const [tab, setTab] = useState<
    'analytics' | 'curriculum' | 'moderation' | 'users' | 'plans' | 'enquiries'
  >('analytics');
  const [analytics, setAnalytics] = useState<Record<string, number>>({});
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [notes, setNotes] = useState<SharedNote[]>([]);
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Curriculum creation forms
  const [uniName, setUniName] = useState('');
  const [uniCode, setUniCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [branchCourseId, setBranchCourseId] = useState(courses[0]?.id || 'crs-btech');
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subBranchId, setSubBranchId] = useState(branches[0]?.id || 'br-cse');
  const [subSem, setSubSem] = useState(3);
  const [bulkJson, setBulkJson] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.adminGetOverview();
      setAnalytics(res.analytics);
      setUsers(res.users);
      setNotes(res.notes);
      setGroups(res.groups);
      setPayments(res.payments);
      setEnquiries(res.enquiries);
      setPlans(res.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleAddUniversity = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    await api.adminAddUniversity({ name: uniName, shortCode: uniCode, location: 'India' });
    setUniName('');
    setUniCode('');
    await onRefreshCurriculum();
    setNotice('University added to curriculum.');
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.adminAddCourse({
      name: courseName,
      code: courseCode,
      durationYears: 3,
      category: 'Engineering',
    });
    setCourseName('');
    setCourseCode('');
    await onRefreshCurriculum();
    setNotice('Course added.');
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.adminAddBranch({ courseId: branchCourseId, name: branchName, code: branchCode });
    setBranchName('');
    setBranchCode('');
    await onRefreshCurriculum();
    setNotice('Branch added.');
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.adminAddSubject({
      universityId: universities[0]?.id || 'uni-aktu',
      courseId: courses[0]?.id || 'crs-btech',
      branchId: subBranchId,
      year: Math.ceil(subSem / 2),
      semester: subSem,
      code: subCode,
      title: subTitle,
      credits: 4,
      introduction: 'Official syllabus added by Administrator.',
    });
    setSubTitle('');
    setSubCode('');
    await onRefreshCurriculum();
    setNotice('Subject added to official curriculum.');
  };

  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsed = JSON.parse(bulkJson);
      const res = await api.adminBulkUpload(parsed);
      await onRefreshCurriculum();
      setNotice(
        `Bulk import completed: ${res.addedSubjects} subjects, ${res.addedChapters} chapters, ${res.addedQuestions} questions.`
      );
      setBulkJson('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON payload for bulk upload');
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
        Loading Administrator console...
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Administrator Control Panel
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage universities, courses, branches, official syllabi, student accounts, moderation, plans, and enquiries.
            </p>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Refresh Data
          </button>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['analytics', 'Analytics & Payments'],
              ['curriculum', 'Curriculum & Bulk Upload'],
              ['moderation', 'Notes & Group Moderation'],
              ['users', 'Students & Roles'],
              ['plans', 'Plans & AI Limits'],
              ['enquiries', 'Enquiries'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === key
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Registered Students', analytics.totalStudents || 0],
              ['Premium Subscribers', analytics.premiumStudents || 0],
              ['Pending Notes Review', analytics.pendingNotes || 0],
              ['Verified Revenue (INR)', `₹${analytics.totalRevenueInr || 0}`],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {val}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Payment Records
            </h2>
            {payments.length === 0 ? (
              <p className="text-xs text-slate-500">No payment orders recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-4">Invoice</th>
                      <th className="py-2 pr-4">Student</th>
                      <th className="py-2 pr-4">Plan</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-4 font-mono">{p.invoiceNumber}</td>
                        <td className="py-2 pr-4">{p.userName} ({p.userEmail})</td>
                        <td className="py-2 pr-4">{p.planName}</td>
                        <td className="py-2 pr-4 capitalize">{p.status}</td>
                        <td className="py-2 text-right font-mono tabular-nums">₹{p.amountInr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'curriculum' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddUniversity}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Add University
            </h2>
            <input
              required
              value={uniName}
              onChange={(e) => setUniName(e.target.value)}
              placeholder="University Full Name"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              required
              value={uniCode}
              onChange={(e) => setUniCode(e.target.value)}
              placeholder="Short Code (e.g. RTU)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-blue-600 text-white px-4 py-2 text-xs font-semibold">
              Add University
            </button>
          </form>

          <form
            onSubmit={handleAddCourse}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Add Course
            </h2>
            <input
              required
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="Course Name (e.g. M.Tech)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              required
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder="Code (e.g. M.Tech)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-blue-600 text-white px-4 py-2 text-xs font-semibold">
              Add Course
            </button>
          </form>

          <form
            onSubmit={handleAddBranch}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Add Branch
            </h2>
            <select
              value={branchCourseId}
              onChange={(e) => setBranchCourseId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="Branch Name"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              required
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              placeholder="Branch Code"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-blue-600 text-white px-4 py-2 text-xs font-semibold">
              Add Branch
            </button>
          </form>

          <form
            onSubmit={handleAddSubject}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Add Official Subject ({subjects.length} active)
            </h2>
            <div className="flex gap-2">
              <select
                value={subBranchId}
                onChange={(e) => setSubBranchId(e.target.value)}
                className="w-2/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={8}
                value={subSem}
                onChange={(e) => setSubSem(Number(e.target.value))}
                className="w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <input
              required
              value={subCode}
              onChange={(e) => setSubCode(e.target.value)}
              placeholder="Subject Code (e.g. BCS502)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              required
              value={subTitle}
              onChange={(e) => setSubTitle(e.target.value)}
              placeholder="Subject Title (e.g. Compiler Design)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-blue-600 text-white px-4 py-2 text-xs font-semibold">
              Publish Subject
            </button>
          </form>

          <form
            onSubmit={handleBulkUpload}
            className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Bulk Academic Content & Official Syllabus Upload (JSON)
            </h2>
            <textarea
              rows={4}
              value={bulkJson}
              onChange={(e) => setBulkJson(e.target.value)}
              placeholder='{"subjects":[{"code":"BCS501","title":"Database Management","branchId":"br-cse","semester":5}],"chapters":[],"quizQuestions":[]}'
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs font-mono text-slate-900 dark:text-white"
            />
            <button type="submit" className="rounded-xl bg-purple-600 text-white px-4 py-2 text-xs font-semibold">
              Import Bulk JSON
            </button>
          </form>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Uploaded Notes Approval & Copyright Queue
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notes.map((n) => (
                <div key={n.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {n.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      By {n.uploaderName} · Status: {n.status} · Reports: {n.reportCount}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminModerateNote(n.id, 'approved');
                        loadOverview();
                      }}
                      className="rounded-lg bg-emerald-600 text-white px-3 py-1 text-xs font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminModerateNote(n.id, 'removed');
                        loadOverview();
                      }}
                      className="rounded-lg bg-red-600 text-white px-3 py-1 text-xs font-semibold"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Study Group Moderation
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {groups.map((g) => (
                <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</p>
                    <p className="text-xs text-slate-500">
                      Host: {g.creatorName} · {g.memberIds.length} members · {g.isClosed ? 'Closed' : 'Active'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.adminModerateGroup(g.id, !g.isClosed);
                      loadOverview();
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {g.isClosed ? 'Reopen Room' : 'Close Room'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Student Accounts & Role Management
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-medium">{u.name}</td>
                    <td className="py-2.5 pr-4 font-mono">{u.email}</td>
                    <td className="py-2.5 pr-4">
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        onChange={async (e) => {
                          await api.adminUpdateUser(u.id, { role: e.target.value });
                          loadOverview();
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                      >
                        <option value="Student">Student</option>
                        <option value="Premium Student">Premium Student</option>
                        <option value="Content Contributor">Content Contributor</option>
                        <option value="Administrator">Administrator</option>
                      </select>
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminUpdateUser(u.id, { isSuspended: !u.isSuspended });
                          loadOverview();
                        }}
                        className="text-xs font-semibold text-amber-600 hover:underline"
                      >
                        {u.isSuspended ? 'Reactivate' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {p.name}
              </h3>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Price (INR)</label>
                <input
                  type="number"
                  defaultValue={p.priceInr}
                  onBlur={async (e) => {
                    await api.adminUpdatePlan(p.id, { priceInr: Number(e.target.value) });
                    setNotice(`Updated price for ${p.name}`);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">AI Daily Prompt Limit</label>
                <input
                  type="number"
                  defaultValue={p.aiDailyLimit}
                  onBlur={async (e) => {
                    await api.adminUpdatePlan(p.id, { aiDailyLimit: Number(e.target.value) });
                    setNotice(`Updated AI limit for ${p.name}`);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'enquiries' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Contact Us Enquiries ({enquiries.length})
          </h2>
          {enquiries.length === 0 ? (
            <p className="text-xs text-slate-500">No contact enquiries submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {enquiries.map((enq) => (
                <div key={enq.id} className="py-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {enq.subject} — {enq.name}
                    </p>
                    <select
                      aria-label={`Status for ${enq.subject}`}
                      value={enq.status}
                      onChange={async (e) => {
                        await api.adminUpdateEnquiry(enq.id, e.target.value);
                        loadOverview();
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                    >
                      <option value="new">New</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">
                    {enq.email} {enq.phone ? `· ${enq.phone}` : ''}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{enq.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
