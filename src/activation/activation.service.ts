import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreateActivationDto } from './dto/create-activation.dto';

import { PrismaService } from 'src/prisma/prisma.service';
import { UsersService } from 'src/users/users.service';
import { Prisma } from 'src/generated/prisma/client';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class ActivationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UsersService,
  ) {}

  async activate(dto: CreateActivationDto, userId: string) {
    await this.userService.validateUser(userId)

    const code = dto.code.trim().toUpperCase()

    return this.prisma.$transaction(
      async (tx) => {
        await this.ensureNoActiveKey(tx, userId)
        const key = await this.findAvailableKey(tx, code);
        const result = await this.activateKey(tx, key.id, userId);

       await tx.activityLog.create({
        data: {
          type: 'KEY_ACTIVATED',
          title: "Clé d'activation utilisée",
          description: `La clé ****${code.slice(-4)} a été activée (utilisateur ${userId.slice(0, 8)}), valable jusqu'au ${result.expiresAt.toISOString()}.`,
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
  private async activateKey(tx: Prisma.TransactionClient, keyId: string, userId: string) {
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

    
  // Dans ton ActivationKeyService
  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async sendExpirationReminders() {
    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

    const expiringKeys = await this.prisma.activationKey.findMany({
      where: {
        status: 'USED',
        expiresAt: {
          gte: new Date(), // Pas encore expirée
          lte: threeDaysFromNow, // Expire dans moins de 3 jours
        },
      },
      include: { activatedBy: true },
    });

    for (const key of expiringKeys) {
      if (key.activatedBy?.email) {
        // Envoyer l'email via ton service d'email (Nodemailer, SendGrid, etc.)
        console.log(`📧 Rappel envoyé à ${key.activatedBy.email}`);
      }
    }
  }
    
}