import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';

import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { UserSessionModule } from 'src/user-session/user-session.module';
import { UsersModule } from 'src/users/users.module';
import { LocalStrategy } from './strategies/local.strategy';
import { JwtStrategy } from './strategies/jwt.strategy';
import { MailerService } from './mailer.service';
import { AdminSeedService } from './admin-seed.service';

@Global()
@Module({
  imports: [
    PrismaModule,
    UserSessionModule,
    UsersModule,
    ConfigModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]), // limite globale large, les routes sensibles sont plus strictes

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.getOrThrow<string>('JWT_EXPIRES_IN') as any,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    MailerService,
    LocalStrategy,
    JwtStrategy,
    AdminSeedService,
    {
      provide: 'REFRESH_JWT_SERVICE',
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new JwtService({
          secret: config.getOrThrow<string>('JWT_REFRESH_SECRET'),
          signOptions: {
            expiresIn: config.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN') as any,
          },
        }),
    },
  ],
  exports: [AuthService, MailerService, AdminSeedService],
})
export class AuthModule {}