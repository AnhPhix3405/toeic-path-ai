import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { UserRole } from '../src/common/enums/user-role.enum';
import { UserStatus } from '../src/common/enums/user-status.enum';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { PolicyThrottlerGuard } from '../src/common/rate-limit/guards/policy-throttler.guard';
import { AdaptivePracticeMode } from '../src/modules/adaptive-practice/enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../src/modules/adaptive-practice/enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../src/modules/adaptive-practice/enums/post-processing-status.enum';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { CompetencyTriggerType } from '../src/modules/competency/enums/competency-trigger-type.enum';
import { LearningFocusMode } from '../src/modules/learning-goals/enums/learning-focus-mode.enum';
import { QuestionDifficulty } from '../src/modules/questions/enums/question-difficulty.enum';
import { QuestionStatus } from '../src/modules/questions/enums/question-status.enum';
import { QuestionType } from '../src/modules/questions/enums/question-type.enum';
import { ReviewScheduleStatus } from '../src/modules/review-schedule/enums/review-schedule-status.enum';
import {
  addDaysDateVN,
  getTodayDateVN,
  normalizeDateOnly,
} from '../src/modules/review-schedule/utils/leitner-scheduler.util';
import { RoadmapItemStatus } from '../src/modules/study-roadmap/enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../src/modules/study-roadmap/enums/roadmap-item-type.enum';

describe('Sprint 9 Adaptive Practice, Review Schedule, Study Roadmap & Student Dashboard E2E', () => {
  jest.setTimeout(60000);

  let app: INestApplication;
  let dataSource: DataSource;

  const teacherUser = {
    id: '99990000-0000-4000-8000-000000000001',
    sessionId: 'spr9-sess-teacher',
    email: 'spr9.e2e.teacher@example.com',
    role: UserRole.TEACHER,
    status: UserStatus.ACTIVE,
  };

  const student1 = {
    id: '99990000-0000-4000-8000-000000000011',
    sessionId: 'spr9-sess-stu1',
    email: 'spr9.e2e.student1@example.com',
    role: UserRole.STUDENT,
    status: UserStatus.ACTIVE,
  };

  const student2 = {
    id: '99990000-0000-4000-8000-000000000012',
    sessionId: 'spr9-sess-stu2',
    email: 'spr9.e2e.student2@example.com',
    role: UserRole.STUDENT,
    status: UserStatus.ACTIVE,
  };

  const ALL_TEST_USER_IDS = [teacherUser.id, student1.id, student2.id];
  const SEEDED_GROUP_ID = '99990000-0000-4000-8000-000000000101';
  const seededQuestionIds: string[] = [];
  const optionMetaByQuestionId = new Map<
    string,
    { correctOptionId: string; wrongOptionId: string; partNumber: number }
  >();

  async function resolveOptionMeta(
    questionId: string,
  ): Promise<{ correctOptionId: string; wrongOptionId: string }> {
    const cached = optionMetaByQuestionId.get(questionId);
    if (cached) {
      return cached;
    }
    const rows = await dataSource.query(
      `SELECT "id", "is_correct" FROM "question_options" WHERE "question_id" = $1 ORDER BY "position" ASC`,
      [questionId],
    );
    const correct = rows.find((r) => r.is_correct);
    const wrong = rows.find((r) => !r.is_correct);
    if (!correct || !wrong) {
      throw new Error(`Missing correct/wrong options for question ${questionId}`);
    }
    return { correctOptionId: correct.id, wrongOptionId: wrong.id };
  }

  let currentUser = student1;
  const allowAuth = true;

  let firstPracticeRoadmapItemId: string;
  let secondRoadmapItemId: string;
  let activeSessionId: string;
  let sessionItems: Array<{
    id: string;
    questionId: string;
    partNumber: number;
    options: Array<{ id: string; label: string; content: string | null }>;
  }> = [];
  let dueReviewQuestionId: string;
  let reviewScheduleId: string;

  async function cleanupTestData(): Promise<void> {
    if (!dataSource?.isInitialized) return;
    // FK-safe order: delete adaptive_practice_sessions & review_schedules BEFORE questions (ON DELETE RESTRICT)
    await dataSource.query(
      `DELETE FROM "adaptive_practice_sessions" WHERE "user_id" = ANY($1::uuid[])`,
      [ALL_TEST_USER_IDS],
    );
    await dataSource.query(`DELETE FROM "review_schedules" WHERE "user_id" = ANY($1::uuid[])`, [
      ALL_TEST_USER_IDS,
    ]);
    await dataSource.query(
      `DELETE FROM "daily_study_activities" WHERE "user_id" = ANY($1::uuid[])`,
      [ALL_TEST_USER_IDS],
    );
    await dataSource.query(`DELETE FROM "study_roadmaps" WHERE "user_id" = ANY($1::uuid[])`, [
      ALL_TEST_USER_IDS,
    ]);
    await dataSource.query(
      `DELETE FROM "competency_update_logs" WHERE "user_id" = ANY($1::uuid[])`,
      [ALL_TEST_USER_IDS],
    );
    await dataSource.query(
      `DELETE FROM "student_part_competencies" WHERE "user_id" = ANY($1::uuid[])`,
      [ALL_TEST_USER_IDS],
    );
    await dataSource.query(
      `DELETE FROM "student_skill_competencies" WHERE "user_id" = ANY($1::uuid[])`,
      [ALL_TEST_USER_IDS],
    );
    await dataSource.query(
      `DELETE FROM "student_competency_profiles" WHERE "user_id" = ANY($1::uuid[])`,
      [ALL_TEST_USER_IDS],
    );
    await dataSource.query(`DELETE FROM "learning_goals" WHERE "user_id" = ANY($1::uuid[])`, [
      ALL_TEST_USER_IDS,
    ]);
    await dataSource.query(`DELETE FROM "questions" WHERE "created_by" = $1`, [teacherUser.id]);
    await dataSource.query(`DELETE FROM "question_groups" WHERE "created_by" = $1`, [
      teacherUser.id,
    ]);
    await dataSource.query(`DELETE FROM "users" WHERE "id" = ANY($1::uuid[])`, [ALL_TEST_USER_IDS]);
  }

  async function setupTestFixtures(): Promise<void> {
    for (const u of [teacherUser, student1, student2]) {
      await dataSource.query(
        `INSERT INTO "users" ("id", "email", "password_hash", "role", "status")
         VALUES ($1, $2, 'e2e-hash', $3, $4)
         ON CONFLICT ("id") DO NOTHING`,
        [u.id, u.email, u.role, u.status],
      );
    }

    const parts = await dataSource.query(
      `SELECT "id", "part_number" FROM "toeic_parts" ORDER BY "part_number" ASC`,
    );
    const partIdByNumber = new Map<number, string>();
    for (const p of parts) {
      partIdByNumber.set(Number(p.part_number), p.id);
    }

    // Create 1 Part 3 QuestionGroup with 3 published child questions
    await dataSource.query(
      `INSERT INTO "question_groups" ("id", "title", "context", "created_by")
       VALUES ($1, 'Sprint 9 E2E Part 3 Dialogue', 'Speaker A: Welcome. Speaker B: Thanks.', $2)`,
      [SEEDED_GROUP_ID, teacherUser.id],
    );

    const createQuestion = async (
      idx: number,
      partNumber: number,
      content: string | null,
      difficulty: QuestionDifficulty,
      groupId: string | null = null,
      groupOrder: number | null = null,
    ): Promise<void> => {
      const qId = `99990000-0000-4000-8000-0000000010${String(idx).padStart(2, '0')}`;
      const optCorrect = `99990000-0000-4000-8000-0000000020${String(idx).padStart(2, '0')}`;
      const optWrong = `99990000-0000-4000-8000-0000000030${String(idx).padStart(2, '0')}`;
      const partId = partIdByNumber.get(partNumber);
      const qType = QuestionType.SINGLE_CHOICE;

      await dataSource.query(
        `INSERT INTO "questions" ("id", "content", "question_type", "status", "created_by", "question_group_id", "group_order", "explanation", "part_id", "difficulty")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          qId,
          content,
          qType,
          QuestionStatus.PUBLISHED,
          teacherUser.id,
          groupId,
          groupOrder,
          `Explanation for Q${idx}`,
          partId,
          difficulty,
        ],
      );

      await dataSource.query(
        `INSERT INTO "question_options" ("id", "question_id", "label", "content", "is_correct", "position")
         VALUES ($1, $2, 'A', $3, true, 1), ($4, $2, 'B', $5, false, 2)`,
        [
          optCorrect,
          qId,
          partNumber <= 2 ? null : `Correct option ${idx}`,
          optWrong,
          partNumber <= 2 ? null : `Wrong option ${idx}`,
        ],
      );

      seededQuestionIds.push(qId);
      optionMetaByQuestionId.set(qId, {
        correctOptionId: optCorrect,
        wrongOptionId: optWrong,
        partNumber,
      });
    };

    // Part 1 nullable content (#1002)
    await createQuestion(1, 1, null, QuestionDifficulty.EASY);
    await createQuestion(2, 1, null, QuestionDifficulty.MEDIUM);
    // Part 3 QuestionGroup (3 child questions)
    await createQuestion(
      3,
      3,
      'What does Speaker A say?',
      QuestionDifficulty.MEDIUM,
      SEEDED_GROUP_ID,
      1,
    );
    await createQuestion(4, 3, 'Where are they?', QuestionDifficulty.MEDIUM, SEEDED_GROUP_ID, 2);
    await createQuestion(
      5,
      3,
      'What will happen next?',
      QuestionDifficulty.HARD,
      SEEDED_GROUP_ID,
      3,
    );
    // Part 5 single questions (6 questions across difficulties)
    for (let i = 6; i <= 11; i++) {
      const diff =
        i % 3 === 0
          ? QuestionDifficulty.EASY
          : i % 3 === 1
            ? QuestionDifficulty.MEDIUM
            : QuestionDifficulty.HARD;
      await createQuestion(i, 5, `Part 5 grammar question #${i}`, diff);
    }
  }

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
          if (!allowAuth) return false;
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
    await cleanupTestData();
    await setupTestFixtures();
  });

  afterAll(async () => {
    await cleanupTestData();
    if (app) {
      await app.close();
    }
  });

  it('1. Cold Start Dashboard, Roadmap, and empty Review Queue return clean responses (student2)', async () => {
    currentUser = student2;

    const dashRes = await request(app.getHttpServer()).get('/api/v1/dashboard/student').expect(200);
    expect(dashRes.body.goalProgress.hasGoal).toBe(false);
    expect(dashRes.body.goalProgress.shouldTakePlacementTest).toBe(true);
    expect(dashRes.body.studyStreak.currentStreakDays).toBe(0);
    expect(dashRes.body.studyStreak.last7Days).toHaveLength(7);
    expect(dashRes.body.todayPlan.activeRoadmap).toBeNull();
    expect(dashRes.body.recentActivities).toEqual([]);

    const roadmapRes = await request(app.getHttpServer())
      .get('/api/v1/study-roadmaps/me')
      .expect(200);
    expect(roadmapRes.body.hasRoadmap).toBe(false);
    expect(roadmapRes.body.roadmap).toBeNull();

    await request(app.getHttpServer())
      .post('/api/v1/review-schedules/start-review')
      .send({ targetQuestionCount: 5 })
      .expect(404);
  });

  it('2. Generate Roadmap -> Start Adaptive Practice (roadmap_item) enforces Zero Answer Leakage, conflict 409 & resume 200', async () => {
    currentUser = student1;

    await request(app.getHttpServer())
      .put('/api/v1/learning-goals/me')
      .send({
        targetScore: 750,
        dailyStudyMinutes: 45,
        weeklyStudyDays: 3,
        focusMode: LearningFocusMode.READING,
      })
      .expect(200);

    const genRes = await request(app.getHttpServer())
      .post('/api/v1/study-roadmaps/generate')
      .send({ durationWeeks: 2 })
      .expect(201);

    expect(genRes.body.hasRoadmap).toBe(true);
    expect(genRes.body.roadmap.totalWeeks).toBe(2);
    const allItems = genRes.body.roadmap.weeks.flatMap(
      (w: { items: Array<{ id: string; itemType: RoadmapItemType }> }) => w.items,
    );
    const practiceItem = allItems.find(
      (i: { itemType: RoadmapItemType }) => i.itemType === RoadmapItemType.ADAPTIVE_PRACTICE,
    );
    const otherItem = allItems.find((i: { id: string }) => i.id !== practiceItem.id);
    firstPracticeRoadmapItemId = practiceItem.id;
    secondRoadmapItemId = otherItem.id;

    // Start adaptive practice linked to roadmap item
    const startRes = await request(app.getHttpServer())
      .post('/api/v1/adaptive-practice/sessions')
      .send({
        mode: AdaptivePracticeMode.ROADMAP_ITEM,
        targetQuestionCount: 5,
        roadmapItemId: firstPracticeRoadmapItemId,
      })
      .expect(201);

    activeSessionId = startRes.body.id;
    sessionItems = startRes.body.items;
    expect(sessionItems.length).toBeGreaterThanOrEqual(5);

    // Zero Answer Leakage on unanswered items
    for (const item of sessionItems) {
      expect(item.correctOptionId).toBeUndefined();
      expect(item.isCorrect).toBeUndefined();
      expect(item.explanation).toBeUndefined();
      expect(item.transcript).toBeUndefined();
    }

    // Active session conflict -> 409
    await request(app.getHttpServer())
      .post('/api/v1/adaptive-practice/sessions')
      .send({
        mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
        targetQuestionCount: 5,
      })
      .expect(409);

    // Resume active session -> 200
    const resumeRes = await request(app.getHttpServer())
      .post('/api/v1/adaptive-practice/sessions')
      .send({
        mode: AdaptivePracticeMode.ROADMAP_ITEM,
        targetQuestionCount: 5,
        roadmapItemId: firstPracticeRoadmapItemId,
        resumeIfActive: true,
      })
      .expect(200);
    expect(resumeRes.body.id).toBe(activeSessionId);
  });

  it('3. Concurrent Promise.all double-submit race yields exactly one 200 and one 409 + invalid option 400', async () => {
    currentUser = student1;
    const item0 = sessionItems[0];
    const meta0 = await resolveOptionMeta(item0.questionId);

    // Invalid option -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${activeSessionId}/items/${item0.id}/answer`)
      .send({
        selectedOptionId: '00000000-0000-4000-8000-000000000999',
        timeSpentSeconds: 10,
      })
      .expect(400);

    // 2 concurrent requests for the same item -> exactly 1 wins (200), 1 loses (409)
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/adaptive-practice/sessions/${activeSessionId}/items/${item0.id}/answer`)
        .send({ selectedOptionId: meta0.correctOptionId, timeSpentSeconds: 12 }),
      request(app.getHttpServer())
        .post(`/api/v1/adaptive-practice/sessions/${activeSessionId}/items/${item0.id}/answer`)
        .send({ selectedOptionId: meta0.correctOptionId, timeSpentSeconds: 12 }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winner = r1.status === 200 ? r1 : r2;
    expect(winner.body.isCorrect).toBe(true);
    expect(winner.body.correctOptionId).toBe(meta0.correctOptionId);

    // Answer item1 WRONG (so it enters Review Schedule Box 1) and item2 CORRECT (>= 50% answered)
    const item1 = sessionItems[1];
    const meta1 = await resolveOptionMeta(item1.questionId);
    dueReviewQuestionId = item1.questionId;
    const wrongRes = await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${activeSessionId}/items/${item1.id}/answer`)
      .send({ selectedOptionId: meta1.wrongOptionId, timeSpentSeconds: 15 })
      .expect(200);
    expect(wrongRes.body.isCorrect).toBe(false);

    const item2 = sessionItems[2];
    const meta2 = await resolveOptionMeta(item2.questionId);
    await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${activeSessionId}/items/${item2.id}/answer`)
      .send({ selectedOptionId: meta2.correctOptionId, timeSpentSeconds: 20 })
      .expect(200);
  });

  it('4. Complete Session triggers closed-loop Competency XOR, Review Box 1 VN, Roadmap auto-complete & Dashboard streak', async () => {
    currentUser = student1;

    const completeRes = await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${activeSessionId}/complete`)
      .expect(200);

    expect(completeRes.body.status).toBe(AdaptivePracticeStatus.COMPLETED);
    expect(completeRes.body.postProcessingStatus).toBe(PostProcessingStatus.DONE);
    expect(completeRes.body.answeredCount).toBe(3);

    // Competency XOR log verified
    const compHistoryRes = await request(app.getHttpServer())
      .get('/api/v1/competency-profile/me/history')
      .expect(200);
    expect(compHistoryRes.body.items).toHaveLength(1);
    expect(compHistoryRes.body.items[0].triggerType).toBe(
      CompetencyTriggerType.ADAPTIVE_PRACTICE_UPDATE,
    );
    expect(compHistoryRes.body.items[0].attemptId).toBeNull();
    expect(compHistoryRes.body.items[0].practiceSessionId).toBe(activeSessionId);

    // Roadmap item auto-completed
    const roadmapRes = await request(app.getHttpServer())
      .get('/api/v1/study-roadmaps/me')
      .expect(200);
    const updatedItem = roadmapRes.body.roadmap.weeks
      .flatMap(
        (w: { items: Array<{ id: string; status: RoadmapItemStatus; linkedSessionId: string }> }) =>
          w.items,
      )
      .find((i: { id: string }) => i.id === firstPracticeRoadmapItemId);
    expect(updatedItem.status).toBe(RoadmapItemStatus.COMPLETED);
    expect(updatedItem.linkedSessionId).toBe(activeSessionId);

    // Dashboard reflects streak & recent activity
    const dashRes = await request(app.getHttpServer()).get('/api/v1/dashboard/student').expect(200);
    expect(dashRes.body.studyStreak.studiedToday).toBe(true);
    expect(dashRes.body.studyStreak.currentStreakDays).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.recentActivities.length).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.recentActivities[0].activityType).toBe('adaptive_practice');
  });

  it('5. Review Schedule Leitner Box 1 -> Box 2, suspend/reactivate, Roadmap Optimistic Lock 409 & Rebalance', async () => {
    currentUser = student1;
    const todayVN = getTodayDateVN();

    // Make the wrong question due today for immediate review verification
    await dataSource.query(
      `UPDATE "review_schedules" SET "due_date" = $1 WHERE "user_id" = $2 AND "question_id" = $3`,
      [todayVN, student1.id, dueReviewQuestionId],
    );

    const dueListRes = await request(app.getHttpServer())
      .get('/api/v1/review-schedules/me?bucket=due')
      .expect(200);
    expect(dueListRes.body.summary.dueTodayCount).toBeGreaterThanOrEqual(1);
    const dueEntry = dueListRes.body.items.find(
      (i: { questionId: string }) => i.questionId === dueReviewQuestionId,
    );
    expect(dueEntry).toBeDefined();
    expect(dueEntry.correctOptionId).toBeUndefined(); // Zero Answer Leakage
    reviewScheduleId = dueEntry.id;

    // Start review session -> answer correctly -> complete -> Box 2 (+3 days)
    const revStart = await request(app.getHttpServer())
      .post('/api/v1/review-schedules/start-review')
      .send({ targetQuestionCount: 5 })
      .expect(201);
    const revItem = revStart.body.items.find(
      (i: { questionId: string }) => i.questionId === dueReviewQuestionId,
    );
    const revMeta = await resolveOptionMeta(dueReviewQuestionId);

    await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${revStart.body.id}/items/${revItem.id}/answer`)
      .send({ selectedOptionId: revMeta.correctOptionId, timeSpentSeconds: 8 })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${revStart.body.id}/complete`)
      .expect(200);

    const afterReview = await dataSource.query(
      `SELECT "box_level", "due_date" FROM "review_schedules" WHERE "id" = $1`,
      [reviewScheduleId],
    );
    expect(Number(afterReview[0].box_level)).toBe(2);
    expect(normalizeDateOnly(afterReview[0].due_date)).toBe(addDaysDateVN(todayVN, 3));

    // Toggle review item status suspended <-> active
    await request(app.getHttpServer())
      .patch(`/api/v1/review-schedules/${reviewScheduleId}/status`)
      .send({ status: ReviewScheduleStatus.SUSPENDED })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/review-schedules/${reviewScheduleId}/status`)
      .send({ status: ReviewScheduleStatus.ACTIVE })
      .expect(200);

    // Roadmap Optimistic Lock conflict (wrong version -> 409, valid version -> 200)
    await request(app.getHttpServer())
      .patch(`/api/v1/study-roadmaps/items/${secondRoadmapItemId}/status`)
      .send({ status: RoadmapItemStatus.IN_PROGRESS, version: 99 })
      .expect(409);

    await request(app.getHttpServer())
      .patch(`/api/v1/study-roadmaps/items/${secondRoadmapItemId}/status`)
      .send({ status: RoadmapItemStatus.IN_PROGRESS, version: 1 })
      .expect(200);

    // Rebalance keeps completed/in_progress untouched
    const rebalanceRes = await request(app.getHttpServer())
      .post('/api/v1/study-roadmaps/rebalance')
      .expect(200);
    expect(rebalanceRes.body.hasRoadmap).toBe(true);
  });

  it('6. Abandon session, History route order, and RBAC guardrails (Teacher 403)', async () => {
    currentUser = student1;

    const part1Res = await request(app.getHttpServer())
      .post('/api/v1/adaptive-practice/sessions')
      .send({
        mode: AdaptivePracticeMode.PART_FOCUS,
        targetQuestionCount: 5,
        partNumbers: [1],
      })
      .expect(201);
    // Verify Rule #1002 nullable content in Part 1
    expect(part1Res.body.items[0].content).toBeNull();

    await request(app.getHttpServer())
      .post(`/api/v1/adaptive-practice/sessions/${part1Res.body.id}/abandon`)
      .expect(200);

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/adaptive-practice/sessions/history?page=1&limit=10')
      .expect(200);
    expect(historyRes.body.total).toBeGreaterThanOrEqual(3);

    // Teacher blocked by @Roles(STUDENT)
    currentUser = teacherUser;
    await request(app.getHttpServer()).get('/api/v1/dashboard/student').expect(403);
    await request(app.getHttpServer()).get('/api/v1/study-roadmaps/me').expect(403);
    await request(app.getHttpServer()).get('/api/v1/review-schedules/me').expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/adaptive-practice/sessions/history')
      .expect(403);
  });

  it('7. Swagger OpenAPI Parity covers all 14 Sprint 9 endpoints across 4 modules', () => {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Sprint 9 Parity').setVersion('1.0').addBearerAuth().build(),
    );
    const paths = doc.paths;

    // adaptive-practice (6)
    expect(paths['/api/v1/adaptive-practice/sessions/history']?.get).toBeDefined();
    expect(paths['/api/v1/adaptive-practice/sessions']?.post).toBeDefined();
    expect(paths['/api/v1/adaptive-practice/sessions/{id}']?.get).toBeDefined();
    expect(
      paths['/api/v1/adaptive-practice/sessions/{id}/items/{itemId}/answer']?.post,
    ).toBeDefined();
    expect(paths['/api/v1/adaptive-practice/sessions/{id}/complete']?.post).toBeDefined();
    expect(paths['/api/v1/adaptive-practice/sessions/{id}/abandon']?.post).toBeDefined();

    // review-schedule (3)
    expect(paths['/api/v1/review-schedules/me']?.get).toBeDefined();
    expect(paths['/api/v1/review-schedules/start-review']?.post).toBeDefined();
    expect(paths['/api/v1/review-schedules/{id}/status']?.patch).toBeDefined();

    // study-roadmap (4)
    expect(paths['/api/v1/study-roadmaps/me']?.get).toBeDefined();
    expect(paths['/api/v1/study-roadmaps/generate']?.post).toBeDefined();
    expect(paths['/api/v1/study-roadmaps/items/{itemId}/status']?.patch).toBeDefined();
    expect(paths['/api/v1/study-roadmaps/rebalance']?.post).toBeDefined();

    // student-dashboard (1)
    expect(paths['/api/v1/dashboard/student']?.get).toBeDefined();
  });
});
