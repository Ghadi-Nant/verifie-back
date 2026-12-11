import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ForgotPassword } from './dto/forgot-password';
import { ResetPassword } from './dto/reset-password';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import {
  REFRESH_COOKIE,
  REFRESH_TTL_MS,
  refreshCookieOptions,
} from './auth.constants';

const STRICT = { default: { limit: 5, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(LocalAuthGuard)
  async login(
    @Req() req: Request & { user: any },
    @Body() _loginDto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(req.user);

    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      ...refreshCookieOptions(),
      maxAge: REFRESH_TTL_MS,
    });

    // On garde refreshToken dans le body : le mobile en a besoin.
    return result;
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Body() refreshDto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const fromBody = refreshDto?.refreshToken;
    const refreshToken = fromBody ?? req.cookies?.[REFRESH_COOKIE];

    const result = await this.authService.refresh(refreshToken);

    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      ...refreshCookieOptions(),
      maxAge: REFRESH_TTL_MS,
    });

    // Web (cookie httpOnly) : inutile d'exposer le refresh token au JS.
    // Mobile (token dans le body) : on le renvoie, il en a besoin.
    if (!fromBody) {
      const { refreshToken: _omit, ...webResult } = result;
      return webResult;
    }

    return result;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: Request & { user: any }) {
    return req.user;
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: Request,
    @Body() refreshDto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken =
      refreshDto?.refreshToken ?? req.cookies?.[REFRESH_COOKIE];

    const result = await this.authService.logout(refreshToken);

    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());

    return result;
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body() dto: ForgotPassword) {
    return this.authService.forgotPassword(dto);
  }

  @Post('verify-otp')
  VerifyOtp(@Body() body: { email: string; code: string }) {
    console.log("email et code otp recu :", body)
    const email = body.email;
    const otpCode = body.code;
    return this.authService.verifyOtp({email, otpCode})
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPassword) {
    return this.authService.resetPassword(dto);
  }
}