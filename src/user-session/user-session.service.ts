import { Injectable, Logger  } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class UserSessionService {
    private readonly logger = new Logger(UserSessionService.name);
    constructor(private readonly prisma: PrismaService) {}

    async create (sessionId: string, userId: string, refreshTokenHash: string, refreshTokenExpiresAt: Date) {
        const createdUserSession = await this.prisma.userSession.create({
            data: {
                id: sessionId,
                userId: userId,
                refreshTokenHash: refreshTokenHash,
                expiresAt: refreshTokenExpiresAt
            }
        })

        return createdUserSession;
    }

    async update (id: string, revokedAt: Date) {
        return await this.prisma.userSession.update({
            where: { id },
            data: {
                revokedAt
            }
        })
    }

    @Cron(CronExpression.EVERY_DAY_AT_9AM)
    async purgeOldSessions() {
        const now = new Date();
        const revokedBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);

        const { count } = await this.prisma.userSession.deleteMany({
            where: {
                OR: [
                    { expiresAt: { lt: now } },
                    { revokedAt: { lt: revokedBefore } },
                ],
            },
        });

        this.logger.log(`Purge des sessions : ${count} supprimée(s).`);
    }
}
