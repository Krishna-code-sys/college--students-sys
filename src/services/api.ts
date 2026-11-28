import type {
  Branch,
  Chapter,
  ContactEnquiry,
  Course,
  GroupMessage,
  MindMapNode,
  PaymentRecord,
  QuizAttempt,
  QuizQuestion,
  SharedNote,
  StudyGroup,
  StudyPlanEntry,
  Subject,
  SubscriptionPlan,
  University,
  UserProfile,
} from '../types/academic';

// Session token kept strictly in JS memory (never localStorage or sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface CurriculumBundle {
  universities: University[];
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  chapters: Chapter[];
  quizQuestions: QuizQuestion[];
  plans: SubscriptionPlan[];
}

export const api = {
  getCurriculum: () => request<CurriculumBundle>('/api/curriculum'),

  searchGlobal: (q: string) =>
    request<{
      universities: University[];
      courses: Course[];
      branches: Branch[];
      subjects: Subject[];
      chapters: Chapter[];
      notes: SharedNote[];
      groups: StudyGroup[];
      quizQuestions: QuizQuestion[];
    }>(`/api/search?q=${encodeURIComponent(q)}`),

  getMe: () => request<{ user: UserProfile | null }>('/api/auth/me'),

  getAdminStatus: () =>
    request<{ hasConfiguredPasscode: boolean; isClaimed: boolean; needsClaim: boolean }>(
      '/api/auth/admin-status'
    ),

  claimAdmin: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminLogin: (payload: { email?: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    role?: string;
    universityId: string;
    collegeName: string;
    courseId: string;
    branchId: string;
    year: number;
    semester: number;
  }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string; previewResetCode?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (payload: { email: string; code: string; newPassword: string }) =>
    request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: Partial<UserProfile>) =>
    request<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  logActivity: (type: string, targetId: string) =>
    request<{ user: UserProfile }>('/api/profile/activity', {
      method: 'POST',
      body: JSON.stringify({ type, targetId }),
    }),

  getQuizHistory: () => request<{ attempts: QuizAttempt[] }>('/api/quizzes/history'),

  submitQuiz: (payload: {
    title: string;
    mode: string;
    subjectId?: string;
    chapterId?: string;
    questionIds: string[];
    answers: Record<string, string>;
    durationSeconds: number;
  }) =>
    request<{ attempt: QuizAttempt }>('/api/quizzes/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  aiChat: (payload: {
    message: string;
    history?: { role: 'user' | 'assistant'; text: string }[];
    courseName?: string;
    branchName?: string;
    semester?: number;
    subjectTitle?: string;
    chapterTitle?: string;
    chapterContent?: string;
    attachment?: { mimeType: string; base64Data: string; fileName: string };
  }) =>
    request<{ reply: string; remainingQuota: number; dailyLimit: number }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  aiSummarize: (payload: { subjectTitle: string; chapterTitle: string; rawText: string }) =>
    request<{ summary: string; keyFormulas: string[]; examTips: string[] }>('/api/ai/summarize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  aiMindMap: (payload: { subjectTitle: string; chapterTitle: string; content: string }) =>
    request<{ mindMap: MindMapNode }>('/api/ai/mindmap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  aiStudyPlanner: (payload: {
    courseName: string;
    branchName: string;
    semester: number;
    dailyHours: number;
    weakTopics: string[];
    subjects: string[];
  }) =>
    request<{ timetable: StudyPlanEntry[] }>('/api/ai/study-planner', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  aiGenerateQuiz: (payload: {
    subjectTitle: string;
    chapterTitle: string;
    topic: string;
    count: number;
  }) =>
    request<{
      questions: Array<{
        prompt: string;
        format: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }>;
    }>('/api/ai/generate-quiz', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNotes: () => request<{ notes: SharedNote[] }>('/api/notes'),

  uploadNote: (payload: {
    title: string;
    description: string;
    universityId: string;
    courseId: string;
    branchId: string;
    semester: number;
    subjectName: string;
    chapterName: string;
    fileType: string;
    fileName: string;
    fileSizeKb: number;
    visibility: 'public' | 'private';
    ownershipConfirmed: boolean;
    fileBase64?: string;
  }) =>
    request<{ note: SharedNote }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rateNote: (id: string, stars: number) =>
    request<{ note: SharedNote }>(`/api/notes/${id}/rate`, {
      method: 'POST',
      body: JSON.stringify({ stars }),
    }),

  reportNote: (id: string, reason: string) =>
    request<{ message: string }>(`/api/notes/${id}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getGroups: () => request<{ groups: StudyGroup[] }>('/api/groups'),

  createGroup: (payload: {
    name: string;
    description: string;
    subjectName: string;
    branchName: string;
    semester: number;
    scheduleSummary: string;
  }) =>
    request<{ group: StudyGroup }>('/api/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinGroup: (id: string) =>
    request<{ group: StudyGroup }>(`/api/groups/${id}/join`, { method: 'POST' }),

  getGroupMessages: (id: string) =>
    request<{ messages: GroupMessage[] }>(`/api/groups/${id}/messages`),

  sendGroupMessage: (id: string, content: string, type = 'chat') =>
    request<{ message: GroupMessage }>(`/api/groups/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, type }),
    }),

  reportGroupMessage: (msgId: string) =>
    request<{ message: string }>(`/api/groups/messages/${msgId}/report`, { method: 'POST' }),

  blockUser: (targetUserId: string) =>
    request<{ blockedUserIds: string[] }>('/api/users/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  getPaymentHistory: () => request<{ payments: PaymentRecord[] }>('/api/payments/history'),

  createPaymentOrder: (planId: string, paymentMethod: 'upi' | 'card' | 'netbanking') =>
    request<{
      orderId: string;
      amountInr: number;
      currency: string;
      planName: string;
      razorpayKeyId: string | null;
      verificationSignature: string;
    }>('/api/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({ planId, paymentMethod }),
    }),

  verifyPayment: (payload: {
    orderId: string;
    paymentRef: string;
    signature: string;
    paymentMethod: 'upi' | 'card' | 'netbanking';
  }) =>
    request<{ payment: PaymentRecord; user: UserProfile }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelSubscription: () =>
    request<{ user: UserProfile }>('/api/subscriptions/cancel', { method: 'POST' }),

  submitContact: (payload: {
    name: string;
    email: string;
    phone: string;
    subject: string;
    message: string;
  }) =>
    request<{ enquiry: ContactEnquiry }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminGetOverview: () =>
    request<{
      analytics: Record<string, number>;
      users: UserProfile[];
      notes: SharedNote[];
      groups: StudyGroup[];
      groupMessages: GroupMessage[];
      payments: PaymentRecord[];
      enquiries: ContactEnquiry[];
      plans: SubscriptionPlan[];
    }>('/api/admin/overview'),

  adminUpdateUser: (id: string, payload: { role?: string; isSuspended?: boolean }) =>
    request<{ user: UserProfile }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminAddUniversity: (payload: { name: string; shortCode: string; location: string }) =>
    request<{ university: University }>('/api/admin/universities', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminAddCourse: (payload: { name: string; code: string; durationYears: number; category: string }) =>
    request<{ course: Course }>('/api/admin/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminAddBranch: (payload: { courseId: string; name: string; code: string }) =>
    request<{ branch: Branch }>('/api/admin/branches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminAddSubject: (payload: {
    universityId: string;
    courseId: string;
    branchId: string;
    year: number;
    semester: number;
    code: string;
    title: string;
    credits: number;
    introduction: string;
  }) =>
    request<{ subject: Subject }>('/api/admin/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminAddChapter: (payload: {
    subjectId: string;
    unitNumber: number;
    unitTitle: string;
    title: string;
    overview: string;
    shortNotes: string[];
    detailedNotes: string[];
  }) =>
    request<{ chapter: Chapter }>('/api/admin/chapters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminBulkUpload: (payload: unknown) =>
    request<{ addedSubjects: number; addedChapters: number; addedQuestions: number }>(
      '/api/admin/bulk-upload',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  adminModerateNote: (id: string, status: string) =>
    request<{ note: SharedNote }>(`/api/admin/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  adminModerateGroup: (id: string, isClosed: boolean) =>
    request<{ group: StudyGroup }>(`/api/admin/groups/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isClosed }),
    }),

  adminUpdatePlan: (id: string, payload: Partial<SubscriptionPlan>) =>
    request<{ plan: SubscriptionPlan }>(`/api/admin/plans/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminUpdateEnquiry: (id: string, status: string) =>
    request<{ enquiry: ContactEnquiry }>(`/api/admin/enquiries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
