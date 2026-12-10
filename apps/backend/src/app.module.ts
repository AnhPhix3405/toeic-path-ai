import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import jwtConfig from './config/jwt.config';
import { validateEnvironment } from './config/environment.validation';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import refreshCookieConfig from './modules/auth/config/refresh-cookie.config';
import authSessionCleanupConfig from './modules/auth/config/auth-session-cleanup.config';
import { UsersModule } from './modules/users/users.module';
import passwordResetConfig from './modules/auth/config/password-reset.config';
import { ProfileModule } from './modules/profile/profile.module';
import avatarConfig from './config/avatar.config';
import storageConfig from './config/storage.config';
import rateLimitConfig from './common/rate-limit/config/rate-limit.config';
import securityEventConfig from './common/security-events/security-event.config';
import mailConfig from './config/mail.config';
import redisConfig from './config/redis.config';
import { SecurityEventModule } from './common/security-events/security-event.module';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import { BullModule } from '@nestjs/bullmq';
import { QuestionsModule } from './modules/questions/questions.module';
import { QuestionGroupsModule } from './modules/question-groups/question-groups.module';
import { MediaModule } from './modules/media/media.module';
import { ExamsModule } from './modules/exams/exams.module';
import { ExamAttemptsModule } from './modules/exam-attempts/exam-attempts.module';
import { QuestionReportsModule } from './modules/question-reports/question-reports.module';
import { LearningGoalsModule } from './modules/learning-goals/learning-goals.module';
import { CompetencyModule } from './modules/competency/competency.module';
import { PlacementTestsModule } from './modules/placement-tests/placement-tests.module';
import { LearningActivityModule } from './modules/learning-activity/learning-activity.module';
import { AdaptivePracticeModule } from './modules/adaptive-practice/adaptive-practice.module';
import { ReviewScheduleModule } from './modules/review-schedule/review-schedule.module';
import { StudyRoadmapModule } from './modules/study-roadmap/study-roadmap.module';
import { StudentDashboardModule } from './modules/student-dashboard/student-dashboard.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        databaseConfig,
        jwtConfig,
        refreshCookieConfig,
        authSessionCleanupConfig,
        passwordResetConfig,
        avatarConfig,
        storageConfig,
        rateLimitConfig,
        securityEventConfig,
        mailConfig,
        redisConfig,
      ],
      validate: validateEnvironment,
    }),
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('redis.host', 'localhost'),
          port: configService.get<number>('redis.port', 6379),
          password: configService.get<string>('redis.password'),
        },
      }),
    }),
    SecurityEventModule,
    RateLimitModule,
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.getOrThrow<string>('database.host'),
        port: configService.getOrThrow<number>('database.port'),
        username: configService.getOrThrow<string>('database.username'),
        password: configService.getOrThrow<string>('database.password'),
        database: configService.getOrThrow<string>('database.name'),
        ssl: configService.getOrThrow<boolean>('database.ssl')
          ? { rejectUnauthorized: false }
          : false,
        logging: configService.getOrThrow<boolean>('database.logging'),
        autoLoadEntities: true,
        synchronize: false,
        migrationsRun: false,
      }),
    }),
    HealthModule,
    AuthModule,
    UsersModule,
    ProfileModule,
    QuestionsModule,
    QuestionGroupsModule,
    MediaModule,
    ExamsModule,
    ExamAttemptsModule,
    QuestionReportsModule,
    LearningGoalsModule,
    CompetencyModule,
    PlacementTestsModule,
    LearningActivityModule,
    AdaptivePracticeModule,
    ReviewScheduleModule,
    StudyRoadmapModule,
    StudentDashboardModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
