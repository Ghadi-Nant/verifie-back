import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';

import { PrismaService } from 'src/prisma/prisma.service';
import { CreateKeyDto } from './dto/create-key.dto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { KeyStatus } from 'src/generated/prisma/client';

import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ListKeysDto } from './dto/list-keys.dto';
import { Prisma } from 'src/generated/prisma/client';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,

    @InjectQueue('activation-keys')
    private readonly activationQueue: Queue,
  ) { }

  private readonly BATCH_SIZE = 10;
  private readonly TOTAL_KEYS_TO_GENERATE = 20;

  private readonly logger = new Logger(AdminService.name)

  async createActivationKey(adminId: string) {
    const admin = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { 
        id: true,
        userRole: true,
      },
    });

    if (!admin || !['ADMIN', 'SUPER_ADMIN'].includes(admin.userRole)) {
      throw new ForbiddenException(
        'Cet utilisateur ne possède pas de compte administrateur.',
      );
    }


    const job = await this.activationQueue.add(
      'generate-activation-keys',
      {
        createdBy: admin.id,
        total: this.TOTAL_KEYS_TO_GENERATE,
        batchSize: this.BATCH_SIZE,
      },
      {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: false,
        removeOnFail: false,
      },
    );

    this.logger.log(
      `Job de génération créé : ${job.id}`,
    );

    return {
      success: true,
      jobId: job.id,
      status: 'QUEUED',
      total: this.TOTAL_KEYS_TO_GENERATE,
      percentage: 0,
    };
  };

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

  async getGenerationJobStatus(jobId: string) {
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
  }
}