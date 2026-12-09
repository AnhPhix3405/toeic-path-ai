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
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { AdaptivePracticeSession } from '../../adaptive-practice/entities/adaptive-practice-session.entity';
import { CompetencyTriggerType } from '../enums/competency-trigger-type.enum';
import { CompetencyDeltaSummaryItem } from '../interfaces/competency-delta-summary.interface';
import { DecimalToNumberTransformer } from '../transformers/decimal-to-number.transformer';

@Entity('competency_update_logs')
@Unique('UQ_competency_logs_attempt_id', ['attemptId'])
@Unique('UQ_competency_logs_practice_session_id', ['practiceSessionId'])
@Index('idx_competency_logs_user_processed', ['userId', 'processedAt'])
@Check(
  'chk_competency_logs_source_exclusive',
  '(attempt_id IS NOT NULL AND practice_session_id IS NULL) OR (attempt_id IS NULL AND practice_session_id IS NOT NULL)',
)
@Check(
  'chk_competency_logs_mastery_range',
  'before_overall_mastery >= 0 AND before_overall_mastery <= 1 AND after_overall_mastery >= 0 AND after_overall_mastery <= 1',
)
@Check(
  'chk_competency_logs_scores_range',
  '(before_estimated_total_score IS NULL OR (before_estimated_total_score BETWEEN 10 AND 990 AND before_estimated_total_score % 5 = 0)) AND (after_estimated_total_score IS NULL OR (after_estimated_total_score BETWEEN 10 AND 990 AND after_estimated_total_score % 5 = 0))',
)
export class CompetencyUpdateLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'attempt_id', type: 'uuid', nullable: true })
  attemptId?: string | null = null;

  @ManyToOne(() => ExamAttempt, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attempt_id' })
  attempt?: ExamAttempt | null;

  @Column({ name: 'practice_session_id', type: 'uuid', nullable: true })
  practiceSessionId?: string | null = null;

  @ManyToOne(() => AdaptivePracticeSession, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'practice_session_id' })
  practiceSession?: AdaptivePracticeSession | null;

  @Column({
    name: 'trigger_type',
    type: 'enum',
    enum: CompetencyTriggerType,
    enumName: 'competency_trigger_type_enum',
  })
  triggerType!: CompetencyTriggerType;

  @Column({ name: 'before_estimated_total_score', type: 'int', nullable: true })
  beforeEstimatedTotalScore?: number | null = null;

  @Column({ name: 'after_estimated_total_score', type: 'int', nullable: true })
  afterEstimatedTotalScore?: number | null = null;

  @Column({
    name: 'before_overall_mastery',
    type: 'numeric',
    precision: 5,
    scale: 4,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  beforeOverallMastery: number = 0;

  @Column({
    name: 'after_overall_mastery',
    type: 'numeric',
    precision: 5,
    scale: 4,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  afterOverallMastery: number = 0;

  @Column({
    name: 'delta_summary',
    type: 'jsonb',
    nullable: false,
    default: () => "'[]'::jsonb",
  })
  deltaSummary: CompetencyDeltaSummaryItem[] = [];

  @CreateDateColumn({ name: 'processed_at', type: 'timestamptz' })
  processedAt!: Date;
}
