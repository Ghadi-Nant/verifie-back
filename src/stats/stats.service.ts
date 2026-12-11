
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

type Period = '7d' | '30d' | '12m';

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  // Dernières analyses
  async getRecentAnalyses() {
    const histories = await this.prisma.analysisLog.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        analysisType: true,
        riskLevel: true,
        confidence: true,
        createdAt: true,
      },
    });

    return histories.map((history) => ({
      id: history.id,
      type: history.analysisType,
      risk: history.riskLevel,
      confidence: history.confidence,
      date: history.createdAt,
    }));
  }

  // Statistiques des analyses
  async getAnalysesStats() {
    const [total, low, medium, high] = await Promise.all([
      this.prisma.analysisLog.count(),
      this.prisma.analysisLog.count({ where: { riskLevel: 'LOW' } }),
      this.prisma.analysisLog.count({ where: { riskLevel: 'MEDIUM' } }),
      this.prisma.analysisLog.count({ where: { riskLevel: 'HIGH' } }),
    ]);

    return [
      { type: 'TOTAL', value: total.toString() },
      { type: 'LOW', value: low.toString() },
      { type: 'MEDIUM', value: medium.toString() },
      { type: 'HIGH', value: high.toString() },
    ];
  }

  // Statistiques des clés
  async getKeyStats() {
    const [total, active, used, expired, revoked] = await Promise.all([
      this.prisma.activationKey.count(),
      this.prisma.activationKey.count({ where: { status: 'ACTIVE' } }),
      this.prisma.activationKey.count({ where: { status: 'USED' } }),
      this.prisma.activationKey.count({ where: { status: 'EXPIRED' } }),
      this.prisma.activationKey.count({ where: { status: 'REVOKED' } }),
    ]);

    return [
      { type: 'TOTAL', value: total.toString() },
      { type: 'ACTIVE', value: active.toString() },
      { type: 'USED', value: used.toString() },
      { type: 'EXPIRED', value: expired.toString() },
      { type: 'REVOKED', value: revoked.toString() },
    ];
  }

  // Statistiques globales
  async getGlobalStats() {
    const [totalKey, usedKey, expiredKey, activeKey, totalAnalyses] =
    await Promise.all([
      this.prisma.activationKey.count(),
      this.prisma.activationKey.count({ where: { status: 'USED' } }),
      this.prisma.activationKey.count({ where: { status: 'EXPIRED' } }),
      this.prisma.activationKey.count({ where: { status: 'ACTIVE' } }),
      this.prisma.analysisLog.count(),
    ]);

    const totalUsedKeys = usedKey + expiredKey;

    return [
      { type: 'TOTAL_KEY', value: totalKey.toString() },
      { type: 'USED_KEY', value: totalUsedKeys.toString() },
      { type: 'ACTIVE_KEY', value: activeKey.toString() },
      { type: 'TOTAL_ANALYSES', value: totalAnalyses.toString() },
    ];
  }

  // Évolution des analyses
  async getAnalysesEvolution(period: Period = '7d') {
    const now = new Date();
    const startDate = new Date(now);

    if (period === '7d') {
      startDate.setDate(startDate.getDate() - 6);
    } else if (period === '30d') {
      startDate.setDate(startDate.getDate() - 29);
    } else {
      startDate.setMonth(startDate.getMonth() - 11);
      startDate.setDate(1);
    }

    const rows = await this.prisma.$queryRaw<
      { date: Date; total: bigint }[]
    >`
      SELECT
        DATE_TRUNC(
          CASE WHEN ${period} = '12m' THEN 'month' ELSE 'day' END,
          "createdAt"
        ) AS date,
        COUNT(*) AS total
      FROM "analysis_logs"
      WHERE "createdAt" >= ${startDate}
      GROUP BY date
      ORDER BY date ASC
    `;

    return rows.map((row) => ({
      date: row.date,
      total: Number(row.total),
    }));
  }

  // Situation financière des clés
  async getFinancialStats() {
    const [total, used, expired, active, revoked] = await Promise.all([
      this.prisma.activationKey.count(),
      this.prisma.activationKey.count({ where: { status: 'USED' } }),
      this.prisma.activationKey.count({ where: { status: 'EXPIRED' } }),
      this.prisma.activationKey.count({ where: { status: 'ACTIVE' } }),
      this.prisma.activationKey.count({ where: { status: 'REVOKED' } }),
    ]);

    const paidKeys = used + expired;
    const pricePerKey = 2000;

    return {
      pricePerKey,
      totalKeys: total,
      usedKeys: paidKeys,
      activeKeys: active,
      expiredKeys: expired,
      revokedKeys: revoked,
      collectedAmount: paidKeys * pricePerKey,
      availableAmount: active * pricePerKey,
      totalValue: total * pricePerKey,
      collectionRate:
        paidKeys + active > 0
          ? Number(((paidKeys / (paidKeys + active)) * 100).toFixed(1))
          : 0,
    };
  }
}
