import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Branch,
  Chapter,
  ContactEnquiry,
  Course,
  GroupMessage,
  PaymentRecord,
  QuizAttempt,
  QuizQuestion,
  SharedNote,
  StudyGroup,
  Subject,
  SubscriptionPlan,
  University,
  UserProfile,
} from '../src/types/academic.ts';
import {
  SEED_BRANCHES,
  SEED_CHAPTERS,
  SEED_COURSES,
  SEED_GROUP_MESSAGES,
  SEED_GROUPS,
  SEED_NOTES,
  SEED_PLANS,
  SEED_QUIZ_QUESTIONS,
  SEED_SUBJECTS,
  SEED_UNIVERSITIES,
} from './seedData.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
  blockedUserIds?: string[];
}

export interface PasswordResetToken {
  email: string;
  tokenHash: string;
  expiresAt: number;
}

export interface DatabaseState {
  universities: University[];
  courses: Course[];
  branches: Branch[];
  subjects: Subject[];
  chapters: Chapter[];
  quizQuestions: QuizQuestion[];
  quizAttempts: QuizAttempt[];
  notes: SharedNote[];
  groups: StudyGroup[];
  groupMessages: GroupMessage[];
  plans: SubscriptionPlan[];
  payments: PaymentRecord[];
  enquiries: ContactEnquiry[];
  users: StoredUser[];
  resetTokens: PasswordResetToken[];
  adminCredentialHash?: string;
  adminCredentialSalt?: string;
  adminEmail?: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'lpe-db.json');

// Runtime-generated fallback secret when SESSION_SECRET is unset (never stored in files or .env.example)
const RUNTIME_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : RUNTIME_SESSION_SECRET;
}

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function createInitialState(): DatabaseState {
  return {
    universities: structuredClone(SEED_UNIVERSITIES),
    courses: structuredClone(SEED_COURSES),
    branches: structuredClone(SEED_BRANCHES),
    subjects: structuredClone(SEED_SUBJECTS),
    chapters: structuredClone(SEED_CHAPTERS),
    quizQuestions: structuredClone(SEED_QUIZ_QUESTIONS),
    quizAttempts: [],
    notes: structuredClone(SEED_NOTES),
    groups: structuredClone(SEED_GROUPS),
    groupMessages: structuredClone(SEED_GROUP_MESSAGES),
    plans: structuredClone(SEED_PLANS),
    payments: [],
    enquiries: [],
    users: [],
    resetTokens: [],
  };
}

let cachedState: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (cachedState) return cachedState;
  ensureDirectories();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      cachedState = {
        ...createInitialState(),
        ...parsed,
      };
      return cachedState;
    } catch {
      cachedState = createInitialState();
      saveDb();
      return cachedState;
    }
  }
  cachedState = createInitialState();
  saveDb();
  return cachedState;
}

export function saveDb(): void {
  ensureDirectories();
  const state = cachedState ?? createInitialState();
  const tmpFile = path.resolve(DATA_DIR, `lpe-db.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const effectiveSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, effectiveSalt, 64).toString('hex');
  return { hash, salt: effectiveSalt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserProfile['role'];
  exp: number;
}

export function createSessionToken(user: Pick<UserProfile, 'id' | 'email' | 'role'>): string {
  const payload: SessionPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createOrderSignature(orderId: string, userId: string, amountInr: number): string {
  const secret =
    process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_KEY_SECRET.trim()
      ? process.env.RAZORPAY_KEY_SECRET.trim()
      : getSigningSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${userId}|${amountInr}`)
    .digest('hex');
}

export function verifyOrderSignature(
  orderId: string,
  userId: string,
  amountInr: number,
  providedSignature: string
): boolean {
  const expected = createOrderSignature(orderId, userId, amountInr);
  const a = Buffer.from(providedSignature || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeUserProfile(user: StoredUser): UserProfile {
  const { passwordHash: _ph, passwordSalt: _ps, ...publicProfile } = user;
  return publicProfile;
}

export function safeUploadPath(fileName: string): string | null {
  const cleanName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleanName) return null;
  const resolved = path.resolve(UPLOADS_DIR, cleanName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}
