import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCertificateEligibility,
  computeStudyStreak,
  evaluateQuizSubmission,
  filterCurriculumSubjects,
  validateNoteUploadPayload,
} from './academicLogic';
import type { Chapter, QuizQuestion, Subject } from '../types/academic';

test('evaluateQuizSubmission grades mixed question formats and identifies weak topics', () => {
  const questions: QuizQuestion[] = [
    {
      id: 'q1',
      subjectId: 'sub-dsa',
      chapterId: 'ch-trees',
      topic: 'AVL Rotations',
      format: 'mcq',
      difficulty: 'Medium',
      prompt: 'Which rotation fixes an LR imbalance?',
      options: ['LL', 'RR', 'LR double rotation', 'RL'],
      correctAnswer: 'LR double rotation',
      marks: 2,
      explanation: 'LR imbalance needs left rotation on child then right rotation on node.',
    },
    {
      id: 'q2',
      subjectId: 'sub-dsa',
      chapterId: 'ch-trees',
      topic: 'Binary Tree Height',
      format: 'numerical',
      difficulty: 'Easy',
      prompt: 'Max nodes in binary tree of height 3 (root height 0)?',
      correctAnswer: '15',
      numericTolerance: 0.01,
      marks: 2,
      explanation: '2^(3+1) - 1 = 15.',
    },
    {
      id: 'q3',
      subjectId: 'sub-dsa',
      chapterId: 'ch-trees',
      topic: 'BST Traversal',
      format: 'fill_blank',
      difficulty: 'Easy',
      prompt: '____ traversal of a BST yields sorted ascending keys.',
      correctAnswer: 'Inorder',
      acceptedKeywords: ['in-order', 'inorder'],
      marks: 1,
      explanation: 'Inorder visits Left, Root, Right.',
    },
  ];

  const result = evaluateQuizSubmission(
    questions,
    {
      q1: 'LL',
      q2: '15',
      q3: 'in-order',
    },
    125
  );

  assert.equal(result.totalMarks, 5);
  assert.equal(result.obtainedMarks, 3);
  assert.equal(result.correctCount, 2);
  assert.equal(result.incorrectCount, 1);
  assert.equal(result.percentage, 60);
  assert.deepEqual(result.weakTopics, ['AVL Rotations']);
});

test('computeStudyStreak handles consecutive days and yesterday grace window', () => {
  const streakToday = computeStudyStreak(
    ['2026-11-25T10:00:00Z', '2026-11-26T09:00:00Z', '2026-11-27T08:00:00Z'],
    '2026-11-27'
  );
  assert.equal(streakToday, 3);

  const streakYesterdayGrace = computeStudyStreak(
    ['2026-11-25', '2026-11-26'],
    '2026-11-27'
  );
  assert.equal(streakYesterdayGrace, 2);

  const brokenStreak = computeStudyStreak(['2026-11-20', '2026-11-21'], '2026-11-27');
  assert.equal(brokenStreak, 0);
});

test('calculateCertificateEligibility requires >=70% chapters and >=60% quiz score', () => {
  const notEnoughChapters = calculateCertificateEligibility(['c1'], ['c1', 'c2', 'c3'], 90);
  assert.equal(notEnoughChapters.eligible, false);
  assert.equal(notEnoughChapters.completionPct, 33);

  const lowQuiz = calculateCertificateEligibility(['c1', 'c2', 'c3'], ['c1', 'c2', 'c3'], 55);
  assert.equal(lowQuiz.eligible, false);

  const eligible = calculateCertificateEligibility(['c1', 'c2', 'c3'], ['c1', 'c2', 'c3'], 75);
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.completionPct, 100);
});

test('validateNoteUploadPayload enforces format, size, and ownership rights', () => {
  const invalidOwner = validateNoteUploadPayload({
    title: 'DSA Complete Notes',
    subjectName: 'Data Structures',
    fileType: 'PDF',
    fileSizeKb: 500,
    ownershipConfirmed: false,
  });
  assert.equal(invalidOwner.valid, false);

  const invalidType = validateNoteUploadPayload({
    title: 'Executable Script',
    subjectName: 'OS',
    fileType: 'EXE',
    fileSizeKb: 200,
    ownershipConfirmed: true,
  });
  assert.equal(invalidType.valid, false);

  const valid = validateNoteUploadPayload({
    title: 'OS Process Scheduling Notes',
    subjectName: 'Operating Systems',
    fileType: 'PDF',
    fileSizeKb: 1024,
    ownershipConfirmed: true,
  });
  assert.equal(valid.valid, true);
});

test('filterCurriculumSubjects filters by branch, semester, and topic search', () => {
  const subjects: Subject[] = [
    {
      id: 's1',
      universityId: 'u1',
      courseId: 'c1',
      branchId: 'b-cse',
      year: 2,
      semester: 3,
      code: 'BCS301',
      title: 'Data Structures & Algorithms',
      credits: 4,
      introduction: 'Trees, graphs, and complexity.',
      syllabusUnits: [{ unitNumber: 1, title: 'Trees', topics: ['AVL Tree', 'B-Tree'] }],
      isSampleContent: true,
    },
    {
      id: 's2',
      universityId: 'u1',
      courseId: 'c1',
      branchId: 'b-me',
      year: 2,
      semester: 3,
      code: 'BME302',
      title: 'Engineering Thermodynamics',
      credits: 4,
      introduction: 'Laws of thermodynamics and entropy.',
      syllabusUnits: [{ unitNumber: 1, title: 'Entropy', topics: ['Carnot Cycle'] }],
      isSampleContent: true,
    },
  ];
  const chapters: Chapter[] = [];

  const cseOnly = filterCurriculumSubjects(subjects, chapters, { branchId: 'b-cse' });
  assert.equal(cseOnly.length, 1);
  assert.equal(cseOnly[0].id, 's1');

  const queryMatch = filterCurriculumSubjects(subjects, chapters, { query: 'Carnot' });
  assert.equal(queryMatch.length, 1);
  assert.equal(queryMatch[0].id, 's2');
});
