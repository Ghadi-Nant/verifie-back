import { Inject, Injectable, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID, createHash, randomBytes, randomInt } from 'crypto';

import { PrismaService } from 'src/prisma/prisma.service';
import { UserSessionService } from 'src/user-session/user-session.service';
import { UsersService } from 'src/users/users.service';
import { MailerService } from './mailer.service';
import { RegisterDto } from './dto/register.dto';
import { ResetPassword } from './dto/reset-password';
import { REFRESH_TTL_MS, REUSE_GRACE_MS } from './auth.constants';
import { AdminNotificationsService } from 'src/admin-notifications/admin-notifications.service';

interface SafeUser {
  id: string;
  name: string | null;   
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface RefreshPayload {
  sub: string;
  email: string | null;
  sid: string;
}

export type VerifyOtpInput = {
  email: string;
  otpCode: string;
};

// Hash factice pour égaliser le temps de réponse quand l'email n'existe pas
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

const LOGOUT_OK = { success: true, message: 'Déconnexion réussie.' };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Inject('REFRESH_JWT_SERVICE')
    private readonly refreshJwtService: JwtService,
    private readonly userSessionService: UserSessionService,
    private readonly userService: UsersService,
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
    private readonly adminNotifications: AdminNotificationsService,
  ) {}

  private sha256(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  private toPublicUser(user: {
  id: string;
  name: string | null;  
  email: string | null;
  phone: string | null;
  isActive: boolean;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    isActive: user.isActive,
  };
}

  private async generateTokens(id: string, email: string | null) {
    const sessionId = randomUUID();

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync({ sub: id, email }),
      this.refreshJwtService.signAsync({ sub: id, email, sid: sessionId }),
    ]);

    return { accessToken, refreshToken, sessionId };
  }

  async register(registerDto: RegisterDto) {
    const user = await this.userService.create(registerDto);
    
     await this.adminNotifications.createNotification(
      'NEW_USER',
      'Nouvel utilisateur',
      `Un nouvel utilisateur s'est inscrit : ${user.email || user.phone}`,
      { userId: user.id },
    );

    const { accessToken, refreshToken, sessionId } = await this.generateTokens(user.id, user.email);

    await this.userSessionService.create(
      sessionId,
      user.id,
      this.sha256(refreshToken),
      new Date(Date.now() + REFRESH_TTL_MS),
    );

    return {
      success: true,
      message: 'Compte créé et connecté avec succès.',
      accessToken,
      refreshToken,
      user: this.toPublicUser(user),
    };
    //return { success: true, message: 'Compte créé avec succès.', user };
  }

  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { identities: { where: { provider: 'PASSWORD' } } },
    });

    const [passwordIdentity] = user?.identities ?? [];

    // On compare toujours, pour ne pas révéler l'existence du compte par le temps de réponse
    const valid = await bcrypt.compare(
      password,
      passwordIdentity?.passwordHash ?? DUMMY_HASH,
    );

    if (!user || !user.isActive || !passwordIdentity?.passwordHash || !valid) {
      return null;
    }

    const { identities, ...userWithoutIdentities } = user;
    return userWithoutIdentities;
  }

  async login(user: SafeUser) {
    const { accessToken, refreshToken, sessionId } =
      await this.generateTokens(user.id, user.email);

    await this.userSessionService.create(
      sessionId,
      user.id,
      this.sha256(refreshToken),
      new Date(Date.now() + REFRESH_TTL_MS),
    );

    return {
      success: true,
      message: 'Connexion réussie.',
      accessToken,
      refreshToken,
      user: this.toPublicUser(user),
    };
  }

  async refresh(rt: string) {
    if (!rt) {
      throw new UnauthorizedException('Refresh token manquant.');
    }

    // 1. Signature + expiration du JWT
    let payload: RefreshPayload;
    try {
      payload = await this.refreshJwtService.verifyAsync(rt);
    } catch {
      throw new UnauthorizedException('Refresh token invalide ou expiré.');
    }

    if (!payload.sub || !payload.sid) {
      throw new UnauthorizedException('Refresh token invalide.');
    }

    // 2. Session en base
    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException('Session invalide.');
    }

    // 3. Détection de réutilisation : un token déjà révoqué est présenté
    if (session.revokedAt) {
      const revokedSince = Date.now() - session.revokedAt.getTime();
      if (revokedSince > REUSE_GRACE_MS) {
        await this.prisma.userSession.updateMany({
          where: { userId: session.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      throw new UnauthorizedException('Session révoquée.');
    }

    if (session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Session expirée.');
    }

    if (this.sha256(rt) !== session.refreshTokenHash) {
      throw new UnauthorizedException('Refresh token invalide.');
    }

    if (!session.user.isActive) {
      throw new UnauthorizedException('Utilisateur désactivé.');
    }

    // 4. Rotation atomique : révoquer l'ancienne session + créer la nouvelle
    const { accessToken, refreshToken, sessionId } =
      await this.generateTokens(session.user.id, session.user.email);

    await this.prisma.$transaction([
      this.prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.userSession.create({
        data: {
          id: sessionId,
          userId: session.user.id,
          refreshTokenHash: this.sha256(refreshToken),
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        },
      }),
    ]);

    return {
      success: true,
      message: 'Token renouvelé avec succès.',
      accessToken,
      refreshToken,
      user: this.toPublicUser(session.user),
    };
  }

  async logout(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token manquant.');
    }

    let payload: RefreshPayload;
    try {
      payload = await this.refreshJwtService.verifyAsync(refreshToken);
    } catch {
      return LOGOUT_OK;
    }

    if (!payload.sid || !payload.sub) return LOGOUT_OK;

    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
    });

    if (session && session.userId === payload.sub && !session.revokedAt) {
      await this.userSessionService.update(session.id, new Date());
    }

    return LOGOUT_OK;
  }

  async forgotPassword({
    email,
    clientType,
  }: {
    email: string;
    clientType?: 'mobile' | 'desktop';
  }) {
    const identity = await this.prisma.authIdentity.findFirst({
      where: { provider: 'PASSWORD', user: { email, isActive: true } },
      include: { user: true },
    });

    // Ne jamais divulguer si l'email existe
    if (!identity) {
      return {
        success: true,
        message: "L'email de réinitialisation a été envoyé si le compte existe.",
      };
    }

    let hashedToken: string;
    let otpCode: string | undefined;
    let resetLink: string | undefined;

    if (clientType === 'mobile') {
      otpCode = randomInt(100000, 1000000).toString();
      hashedToken = this.sha256(otpCode);
    } else {
      const resetToken = randomBytes(32).toString('hex');
      hashedToken = this.sha256(resetToken);
      const frontendUrl = this.configService.getOrThrow<string>('FRONTEND_URL');
      resetLink = `${frontendUrl}/reset-password?token=${resetToken}`;
    }

    await this.prisma.authIdentity.update({
      where: { id: identity.id },
      data: {
        resetPasswordToken: hashedToken,
        resetPasswordExpires: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    try {
      await this.mailerService.sendResetPasswordEmail(identity.user.email!, {
        resetLink,
        otpCode,
      });
    } catch {
      await this.prisma.authIdentity.update({
        where: { id: identity.id },
        data: { resetPasswordExpires: null, resetPasswordToken: null },
      });
      throw new ServiceUnavailableException("Échec de l'envoi de l'e-mail.");
    }

    return {
      success: true,
      message: "L'instruction de réinitialisation a été envoyée.",
    };
  }

  async verifyOtp({ email, otpCode }: VerifyOtpInput) {
    const identity = await this.prisma.authIdentity.findFirst({
      where: {
        provider: 'PASSWORD',
        resetPasswordToken: this.sha256(otpCode),
        resetPasswordExpires: { gt: new Date() },
        user: { email },
      },
    });

    if (!identity) {
      throw new UnauthorizedException(
        'Le code de vérification est invalide ou a expiré.',
      );
    }

    const tempResetToken = randomBytes(32).toString('hex');

    await this.prisma.authIdentity.update({
      where: { id: identity.id },
      data: {
        resetPasswordToken: this.sha256(tempResetToken),
        resetPasswordExpires: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    return {
      success: true,
      resetToken: tempResetToken,
      message: 'Code OTP vérifié avec succès.',
    };
  }

  async resetPassword({ token, password }: ResetPassword) {
    const identity = await this.prisma.authIdentity.findFirst({
      where: {
        provider: 'PASSWORD',
        resetPasswordToken: this.sha256(token),
        resetPasswordExpires: { gt: new Date() },
      },
    });

    if (!identity) {
      throw new UnauthorizedException(
        'Le jeton de réinitialisation est invalide ou a expiré.',
      );
    }

    const newPasswordHash = await bcrypt.hash(password, 10);

    await this.prisma.$transaction([
      this.prisma.authIdentity.update({
        where: { id: identity.id },
        data: {
          passwordHash: newPasswordHash,
          resetPasswordExpires: null,
          resetPasswordToken: null,
        },
      }),
      this.prisma.userSession.updateMany({
        where: { userId: identity.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return {
      success: true,
      message:
        'Votre mot de passe a été modifié avec succès. Veuillez vous reconnecter.',
    };
  }
}