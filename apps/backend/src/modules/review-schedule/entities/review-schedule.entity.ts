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
import { Question } from '../../questions/entities/question.entity';
import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';
import { ReviewSourceType } from '../enums/review-source-type.enum';

@Entity('review_schedules')
@Unique('uq_review_schedules_user_question', ['userId', 'questionId'])
@Index('idx_review_schedules_user_status_due', ['userId', 'status', 'dueDate'])
@Index('idx_review_schedules_question', ['questionId'])
@Check(
  'chk_review_schedules_bounds',
  'part_number BETWEEN 1 AND 7 AND box_level BETWEEN 1 AND 5 AND lapse_count >= 0 AND review_count >= 0',
)
export class ReviewSchedule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'question_id', type: 'uuid' })
  questionId!: string;

  @ManyToOne(() => Question, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'question_id' })
  question!: Question;

  @Column({ name: 'part_number', type: 'smallint' })
  partNumber!: number;

  @Column({ name: 'box_level', type: 'smallint', default: 1 })
  boxLevel: number = 1;

  @Column({
    type: 'enum',
    enum: ReviewScheduleStatus,
    enumName: 'review_schedule_status_enum',
    default: ReviewScheduleStatus.ACTIVE,
  })
  status: ReviewScheduleStatus = ReviewScheduleStatus.ACTIVE;

  // Date-only (YYYY-MM-DD) in Asia/Ho_Chi_Minh timezone (D3); null when mastered
  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate?: string | null = null;

  @Column({ name: 'lapse_count', type: 'int', default: 0 })
  lapseCount: number = 0;

  @Column({ name: 'review_count', type: 'int', default: 0 })
  reviewCount: number = 0;

  @Column({
    name: 'last_source_type',
    type: 'enum',
    enum: ReviewSourceType,
    enumName: 'review_source_type_enum',
  })
  lastSourceType!: ReviewSourceType;

  @Column({ name: 'last_reviewed_at', type: 'timestamptz', nullable: true })
  lastReviewedAt?: Date | null = null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
