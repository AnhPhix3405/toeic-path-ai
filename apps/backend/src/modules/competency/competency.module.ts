import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentCompetencyProfile } from './entities/student-competency-profile.entity';
import { StudentPartCompetency } from './entities/student-part-competency.entity';
import { StudentSkillCompetency } from './entities/student-skill-competency.entity';
import { CompetencyUpdateLog } from './entities/competency-update-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StudentCompetencyProfile,
      StudentPartCompetency,
      StudentSkillCompetency,
      CompetencyUpdateLog,
    ]),
  ],
  exports: [TypeOrmModule],
})
export class CompetencyModule {}
