import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('daily_study_activities')
@Unique('uq_daily_study_activities_user_date', ['userId', 'activityDate'])
@Index('idx_daily_study_activities_user_date_desc', ['userId', 'activityDate'])
@Check(
  'chk_daily_study_activities_non_negative',
  'study_minutes >= 0 AND questions_answered >= 0 AND exam_attempts_submitted >= 0 AND practice_sessions_completed >= 0',
)
export class DailyStudyActivity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  // Date-only (YYYY-MM-DD) in Asia/Ho_Chi_Minh timezone (D3)
  @Column({ name: 'activity_date', type: 'date' })
  activityDate!: string;

  @Column({ name: 'study_minutes', type: 'int', default: 0 })
  studyMinutes: number = 0;

  @Column({ name: 'questions_answered', type: 'int', default: 0 })
  questionsAnswered: number = 0;

  @Column({ name: 'exam_attempts_submitted', type: 'int', default: 0 })
  examAttemptsSubmitted: number = 0;

  @Column({ name: 'practice_sessions_completed', type: 'int', default: 0 })
  practiceSessionsCompleted: number = 0;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
