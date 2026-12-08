import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { LearningFocusMode } from '../enums/learning-focus-mode.enum';

@Entity('learning_goals')
@Unique('UQ_learning_goals_user_id', ['userId'])
@Check(
  'chk_learning_goals_target_score',
  'target_score BETWEEN 10 AND 990 AND target_score % 5 = 0',
)
@Check(
  'chk_learning_goals_current_score',
  'current_score IS NULL OR (current_score BETWEEN 10 AND 990 AND current_score % 5 = 0)',
)
@Check(
  'chk_learning_goals_target_gte_current',
  'current_score IS NULL OR target_score >= current_score',
)
@Check('chk_learning_goals_daily_minutes', 'daily_study_minutes BETWEEN 15 AND 360')
@Check('chk_learning_goals_weekly_days', 'weekly_study_days BETWEEN 1 AND 7')
@Check('chk_learning_goals_version', 'version >= 1')
export class LearningGoal {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'current_score', type: 'int', nullable: true })
  currentScore?: number | null = null;

  @Column({ name: 'target_score', type: 'int' })
  targetScore!: number;

  @Column({ name: 'target_exam_date', type: 'date', nullable: true })
  targetExamDate?: string | null = null;

  @Column({ name: 'daily_study_minutes', type: 'int', default: 45 })
  dailyStudyMinutes: number = 45;

  @Column({ name: 'weekly_study_days', type: 'int', default: 5 })
  weeklyStudyDays: number = 5;

  @Column({
    name: 'focus_mode',
    type: 'enum',
    enum: LearningFocusMode,
    enumName: 'learning_focus_mode_enum',
    default: LearningFocusMode.BALANCED,
  })
  focusMode: LearningFocusMode = LearningFocusMode.BALANCED;

  @Column({ type: 'int', default: 1 })
  version: number = 1;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
