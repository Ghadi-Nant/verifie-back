import { Module } from '@nestjs/common';
import { AnalysisService } from './analysis.service';
import { AnalysisController } from './analysis.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AiModule } from 'src/ai/ai.module';
import { LinkAnalyzerService } from './link-analyzer.service';
import { ActivityModule } from 'src/activity/activity.module';
import { UsersModule } from 'src/users/users.module';

@Module({
  imports: [PrismaModule, AiModule, ActivityModule, UsersModule],
  controllers: [AnalysisController],
  providers: [AnalysisService, LinkAnalyzerService],
})
export class AnalysisModule {}
