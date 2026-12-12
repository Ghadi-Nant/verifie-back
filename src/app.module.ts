import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';
import { PrismaModule } from './prisma/prisma.module';
import { ActivationModule } from './activation/activation.module';
import { AnalysisModule } from './analysis/analysis.module';
import { HistoryModule } from './history/history.module';
import { AdminModule } from './admin/admin.module';
import { AiModule } from './ai/ai.module';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { UserSessionModule } from './user-session/user-session.module';
import { UsersModule } from './users/users.module';
import { ScheduleModule } from '@nestjs/schedule';
import { StatsModule } from './stats/stats.module';
import { BullModule } from '@nestjs/bullmq';
import { ActivityModule } from './activity/activity.module';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AdminNotificationsModule } from './admin-notifications/admin-notifications.module';


@Module({
  imports: [
    ThrottlerModule.forRoot([{
      ttl: 60000, //1 minute
      limit: 10, //10 requete max par min
    }]),

    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    BullModule.forRoot({
      connection: {
        host: 'localhost',
        port: 6379,
      }
    }),
    ScheduleModule.forRoot(),
    PrismaModule, 
    ActivationModule, 
    AnalysisModule, 
    HistoryModule, 
    AdminModule, 
    AiModule, AuthModule, UserSessionModule, UsersModule, StatsModule, ActivityModule, AdminNotificationsModule
  ],
  controllers: [AppController],
  providers: [
    AppService, 
    PrismaService,

    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard, // Applique la protection partout
    },

    
  ],
})
export class AppModule {}
