import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { UserRole } from '../src/common/enums/user-role.enum';
import { UserStatus } from '../src/common/enums/user-status.enum';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { PolicyThrottlerGuard } from '../src/common/rate-limit/guards/policy-throttler.guard';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { CompetencyTriggerType } from '../src/modules/competency/enums/competency-trigger-type.enum';
import { CompetencyProfileService } from '../src/modules/competency/services/competency-profile.service';
import { PartPracticeMode } from '../src/modules/exam-attempts/enums/part-practice-mode.enum';
import { ExamStatus } from '../src/modules/exams/enums/exam-status.enum';
import { ExamType } from '../src/modules/exams/enums/exam-type.enum';
import { ScoreConversionType } from '../src/modules/exams/enums/score-conversion-type.enum';
import { LearningFocusMode } from '../src/modules/learning-goals/enums/learning-focus-mode.enum';
import { QuestionDifficulty } from '../src/modules/questions/enums/question-difficulty.enum';
import { QuestionStatus } from '../src/modules/questions/enums/question-status.enum';
import { QuestionType } from '../src/modules/questions/enums/question-type.enum';

function addUtcDaysString(offsetDays: number): string {
  const now = new Date();
  const target = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays),
  );
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

describe('Sprint 8 Learning Goals, Placement Tests & Competency Profile Comprehensive E2E (e2e)', () => {
  jest.setTimeout(60000);

  let app: INestApplication;
  let dataSource: DataSource;
  let competencyProfileService: CompetencyProfileService;

  const teacherUser = {
    id: '88880000-0000-4000-8000-000000000001',
    sessionId: 'spr8-sess-teacher',
    email: 'spr8.e2e.teacher@example.com',
    role: UserRole.TEACHER,
    status: UserStatus.ACTIVE,
  };

  const student1 = {
    id: '88880000-0000-4000-8000-000000000011',
    sessionId: 'spr8-sess-stu1',
    email: 'spr8.e2e.student1@example.com',
    role: UserRole.STUDENT,
    status: UserStatus.ACTIVE,
  };

  const student2 = {
    id: '88880000-0000-4000-8000-000000000012',
    sessionId: 'spr8-sess-stu2',
    email: 'spr8.e2e.student2@example.com',
    role: UserRole.STUDENT,
    status: UserStatus.ACTIVE,
  };

  const student3 = {
    id: '88880000-0000-4000-8000-000000000013',
    sessionId: 'spr8-sess-stu3',
    email: 'spr8.e2e.student3@example.com',
    role: UserRole.STUDENT,
    status: UserStatus.ACTIVE,
  };

  const ALL_TEST_USER_IDS = [teacherUser.id, student1.id, student2.id, student3.id];

  let currentUser = student1;

  let placementExamId: string;
  let fullExamId: string;
  let skillListeningId: string;
  let skillGrammarId: string;

  const questionMeta = new Map<
    string,
    { correctOptionId: string; wrongOptionId: string; partNumber: number }
  >();
  const placementQuestionIds: string[] = [];
  const fullExamPart5QuestionIds: string[] = [];

  let student1PlacementAttemptId: string;
  let student1ListeningScoreAfterPlacement: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(PolicyThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: {
          switchToHttp: () => { getRequest: () => { user?: unknown } };
        }) => {
          const req = context.switchToHttp().getRequest();
          req.user = currentUser;
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({
        canActivate: (context: {
          switchToHttp: () => { getRequest: () => { user?: { role?: UserRole } } };
          getHandler: () => object;
          getClass: () => object;
        }) => {
          const req = context.switchToHttp().getRequest();
          const roles =
            (Reflect.getMetadata('roles', context.getHandler()) as UserRole[] | undefined) ||
            (Reflect.getMetadata('roles', context.getClass()) as UserRole[] | undefined);
          if (!roles || roles.length === 0) return true;
          return Boolean(req.user?.role && roles.includes(req.user.role));
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    dataSource = app.get(DataSource);
    competencyProfileService = app.get(CompetencyProfileService);

    await cleanupTestData();
    await setupTestFixtures();
  });

  afterAll(async () => {
    await cleanupTestData();
    if (app) {
      await app.close();
    }
  });

  async function cleanupTestData(): Promise<void> {
    if (!dataSource || !dataSource.isInitialized) return;
    const qr = dataSource.createQueryRunner();
    await qr.connect();
    try {
      // 1. Delete Sprint 8 competency & goal records first
      await qr.query(`DELETE FROM competency_update_logs WHERE user_id = ANY($1)`, [
        ALL_TEST_USER_IDS,
      ]);
      await qr.query(`DELETE FROM student_skill_competencies WHERE user_id = ANY($1)`, [
        ALL_TEST_USER_IDS,
      ]);
      await qr.query(`DELETE FROM student_part_competencies WHERE user_id = ANY($1)`, [
        ALL_TEST_USER_IDS,
      ]);
      await qr.query(`DELETE FROM student_competency_profiles WHERE user_id = ANY($1)`, [
        ALL_TEST_USER_IDS,
      ]);
      await qr.query(`DELETE FROM learning_goals WHERE user_id = ANY($1)`, [ALL_TEST_USER_IDS]);

      // 2. Delete exam attempt records
      await qr.query(
        `DELETE FROM exam_attempt_answers
         WHERE attempt_id IN (
           SELECT id FROM exam_attempts
           WHERE user_id = ANY($1)
              OR exam_id IN (SELECT id FROM exams WHERE title LIKE 'TEST_SPR8_%')
         )`,
        [ALL_TEST_USER_IDS],
      );
      await qr.query(
        `DELETE FROM exam_attempt_snapshots
         WHERE attempt_id IN (
           SELECT id FROM exam_attempts
           WHERE user_id = ANY($1)
              OR exam_id IN (SELECT id FROM exams WHERE title LIKE 'TEST_SPR8_%')
         )`,
        [ALL_TEST_USER_IDS],
      );
      await qr.query(
        `DELETE FROM exam_attempts
         WHERE user_id = ANY($1)
            OR exam_id IN (SELECT id FROM exams WHERE title LIKE 'TEST_SPR8_%')`,
        [ALL_TEST_USER_IDS],
      );

      // 3. Delete exams structure
      await qr.query(
        `DELETE FROM exam_questions WHERE exam_id IN (SELECT id FROM exams WHERE title LIKE 'TEST_SPR8_%')`,
      );
      await qr.query(
        `DELETE FROM exam_sections WHERE exam_id IN (SELECT id FROM exams WHERE title LIKE 'TEST_SPR8_%')`,
      );
      await qr.query(`DELETE FROM exams WHERE title LIKE 'TEST_SPR8_%'`);

      // 4. Delete question options, skills, questions, skills catalog
      await qr.query(
        `DELETE FROM question_options
         WHERE question_id IN (SELECT id FROM questions WHERE explanation LIKE 'TEST_SPR8_%')`,
      );
      await qr.query(
        `DELETE FROM question_skills
         WHERE question_id IN (SELECT id FROM questions WHERE explanation LIKE 'TEST_SPR8_%')`,
      );
      await qr.query(`DELETE FROM questions WHERE explanation LIKE 'TEST_SPR8_%'`);
      await qr.query(`DELETE FROM skills WHERE code LIKE 'TEST_SPR8_%'`);

      // 5. Delete test users
      await qr.query(`DELETE FROM user_profiles WHERE user_id = ANY($1)`, [ALL_TEST_USER_IDS]);
      await qr.query(`DELETE FROM users WHERE id = ANY($1)`, [ALL_TEST_USER_IDS]);
    } finally {
      await qr.release();
    }
  }

  async function setupTestFixtures(): Promise<void> {
    const qr = dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      for (const u of [teacherUser, student1, student2, student3]) {
        await qr.query(
          `INSERT INTO users (id, email, password_hash, role, status)
           VALUES ($1, $2, 'hashed_pw', $3, $4)
           ON CONFLICT (id) DO NOTHING`,
          [u.id, u.email, u.role, u.status],
        );
      }

      const parts: Array<{ id: string; part_number: number }> = await qr.query(
        `SELECT id, part_number FROM toeic_parts ORDER BY part_number ASC`,
      );
      const partMap = new Map<number, string>();
      for (const p of parts) {
        partMap.set(Number(p.part_number), p.id);
      }

      const s1: Array<{ id: string }> = await qr.query(
        `INSERT INTO skills (id, code, name, description)
         VALUES (gen_random_uuid(), 'TEST_SPR8_LISTENING', 'Nghe Tranh Part 1', 'Skill test E2E')
         RETURNING id`,
      );
      skillListeningId = s1[0].id;

      const s2: Array<{ id: string }> = await qr.query(
        `INSERT INTO skills (id, code, name, description)
         VALUES (gen_random_uuid(), 'TEST_SPR8_GRAMMAR', 'Ngữ Pháp Part 5', 'Skill test E2E')
         RETURNING id`,
      );
      skillGrammarId = s2[0].id;

      // Seed Placement Test (published_at = NOW() so Auto-Select picks it deterministically; max_attempts = 2)
      const placementRes: Array<{ id: string }> = await qr.query(
        `INSERT INTO exams (
           id, title, slug, description, type, status, duration_minutes,
           allow_part_practice, max_attempts, score_conversion_type, passing_score,
           is_shuffled_questions, is_shuffled_options, published_at, created_by, version, is_deleted
         )
         VALUES (
           gen_random_uuid(), 'TEST_SPR8_Placement_Test_01', 'test-spr8-placement-test-01',
           'Placement test E2E Sprint 8', $1, $2, 45, false, 2, $3, 450,
           false, false, NOW(), $4, 1, false
         )
         RETURNING id`,
        [
          ExamType.PLACEMENT_TEST,
          ExamStatus.PUBLISHED,
          ScoreConversionType.DEFAULT_ETS,
          teacherUser.id,
        ],
      );
      placementExamId = placementRes[0].id;

      // Seed Full Test (allow_part_practice = true for Flow 2 Part 5 practice & Flow 3 Implicit Init)
      const fullRes: Array<{ id: string }> = await qr.query(
        `INSERT INTO exams (
           id, title, slug, description, type, status, duration_minutes,
           allow_part_practice, max_attempts, score_conversion_type, passing_score,
           is_shuffled_questions, is_shuffled_options, published_at, created_by, version, is_deleted
         )
         VALUES (
           gen_random_uuid(), 'TEST_SPR8_Full_Test_01', 'test-spr8-full-test-01',
           'Full test E2E Sprint 8', $1, $2, 120, true, 5, $3, 500,
           false, false, NOW(), $4, 1, false
         )
         RETURNING id`,
        [ExamType.FULL_TEST, ExamStatus.PUBLISHED, ScoreConversionType.DEFAULT_ETS, teacherUser.id],
      );
      fullExamId = fullRes[0].id;

      const createQuestion = async (
        partNumber: number,
        difficulty: QuestionDifficulty,
        skillId: string,
        label: string,
      ): Promise<string> => {
        const partId = partMap.get(partNumber)!;
        const isPart1 = partNumber === 1;
        const qRes: Array<{ id: string }> = await qr.query(
          `INSERT INTO questions (
             id, content, question_type, difficulty, status, part_id,
             created_by, explanation, version
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, 1)
           RETURNING id`,
          [
            isPart1 ? null : `TEST_SPR8_Question_${label}`,
            QuestionType.SINGLE_CHOICE,
            difficulty,
            QuestionStatus.PUBLISHED,
            partId,
            teacherUser.id,
            `TEST_SPR8_EXP_${label}`,
          ],
        );
        const qId = qRes[0].id;

        await qr.query(`INSERT INTO question_skills (question_id, skill_id) VALUES ($1, $2)`, [
          qId,
          skillId,
        ]);

        let correctOptionId = '';
        let wrongOptionId = '';
        const labels = ['A', 'B', 'C', 'D'];
        for (let pos = 1; pos <= 4; pos++) {
          const isCorrect = pos === 1;
          const optRes: Array<{ id: string }> = await qr.query(
            `INSERT INTO question_options (id, question_id, label, content, is_correct, position)
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5)
             RETURNING id`,
            [
              qId,
              labels[pos - 1],
              isPart1 ? null : `Option ${labels[pos - 1]} ${label}`,
              isCorrect,
              pos,
            ],
          );
          if (isCorrect) correctOptionId = optRes[0].id;
          if (pos === 2) wrongOptionId = optRes[0].id;
        }

        questionMeta.set(qId, { correctOptionId, wrongOptionId, partNumber });
        return qId;
      };

      // Placement Test: 2 Part 1 (Listening) + 2 Part 5 (Reading) = 4 questions
      const pSec1: Array<{ id: string }> = await qr.query(
        `INSERT INTO exam_sections (id, exam_id, part_id, target_questions_count, target_duration_minutes)
         VALUES (gen_random_uuid(), $1, $2, 2, 15) RETURNING id`,
        [placementExamId, partMap.get(1)!],
      );
      const pSec5: Array<{ id: string }> = await qr.query(
        `INSERT INTO exam_sections (id, exam_id, part_id, target_questions_count, target_duration_minutes)
         VALUES (gen_random_uuid(), $1, $2, 2, 15) RETURNING id`,
        [placementExamId, partMap.get(5)!],
      );

      const pq1 = await createQuestion(1, QuestionDifficulty.MEDIUM, skillListeningId, 'PL_P1_1');
      const pq2 = await createQuestion(1, QuestionDifficulty.HARD, skillListeningId, 'PL_P1_2');
      const pq3 = await createQuestion(5, QuestionDifficulty.EASY, skillGrammarId, 'PL_P5_1');
      const pq4 = await createQuestion(5, QuestionDifficulty.HARD, skillGrammarId, 'PL_P5_2');
      placementQuestionIds.push(pq1, pq2, pq3, pq4);

      const placementAssignments = [
        { sec: pSec1[0].id, qId: pq1, order: 1 },
        { sec: pSec1[0].id, qId: pq2, order: 2 },
        { sec: pSec5[0].id, qId: pq3, order: 3 },
        { sec: pSec5[0].id, qId: pq4, order: 4 },
      ];
      for (const a of placementAssignments) {
        await qr.query(
          `INSERT INTO exam_questions (id, exam_id, exam_section_id, question_id, order_index)
           VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
          [placementExamId, a.sec, a.qId, a.order],
        );
      }

      // Full Test: 2 Part 5 questions (for UC31 Part 5 practice & Implicit Init)
      const fSec5: Array<{ id: string }> = await qr.query(
        `INSERT INTO exam_sections (id, exam_id, part_id, target_questions_count, target_duration_minutes)
         VALUES (gen_random_uuid(), $1, $2, 2, 15) RETURNING id`,
        [fullExamId, partMap.get(5)!],
      );
      const fq1 = await createQuestion(5, QuestionDifficulty.HARD, skillGrammarId, 'FT_P5_1');
      const fq2 = await createQuestion(5, QuestionDifficulty.MEDIUM, skillGrammarId, 'FT_P5_2');
      fullExamPart5QuestionIds.push(fq1, fq2);

      await qr.query(
        `INSERT INTO exam_questions (id, exam_id, exam_section_id, question_id, order_index)
         VALUES (gen_random_uuid(), $1, $2, $3, 1), (gen_random_uuid(), $1, $2, $4, 2)`,
        [fullExamId, fSec5[0].id, fq1, fq2],
      );

      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction();
      throw error;
    } finally {
      await qr.release();
    }
  }

  describe('Flow 1: Onboarding & Placement Init (UC07 -> UC08 -> UC20-25 -> UC30 -> UC07 Derived)', () => {
    it('1.1 GET /learning-goals/me returns flat uninitialized state for new student', async () => {
      currentUser = student1;
      const res = await request(app.getHttpServer()).get('/api/v1/learning-goals/me').expect(200);

      expect(res.body).toEqual({
        hasGoal: false,
        goal: null,
        competencySummary: {
          isInitialized: false,
          estimatedTotalScore: null,
        },
        derived: {
          effectiveCurrentScore: null,
          scoreGap: null,
          daysRemaining: null,
          isTargetAchieved: false,
          shouldTakePlacementTest: true,
        },
      });
    });

    it('1.2 PUT /learning-goals/me creates goal (version=1) and Atomic Upsert increments version=2', async () => {
      currentUser = student1;
      const validDate = addUtcDaysString(60);

      const res1 = await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({
          targetScore: 700,
          currentScore: null,
          targetExamDate: validDate,
        })
        .expect(200);

      expect(res1.body.hasGoal).toBe(true);
      expect(res1.body.goal.version).toBe(1);
      expect(res1.body.goal.currentScore).toBeNull();
      expect(res1.body.goal.targetScore).toBe(700);
      expect(res1.body.goal.targetExamDate).toBe(validDate);
      expect(res1.body.goal.dailyStudyMinutes).toBe(45);
      expect(res1.body.goal.weeklyStudyDays).toBe(5);
      expect(res1.body.goal.focusMode).toBe(LearningFocusMode.BALANCED);
      expect(res1.body.derived.shouldTakePlacementTest).toBe(true);
      expect(res1.body.derived.daysRemaining).toBe(60);

      const res2 = await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({
          targetScore: 700,
          currentScore: null,
          targetExamDate: validDate,
          dailyStudyMinutes: 60,
          weeklyStudyDays: 6,
          focusMode: LearningFocusMode.READING,
        })
        .expect(200);

      expect(res2.body.goal.version).toBe(2);
      expect(res2.body.goal.dailyStudyMinutes).toBe(60);
      expect(res2.body.goal.focusMode).toBe(LearningFocusMode.READING);
    });

    it('1.3 GET /placement-tests/status lists open placement exam with batch partsSummary and Zero Answer Leakage', async () => {
      currentUser = student1;
      const res = await request(app.getHttpServer())
        .get('/api/v1/placement-tests/status')
        .expect(200);

      expect(res.body.hasCompletedPlacement).toBe(false);
      expect(res.body.latestPlacementResult).toBeNull();
      expect(res.body.inProgressAttempt).toBeNull();

      const seeded = (res.body.availableExams as Array<Record<string, unknown>>).find(
        (e) => e.id === placementExamId,
      );
      expect(seeded).toBeDefined();
      expect(seeded!.totalQuestions).toBe(4);
      expect(seeded!.maxAttempts).toBe(2);
      expect(seeded!.remainingAttempts).toBe(2);
      expect(seeded!.partsSummary).toEqual([
        expect.objectContaining({ partNumber: 1, questionCount: 2 }),
        expect.objectContaining({ partNumber: 5, questionCount: 2 }),
      ]);
      // Zero Answer Leakage
      expect(seeded!.questions).toBeUndefined();
      expect(seeded!.answerKeySnapshot).toBeUndefined();
    });

    it('1.4 POST /placement-tests/start returns 201 Created then 200 OK (isResumed=true), submit triggers UC30 automatically', async () => {
      currentUser = student1;

      // Start new placement test -> 201 Created
      const startRes1 = await request(app.getHttpServer())
        .post('/api/v1/placement-tests/start')
        .send({})
        .expect(201);
      expect(startRes1.body.examId).toBe(placementExamId);
      expect(startRes1.body.isResumed).toBe(false);
      student1PlacementAttemptId = startRes1.body.attemptId;

      // Call start again with {} -> Auto-Select Step 1 resumes -> 200 OK
      const startRes2 = await request(app.getHttpServer())
        .post('/api/v1/placement-tests/start')
        .send({})
        .expect(200);
      expect(startRes2.body.attemptId).toBe(student1PlacementAttemptId);
      expect(startRes2.body.isResumed).toBe(true);

      // Answer 3 questions (2 correct Listening, 1 wrong Reading) and leave 4th question SKIPPED
      const [pq1, pq2, pq3] = placementQuestionIds;
      await request(app.getHttpServer())
        .put(`/api/v1/exam-attempts/${student1PlacementAttemptId}/answers`)
        .send({
          questionId: pq1,
          selectedOptionId: questionMeta.get(pq1)!.correctOptionId,
          timeSpentSeconds: 15,
        })
        .expect(200);
      await request(app.getHttpServer())
        .put(`/api/v1/exam-attempts/${student1PlacementAttemptId}/answers`)
        .send({
          questionId: pq2,
          selectedOptionId: questionMeta.get(pq2)!.correctOptionId,
          timeSpentSeconds: 20,
        })
        .expect(200);
      await request(app.getHttpServer())
        .put(`/api/v1/exam-attempts/${student1PlacementAttemptId}/answers`)
        .send({
          questionId: pq3,
          selectedOptionId: questionMeta.get(pq3)!.wrongOptionId,
          timeSpentSeconds: 25,
        })
        .expect(200);

      // Submit attempt (UC23 + UC25 + UC30 Post-Commit Hook)
      const submitRes = await request(app.getHttpServer())
        .post(`/api/v1/exam-attempts/${student1PlacementAttemptId}/submit`)
        .expect(200);
      expect(submitRes.body.correctCount).toBe(2);
      expect(submitRes.body.wrongCount).toBe(1);
      expect(submitRes.body.skippedCount).toBe(1);

      // Verify Competency Profile initialized via UC30
      const profileRes = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me')
        .expect(200);

      expect(profileRes.body.isInitialized).toBe(true);
      expect(profileRes.body.totalAttemptsProcessed).toBe(1);
      expect(profileRes.body.totalQuestionsEvaluated).toBe(4);
      expect(profileRes.body.partCompetencies).toHaveLength(7);
      expect(typeof profileRes.body.overallMastery).toBe('number');
      expect(typeof profileRes.body.estimatedListeningScore).toBe('number');
      expect(typeof profileRes.body.estimatedReadingScore).toBe('number');
      expect(profileRes.body.estimatedTotalScore).toBe(
        profileRes.body.estimatedListeningScore + profileRes.body.estimatedReadingScore,
      );

      student1ListeningScoreAfterPlacement = profileRes.body.estimatedListeningScore;

      const part5 = (profileRes.body.partCompetencies as Array<Record<string, unknown>>).find(
        (p) => p.partNumber === 5,
      )!;
      expect(part5.totalQuestions).toBe(2);
      expect(part5.wrongCount).toBe(1);
      expect(part5.skippedCount).toBe(1);

      // Verify Learning Goal derived metrics updated WITHOUT overwriting goal.currentScore
      const goalRes = await request(app.getHttpServer())
        .get('/api/v1/learning-goals/me')
        .expect(200);
      expect(goalRes.body.goal.currentScore).toBeNull();
      expect(goalRes.body.competencySummary.isInitialized).toBe(true);
      expect(goalRes.body.derived.effectiveCurrentScore).toBe(profileRes.body.estimatedTotalScore);
      expect(goalRes.body.derived.shouldTakePlacementTest).toBe(false);

      // Verify Placement Test status now shows completed
      const statusRes = await request(app.getHttpServer())
        .get('/api/v1/placement-tests/status')
        .expect(200);
      expect(statusRes.body.hasCompletedPlacement).toBe(true);
      expect(statusRes.body.latestPlacementResult.attemptId).toBe(student1PlacementAttemptId);
    });
  });

  describe('Flow 2: Continuous Update (UC31), Anti-Listening-Drop & History Pagination', () => {
    it('2.1 Part 5 practice updates Reading score while keeping estimatedListeningScore 100% unchanged, and records 2 history logs', async () => {
      currentUser = student1;

      const startPart5 = await request(app.getHttpServer())
        .post('/api/v1/exam-attempts')
        .send({
          examId: fullExamId,
          mode: PartPracticeMode.PART_PRACTICE,
          selectedParts: [5],
        })
        .expect(201);
      const part5AttemptId: string = startPart5.body.attemptId;

      for (const qId of fullExamPart5QuestionIds) {
        await request(app.getHttpServer())
          .put(`/api/v1/exam-attempts/${part5AttemptId}/answers`)
          .send({
            questionId: qId,
            selectedOptionId: questionMeta.get(qId)!.correctOptionId,
            timeSpentSeconds: 18,
          })
          .expect(200);
      }

      await request(app.getHttpServer())
        .post(`/api/v1/exam-attempts/${part5AttemptId}/submit`)
        .expect(200);

      const profileAfter = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me')
        .expect(200);
      expect(profileAfter.body.totalAttemptsProcessed).toBe(2);
      expect(profileAfter.body.totalQuestionsEvaluated).toBe(6);
      // Critical invariant: Listening score MUST NOT drop after Part 5 Reading practice
      expect(profileAfter.body.estimatedListeningScore).toBe(student1ListeningScoreAfterPlacement);

      const historyRes = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me/history?page=1&limit=10')
        .expect(200);

      expect(historyRes.body.total).toBe(2);
      expect(historyRes.body.page).toBe(1);
      expect(historyRes.body.limit).toBe(10);
      expect(historyRes.body.totalPages).toBe(1);
      expect(historyRes.body.items[0].triggerType).toBe(CompetencyTriggerType.ATTEMPT_UPDATE);
      expect(historyRes.body.items[1].triggerType).toBe(CompetencyTriggerType.PLACEMENT_INIT);
      expect(historyRes.body.items[0].deltaSummary).toHaveLength(1);
      expect(historyRes.body.items[0].deltaSummary[0].partNumber).toBe(5);
    });
  });

  describe('Flow 3: Edge Cases, Implicit Init, Retake, Idempotency/Backfill, Soft-Delete, Validation & RBAC', () => {
    it('3.1 Implicit Init: fresh student2 skips Placement Test and submits full_test -> triggerType=implicit_init', async () => {
      currentUser = student2;

      const startRes = await request(app.getHttpServer())
        .post('/api/v1/exam-attempts')
        .send({ examId: fullExamId, mode: PartPracticeMode.FULL_EXAM })
        .expect(201);
      const attemptId: string = startRes.body.attemptId;

      await request(app.getHttpServer())
        .put(`/api/v1/exam-attempts/${attemptId}/answers`)
        .send({
          questionId: fullExamPart5QuestionIds[0],
          selectedOptionId: questionMeta.get(fullExamPart5QuestionIds[0])!.correctOptionId,
          timeSpentSeconds: 15,
        })
        .expect(200);

      await request(app.getHttpServer())
        .post(`/api/v1/exam-attempts/${attemptId}/submit`)
        .expect(200);

      const profileRes = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me')
        .expect(200);
      expect(profileRes.body.isInitialized).toBe(true);
      expect(profileRes.body.estimatedListeningScore).toBeNull();
      expect(profileRes.body.estimatedReadingScore).not.toBeNull();
      expect(profileRes.body.estimatedTotalScore).toBeNull();

      const historyRes = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me/history')
        .expect(200);
      expect(historyRes.body.items[0].triggerType).toBe(CompetencyTriggerType.IMPLICIT_INIT);
    });

    it('3.2 Retake Placement Test -> attempt_update, and exhausting maxAttempts returns 403 ERR_MAX_ATTEMPTS_EXCEEDED', async () => {
      currentUser = student1;

      const retakeStart = await request(app.getHttpServer())
        .post('/api/v1/placement-tests/start')
        .send({ examId: placementExamId })
        .expect(201);
      const retakeAttemptId: string = retakeStart.body.attemptId;

      await request(app.getHttpServer())
        .post(`/api/v1/exam-attempts/${retakeAttemptId}/submit`)
        .expect(200);

      const historyRes = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me/history')
        .expect(200);
      expect(historyRes.body.total).toBe(3);
      expect(historyRes.body.items[0].triggerType).toBe(CompetencyTriggerType.ATTEMPT_UPDATE);

      // 3rd attempt on placementExamId (maxAttempts = 2) -> 403 ERR_MAX_ATTEMPTS_EXCEEDED
      const maxErr = await request(app.getHttpServer())
        .post('/api/v1/placement-tests/start')
        .send({ examId: placementExamId })
        .expect(403);
      expect(maxErr.body.errorCode).toBe('ERR_MAX_ATTEMPTS_EXCEEDED');
    });

    it('3.3 Idempotency replay returns false and Lazy Self-Healing Backfill recovers missed graded attempt on GET /me', async () => {
      currentUser = student1;

      // Direct idempotent replay -> false (no duplicate log)
      await expect(
        competencyProfileService.processGradedAttempt(student1PlacementAttemptId),
      ).resolves.toBe(false);

      // Simulate missed hook on student3: start & submit full_test, delete its competency_update_log & profile, then call GET /me
      currentUser = student3;
      const startRes = await request(app.getHttpServer())
        .post('/api/v1/exam-attempts')
        .send({ examId: fullExamId, mode: PartPracticeMode.FULL_EXAM })
        .expect(201);
      const stu3AttemptId: string = startRes.body.attemptId;

      await request(app.getHttpServer())
        .post(`/api/v1/exam-attempts/${stu3AttemptId}/submit`)
        .expect(200);

      // Delete competency rows to simulate transient hook failure during submit
      await dataSource.query(`DELETE FROM competency_update_logs WHERE user_id = $1`, [
        student3.id,
      ]);
      await dataSource.query(`DELETE FROM student_skill_competencies WHERE user_id = $1`, [
        student3.id,
      ]);
      await dataSource.query(`DELETE FROM student_part_competencies WHERE user_id = $1`, [
        student3.id,
      ]);
      await dataSource.query(`DELETE FROM student_competency_profiles WHERE user_id = $1`, [
        student3.id,
      ]);

      // GET /competency-profile/me must self-heal via Lazy Backfill
      const healed = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me')
        .expect(200);
      expect(healed.body.isInitialized).toBe(true);
      expect(healed.body.totalAttemptsProcessed).toBe(1);
    });

    it('3.4 Soft-Delete resilience: soft-deleting placement exam preserves status & history metadata (BR08.4)', async () => {
      await dataSource.query(`UPDATE exams SET is_deleted = true WHERE id = $1`, [placementExamId]);

      currentUser = student1;
      const statusRes = await request(app.getHttpServer())
        .get('/api/v1/placement-tests/status')
        .expect(200);
      expect(statusRes.body.hasCompletedPlacement).toBe(true);
      expect(statusRes.body.latestPlacementResult).not.toBeNull();

      const historyRes = await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me/history')
        .expect(200);
      const placementLog = (historyRes.body.items as Array<Record<string, unknown>>).find(
        (i) => i.attemptId === student1PlacementAttemptId,
      );
      expect(placementLog?.examTitle).toBe('TEST_SPR8_Placement_Test_01');

      // Restore for clean teardown
      await dataSource.query(`UPDATE exams SET is_deleted = false WHERE id = $1`, [
        placementExamId,
      ]);
    });

    it('3.5 Validation errorCodes (E1-E3, ERR_NOT_A_PLACEMENT_TEST, limit=51, 409) and Teacher RBAC 403', async () => {
      currentUser = student1;

      const badScore = await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({ targetScore: 653 })
        .expect(400);
      expect(badScore.body.errorCode).toBe('ERR_INVALID_TOEIC_SCORE');

      const belowCurrent = await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({ targetScore: 600, currentScore: 650 })
        .expect(400);
      expect(belowCurrent.body.errorCode).toBe('ERR_TARGET_SCORE_BELOW_CURRENT');

      const imaginaryDate = await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({ targetScore: 700, targetExamDate: '2026-02-30' })
        .expect(400);
      expect(imaginaryDate.body.errorCode).toBe('ERR_INVALID_TARGET_EXAM_DATE');

      const tooSoonDate = await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({ targetScore: 700, targetExamDate: addUtcDaysString(3) })
        .expect(400);
      expect(tooSoonDate.body.errorCode).toBe('ERR_INVALID_TARGET_EXAM_DATE');

      const notPlacement = await request(app.getHttpServer())
        .post('/api/v1/placement-tests/start')
        .send({ examId: fullExamId })
        .expect(400);
      expect(notPlacement.body.errorCode).toBe('ERR_NOT_A_PLACEMENT_TEST');

      await request(app.getHttpServer())
        .get('/api/v1/competency-profile/me/history?limit=51')
        .expect(400);

      // 409 ERR_ANOTHER_EXAM_IN_PROGRESS: student2 starts fullExam then tries to start placementExam
      currentUser = student2;
      const activeFull = await request(app.getHttpServer())
        .post('/api/v1/exam-attempts')
        .send({ examId: fullExamId, mode: PartPracticeMode.FULL_EXAM })
        .expect(201);
      const conflictRes = await request(app.getHttpServer())
        .post('/api/v1/placement-tests/start')
        .send({ examId: placementExamId })
        .expect(409);
      expect(conflictRes.body.errorCode).toBe('ERR_ANOTHER_EXAM_IN_PROGRESS');

      await request(app.getHttpServer())
        .post(`/api/v1/exam-attempts/${activeFull.body.attemptId}/abandon`)
        .expect(200);

      // RBAC 403 for Teacher on all Student-only Sprint 8 endpoints
      currentUser = teacherUser;
      await request(app.getHttpServer()).get('/api/v1/learning-goals/me').expect(403);
      await request(app.getHttpServer())
        .put('/api/v1/learning-goals/me')
        .send({ targetScore: 700 })
        .expect(403);
      await request(app.getHttpServer()).get('/api/v1/placement-tests/status').expect(403);
      await request(app.getHttpServer()).post('/api/v1/placement-tests/start').send({}).expect(403);
      await request(app.getHttpServer()).get('/api/v1/competency-profile/me').expect(403);
      await request(app.getHttpServer()).get('/api/v1/competency-profile/me/history').expect(403);
    });
  });
});
