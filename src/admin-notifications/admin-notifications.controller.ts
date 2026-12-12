import { Controller, Get, Patch, Param } from '@nestjs/common';
import { AdminNotificationsService } from './admin-notifications.service';

@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notificationService: AdminNotificationsService) {}

  @Get()
  async getNotifications() {
    return this.notificationService.getNotifications();
  }

  @Get('unread-count')
  async getUnreadCount() {
    return { count: await this.notificationService.getUnreadCount() };
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string) {
    return this.notificationService.markAsRead(id);
  }

  @Patch('read-all')
  async markAllAsRead() {
    return this.notificationService.markAllAsRead();
  }
}