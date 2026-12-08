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
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { DecimalToNumberTransformer } from '../transformers/decimal-to-number.transformer';

@Entity('student_competency_profiles')
@Unique('UQ_competency_profiles_user_id', ['userId'])
@Check('chk_competency_profile_mastery_range', 'overall_mastery >= 0 AND overall_mastery <= 1')
@Check(
  'chk_competency_profile_confidence_range',
  'overall_confidence >= 0 AND overall_confidence <= 1',
)
@Check(
  'chk_competency_profile_scores_range',
  '(estimated_listening_score IS NULL OR (estimated_listening_score BETWEEN 5 AND 495 AND estimated_listening_score % 5 = 0)) AND (estimated_reading_score IS NULL OR (estimated_reading_score BETWEEN 5 AND 495 AND estimated_reading_score % 5 = 0)) AND (estimated_total_score IS NULL OR (estimated_total_score BETWEEN 10 AND 990 AND estimated_total_score % 5 = 0))',
)
@Check(
  'chk_competency_profile_counters_non_negative',
  'total_attempts_processed >= 0 AND total_questions_evaluated >= 0 AND version >= 1',
)
export class StudentCompetencyProfile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'is_initialized', type: 'boolean', default: false })
  isInitialized: boolean = false;

  @Column({ name: 'initialized_from_attempt_id', type: 'uuid', nullable: true })
  initializedFromAttemptId?: string | null = null;

  @ManyToOne(() => ExamAttempt, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'initialized_from_attempt_id' })
  initializedFromAttempt?: ExamAttempt | null;

  @Column({ name: 'initialized_at', type: 'timestamptz', nullable: true })
  initializedAt?: Date | null = null;

  @Column({ name: 'last_processed_attempt_id', type: 'uuid', nullable: true })
  lastProcessedAttemptId?: string | null = null;

  @ManyToOne(() => ExamAttempt, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'last_processed_attempt_id' })
  lastProcessedAttempt?: ExamAttempt | null;

  @Column({ name: 'estimated_listening_score', type: 'int', nullable: true })
  estimatedListeningScore?: number | null = null;

  @Column({ name: 'estimated_reading_score', type: 'int', nullable: true })
  estimatedReadingScore?: number | null = null;

  @Column({ name: 'estimated_total_score', type: 'int', nullable: true })
  estimatedTotalScore?: number | null = null;

  @Column({
    name: 'overall_mastery',
    type: 'numeric',
    precision: 5,
    scale: 4,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  overallMastery: number = 0;

  @Column({
    name: 'overall_confidence',
    type: 'numeric',
    precision: 5,
    scale: 4,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  overallConfidence: number = 0;

  @Column({ name: 'total_attempts_processed', type: 'int', default: 0 })
  totalAttemptsProcessed: number = 0;

  @Column({ name: 'total_questions_evaluated', type: 'int', default: 0 })
  totalQuestionsEvaluated: number = 0;

  @Column({ type: 'int', default: 1 })
  version: number = 1;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
