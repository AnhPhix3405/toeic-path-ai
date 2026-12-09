import { DataSource, EntityManager, Repository } from 'typeorm';
import { AdaptivePracticeItem } from '../../adaptive-practice/entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../../adaptive-practice/entities/adaptive-practice-session.entity';
import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../../adaptive-practice/enums/adaptive-practice-status.enum';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { ExamAttemptAnswer } from '../../exam-attempts/entities/exam-attempt-answer.entity';
import { ExamAttemptSnapshot } from '../../exam-attempts/entities/exam-attempt-snapshot.entity';
import { ExamAttemptStatus } from '../../exam-attempts/enums/exam-attempt-status.enum';
import { PartPracticeMode } from '../../exam-attempts/enums/part-practice-mode.enum';
import { Exam } from '../../exams/entities/exam.entity';
import { ExamType } from '../../exams/enums/exam-type.enum';
import { Question } from '../../questions/entities/question.entity';
import { Skill } from '../../questions/entities/skill.entity';
import { ToeicPart } from '../../questions/entities/toeic-part.entity';
import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';
import { BAYESIAN_PRIOR_MEAN, LAZY_BACKFILL_LIMIT } from '../constants/competency-weights.constant';
import { CompetencyUpdateLog } from '../entities/competency-update-log.entity';
import { StudentCompetencyProfile } from '../entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../entities/student-skill-competency.entity';
import { CompetencyLevel } from '../enums/competency-level.enum';
import { CompetencyTriggerType } from '../enums/competency-trigger-type.enum';
import { CompetencyCalculatorService } from './competency-calculator.service';
import { CompetencyProfileService } from './competency-profile.service';
import { CompetencyPracticeCompletedHandler } from '../handlers/competency-practice-completed.handler';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ATTEMPT_1_ID = '22222222-2222-4222-8222-222222222221';
const ATTEMPT_2_ID = '22222222-2222-4222-8222-222222222222';
const EXAM_1_ID = '33333333-3333-4333-8333-333333333331';
const EXAM_2_ID = '33333333-3333-4333-8333-333333333332';
const SKILL_GRAMMAR_ID = '44444444-4444-4444-8444-444444444441';
const SKILL_VOCAB_ID = '44444444-4444-4444-8444-444444444442';

function buildSevenToeicParts(): ToeicPart[] {
  return [1, 2, 3, 4, 5, 6, 7].map(
    (partNumber) =>
      ({
        id: `55555555-5555-4555-8555-55555555550${partNumber}`,
        partNumber,
        name: `Part ${partNumber}`,
        description: null,
      }) as ToeicPart,
  );
}

describe('CompetencyProfileService', () => {
  let service: CompetencyProfileService;
  let calculator: CompetencyCalculatorService;
  let mockManager: {
    query: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let mockDataSource: { transaction: jest.Mock };
  let mockProfileRepo: { findOne: jest.Mock };
  let mockPartCompRepo: { find: jest.Mock };
  let mockSkillCompRepo: { find: jest.Mock };
  let mockLogRepo: { createQueryBuilder: jest.Mock };
  let mockAttemptRepo: { findOne: jest.Mock; createQueryBuilder: jest.Mock };
  let mockPracticeSessionRepo: { findOne: jest.Mock };

  beforeEach(() => {
    calculator = new CompetencyCalculatorService();

    mockManager = {
      query: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((_entity: unknown, plain: Record<string, unknown>) => ({ ...plain })),
      save: jest.fn((_entity: unknown, data: unknown) => Promise.resolve(data)),
    };

    mockDataSource = {
      transaction: jest.fn((cb: (manager: EntityManager) => Promise<unknown>) =>
        cb(mockManager as unknown as EntityManager),
      ),
    };

    mockProfileRepo = { findOne: jest.fn() };
    mockPartCompRepo = { find: jest.fn() };
    mockSkillCompRepo = { find: jest.fn() };
    mockLogRepo = { createQueryBuilder: jest.fn() };
    mockAttemptRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    mockPracticeSessionRepo = {
      findOne: jest.fn(),
    };

    service = new CompetencyProfileService(
      mockDataSource as unknown as DataSource,
      calculator,
      mockProfileRepo as unknown as Repository<StudentCompetencyProfile>,
      mockPartCompRepo as unknown as Repository<StudentPartCompetency>,
      mockSkillCompRepo as unknown as Repository<StudentSkillCompetency>,
      mockLogRepo as unknown as Repository<CompetencyUpdateLog>,
      mockAttemptRepo as unknown as Repository<ExamAttempt>,
      mockPracticeSessionRepo as unknown as Repository<AdaptivePracticeSession>,
    );
  });

  it('returns false (no-op) when attempt is missing, abandoned, in_progress, or gradedAt is null', async () => {
    mockAttemptRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(false);

    mockAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      userId: USER_ID,
      status: ExamAttemptStatus.ABANDONED,
      gradedAt: new Date(),
    });
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(false);

    mockAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      userId: USER_ID,
      status: ExamAttemptStatus.IN_PROGRESS,
      gradedAt: null,
    });
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(false);

    mockAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      userId: USER_ID,
      status: ExamAttemptStatus.SUBMITTED,
      gradedAt: null,
    });
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(false);

    expect(mockDataSource.transaction).not.toHaveBeenCalled();
  });

  it('initializes 7 part rows & skills via UC30 (placement_init) with version=1, beforeOverallMastery=0.5, and skipped/review-only invariants (R2)', async () => {
    const submittedAt = new Date('2026-12-08T10:00:00.000Z');
    const attempt: Partial<ExamAttempt> = {
      id: ATTEMPT_1_ID,
      userId: USER_ID,
      examId: EXAM_1_ID,
      status: ExamAttemptStatus.SUBMITTED,
      mode: PartPracticeMode.FULL_EXAM,
      submittedAt,
      gradedAt: submittedAt,
      totalQuestions: 4,
    };

    const lockedProfile: StudentCompetencyProfile = {
      id: 'prof-1',
      userId: USER_ID,
      isInitialized: false,
      initializedFromAttemptId: null,
      initializedAt: null,
      lastProcessedAttemptId: null,
      estimatedListeningScore: null,
      estimatedReadingScore: null,
      estimatedTotalScore: null,
      overallMastery: 0,
      overallConfidence: 0,
      totalAttemptsProcessed: 0,
      totalQuestionsEvaluated: 0,
      version: 1,
    } as StudentCompetencyProfile;

    const toeicParts = buildSevenToeicParts();
    const grammarSkill = {
      id: SKILL_GRAMMAR_ID,
      code: 'GRAMMAR_TENSE',
      name: 'Verb Tenses',
    } as Skill;

    const snapshot: Partial<ExamAttemptSnapshot> = {
      attemptId: ATTEMPT_1_ID,
      examMetadata: { type: ExamType.PLACEMENT_TEST, title: 'Placement Test 01' },
      shuffledQuestions: [
        { id: 'q1', partNumber: 1 }, // correct (Listening)
        { id: 'q2', partNumber: 5 }, // wrong (Reading)
        { id: 'q3', partNumber: 5 }, // skipped with NO answer row (Reading)
        { id: 'q4', partNumber: 5 }, // review-only answer row (selectedOptionId: null, timeSpentSeconds: 18)
      ],
      answerKeySnapshot: { q1: 'opt-a', q2: 'opt-b', q3: 'opt-c', q4: 'opt-d' },
    };

    const answers: Partial<ExamAttemptAnswer>[] = [
      { questionId: 'q1', selectedOptionId: 'opt-a', isCorrect: true, timeSpentSeconds: 10 },
      { questionId: 'q2', selectedOptionId: 'opt-x', isCorrect: false, timeSpentSeconds: 20 },
      {
        questionId: 'q4',
        selectedOptionId: null,
        isCorrect: false,
        isMarkedForReview: true,
        timeSpentSeconds: 18,
      },
    ];

    const questions: Partial<Question>[] = [
      { id: 'q1', difficulty: QuestionDifficulty.MEDIUM, part: toeicParts[0], skills: [] },
      {
        id: 'q2',
        difficulty: QuestionDifficulty.HARD,
        part: toeicParts[4],
        skills: [grammarSkill],
      },
      {
        id: 'q3',
        difficulty: QuestionDifficulty.EASY,
        part: toeicParts[4],
        skills: [grammarSkill],
      },
      {
        id: 'q4',
        difficulty: QuestionDifficulty.MEDIUM,
        part: toeicParts[4],
        skills: [grammarSkill],
      },
    ];

    mockAttemptRepo.findOne.mockResolvedValue(attempt);
    mockManager.findOne.mockImplementation((entity: unknown) => {
      if (entity === StudentCompetencyProfile) return Promise.resolve(lockedProfile);
      if (entity === ExamAttempt) return Promise.resolve(attempt);
      if (entity === CompetencyUpdateLog) return Promise.resolve(null);
      if (entity === ExamAttemptSnapshot) return Promise.resolve(snapshot);
      if (entity === Exam) {
        return Promise.resolve({
          id: EXAM_1_ID,
          title: 'Placement Test 01',
          type: ExamType.PLACEMENT_TEST,
          isDeleted: false,
        });
      }
      return Promise.resolve(null);
    });

    mockManager.find.mockImplementation((entity: unknown) => {
      if (entity === ExamAttemptAnswer) return Promise.resolve(answers);
      if (entity === ToeicPart) return Promise.resolve(toeicParts);
      if (entity === Question) return Promise.resolve(questions);
      if (entity === StudentPartCompetency) return Promise.resolve([]);
      if (entity === StudentSkillCompetency) return Promise.resolve([]);
      return Promise.resolve([]);
    });

    const result = await service.processGradedAttempt(ATTEMPT_1_ID);

    expect(result).toBe(true);
    expect(mockManager.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("user_id") DO NOTHING'),
      [USER_ID],
    );

    const savedPartsCall = mockManager.save.mock.calls.find(
      (call) => call[0] === StudentPartCompetency,
    );
    expect(savedPartsCall).toBeDefined();
    const savedParts = savedPartsCall![1] as StudentPartCompetency[];
    expect(savedParts).toHaveLength(7);

    const part5 = savedParts.find((p) => p.partNumber === 5)!;
    expect(part5.totalQuestions).toBe(3);
    expect(part5.correctCount).toBe(0);
    expect(part5.wrongCount).toBe(1);
    expect(part5.skippedCount).toBe(2); // q3 (no row) + q4 (review-only)
    expect(part5.correctCount + part5.wrongCount + part5.skippedCount).toBe(part5.totalQuestions);
    expect(part5.avgTimeSeconds).toBe(12.67); // (20 + 0 + 18) / 3 = 12.666...

    const unpracticedPart2 = savedParts.find((p) => p.partNumber === 2)!;
    expect(unpracticedPart2.totalQuestions).toBe(0);
    expect(unpracticedPart2.masteryScore).toBe(0.5);
    expect(unpracticedPart2.confidenceScore).toBe(0);
    expect(unpracticedPart2.level).toBe(CompetencyLevel.DEVELOPING);

    const savedProfileCall = mockManager.save.mock.calls.find(
      (call) => call[0] === StudentCompetencyProfile,
    );
    const savedProfile = savedProfileCall![1] as StudentCompetencyProfile;
    expect(savedProfile.isInitialized).toBe(true);
    expect(savedProfile.version).toBe(1); // R2: UC30 keeps version = 1
    expect(savedProfile.totalAttemptsProcessed).toBe(1);
    expect(savedProfile.totalQuestionsEvaluated).toBe(4);
    expect(savedProfile.estimatedListeningScore).not.toBeNull();
    expect(savedProfile.estimatedReadingScore).not.toBeNull();
    expect(savedProfile.estimatedTotalScore).toBe(
      savedProfile.estimatedListeningScore! + savedProfile.estimatedReadingScore!,
    );

    const savedLogCall = mockManager.save.mock.calls.find(
      (call) => call[0] === CompetencyUpdateLog,
    );
    const savedLog = savedLogCall![1] as CompetencyUpdateLog;
    expect(savedLog.triggerType).toBe(CompetencyTriggerType.PLACEMENT_INIT);
    expect(savedLog.beforeOverallMastery).toBe(BAYESIAN_PRIOR_MEAN); // R2: neutral prior 0.5000
    expect(savedLog.beforeEstimatedTotalScore).toBeNull();
    expect(savedLog.deltaSummary.map((d) => d.partNumber)).toEqual([1, 5]);
  });

  it('uses triggerType=implicit_init for non-placement first attempt and handles empty skills & null difficulty', async () => {
    const gradedAt = new Date('2026-12-08T11:00:00.000Z');
    const attempt: Partial<ExamAttempt> = {
      id: ATTEMPT_1_ID,
      userId: USER_ID,
      examId: EXAM_1_ID,
      status: ExamAttemptStatus.TIMED_OUT,
      mode: PartPracticeMode.PART_PRACTICE,
      submittedAt: gradedAt,
      gradedAt,
      totalQuestions: 2,
    };

    const lockedProfile = {
      id: 'prof-1',
      userId: USER_ID,
      isInitialized: false,
      overallMastery: 0,
      overallConfidence: 0,
      totalAttemptsProcessed: 0,
      totalQuestionsEvaluated: 0,
      version: 1,
    } as StudentCompetencyProfile;

    const toeicParts = buildSevenToeicParts();

    mockAttemptRepo.findOne.mockResolvedValue(attempt);
    mockManager.findOne.mockImplementation((entity: unknown) => {
      if (entity === StudentCompetencyProfile) return Promise.resolve(lockedProfile);
      if (entity === ExamAttempt) return Promise.resolve(attempt);
      if (entity === CompetencyUpdateLog) return Promise.resolve(null);
      if (entity === ExamAttemptSnapshot) {
        return Promise.resolve({
          attemptId: ATTEMPT_1_ID,
          examMetadata: { type: ExamType.MINI_TEST, title: 'Part 5 Drill' },
          shuffledQuestions: [
            { id: 'q1', partNumber: 5 },
            { id: 'q2', partNumber: 5 },
          ],
          answerKeySnapshot: { q1: 'opt-1', q2: 'opt-2' },
        });
      }
      if (entity === Exam) {
        return Promise.resolve({
          id: EXAM_1_ID,
          title: 'Part 5 Drill',
          type: ExamType.MINI_TEST,
          isDeleted: true,
        });
      }
      return Promise.resolve(null);
    });

    mockManager.find.mockImplementation((entity: unknown) => {
      if (entity === ExamAttemptAnswer) {
        return Promise.resolve([
          { questionId: 'q1', selectedOptionId: 'opt-1', isCorrect: true, timeSpentSeconds: 12 },
          { questionId: 'q2', selectedOptionId: 'opt-2', isCorrect: true, timeSpentSeconds: 8 },
        ]);
      }
      if (entity === ToeicPart) return Promise.resolve(toeicParts);
      if (entity === Question) {
        return Promise.resolve([
          { id: 'q1', difficulty: null, part: toeicParts[4], skills: [] },
          { id: 'q2', difficulty: null, part: toeicParts[4], skills: [] },
        ]);
      }
      if (entity === StudentPartCompetency) return Promise.resolve([]);
      return Promise.resolve([]);
    });

    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(true);

    const savedLogCall = mockManager.save.mock.calls.find(
      (call) => call[0] === CompetencyUpdateLog,
    );
    const savedLog = savedLogCall![1] as CompetencyUpdateLog;
    expect(savedLog.triggerType).toBe(CompetencyTriggerType.IMPLICIT_INIT);

    // Reading-only -> Listening & Total must be null
    const savedProfileCall = mockManager.save.mock.calls.find(
      (call) => call[0] === StudentCompetencyProfile,
    );
    const savedProfile = savedProfileCall![1] as StudentCompetencyProfile;
    expect(savedProfile.estimatedListeningScore).toBeNull();
    expect(savedProfile.estimatedReadingScore).not.toBeNull();
    expect(savedProfile.estimatedTotalScore).toBeNull();

    // No skill rows saved when question.skills is empty
    const savedSkillsCall = mockManager.save.mock.calls.find(
      (call) => call[0] === StudentSkillCompetency,
    );
    expect(savedSkillsCall).toBeUndefined();
  });

  it('updates existing profile via UC31 (attempt_update), increments version=2, creates newly encountered skill, and preserves untouched parts', async () => {
    const gradedAt = new Date('2026-12-08T12:00:00.000Z');
    const attempt: Partial<ExamAttempt> = {
      id: ATTEMPT_2_ID,
      userId: USER_ID,
      examId: EXAM_2_ID,
      status: ExamAttemptStatus.SUBMITTED,
      mode: PartPracticeMode.PART_PRACTICE,
      submittedAt: gradedAt,
      gradedAt,
      totalQuestions: 2,
    };

    const toeicParts = buildSevenToeicParts();
    const existingParts: StudentPartCompetency[] = toeicParts.map((tp) => ({
      id: `pc-${tp.partNumber}`,
      userId: USER_ID,
      partId: tp.id,
      part: tp,
      partNumber: tp.partNumber,
      masteryScore: tp.partNumber <= 4 ? 0.7 : 0.5,
      confidenceScore: tp.partNumber <= 4 ? 0.5 : 0.4,
      level: tp.partNumber <= 4 ? CompetencyLevel.PROFICIENT : CompetencyLevel.DEVELOPING,
      totalQuestions: 10,
      correctCount: tp.partNumber <= 4 ? 7 : 5,
      wrongCount: tp.partNumber <= 4 ? 3 : 5,
      skippedCount: 0,
      avgTimeSeconds: 15,
      lastPracticedAt: new Date('2026-12-07T08:00:00.000Z'),
    })) as StudentPartCompetency[];

    const initialOverall = calculator.calculateOverallAndEtsScores(existingParts);
    const lockedProfile = {
      id: 'prof-1',
      userId: USER_ID,
      isInitialized: true,
      initializedFromAttemptId: ATTEMPT_1_ID,
      initializedAt: new Date('2026-12-07T08:00:00.000Z'),
      lastProcessedAttemptId: ATTEMPT_1_ID,
      estimatedListeningScore: initialOverall.estimatedListeningScore,
      estimatedReadingScore: initialOverall.estimatedReadingScore,
      estimatedTotalScore: initialOverall.estimatedTotalScore,
      overallMastery: initialOverall.overallMastery,
      overallConfidence: initialOverall.overallConfidence,
      totalAttemptsProcessed: 1,
      totalQuestionsEvaluated: 70,
      version: 1,
    } as StudentCompetencyProfile;

    const newVocabSkill = {
      id: SKILL_VOCAB_ID,
      code: 'VOCAB_COLLOC',
      name: 'Collocations',
    } as Skill;

    mockAttemptRepo.findOne.mockResolvedValue(attempt);
    mockManager.findOne.mockImplementation((entity: unknown) => {
      if (entity === StudentCompetencyProfile) return Promise.resolve(lockedProfile);
      if (entity === ExamAttempt) return Promise.resolve(attempt);
      if (entity === CompetencyUpdateLog) return Promise.resolve(null);
      if (entity === ExamAttemptSnapshot) {
        return Promise.resolve({
          attemptId: ATTEMPT_2_ID,
          examMetadata: { type: ExamType.MINI_TEST, title: 'Part 5 Vocab' },
          shuffledQuestions: [
            { id: 'q10', partNumber: 5 },
            { id: 'q11', partNumber: 5 }, // skipped
          ],
          answerKeySnapshot: { q10: 'opt-a', q11: 'opt-b' },
        });
      }
      if (entity === Exam) {
        return Promise.resolve({
          id: EXAM_2_ID,
          title: 'Part 5 Vocab',
          type: ExamType.MINI_TEST,
          isDeleted: false,
        });
      }
      return Promise.resolve(null);
    });

    mockManager.find.mockImplementation((entity: unknown) => {
      if (entity === ExamAttemptAnswer) {
        return Promise.resolve([
          { questionId: 'q10', selectedOptionId: 'opt-a', isCorrect: true, timeSpentSeconds: 25 },
        ]);
      }
      if (entity === ToeicPart) return Promise.resolve(toeicParts);
      if (entity === Question) {
        return Promise.resolve([
          {
            id: 'q10',
            difficulty: QuestionDifficulty.HARD,
            part: toeicParts[4],
            skills: [newVocabSkill],
          },
          {
            id: 'q11',
            difficulty: QuestionDifficulty.EASY,
            part: toeicParts[4],
            skills: [newVocabSkill],
          },
        ]);
      }
      if (entity === StudentPartCompetency) return Promise.resolve(existingParts);
      if (entity === StudentSkillCompetency) return Promise.resolve([]);
      return Promise.resolve([]);
    });

    await expect(service.processGradedAttempt(ATTEMPT_2_ID)).resolves.toBe(true);

    const savedProfile = mockManager.save.mock.calls.find(
      (call) => call[0] === StudentCompetencyProfile,
    )![1] as StudentCompetencyProfile;
    expect(savedProfile.version).toBe(2);
    expect(savedProfile.totalAttemptsProcessed).toBe(2);
    expect(savedProfile.totalQuestionsEvaluated).toBe(72); // 70 + 2 (includes skipped q11)
    expect(savedProfile.estimatedListeningScore).toBe(initialOverall.estimatedListeningScore);

    const savedSkills = mockManager.save.mock.calls.find(
      (call) => call[0] === StudentSkillCompetency,
    )![1] as StudentSkillCompetency[];
    expect(savedSkills).toHaveLength(1);
    expect(savedSkills[0].skillId).toBe(SKILL_VOCAB_ID);
    expect(savedSkills[0].totalQuestions).toBe(2);
    expect(savedSkills[0].correctCount).toBe(1);
    expect(savedSkills[0].skippedCount).toBe(1);

    const savedLog = mockManager.save.mock.calls.find(
      (call) => call[0] === CompetencyUpdateLog,
    )![1] as CompetencyUpdateLog;
    expect(savedLog.triggerType).toBe(CompetencyTriggerType.ATTEMPT_UPDATE);
    expect(savedLog.beforeOverallMastery).toBe(initialOverall.overallMastery);
    expect(savedLog.deltaSummary).toHaveLength(1);
    expect(savedLog.deltaSummary[0].partNumber).toBe(5);
  });

  it('handles post-lock idempotency and outer-TX PG 23505 scoping (UQ_competency_logs_attempt_id -> false, other constraint -> rethrow) (R1)', async () => {
    const attempt = {
      id: ATTEMPT_1_ID,
      userId: USER_ID,
      examId: EXAM_1_ID,
      status: ExamAttemptStatus.SUBMITTED,
      gradedAt: new Date(),
    } as ExamAttempt;

    mockAttemptRepo.findOne.mockResolvedValue(attempt);

    // Branch 1: Post-lock existing log -> returns false without saving anything
    mockManager.findOne.mockImplementation((entity: unknown) => {
      if (entity === StudentCompetencyProfile) {
        return Promise.resolve({ id: 'prof-1', userId: USER_ID, isInitialized: true });
      }
      if (entity === ExamAttempt) return Promise.resolve(attempt);
      if (entity === CompetencyUpdateLog) return Promise.resolve({ id: 'log-existing' });
      return Promise.resolve(null);
    });
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(false);
    expect(mockManager.save).not.toHaveBeenCalled();

    // Branch 2: Outer-TX PG 23505 on UQ_competency_logs_attempt_id -> safe no-op false
    mockDataSource.transaction.mockRejectedValueOnce({
      driverError: { code: '23505', constraint: 'UQ_competency_logs_attempt_id' },
    });
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).resolves.toBe(false);

    // Branch 3: Outer-TX PG 23505 on another constraint (UQ_part_competencies_user_part_number) -> MUST rethrow
    const partConstraintErr = {
      driverError: { code: '23505', constraint: 'UQ_part_competencies_user_part_number' },
    };
    mockDataSource.transaction.mockRejectedValueOnce(partConstraintErr);
    await expect(service.processGradedAttempt(ATTEMPT_1_ID)).rejects.toBe(partConstraintErr);
  });

  it('getMyProfile runs Lazy Self-Healing backfill (LIMIT 20), isolates per-attempt error, and returns empty DTO when uninitialized (ARCH-01)', async () => {
    const qb = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([{ id: ATTEMPT_1_ID }, { id: ATTEMPT_2_ID }]),
    };
    mockAttemptRepo.createQueryBuilder.mockReturnValue(qb);

    const processSpy = jest
      .spyOn(service, 'processGradedAttempt')
      .mockRejectedValueOnce(new Error('corrupt snapshot on attempt 1'))
      .mockResolvedValueOnce(true);

    mockProfileRepo.findOne.mockResolvedValue(null);

    const res = await service.getMyProfile(USER_ID);

    expect(qb.limit).toHaveBeenCalledWith(LAZY_BACKFILL_LIMIT);
    expect(qb.orderBy).toHaveBeenCalledWith('attempt.graded_at', 'ASC');
    expect(qb.addOrderBy).toHaveBeenCalledWith('attempt.id', 'ASC');
    expect(processSpy).toHaveBeenNthCalledWith(1, ATTEMPT_1_ID);
    expect(processSpy).toHaveBeenNthCalledWith(2, ATTEMPT_2_ID);

    expect(res).toEqual({
      isInitialized: false,
      initializedAt: null,
      initializedFromAttemptId: null,
      estimatedListeningScore: null,
      estimatedReadingScore: null,
      estimatedTotalScore: null,
      overallMastery: 0,
      overallConfidence: 0,
      totalAttemptsProcessed: 0,
      totalQuestionsEvaluated: 0,
      updatedAt: null,
      partCompetencies: [],
      skillCompetencies: [],
      weakParts: [],
      strongParts: [],
      weakSkills: [],
      strongSkills: [],
    });
  });

  it('getMyHistory returns flat pagination, computes scoreDelta & masteryDelta, and preserves soft-deleted exam metadata (SR-01)', async () => {
    const processedAt = new Date('2026-12-08T15:30:00.000Z');
    const mockLogs: Partial<CompetencyUpdateLog>[] = [
      {
        id: 'log-1',
        userId: USER_ID,
        attemptId: ATTEMPT_2_ID,
        triggerType: CompetencyTriggerType.ATTEMPT_UPDATE,
        beforeEstimatedTotalScore: 650,
        afterEstimatedTotalScore: 680,
        beforeOverallMastery: 0.62,
        afterOverallMastery: 0.6543,
        deltaSummary: [{ partNumber: 5, beforeMastery: 0.5, afterMastery: 0.62, delta: 0.12 }],
        processedAt,
        attempt: {
          id: ATTEMPT_2_ID,
          attemptCode: 'att_abc123',
          mode: PartPracticeMode.PART_PRACTICE,
          exam: {
            id: EXAM_2_ID,
            title: 'Archived TOEIC Drill',
            type: ExamType.MINI_TEST,
            isDeleted: true,
          } as Exam,
        } as ExamAttempt,
      },
    ];

    const qb = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([mockLogs, 12]),
    };
    mockLogRepo.createQueryBuilder.mockReturnValue(qb);

    const history = await service.getMyHistory(USER_ID, { page: 2, limit: 5 });

    expect(qb.skip).toHaveBeenCalledWith(5);
    expect(qb.take).toHaveBeenCalledWith(5);
    expect(history).toEqual({
      items: [
        {
          id: 'log-1',
          attemptId: ATTEMPT_2_ID,
          practiceSessionId: null,
          attemptCode: 'att_abc123',
          examTitle: 'Archived TOEIC Drill',
          examType: ExamType.MINI_TEST,
          attemptMode: PartPracticeMode.PART_PRACTICE,
          triggerType: CompetencyTriggerType.ATTEMPT_UPDATE,
          beforeEstimatedTotalScore: 650,
          afterEstimatedTotalScore: 680,
          scoreDelta: 30,
          beforeOverallMastery: 0.62,
          afterOverallMastery: 0.6543,
          masteryDelta: 0.0343,
          deltaSummary: [{ partNumber: 5, beforeMastery: 0.5, afterMastery: 0.62, delta: 0.12 }],
          processedAt,
        },
      ],
      total: 12,
      page: 2,
      limit: 5,
      totalPages: 3,
    });
  });

  it('getMyHistory preserves adaptive-practice logs where attemptId is null (XOR log)', async () => {
    const processedAt = new Date('2026-12-09T10:00:00.000Z');
    const mockLogs: Partial<CompetencyUpdateLog>[] = [
      {
        id: 'log-adaptive-1',
        attemptId: null,
        practiceSessionId: '99999999-9999-4999-8999-999999999999',
        triggerType: CompetencyTriggerType.ADAPTIVE_PRACTICE_UPDATE,
        beforeEstimatedTotalScore: 680,
        afterEstimatedTotalScore: 695,
        beforeOverallMastery: 0.65,
        afterOverallMastery: 0.67,
        deltaSummary: [{ partNumber: 5, beforeMastery: 0.62, afterMastery: 0.68, delta: 0.06 }],
        processedAt,
        attempt: null,
      },
    ];

    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([mockLogs, 1]),
    };
    mockLogRepo.createQueryBuilder.mockReturnValue(qb);

    const history = await service.getMyHistory(USER_ID, { page: 1, limit: 10 });

    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith('log.attempt', 'attempt');
    expect(history.items).toHaveLength(1);
    expect(history.items[0].attemptId).toBeNull();
    expect(history.items[0].practiceSessionId).toBe('99999999-9999-4999-8999-999999999999');
    expect(history.items[0].triggerType).toBe(CompetencyTriggerType.ADAPTIVE_PRACTICE_UPDATE);
  });

  it('getProfileSummaryForGoals returns read-only initialized summary without triggering backfill', async () => {
    mockProfileRepo.findOne.mockResolvedValueOnce({
      isInitialized: true,
      estimatedTotalScore: 715,
    });
    await expect(service.getProfileSummaryForGoals(USER_ID)).resolves.toEqual({
      isInitialized: true,
      estimatedTotalScore: 715,
    });

    mockProfileRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.getProfileSummaryForGoals(USER_ID)).resolves.toEqual({
      isInitialized: false,
      estimatedTotalScore: null,
    });
    expect(mockAttemptRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  describe('processCompletedPracticeSession (UC31 adaptive_practice_update)', () => {
    const SESSION_ID = '88888888-8888-4888-8888-888888888881';

    it('returns null (no-op) when session is missing, not completed, or answeredCount === 0 (BR32.2)', async () => {
      mockPracticeSessionRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.processCompletedPracticeSession(SESSION_ID)).resolves.toBeNull();

      mockPracticeSessionRepo.findOne.mockResolvedValueOnce({
        id: SESSION_ID,
        userId: USER_ID,
        status: AdaptivePracticeStatus.IN_PROGRESS,
        answeredCount: 5,
      });
      await expect(service.processCompletedPracticeSession(SESSION_ID)).resolves.toBeNull();

      mockPracticeSessionRepo.findOne.mockResolvedValueOnce({
        id: SESSION_ID,
        userId: USER_ID,
        status: AdaptivePracticeStatus.COMPLETED,
        answeredCount: 0,
      });
      await expect(service.processCompletedPracticeSession(SESSION_ID)).resolves.toBeNull();
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('initializes cold profile without touching initializedFromAttemptId/lastProcessedAttemptId/totalAttemptsProcessed and writes XOR log', async () => {
      const completedAt = new Date('2026-04-10T10:00:00.000Z');
      const session = {
        id: SESSION_ID,
        userId: USER_ID,
        status: AdaptivePracticeStatus.COMPLETED,
        totalQuestions: 2,
        answeredCount: 2,
        completedAt,
      } as AdaptivePracticeSession;
      mockPracticeSessionRepo.findOne.mockResolvedValueOnce(session);

      const lockedProfile: StudentCompetencyProfile = {
        id: 'prof-1',
        userId: USER_ID,
        isInitialized: false,
        initializedAt: null,
        initializedFromAttemptId: null,
        lastProcessedAttemptId: null,
        estimatedListeningScore: null,
        estimatedReadingScore: null,
        estimatedTotalScore: null,
        overallMastery: 0,
        overallConfidence: 0,
        totalAttemptsProcessed: 0,
        totalQuestionsEvaluated: 0,
        version: 1,
      } as StudentCompetencyProfile;

      mockManager.findOne
        .mockResolvedValueOnce(lockedProfile) // locked profile
        .mockResolvedValueOnce(session) // post-lock session
        .mockResolvedValueOnce(null); // existingLog by practiceSessionId

      mockManager.find
        .mockResolvedValueOnce([
          {
            id: 'item-1',
            sessionId: SESSION_ID,
            questionId: 'q-1',
            partNumber: 5,
            selectedOptionId: 'opt-a',
            isCorrect: true,
            timeSpentSeconds: 20,
          },
          {
            id: 'item-2',
            sessionId: SESSION_ID,
            questionId: 'q-2',
            partNumber: 5,
            selectedOptionId: 'opt-b',
            isCorrect: false,
            timeSpentSeconds: 30,
          },
        ] as AdaptivePracticeItem[])
        .mockResolvedValueOnce(buildSevenToeicParts())
        .mockResolvedValueOnce([
          {
            id: 'q-1',
            difficulty: QuestionDifficulty.MEDIUM,
            part: { partNumber: 5 },
            skills: [{ id: SKILL_GRAMMAR_ID } as Skill],
          },
          {
            id: 'q-2',
            difficulty: QuestionDifficulty.HARD,
            part: { partNumber: 5 },
            skills: [{ id: SKILL_GRAMMAR_ID } as Skill],
          },
        ] as Question[])
        .mockResolvedValueOnce([]) // existingParts
        .mockResolvedValueOnce([]); // existingSkills

      const result = await service.processCompletedPracticeSession(SESSION_ID);

      expect(result).not.toBeNull();
      expect(lockedProfile.isInitialized).toBe(true);
      expect(lockedProfile.initializedFromAttemptId).toBeNull();
      expect(lockedProfile.lastProcessedAttemptId).toBeNull();
      expect(lockedProfile.totalAttemptsProcessed).toBe(0);
      expect(lockedProfile.totalQuestionsEvaluated).toBe(2);
      expect(lockedProfile.version).toBe(1);

      const savedLogCall = mockManager.save.mock.calls.find(
        ([entity]) => entity === CompetencyUpdateLog,
      );
      expect(savedLogCall?.[1]).toMatchObject({
        userId: USER_ID,
        attemptId: null,
        practiceSessionId: SESSION_ID,
        triggerType: CompetencyTriggerType.ADAPTIVE_PRACTICE_UPDATE,
      });
    });

    it('returns null (safe no-op) on duplicate practice_session_id or outer PG 23505 UQ_competency_logs_practice_session_id', async () => {
      const session = {
        id: SESSION_ID,
        userId: USER_ID,
        status: AdaptivePracticeStatus.COMPLETED,
        totalQuestions: 5,
        answeredCount: 5,
        completedAt: new Date(),
      } as AdaptivePracticeSession;
      mockPracticeSessionRepo.findOne.mockResolvedValue(session);

      mockManager.findOne
        .mockResolvedValueOnce({ userId: USER_ID, isInitialized: true })
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce({ id: 'existing-log' });

      await expect(service.processCompletedPracticeSession(SESSION_ID)).resolves.toBeNull();

      mockDataSource.transaction.mockRejectedValueOnce({
        driverError: { code: '23505', constraint: 'UQ_competency_logs_practice_session_id' },
      });
      await expect(service.processCompletedPracticeSession(SESSION_ID)).resolves.toBeNull();
    });

    it('CompetencyPracticeCompletedHandler delegates to processCompletedPracticeSession', async () => {
      const mockService = {
        processCompletedPracticeSession: jest.fn().mockResolvedValue({
          beforeEstimatedTotalScore: 500,
          afterEstimatedTotalScore: 515,
          scoreDelta: 15,
          beforeOverallMastery: 0.5,
          afterOverallMastery: 0.52,
          deltaSummary: [],
        }),
      };
      const handler = new CompetencyPracticeCompletedHandler(
        mockService as unknown as CompetencyProfileService,
      );

      expect(handler.name).toBe('competency');
      const res = await handler.handle({
        sessionId: SESSION_ID,
        userId: USER_ID,
        mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
        totalQuestions: 5,
        answeredCount: 5,
        correctCount: 4,
        wrongCount: 1,
        skippedCount: 0,
        accuracyPercentage: 80,
        durationSpentSeconds: 100,
        roadmapItemId: null,
        completedAt: new Date(),
        items: [],
      });

      expect(mockService.processCompletedPracticeSession).toHaveBeenCalledWith(SESSION_ID);
      expect(res).toMatchObject({ scoreDelta: 15 });
    });
  });
});
