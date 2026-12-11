import { Module } from '@nestjs/common';
import { ActivationService } from './activation.service';
import { ActivationController } from './activation.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { UserModel } from 'src/generated/prisma/models';
import { UsersModule } from 'src/users/users.module';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [ActivationController],
  providers: [ActivationService],
  exports: [ActivationService]
})
export class ActivationModule {}
