import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';

import { CreateActivationDto } from './dto/create-activation.dto';

import { PrismaService } from 'src/prisma/prisma.service';
import { UsersService } from 'src/users/users.service';
import { Prisma } from 'src/generated/prisma/client';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MailerService } from 'src/auth/mailer.service';
import { AdminNotificationsService } from 'src/admin-notifications/admin-notifications.service';

@Injectable()
export class ActivationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UsersService,
    private readonly logger = new Logger(ActivationService.name),
    private readonly mailerService: MailerService,
    private readonly adminNotifications: AdminNotificationsService,
  ) {}

  async activate(dto: CreateActivationDto, userId: string) {
    const user = await this.userService.validateUser(userId)

    const code = dto.code.trim().toUpperCase()

    return this.prisma.$transaction(
      async (tx) => {
        await this.ensureNoActiveKey(tx, userId)
        const key = await this.findAvailableKey(tx, code);
        const result = await this.activateKey(tx, key.id, userId, code, user);

       await tx.activityLog.create({
        data: {
          type: 'KEY_ACTIVATED',
          title: "Clé d'activation utilisée",
          description: `La clé ${code.slice(-4)} a été activée (utilisateur ${userId.slice(0, 8)}), valable jusqu'au ${result.expiresAt.toISOString()}.`,
        },
      });

      return result;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    )

  }

  //s'assurer qu'aucune cle active n'est en cours pour l'utilisateur actif
  private async ensureNoActiveKey(tx: Prisma.TransactionClient, userId: string) {
    const now = new Date()

    const activeKey = await tx.activationKey.findFirst({
      where: {
        activatedById: userId,
        status: 'USED',
        expiresAt: { gt: now },
      }
    })

    if(activeKey) {
      throw new BadRequestException(`Votre compte possede deja une cle active`)
    }
  }

  //trouver les cle disponibles non utilise
  private async findAvailableKey(tx: Prisma.TransactionClient, code: string) {
    const key = await tx.activationKey.findUnique({
      where: { code },
      select: {
        id: true,
        status: true,
        activatedById: true,
      }
    })

    if(!key) {
      throw new BadRequestException(`Cle d'activation introuvable`)
    }

    if(key.status !== 'ACTIVE' || key.activatedById !== null) {
      throw new BadRequestException(`Cette cle n'est plus disponible`)
    }

    return key
  }

  //activer la cle
  private async activateKey(tx: Prisma.TransactionClient, keyId: string, userId: string, code: string, user: any) {
    const now = new Date()
    const expiresAt = new Date(now);
    //expiresAt.setDate(expiresAt.getDate() + 30);
    expiresAt.setMinutes(expiresAt.getMinutes() + 5);

    const result = await tx.activationKey.updateMany({
      where: {
        id: keyId,
        status: 'ACTIVE',
        activatedById: null,
      },
      data: {
        status: 'USED',
        activatedById: userId,
        activatedAt: now,
        expiresAt
      }
    })

    console.log('activation de la cle en cours...')

    if(result.count !== 1) {
      throw new BadRequestException(`Cette clé vient d'être utilise, utilisez-en une autre`)
    }

    await this.adminNotifications.createNotification(
      'KEY_ACTIVATED',
      'Clé activée',
      `La clé ${code} a été activée par ${user.name || user.email}.`,
      { keyId: keyId, userId: user.id },
    );

    return {
      success: true,
      activated: true,
      activatedAt: now,
      expiresAt,
      message: "Clé d'activation activée avec succès."
    }
  }

  async checkStatus(userId: string) {
    if (!userId?.trim()) {
      throw new BadRequestException(`L'identifiant de l'utilisateur est obligatoire`);

    }

    const user = await this.userService.findOne(userId)

    if (!user || !user.isActive) {
        return {
          success: true,
          active: false,
          status: 'INACTIVE',
          message: 'Compte utilisateur introuvable ou désactivé.',
        };
      }

    const key = await this.prisma.activationKey.findFirst({
      where: {
        activatedById: user.id,
        status: 'USED',
        expiresAt: { gt: new Date() },
      },
      orderBy: { expiresAt: 'desc' },
      select: {
        activatedAt: true,
        expiresAt: true,
      },
    });

    if (!key) {
      return {
        success: true,
        active: false,
        status: 'INACTIVE',
        message: "Votre accès complet n'est pas actif.",
      };
    }

    return {
      success: true,
      active: true,
      status: 'ACTIVE',
      activatedAt: key.activatedAt,
      expiresAt: key.expiresAt,
      message: 'Votre accès complet est actif.',
    };
  }


  async triggerManualReminders() {
    this.logger.log("Déclenchement manuel des rappels...");
    
    const now = new Date();
    const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);

    const expiringKeys = await this.prisma.activationKey.findMany({
      where: {
        status: 'USED',
        expiresAt: {
          gte: now,
          lte: tenMinutesFromNow,
        },
      },
      include: { activatedBy: true },
    });

    if (expiringKeys.length === 0) {
      this.logger.log("Aucune clé n'expire dans les 10 prochaines minutes.");
      return { success: true, sent: 0 };
    }

    for (const key of expiringKeys) {
      if (key.activatedBy?.email) {
        await this.mailerService.sendExpirationReminder(
          key.activatedBy.email,
          key.activatedBy.name || 'Utilisateur',
          key.code,
        );
        this.logger.log(`📧 Rappel envoyé à ${key.activatedBy.email}`);
      }
    }

    return { success: true, sent: expiringKeys.length };
  }
    
}