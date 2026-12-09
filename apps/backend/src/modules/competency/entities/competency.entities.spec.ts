import { getRepositoryToken } from '@nestjs/typeorm';
import { getMetadataArgsStorage } from 'typeorm';
import { AdaptivePracticeItem } from '../../adaptive-practice/entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../../adaptive-practice/entities/adaptive-practice-session.entity';
import { RoadmapItem } from '../../study-roadmap/entities/roadmap-item.entity';
import { StudyRoadmap } from '../../study-roadmap/entities/study-roadmap.entity';
import { CompetencyLevel } from '../enums/competency-level.enum';
import { CompetencyTriggerType } from '../enums/competency-trigger-type.enum';
import { DecimalToNumberTransformer } from '../transformers/decimal-to-number.transformer';
import { StudentCompetencyProfile } from './student-competency-profile.entity';
import { StudentPartCompetency } from './student-part-competency.entity';
import { StudentSkillCompetency } from './student-skill-competency.entity';
import { CompetencyUpdateLog } from './competency-update-log.entity';
import { CompetencyModule } from '../competency.module';

type EntityCtor = new (...args: never[]) => unknown;

describe('Competency Enums, Entities & Module', () => {
  it('defines all CompetencyLevel and CompetencyTriggerType values including implicit_init', () => {
    expect(Object.values(CompetencyLevel)).toEqual([
      'weak',
      'developing',
      'proficient',
      'mastered',
    ]);
    expect(Object.values(CompetencyTriggerType)).toEqual([
      'placement_init',
      'implicit_init',
      'attempt_update',
      'recalculation',
      'adaptive_practice_update',
    ]);
  });

  it('initializes defensive defaults across all 4 entities', () => {
    const profile = new StudentCompetencyProfile();
    expect(profile.isInitialized).toBe(false);
    expect(profile.overallMastery).toBe(0);
    expect(profile.overallConfidence).toBe(0);
    expect(profile.totalAttemptsProcessed).toBe(0);
    expect(profile.totalQuestionsEvaluated).toBe(0);
    expect(profile.estimatedTotalScore).toBeNull();
    expect(profile.version).toBe(1);

    const part = new StudentPartCompetency();
    expect(part.masteryScore).toBe(0.5);
    expect(part.confidenceScore).toBe(0);
    expect(part.level).toBe(CompetencyLevel.DEVELOPING);
    expect(part.avgTimeSeconds).toBe(0);
    expect(part.lastPracticedAt).toBeNull();

    const skill = new StudentSkillCompetency();
    expect(skill.masteryScore).toBe(0.5);
    expect(skill.confidenceScore).toBe(0);
    expect(skill.level).toBe(CompetencyLevel.DEVELOPING);

    const log = new CompetencyUpdateLog();
    expect(log.beforeEstimatedTotalScore).toBeNull();
    expect(log.afterEstimatedTotalScore).toBeNull();
    expect(log.beforeOverallMastery).toBe(0);
    expect(log.afterOverallMastery).toBe(0);
    expect(log.deltaSummary).toEqual([]);
  });

  it('attaches DecimalToNumberTransformer to every numeric column across all 4 entities', () => {
    const storage = getMetadataArgsStorage();
    const expectedNumericProps: Array<[EntityCtor, string]> = [
      [StudentCompetencyProfile, 'overallMastery'],
      [StudentCompetencyProfile, 'overallConfidence'],
      [StudentPartCompetency, 'masteryScore'],
      [StudentPartCompetency, 'confidenceScore'],
      [StudentPartCompetency, 'avgTimeSeconds'],
      [StudentSkillCompetency, 'masteryScore'],
      [StudentSkillCompetency, 'confidenceScore'],
      [StudentSkillCompetency, 'avgTimeSeconds'],
      [CompetencyUpdateLog, 'beforeOverallMastery'],
      [CompetencyUpdateLog, 'afterOverallMastery'],
    ];

    for (const [target, propertyName] of expectedNumericProps) {
      const col = storage.columns.find(
        (c) => c.target === target && c.propertyName === propertyName,
      );
      expect(col?.options.type).toBe('numeric');
      expect(col?.options.transformer).toBe(DecimalToNumberTransformer);
    }
  });

  it('enforces FK onDelete rules, UNIQUE constraints, composite indexes, and CHECK constraints', () => {
    const storage = getMetadataArgsStorage();
    const findRel = (target: EntityCtor, prop: string) =>
      storage.relations.find((r) => r.target === target && r.propertyName === prop);

    expect(findRel(StudentCompetencyProfile, 'user')?.options?.onDelete).toBe('CASCADE');
    expect(findRel(StudentCompetencyProfile, 'initializedFromAttempt')?.options?.onDelete).toBe(
      'SET NULL',
    );
    expect(findRel(StudentCompetencyProfile, 'lastProcessedAttempt')?.options?.onDelete).toBe(
      'SET NULL',
    );
    expect(findRel(StudentPartCompetency, 'part')?.options?.onDelete).toBe('RESTRICT');
    expect(findRel(StudentSkillCompetency, 'skill')?.options?.onDelete).toBe('RESTRICT');
    expect(findRel(CompetencyUpdateLog, 'attempt')?.options?.onDelete).toBe('CASCADE');
    expect(findRel(CompetencyUpdateLog, 'practiceSession')?.options?.onDelete).toBe('CASCADE');

    const uniques = (target: EntityCtor) =>
      storage.uniques.filter((u) => u.target === target).map((u) => u.name);
    expect(uniques(StudentCompetencyProfile)).toContain('UQ_competency_profiles_user_id');
    expect(uniques(StudentPartCompetency)).toEqual(
      expect.arrayContaining([
        'UQ_part_competencies_user_part',
        'UQ_part_competencies_user_part_number',
      ]),
    );
    expect(uniques(StudentSkillCompetency)).toContain('UQ_skill_competencies_user_skill');
    expect(uniques(CompetencyUpdateLog)).toEqual(
      expect.arrayContaining([
        'UQ_competency_logs_attempt_id',
        'UQ_competency_logs_practice_session_id',
      ]),
    );

    const indexes = (target: EntityCtor) =>
      storage.indices.filter((i) => i.target === target).map((i) => i.name);
    expect(indexes(StudentPartCompetency)).toContain('idx_part_comp_user_mastery');
    expect(indexes(StudentSkillCompetency)).toContain('idx_skill_comp_user_mastery');
    expect(indexes(CompetencyUpdateLog)).toContain('idx_competency_logs_user_processed');

    const checks = (target: EntityCtor) =>
      storage.checks.filter((c) => c.target === target).map((c) => c.name);
    expect(checks(StudentCompetencyProfile)).toEqual(
      expect.arrayContaining([
        'chk_competency_profile_mastery_range',
        'chk_competency_profile_confidence_range',
        'chk_competency_profile_scores_range',
        'chk_competency_profile_counters_non_negative',
      ]),
    );
    expect(checks(StudentPartCompetency)).toEqual(
      expect.arrayContaining([
        'chk_part_comp_part_number',
        'chk_part_comp_mastery_range',
        'chk_part_comp_confidence_range',
        'chk_part_comp_counters_non_negative',
      ]),
    );
    expect(checks(StudentSkillCompetency)).toEqual(
      expect.arrayContaining([
        'chk_skill_comp_mastery_range',
        'chk_skill_comp_confidence_range',
        'chk_skill_comp_counters_non_negative',
      ]),
    );
    expect(checks(CompetencyUpdateLog)).toEqual(
      expect.arrayContaining([
        'chk_competency_logs_source_exclusive',
        'chk_competency_logs_mastery_range',
        'chk_competency_logs_scores_range',
      ]),
    );
  });

  it('defines CompetencyModule without importing ExamAttemptsModule', () => {
    expect(CompetencyModule).toBeDefined();
    const imports = (Reflect.getMetadata('imports', CompetencyModule) as unknown[]) ?? [];
    const importedNames = imports.map((m) => {
      if (typeof m === 'function') {
        return m.name;
      }
      if (typeof m === 'object' && m !== null && 'module' in m) {
        const mod = (m as { module?: { name?: string } }).module;
        return mod?.name;
      }
      return undefined;
    });
    expect(importedNames).not.toContain('ExamAttemptsModule');
  });

  it('registers transitive Sprint 9 entities in TypeOrmModule.forFeature so autoLoadEntities resolves CompetencyUpdateLog#practiceSession at boot', () => {
    const imports = (Reflect.getMetadata('imports', CompetencyModule) as unknown[]) ?? [];
    const typeOrmFeatureImport = imports.find(
      (m): m is { providers?: Array<{ provide?: unknown }> } =>
        typeof m === 'object' && m !== null && 'providers' in m && Array.isArray(m.providers),
    );
    const providerTokens = (typeOrmFeatureImport?.providers ?? []).map((p) => p.provide);

    expect(providerTokens).toEqual(
      expect.arrayContaining([
        getRepositoryToken(CompetencyUpdateLog),
        getRepositoryToken(AdaptivePracticeSession),
        getRepositoryToken(AdaptivePracticeItem),
        getRepositoryToken(RoadmapItem),
        getRepositoryToken(StudyRoadmap),
      ]),
    );
  });
});
