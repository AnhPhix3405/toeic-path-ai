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
import { ToeicPart } from '../../questions/entities/toeic-part.entity';
import { CompetencyLevel } from '../enums/competency-level.enum';
import { DecimalToNumberTransformer } from '../transformers/decimal-to-number.transformer';

@Entity('student_part_competencies')
@Unique('UQ_part_competencies_user_part', ['userId', 'partId'])
@Unique('UQ_part_competencies_user_part_number', ['userId', 'partNumber'])
@Index('idx_part_comp_user_mastery', ['userId', 'masteryScore'])
@Check('chk_part_comp_part_number', 'part_number BETWEEN 1 AND 7')
@Check('chk_part_comp_mastery_range', 'mastery_score >= 0 AND mastery_score <= 1')
@Check('chk_part_comp_confidence_range', 'confidence_score >= 0 AND confidence_score <= 1')
@Check(
  'chk_part_comp_counters_non_negative',
  'total_questions >= 0 AND correct_count >= 0 AND wrong_count >= 0 AND skipped_count >= 0 AND avg_time_seconds >= 0 AND (correct_count + wrong_count + skipped_count = total_questions)',
)
export class StudentPartCompetency {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'part_id', type: 'uuid' })
  partId!: string;

  @ManyToOne(() => ToeicPart, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'part_id' })
  part!: ToeicPart;

  @Column({ name: 'part_number', type: 'smallint' })
  partNumber!: number;

  @Column({
    name: 'mastery_score',
    type: 'numeric',
    precision: 5,
    scale: 4,
    default: 0.5,
    transformer: DecimalToNumberTransformer,
  })
  masteryScore: number = 0.5;

  @Column({
    name: 'confidence_score',
    type: 'numeric',
    precision: 5,
    scale: 4,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  confidenceScore: number = 0;

  @Column({
    type: 'enum',
    enum: CompetencyLevel,
    enumName: 'competency_level_enum',
    default: CompetencyLevel.DEVELOPING,
  })
  level: CompetencyLevel = CompetencyLevel.DEVELOPING;

  @Column({ name: 'total_questions', type: 'int', default: 0 })
  totalQuestions: number = 0;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount: number = 0;

  @Column({ name: 'wrong_count', type: 'int', default: 0 })
  wrongCount: number = 0;

  @Column({ name: 'skipped_count', type: 'int', default: 0 })
  skippedCount: number = 0;

  @Column({
    name: 'avg_time_seconds',
    type: 'numeric',
    precision: 7,
    scale: 2,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  avgTimeSeconds: number = 0;

  @Column({ name: 'last_practiced_at', type: 'timestamptz', nullable: true })
  lastPracticedAt?: Date | null = null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
