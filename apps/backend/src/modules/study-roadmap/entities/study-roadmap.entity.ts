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
  VersionColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { DecimalToNumberTransformer } from '../../competency/transformers/decimal-to-number.transformer';
import { RoadmapStatus } from '../enums/roadmap-status.enum';
import { RoadmapItem } from './roadmap-item.entity';

@Entity('study_roadmaps')
@Index('uq_user_single_active_roadmap', ['userId'], {
  unique: true,
  where: "status = 'active'",
})
@Index('idx_study_roadmaps_user_created', ['userId', 'createdAt'])
@Check(
  'chk_study_roadmaps_bounds',
  'total_weeks BETWEEN 1 AND 24 AND end_date >= start_date AND completion_percentage BETWEEN 0 AND 100 AND completed_items_count >= 0 AND total_items_count >= 0 AND target_score_snapshot BETWEEN 10 AND 990 AND daily_study_minutes_snapshot BETWEEN 15 AND 360 AND weekly_study_days_snapshot BETWEEN 1 AND 7',
)
export class StudyRoadmap {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({
    type: 'enum',
    enum: RoadmapStatus,
    enumName: 'roadmap_status_enum',
    default: RoadmapStatus.ACTIVE,
  })
  status: RoadmapStatus = RoadmapStatus.ACTIVE;

  @Column({ name: 'start_date', type: 'date' })
  startDate!: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate!: string;

  @Column({ name: 'total_weeks', type: 'smallint' })
  totalWeeks!: number;

  @Column({ name: 'target_score_snapshot', type: 'int' })
  targetScoreSnapshot!: number;

  @Column({ name: 'starting_score_snapshot', type: 'int', nullable: true })
  startingScoreSnapshot?: number | null = null;

  @Column({ name: 'daily_study_minutes_snapshot', type: 'int', default: 45 })
  dailyStudyMinutesSnapshot: number = 45;

  @Column({ name: 'weekly_study_days_snapshot', type: 'smallint', default: 5 })
  weeklyStudyDaysSnapshot: number = 5;

  @Column({
    name: 'completion_percentage',
    type: 'numeric',
    precision: 5,
    scale: 2,
    default: 0,
    transformer: DecimalToNumberTransformer,
  })
  completionPercentage: number = 0;

  @Column({ name: 'completed_items_count', type: 'int', default: 0 })
  completedItemsCount: number = 0;

  @Column({ name: 'total_items_count', type: 'int', default: 0 })
  totalItemsCount: number = 0;

  @VersionColumn({ default: 1 })
  version: number = 1;

  @Column({ name: 'generated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  generatedAt!: Date;

  @OneToMany(() => RoadmapItem, (item) => item.roadmap)
  items!: RoadmapItem[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
