import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Download,
  Flag,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Star,
  Upload,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  Branch,
  Course,
  GroupMessage,
  SharedNote,
  StudyGroup,
  University,
  UserProfile,
} from '../types/academic';

interface CommunityViewProps {
  universities: University[];
  courses: Course[];
  branches: Branch[];
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onRequireAuth: () => void;
}

export function CommunityView({
  universities,
  courses,
  branches,
  user,
  onUserUpdated,
  onRequireAuth,
}: CommunityViewProps) {
  const [section, setSection] = useState<'notes' | 'groups'>('notes');

  // Notes state
  const [notes, setNotes] = useState<SharedNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [noteQuery, setNoteQuery] = useState('');
  const [noteSort, setNoteSort] = useState<'popular' | 'recent'>('popular');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewNote, setPreviewNote] = useState<SharedNote | null>(null);
  const [noteMsg, setNoteMsg] = useState<string | null>(null);
  const [noteErr, setNoteErr] = useState<string | null>(null);

  // Upload fields
  const [upTitle, setUpTitle] = useState('');
  const [upDesc, setUpDesc] = useState('');
  const [upSubject, setUpSubject] = useState('');
  const [upChapter, setUpChapter] = useState('');
  const [upUniId, setUpUniId] = useState(universities[0]?.id || 'uni-aktu');
  const [upCourseId, setUpCourseId] = useState(courses[0]?.id || 'crs-btech');
  const [upBranchId, setUpBranchId] = useState(branches[0]?.id || 'br-cse');
  const [upSemester, setUpSemester] = useState(3);
  const [upFileType, setUpFileType] = useState<'PDF' | 'DOCX' | 'PPTX' | 'JPG' | 'PNG'>('PDF');
  const [upFileName, setUpFileName] = useState('my-chapter-notes.pdf');
  const [upFileSizeKb, setUpFileSizeKb] = useState(250);
  const [upFileBase64, setUpFileBase64] = useState<string | undefined>(undefined);
  const [upVisibility, setUpVisibility] = useState<'public' | 'private'>('public');
  const [upOwnership, setUpOwnership] = useState(false);

  // Study Groups state
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatType, setChatType] = useState<'chat' | 'announcement' | 'schedule' | 'quiz_invite'>('chat');
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [grpName, setGrpName] = useState('');
  const [grpSubject, setGrpSubject] = useState('');
  const [grpBranch, setGrpBranch] = useState('CSE');
  const [grpSemester, setGrpSemester] = useState(3);
  const [grpSchedule, setGrpSchedule] = useState('Mon & Thu · 8:00 PM IST');
  const [grpDesc, setGrpDesc] = useState('');

  const loadNotes = async () => {
    setNotesLoading(true);
    try {
      const res = await api.getNotes();
      setNotes(res.notes);
    } catch {
      // ignore
    } finally {
      setNotesLoading(false);
    }
  };

  const loadGroups = async () => {
    try {
      const res = await api.getGroups();
      setGroups(res.groups);
      if (!selectedGroupId && res.groups.length > 0) {
        setSelectedGroupId(res.groups[0].id);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotes();
    loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (selectedGroupId) {
      api
        .getGroupMessages(selectedGroupId)
        .then((res) => setGroupMessages(res.messages))
        .catch(() => {});
    }
  }, [selectedGroupId]);

  const filteredNotes = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subjectName.toLowerCase().includes(q) ||
        n.chapterName.toLowerCase().includes(q) ||
        n.uploaderName.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      noteSort === 'popular'
        ? b.downloads - a.downloads
        : b.createdAt.localeCompare(a.createdAt)
    );
  }, [notes, noteQuery, noteSort]);

  const handleNoteFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toUpperCase() || 'PDF';
    const mapped = ['PDF', 'DOCX', 'PPTX', 'JPG', 'PNG'].includes(ext)
      ? (ext as 'PDF' | 'DOCX' | 'PPTX' | 'JPG' | 'PNG')
      : ext === 'DOC'
      ? 'DOCX'
      : ext === 'PPT'
      ? 'PPTX'
      : 'PDF';
    setUpFileType(mapped);
    setUpFileName(file.name);
    setUpFileSizeKb(Math.max(1, Math.round(file.size / 1024)));

    const reader = new FileReader();
    reader.onload = () => {
      setUpFileBase64(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleUploadNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setNoteErr(null);
    setNoteMsg(null);
    try {
      const res = await api.uploadNote({
        title: upTitle,
        description: upDesc,
        universityId: upUniId,
        courseId: upCourseId,
        branchId: upBranchId,
        semester: upSemester,
        subjectName: upSubject,
        chapterName: upChapter,
        fileType: upFileType,
        fileName: upFileName,
        fileSizeKb: upFileSizeKb,
        visibility: upVisibility,
        ownershipConfirmed: upOwnership,
        fileBase64: upFileBase64,
      });
      setNotes((prev) => [res.note, ...prev]);
      setUploadOpen(false);
      setUpTitle('');
      setUpDesc('');
      setUpSubject('');
      setUpChapter('');
      setUpFileBase64(undefined);
      setUpOwnership(false);
      setNoteMsg(
        res.note.status === 'approved'
          ? 'Your notes were published to the community library.'
          : 'Notes uploaded and queued for Administrator moderation approval.'
      );
    } catch (err) {
      setNoteErr(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const handleRateNote = async (noteId: string, stars: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await api.rateNote(noteId, stars);
    setNotes((prev) => prev.map((n) => (n.id === noteId ? res.note : n)));
  };

  const handleReportNote = async (noteId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await api.reportNote(noteId, 'Copyright or inappropriate content review requested');
    setNoteMsg(res.message);
  };

  const handleBookmarkNote = async (noteId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await api.logActivity('toggle_bookmark_note', noteId);
    onUserUpdated(res.user);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.createGroup({
        name: grpName,
        description: grpDesc,
        subjectName: grpSubject,
        branchName: grpBranch,
        semester: grpSemester,
        scheduleSummary: grpSchedule,
      });
      setGroups((prev) => [res.group, ...prev]);
      setSelectedGroupId(res.group.id);
      setCreateGroupOpen(false);
      setGrpName('');
      setGrpSubject('');
      setGrpDesc('');
    } catch (err) {
      setNoteErr(err instanceof Error ? err.message : 'Unable to create group');
    }
  };

  const handleJoinGroup = async (groupId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await api.joinGroup(groupId);
    setGroups((prev) => prev.map((g) => (g.id === groupId ? res.group : g)));
  };

  const handleSendGroupMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!chatText.trim() || !selectedGroupId) return;
    const res = await api.sendGroupMessage(selectedGroupId, chatText.trim(), chatType);
    setGroupMessages((prev) => [...prev, res.message]);
    setChatText('');
  };

  const activeGroup = groups.find((g) => g.id === selectedGroupId) || groups[0] || null;

  return (
    <div className="space-y-6 pb-16">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Student Notes Sharing & Study Groups
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Peer-reviewed notes (PDF, DOCX, PPTX, PNG/JPG) · Copyright-safe moderation · Collaborative study rooms
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setSection('notes')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              section === 'notes'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Shared Notes Library
          </button>
          <button
            type="button"
            onClick={() => setSection('groups')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              section === 'groups'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Group Study Rooms
          </button>
        </div>
      </div>

      {noteErr && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {noteErr}
        </div>
      )}
      {noteMsg && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
          {noteMsg}
        </div>
      )}

      {section === 'notes' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="search"
                  aria-label="Search shared student notes"
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  placeholder="Search by title, subject, chapter, or author..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <select
                aria-label="Sort notes"
                value={noteSort}
                onChange={(e) => setNoteSort(e.target.value as 'popular' | 'recent')}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="popular">Sort: Most Downloaded</option>
                <option value="recent">Sort: Most Recent</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setUploadOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 text-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>{uploadOpen ? 'Close Upload Form' : 'Upload Study Notes'}</span>
            </button>
          </div>

          {uploadOpen && (
            <form
              onSubmit={handleUploadNote}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Upload Personal Study Material
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="up-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Note Title
                  </label>
                  <input
                    id="up-title"
                    required
                    value={upTitle}
                    onChange={(e) => setUpTitle(e.target.value)}
                    placeholder="e.g. DBMS BCNF & Indexing Summary"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="up-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subject Name
                  </label>
                  <input
                    id="up-subject"
                    required
                    value={upSubject}
                    onChange={(e) => setUpSubject(e.target.value)}
                    placeholder="Database Management Systems"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="up-chapter" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Chapter Name
                  </label>
                  <input
                    id="up-chapter"
                    value={upChapter}
                    onChange={(e) => setUpChapter(e.target.value)}
                    placeholder="Normalization"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="up-uni" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    University
                  </label>
                  <select
                    id="up-uni"
                    value={upUniId}
                    onChange={(e) => setUpUniId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {universities.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.shortCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="up-course" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Course & Branch
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Upload course"
                      value={upCourseId}
                      onChange={(e) => setUpCourseId(e.target.value)}
                      className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Upload branch"
                      value={upBranchId}
                      onChange={(e) => setUpBranchId(e.target.value)}
                      className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="up-vis" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Semester & Visibility
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Upload semester"
                      value={upSemester}
                      onChange={(e) => setUpSemester(Number(e.target.value))}
                      className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>
                          Sem {s}
                        </option>
                      ))}
                    </select>
                    <select
                      id="up-vis"
                      value={upVisibility}
                      onChange={(e) => setUpVisibility(e.target.value as 'public' | 'private')}
                      className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="public">Public</option>
                      <option value="private">Private</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="up-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description & Topics Covered
                </label>
                <textarea
                  id="up-desc"
                  rows={2}
                  value={upDesc}
                  onChange={(e) => setUpDesc(e.target.value)}
                  placeholder="Describe what topics and solved problems are included..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png"
                    onChange={handleNoteFilePick}
                    className="text-xs"
                  />
                  <span className="text-slate-500">({upFileType} · {upFileSizeKb} KB)</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upOwnership}
                    onChange={(e) => setUpOwnership(e.target.checked)}
                    required
                  />
                  <span>I own these notes or have permission to distribute them (No copyrighted textbooks).</span>
                </label>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-xs"
              >
                Submit Notes for Sharing
              </button>
            </form>
          )}

          {notesLoading ? (
            <p className="text-xs text-slate-500">Loading community notes...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredNotes.map((n) => {
                const avgRating = n.ratingCount > 0 ? (n.ratingSum / n.ratingCount).toFixed(1) : 'New';
                const isSaved = user?.bookmarkedNoteIds.includes(n.id);
                return (
                  <div
                    key={n.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {n.fileType} · Sem {n.semester} · {n.status === 'pending' ? 'Pending Review' : 'Approved'}
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {n.title}
                      </h3>
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                        {n.subjectName} — {n.chapterName}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {n.description}
                      </p>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>By {n.uploaderName}</span>
                        <span className="font-mono tabular-nums">
                          ★ {avgRating} · {n.downloads} downloads
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={n.fileUrl}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setPreviewNote(n)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                          >
                            Preview
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleRateNote(n.id, 5)}
                            aria-label={`Rate ${n.title} 5 stars`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Star className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookmarkNote(n.id)}
                            aria-label={`Bookmark ${n.title}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {isSaved ? (
                              <BookmarkCheck className="w-4 h-4 text-blue-600" />
                            ) : (
                              <Bookmark className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReportNote(n.id)}
                            aria-label={`Report ${n.title}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Flag className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {previewNote && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {previewNote.fileType} · {previewNote.fileSizeKb} KB
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                      {previewNote.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewNote(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-2">
                  <p>
                    <strong>Subject:</strong> {previewNote.subjectName}
                  </p>
                  <p>
                    <strong>Chapter:</strong> {previewNote.chapterName}
                  </p>
                  <p>
                    <strong>Uploaded By:</strong> {previewNote.uploaderName} ({previewNote.uploaderRole})
                  </p>
                  <p className="pt-2 leading-relaxed">{previewNote.description}</p>
                </div>
                <div className="flex justify-end gap-2">
                  <a
                    href={previewNote.fileUrl}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2"
                  >
                    Download Full Document
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'groups' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Join subject-specific rooms, coordinate weekly study schedules, and organize group quizzes.
            </p>
            <button
              type="button"
              onClick={() => setCreateGroupOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create Study Group</span>
            </button>
          </div>

          {createGroupOpen && (
            <form
              onSubmit={handleCreateGroup}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            >
              <input
                required
                aria-label="Study group name"
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                placeholder="Group Name (e.g. CSE Sem 3 DSA)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                required
                aria-label="Study group subject"
                value={grpSubject}
                onChange={(e) => setGrpSubject(e.target.value)}
                placeholder="Subject (e.g. Operating Systems)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                aria-label="Study schedule"
                value={grpSchedule}
                onChange={(e) => setGrpSchedule(e.target.value)}
                placeholder="Schedule (e.g. Tue/Thu 8 PM)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                aria-label="Group branch"
                value={grpBranch}
                onChange={(e) => setGrpBranch(e.target.value)}
                placeholder="Branch (e.g. CSE)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                aria-label="Group semester"
                value={grpSemester}
                onChange={(e) => setGrpSemester(Number(e.target.value))}
                min={1}
                max={8}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                aria-label="Group description"
                value={grpDesc}
                onChange={(e) => setGrpDesc(e.target.value)}
                placeholder="Short goal or description"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="sm:col-span-2 lg:col-span-3 justify-self-start rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-5 py-2"
              >
                Launch Study Room
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Group List */}
            <div className="lg:col-span-5 space-y-3">
              {groups.map((g) => {
                const isMember = user ? g.memberIds.includes(user.id) : false;
                const active = activeGroup?.id === g.id;
                return (
                  <div
                    key={g.id}
                    className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
                      active
                        ? 'border-blue-400 bg-blue-50/40 dark:bg-blue-950/30 dark:border-blue-700'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedGroupId(g.id)}
                        className="text-left flex-1"
                      >
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {g.branchName} · Sem {g.semester} · {g.memberIds.length} members
                        </p>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {g.name}
                        </h3>
                      </button>
                      {!isMember && (
                        <button
                          type="button"
                          onClick={() => handleJoinGroup(g.id)}
                          className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold shrink-0"
                        >
                          Join
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{g.description}</p>
                    <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">
                      Schedule: {g.scheduleSummary}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Group Study Room Chat & Board */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between min-h-[420px]">
              {activeGroup ? (
                <>
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {activeGroup.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Subject: {activeGroup.subjectName} · Host: {activeGroup.creatorName}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                      <Users className="w-4 h-4" />
                      {activeGroup.memberIds.length}
                    </span>
                  </div>

                  <div className="py-4 space-y-3 flex-1 max-h-80 overflow-y-auto">
                    {groupMessages.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {m.authorName} ·{' '}
                            <span className="font-normal text-slate-500">{m.type.replace('_', ' ')}</span>
                          </span>
                          {user && m.authorId !== user.id && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => api.reportGroupMessage(m.id)}
                                className="text-slate-400 hover:text-amber-600"
                                title="Report message"
                              >
                                <Flag className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.blockUser(m.authorId);
                                  setGroupMessages((prev) =>
                                    prev.filter((x) => x.authorId !== m.authorId)
                                  );
                                }}
                                className="text-slate-400 hover:text-red-600"
                                title="Block user"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {m.content}
                        </p>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleSendGroupMessage}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2"
                  >
                    <select
                      aria-label="Message type"
                      value={chatType}
                      onChange={(e) =>
                        setChatType(
                          e.target.value as 'chat' | 'announcement' | 'schedule' | 'quiz_invite'
                        )
                      }
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <option value="chat">Discussion</option>
                      <option value="announcement">Announcement</option>
                      <option value="schedule">Study Schedule</option>
                      <option value="quiz_invite">Group Quiz Invite</option>
                    </select>
                    <input
                      type="text"
                      aria-label="Write message to study group"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Share a doubt, schedule update, or invite peers to a quiz..."
                      className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Post</span>
                    </button>
                  </form>
                </>
              ) : (
                <div className="m-auto text-center space-y-2">
                  <MessageSquare className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500">Select a study group to open the room.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
