import { Module, Global } from '@nestjs/common';
import { AdminNotificationsService } from './admin-notifications.service';
import { AdminNotificationsController } from './admin-notifications.controller';
import { PrismaModule } from 'src/prisma/prisma.module';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [AdminNotificationsService],
  exports: [AdminNotificationsService],
  controllers: [AdminNotificationsController]
})
export class AdminNotificationsModule {}
