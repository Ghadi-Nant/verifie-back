import { Controller, Post, Body, UploadedFile, UseInterceptors, Req, UseGuards, Get, Param } from '@nestjs/common';
import { AnalysisService } from './analysis.service';
import { CreateAnalysisDto } from './dto/create-analysis.dto';
import { Request } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreateImageAnalysisDto } from './dto/create-image-analysis.dto';
import { CreateLinkAnalysisDto } from './dto/create-link.dto';
import { CreatePaymentAnalysisDto } from './dto/create-paiement.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { AnalysisType } from 'src/generated/prisma/enums';
import { Throttle } from '@nestjs/throttler';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}


@Controller('analysis')
@UseGuards(JwtAuthGuard)
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Get('check/:type')
  async checkAccess(
    @Param('type') type: AnalysisType,
    @Req() req: AuthenticatedRequest,
  ) {
    console.log('Verification acces type: ', type)
    await this.analysisService.authorizeAnalysis(req.user.id, type);
    return { allowed: true };
  }

  //endpoint pour message
  @Post('message')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 messages/minute
  create(@Body() createAnalysisDto: CreateAnalysisDto, @Req() req: AuthenticatedRequest) {
    return this.analysisService.create(createAnalysisDto, req.user.id);
  }

  @Get(':id')
  async getAnalysisById(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.analysisService.findById(id, req.user.id);
  }

  //endpoint pour image
  @Post('image')
  @Throttle({ default: { limit: 2, ttl: 60000 } }) // 2 images/minute
  @UseInterceptors(
  FileInterceptor('image', {
    limits: {
      fileSize: 5 * 1024 * 1024,
    },
  }))
  createImage(@UploadedFile() file: any, @Body() dto: CreateImageAnalysisDto, @Req() req: AuthenticatedRequest,) {
    return this.analysisService.createImage(dto, file, req.user.id);
  }

  //endpoint pour le lien
  @Post('link')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 liens/minute
  createLink(
    @Body() dto: CreateLinkAnalysisDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.analysisService.createLink(dto, req.user.id);
  }

  //endpoint pour paiement
  @Post('payment')
  @Throttle({ default: { limit: 2, ttl: 60000 } }) // 2 paiements/minute
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    }),
  )
  createPayment(
    @UploadedFile() file: any,
    @Body() dto: CreatePaymentAnalysisDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.analysisService.createPayment(dto, file, req.user.id);
  }

}
