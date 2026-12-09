import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { DecimalToNumberTransformer } from '../../competency/transformers/decimal-to-number.transformer';
import { RoadmapItem } from '../../study-roadmap/entities/roadmap-item.entity';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../enums/post-processing-status.enum';
import { AdaptivePracticeItem } from './adaptive-practice-item.entity';

@Entity('adaptive_practice_sessions')
@Index('uq_user_single_active_adaptive_session', ['userId'], {
  unique: true,
  where: "status = 'in_progress'",
})
@Index('idx_adaptive_sessions_user_created', ['userId', 'createdAt'])
@Index('idx_adaptive_sessions_post_proc', ['postProcessingStatus', 'completedAt'], {
  where: "status = 'completed' AND post_processing_status = 'failed'",
})
@Check(
  'chk_adaptive_sessions_counts',
  'target_question_count BETWEEN 5 AND 30 AND total_questions > 0 AND answered_count >= 0 AND correct_count >= 0 AND wrong_count >= 0 AND skipped_count >= 0',
)
@Check(
  'chk_adaptive_sessions_accuracy',
  'accuracy_percentage IS NULL OR (accuracy_percentage >= 0 AND accuracy_percentage <= 100)',
)
@Check(
  'chk_adaptive_sessions_duration',
  'duration_spent_seconds IS NULL OR duration_spent_seconds >= 0',
)
export class AdaptivePracticeSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({
    type: 'enum',
    enum: AdaptivePracticeMode,
    enumName: 'adaptive_practice_mode_enum',
  })
  mode!: AdaptivePracticeMode;

  @Column({
    type: 'enum',
    enum: AdaptivePracticeStatus,
    enumName: 'adaptive_practice_status_enum',
    default: AdaptivePracticeStatus.IN_PROGRESS,
  })
  status: AdaptivePracticeStatus = AdaptivePracticeStatus.IN_PROGRESS;

  @Column({ name: 'target_question_count', type: 'int' })
  targetQuestionCount!: number;

  @Column({ name: 'total_questions', type: 'int' })
  totalQuestions!: number;

  @Column({ name: 'answered_count', type: 'int', default: 0 })
  answeredCount: number = 0;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount: number = 0;

  @Column({ name: 'wrong_count', type: 'int', default: 0 })
  wrongCount: number = 0;

  @Column({ name: 'skipped_count', type: 'int', default: 0 })
  skippedCount: number = 0;

  @Column({
    name: 'accuracy_percentage',
    type: 'numeric',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: DecimalToNumberTransformer,
  })
  accuracyPercentage?: number | null = null;

  @Column({ name: 'duration_spent_seconds', type: 'int', nullable: true })
  durationSpentSeconds?: number | null = null;

  @Column({
    name: 'config_snapshot',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  configSnapshot: Record<string, unknown> = {};

  @Column({ name: 'roadmap_item_id', type: 'uuid', nullable: true })
  roadmapItemId?: string | null = null;

  @ManyToOne(() => RoadmapItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'roadmap_item_id' })
  roadmapItem?: RoadmapItem | null;

  @Column({
    name: 'post_processing_status',
    type: 'enum',
    enum: PostProcessingStatus,
    enumName: 'post_processing_status_enum',
    default: PostProcessingStatus.PENDING,
  })
  postProcessingStatus: PostProcessingStatus = PostProcessingStatus.PENDING;

  @Column({ name: 'post_processing_error', type: 'varchar', length: 500, nullable: true })
  postProcessingError?: string | null = null;

  @Column({ name: 'started_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  startedAt!: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt?: Date | null = null;

  @OneToMany(() => AdaptivePracticeItem, (item) => item.session)
  items!: AdaptivePracticeItem[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
