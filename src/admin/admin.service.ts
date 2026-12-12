import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { Cron, CronExpression } from '@nestjs/schedule';
import { KeyStatus, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateKeyDto } from './dto/create-key.dto';
import { randomBytes } from 'crypto';
import { ListKeysDto } from './dto/list-keys.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,

  ) { }

  //private readonly BATCH_SIZE = 10;
  private readonly DEFAULT_KEYS_TO_GENERATE  = 20;

  private readonly logger = new Logger(AdminService.name)

  async createActivationKey(adminId: string, dto: CreateKeyDto) {
    const admin = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, userRole: true },
    });

    if (!admin || !['ADMIN', 'SUPER_ADMIN'].includes(admin.userRole)) {
      throw new ForbiddenException(
        'Cet utilisateur ne possède pas de compte administrateur.',
      );
    }

    // 🎯 LA LOGIQUE DEMANDÉE
    let totalToGenerate = this.DEFAULT_KEYS_TO_GENERATE;
    
    if (dto.customAmount === true && dto.quantity && dto.quantity > 0) {
      totalToGenerate = dto.quantity;
    }

    this.logger.log(
      `Début de génération de ${totalToGenerate} clés...`,
    );

    const keysToInsert: Prisma.ActivationKeyCreateManyInput[] = [];

    for (let i = 0; i < totalToGenerate; i++) {
      const randomPart = randomBytes(4).toString('hex').toUpperCase();
      const code = `VER-${randomPart.slice(0, 4)}-${randomPart.slice(4, 8)}-${randomPart.slice(8, 12)}`;

      keysToInsert.push({
        code,
        status: 'ACTIVE',
        createdBy: admin.id,
      });
    }

    await this.prisma.activationKey.createMany({
      data: keysToInsert,
    });

    this.logger.log(`${totalToGenerate} clés générées avec succès.`);

    return {
      success: true,
      status: 'COMPLETED',
      total: totalToGenerate,
      message: `${totalToGenerate} clés ont été générées.`,
    };
  }
  async findAll({ page = 1, pageSize = 100, search, status }: ListKeysDto) {

    const where: Prisma.ActivationKeyWhereInput = {
      ...(status && { status: status as any }),
      ...(search && {
        OR: [
          { code: { contains: search.trim().toUpperCase() } },
          {
            activatedBy: {
              is: {
                OR: [
                  { email: { contains: search.trim(), mode: 'insensitive' } },
                  { phone: { contains: search.trim() } },
                  { name: { contains: search.trim(), mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      }),
    };

    const [keys, total] = await this.prisma.$transaction([
      this.prisma.activationKey.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          code: true,
          status: true,
          activatedAt: true,
          createdAt: true,
          expiresAt: true,
          activatedBy: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
        },
      }),
      this.prisma.activationKey.count({ where }),
    ]);

    return {
      data: keys.map((key) => ({
        id: key.id,
        code: key.code,
        status: key.status,
        activatedAt: key.activatedAt,
        expiresAt: key.expiresAt,
        createdAt: key.createdAt,
        activatedBy: key.activatedBy,
      })),
      total,
      page,
      pageSize,
    };

  }

  async updateStatus(id: string, status: KeyStatus) {
    console.log(id, status)
    const found = await this.prisma.activationKey.findUnique({ where: { id } });
    console.log('found in DB:', found);
    return await this.prisma.activationKey.update({
      where: { id },
      data: {
        status
      }
    })
  }

  // Expiration automatique des clés : vérification toutes les heures
  @Cron(CronExpression.EVERY_HOUR)
  async handleExpiresKey() {
    const now = new Date();

    const result = await this.prisma.activationKey.updateMany({
      where: {
        status: 'USED',
        expiresAt: {
          lte: now,
        },
      },
      data: {
        status: 'EXPIRED',
      },
    });

    if (result.count > 0) {
      this.logger.log(`${result.count} clés d'activation expirées.`);
    }
  }

  async deleteTestKeys() {
    const result = await this.prisma.activationKey.deleteMany({
      where: {
        status: 'ACTIVE',
        activatedById: null,
        activatedAt: null,
      },
    });

    this.logger.log(`${result.count} clés de test supprimées.`);

    return {
      success: true,
      deleted: result.count,
    };
  }

  /*async getGenerationJobStatus(jobId: string) {
    const job = await this.activationQueue.getJob(jobId); 

    if (!job) { 
      throw new NotFoundException(`Le job de génération ${jobId} est introuvable.`); 
    } 

    const state = await job.getState(); 
    const progress = typeof job.progress === 'number' ? job.progress : 0; 

    return {
      jobId: job.id, 
      name: job.name, 
      status: state, 
      progress,
      failedReason: job.failedReason ?? null, 
      data: { 
        total: job.data.total, 
        batchSize: job.data.batchSize,  
      },
    } 
  }*/
}