import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationType } from 'src/generated/prisma/client';

@Injectable()
export class AdminNotificationsService {
  private readonly logger = new Logger(AdminNotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createNotification(
    type: NotificationType,
    title: string,
    message: string,
    metadata?: any,
  ) {
    try {
      await this.prisma.adminNotification.create({
        data: {
          type,
          title,
          message,
          metadata: metadata || {},
        },
      });
      this.logger.log(`Notification admin créée : ${title}`);
    } catch (error) {
      this.logger.error("Erreur lors de la création de la notification admin", error);
    }
  }

  async getNotifications() {
    return this.prisma.adminNotification.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getUnreadCount() {
    return this.prisma.adminNotification.count({
      where: { isRead: false },
    });
  }

  async markAsRead(id: string) {
    return this.prisma.adminNotification.update({
      where: { id },
      data: { isRead: true },
    });
  }

  async markAllAsRead() {
    return this.prisma.adminNotification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
  }
}