import { Controller, Get, Param, Delete, UseGuards, Query, Req } from '@nestjs/common';
import { HistoryService } from './history.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { ListHistoryDto } from './dto/list-history.dto';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@Controller('history')
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  getAllHistory(@Query() query: ListHistoryDto) {
    return this.historyService.getAllHistory(query);
  }

  @Get('stats-history')
  @UseGuards(JwtAuthGuard)
  async getStatsAndHistory(@Req() req: AuthenticatedRequest) {
    const data = await this.historyService.getUserStatsAndRecentHistory(req.user.id);
    return { success: true, data };
  }

  @Get(':deviceId')
  GetHistory (@Param('deviceId') deviceId: string) {
    return this.historyService.getHistory(deviceId)
  }

  @Delete(':deviceId')
  DeleteHistory (@Param('deviceId') deviceId: string) {
    return this.historyService.deleteHistory(deviceId)
  }

  @Delete()
  DeleteAllHistory () {
    return this.historyService.deleteAllHistory()
  }
}
