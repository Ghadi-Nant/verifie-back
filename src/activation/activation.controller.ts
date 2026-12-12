import { Controller, Get, Post, Body, Patch, Param, Delete, Req, UseGuards } from '@nestjs/common';
import { ActivationService } from './activation.service';
import { CreateActivationDto } from './dto/create-activation.dto';
import { UpdateActivationDto } from './dto/update-activation.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@Controller('activation')
@UseGuards(JwtAuthGuard)
export class ActivationController {
  constructor(private readonly activationService: ActivationService) {}

  @Post()
  activate(@Body() dto: CreateActivationDto, @Req() req: AuthenticatedRequest) {
    console.log('device and fingerprint: ', dto)
    return this.activationService.activate(dto, req.user.id);
  }

  @Get('status/:deviceIde')
  async checkStatus(@Param('deviceId') deviceId: string) {
    console.log('device and fingerprint: ', deviceId)
    return this.activationService.checkStatus(deviceId);
  }

  @Post('trigger-reminders')
  async triggerReminders() {
    return this.activationService.triggerManualReminders();
  }

}
