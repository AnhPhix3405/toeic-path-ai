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
  VersionColumn,
} from 'typeorm';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../enums/roadmap-item-type.enum';
import { StudyRoadmap } from './study-roadmap.entity';

@Entity('roadmap_items')
@Unique('uq_roadmap_items_week_order', ['roadmapId', 'weekNumber', 'orderIndex'])
@Index('idx_roadmap_items_roadmap_status', ['roadmapId', 'status', 'weekNumber', 'orderIndex'])
@Check(
  'chk_roadmap_items_bounds',
  'week_number >= 1 AND order_index >= 1 AND estimated_minutes BETWEEN 5 AND 360',
)
export class RoadmapItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'roadmap_id', type: 'uuid' })
  roadmapId!: string;

  @ManyToOne(() => StudyRoadmap, (roadmap) => roadmap.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roadmap_id' })
  roadmap!: StudyRoadmap;

  @Column({ name: 'week_number', type: 'smallint' })
  weekNumber!: number;

  @Column({ name: 'order_index', type: 'int' })
  orderIndex!: number;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null = null;

  @Column({
    name: 'item_type',
    type: 'enum',
    enum: RoadmapItemType,
    enumName: 'roadmap_item_type_enum',
  })
  itemType!: RoadmapItemType;

  @Column({
    name: 'target_part_numbers',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  targetPartNumbers: number[] = [];

  @Column({
    name: 'target_skill_ids',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  targetSkillIds: string[] = [];

  @Column({ name: 'estimated_minutes', type: 'int', default: 30 })
  estimatedMinutes: number = 30;

  @Column({
    type: 'enum',
    enum: RoadmapItemStatus,
    enumName: 'roadmap_item_status_enum',
    default: RoadmapItemStatus.PENDING,
  })
  status: RoadmapItemStatus = RoadmapItemStatus.PENDING;

  // Intentionally no DB-level FK to avoid circular FK with adaptive_practice_sessions.roadmap_item_id
  @Column({ name: 'linked_session_id', type: 'uuid', nullable: true })
  linkedSessionId?: string | null = null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt?: Date | null = null;

  @VersionColumn({ default: 1 })
  version: number = 1;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
