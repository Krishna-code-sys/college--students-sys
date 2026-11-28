export type UserRole =
  | 'Student'
  | 'Premium Student'
  | 'Content Contributor'
  | 'Administrator';

export type QuestionFormat =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'numerical'
  | 'short_answer';

export interface University {
  id: string;
  name: string;
  shortCode: string;
  location: string;
  syllabusSourceNote: string;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  durationYears: number;
  category: 'Engineering' | 'Computer Applications' | 'Management' | 'Science & Commerce' | 'Arts & Pharmacy' | 'Diploma';
}

export interface Branch {
  id: string;
  courseId: string;
  name: string;
  code: string;
}

export interface FormulaItem {
  id: string;
  title: string;
  expression: string;
  variables: string;
  subjectId: string;
  chapterId: string;
}

export interface SolvedExample {
  id: string;
  problem: string;
  steps: string[];
  finalAnswer: string;
  isPremium?: boolean;
}

export interface MindMapNode {
  id: string;
  label: string;
  category: 'root' | 'concept' | 'definition' | 'formula' | 'exam';
  summary?: string;
  children?: MindMapNode[];
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  topic: string;
}

export interface Topic {
  id: string;
  title: string;
  freeSummary: string;
  keyDefinition: string;
  premiumDeepDive: string;
  realWorldApplication: string;
  advantages?: string[];
  disadvantages?: string[];
}

export interface Chapter {
  id: string;
  subjectId: string;
  unitNumber: number;
  unitTitle: string;
  chapterNumber: number;
  title: string;
  estimatedMinutes: number;
  isSampleContent: boolean;
  overview: string;
  shortNotes: string[];
  detailedNotes: string[];
  definitions: { term: string; meaning: string }[];
  topics: Topic[];
  formulas: FormulaItem[];
  solvedExamples: SolvedExample[];
  importantQuestions: { question: string; answer: string; marks: number; isPremium: boolean }[];
  previousYearQuestions: { year: string; university: string; question: string; marks: number }[];
  mindMap: MindMapNode;
  flashcards: FlashcardItem[];
}

export interface Subject {
  id: string;
  universityId: string;
  courseId: string;
  branchId: string;
  year: number;
  semester: number;
  code: string;
  title: string;
  credits: number;
  introduction: string;
  syllabusUnits: { unitNumber: number; title: string; topics: string[] }[];
  isSampleContent: boolean;
}

export interface QuizQuestion {
  id: string;
  subjectId: string;
  chapterId: string;
  topic: string;
  format: QuestionFormat;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  options?: string[];
  correctAnswer: string;
  numericTolerance?: number;
  acceptedKeywords?: string[];
  marks: number;
  explanation: string;
  isPyq?: boolean;
  pyqYear?: string;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  title: string;
  mode: string;
  subjectId?: string;
  chapterId?: string;
  totalMarks: number;
  obtainedMarks: number;
  correctCount: number;
  incorrectCount: number;
  percentage: number;
  durationSeconds: number;
  weakTopics: string[];
  createdAt: string;
  breakdown: {
    questionId: string;
    prompt: string;
    topic: string;
    userAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    marksAwarded: number;
    maxMarks: number;
    explanation: string;
  }[];
}

export interface SharedNote {
  id: string;
  title: string;
  description: string;
  universityId: string;
  courseId: string;
  branchId: string;
  semester: number;
  subjectName: string;
  chapterName: string;
  fileType: 'PDF' | 'DOCX' | 'PPTX' | 'JPG' | 'PNG';
  fileName: string;
  fileUrl: string;
  fileSizeKb: number;
  visibility: 'public' | 'private';
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  uploaderId: string;
  uploaderName: string;
  uploaderRole: UserRole;
  ownershipConfirmed: boolean;
  ratingSum: number;
  ratingCount: number;
  downloads: number;
  reportCount: number;
  reportReasons: string[];
  createdAt: string;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  content: string;
  type: 'chat' | 'announcement' | 'schedule' | 'quiz_invite';
  createdAt: string;
  reportedBy: string[];
}

export interface StudyGroup {
  id: string;
  name: string;
  description: string;
  subjectName: string;
  branchName: string;
  semester: number;
  creatorId: string;
  creatorName: string;
  memberIds: string[];
  scheduleSummary: string;
  activeQuizTitle?: string;
  isClosed?: boolean;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  audienceLabel: string;
  priceInr: number;
  billingCycle: 'free' | 'semester' | 'yearly';
  aiDailyLimit: number;
  quizDailyLimit: number;
  mindMapDownload: boolean;
  premiumNotesAccess: boolean;
  benefits: string[];
  isActive: boolean;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  userId: string;
  userName: string;
  userEmail: string;
  planId: string;
  planName: string;
  amountInr: number;
  paymentMethod: 'upi' | 'card' | 'netbanking';
  paymentRef: string;
  status: 'pending' | 'verified' | 'failed' | 'cancelled';
  invoiceNumber: string;
  createdAt: string;
  verifiedAt?: string;
}

export interface ContactEnquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface StudyGoal {
  id: string;
  title: string;
  targetDate: string;
  completed: boolean;
}

export interface StudyPlanEntry {
  day: string;
  slot: string;
  subject: string;
  focusTopic: string;
  activity: string;
  durationMinutes: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  universityId: string;
  collegeName: string;
  courseId: string;
  branchId: string;
  year: number;
  semester: number;
  subscriptionPlanId: string;
  subscriptionStatus: 'free' | 'active' | 'cancelled';
  subscriptionRenewsAt?: string;
  recentChapterIds: string[];
  completedChapterIds: string[];
  bookmarkedChapterIds: string[];
  bookmarkedNoteIds: string[];
  studyGoals: StudyGoal[];
  activityDates: string[];
  aiCallsToday: number;
  aiCallsDate: string;
  createdAt: string;
  isSuspended?: boolean;
}
