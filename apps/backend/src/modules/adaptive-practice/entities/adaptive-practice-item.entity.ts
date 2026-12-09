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
import { Question } from '../../questions/entities/question.entity';
import { AdaptiveSelectionReason } from '../enums/adaptive-selection-reason.enum';
import { AdaptiveOptionSnapshot } from '../interfaces/adaptive-option-snapshot.interface';
import { AdaptivePracticeSession } from './adaptive-practice-session.entity';

@Entity('adaptive_practice_items')
@Unique('uq_adaptive_items_session_question', ['sessionId', 'questionId'])
@Unique('uq_adaptive_items_session_order', ['sessionId', 'orderIndex'])
@Index('idx_adaptive_items_session_answered', ['sessionId', 'answeredAt'])
@Check(
  'chk_adaptive_items_bounds',
  'part_number BETWEEN 1 AND 7 AND order_index >= 1 AND time_spent_seconds >= 0',
)
export class AdaptivePracticeItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId!: string;

  @ManyToOne(() => AdaptivePracticeSession, (session) => session.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session!: AdaptivePracticeSession;

  @Column({ name: 'question_id', type: 'uuid' })
  questionId!: string;

  @ManyToOne(() => Question, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'question_id' })
  question!: Question;

  @Column({ name: 'question_group_id', type: 'uuid', nullable: true })
  questionGroupId?: string | null = null;

  @Column({ name: 'part_number', type: 'smallint' })
  partNumber!: number;

  @Column({ name: 'order_index', type: 'int' })
  orderIndex!: number;

  @Column({
    name: 'selection_reason',
    type: 'enum',
    enum: AdaptiveSelectionReason,
    enumName: 'adaptive_selection_reason_enum',
  })
  selectionReason!: AdaptiveSelectionReason;

  // Hidden answer-key snapshot at session creation (D4) — never exposed before answered
  @Column({ name: 'correct_option_id', type: 'uuid' })
  correctOptionId!: string;

  @Column({ name: 'options_snapshot', type: 'jsonb' })
  optionsSnapshot!: AdaptiveOptionSnapshot[];

  @Column({ name: 'selected_option_id', type: 'uuid', nullable: true })
  selectedOptionId?: string | null = null;

  @Column({ name: 'is_correct', type: 'boolean', nullable: true })
  isCorrect?: boolean | null = null;

  @Column({ name: 'time_spent_seconds', type: 'int', default: 0 })
  timeSpentSeconds: number = 0;

  @Column({ name: 'answered_at', type: 'timestamptz', nullable: true })
  answeredAt?: Date | null = null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
