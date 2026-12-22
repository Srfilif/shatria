import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthRateLimitGuard } from './rate-limit.guard';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';
import {
  ChangePasswordDto,
  EmailChangeDto,
  EmailOnlyDto,
  LoginDto,
  MfaCodeDto,
  MfaDisableDto,
  MfaLoginDto,
  MfaSetupDto,
  RecoveryCodesDto,
  RegisterDto,
  ResetPasswordDto,
  TokenDto,
} from './dto';
import { MfaService } from './mfa.service';
import { sessionMeta } from './request-meta';
import { SessionGuard } from './session.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
  ) {}

  /** Creates a pending account and emails a verification link. No session. */
  @Post('register')
  @UseGuards(AuthRateLimitGuard)
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, sessionMeta(req));
    if ('mfaRequired' in result) return result;
    this.auth.setSessionCookie(res, result.session.token, result.session.expiresAt);
    return result.payload;
  }

  /** Completes a password sign-in that answered `{ mfaRequired: true }`. */
  @Post('login/mfa')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  async loginMfa(
    @Body() dto: MfaLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, payload } = await this.auth.verifyMfaLogin(dto, sessionMeta(req));
    this.auth.setSessionCookie(res, session.token, session.expiresAt);
    return payload;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    const existing = await this.auth.authenticate(req);
    await this.auth.logout(existing?.tokenHash ?? null);
    this.auth.clearSessionCookie(res);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() dto: TokenDto) {
    return this.auth.verifyEmail(dto.token);
  }

  /** Generic answer: never says whether the address has an account. */
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  resendVerification(@Body() dto: EmailOnlyDto) {
    return this.auth.resendVerification(dto.email);
  }

  /** Generic answer: never says whether the address has an account. */
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  forgotPassword(@Body() dto: EmailOnlyDto) {
    return this.auth.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  /** Requires the current password: it is the reauthentication step. */
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  changePassword(@Req() req: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(req.auth.userId, req.auth.tokenHash, dto);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthenticatedRequest) {
    return this.auth.me(req.auth.userId);
  }

  /** Sends a confirmation link to the new address. Nothing changes yet. */
  @Post('email/change')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, AuthRateLimitGuard)
  requestEmailChange(
    @Req() req: AuthenticatedRequest,
    @Body() dto: EmailChangeDto,
  ) {
    return this.auth.requestEmailChange(req.auth.userId, dto, sessionMeta(req));
  }

  /** Opens the link sent to the new address. Closes every session. */
  @Post('email/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  confirmEmailChange(@Body() dto: TokenDto) {
    return this.auth.confirmEmailChange(dto.token);
  }

  /** Devices with an open session. The token hash never leaves the server. */
  @Get('sessions')
  @UseGuards(SessionGuard)
  sessions(@Req() req: AuthenticatedRequest) {
    return this.auth.listSessions(req.auth.userId, req.auth.tokenHash);
  }

  @Delete('sessions/:id')
  @UseGuards(SessionGuard)
  revokeSession(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.auth.revokeSession(req.auth.userId, id);
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  revokeOtherSessions(@Req() req: AuthenticatedRequest) {
    return this.auth.revokeOtherSessions(req.auth.userId, req.auth.tokenHash);
  }

  @Get('mfa')
  @UseGuards(SessionGuard)
  mfaStatus(@Req() req: AuthenticatedRequest) {
    return this.mfa.status(req.auth.userId);
  }

  /** Requires the password: a stolen cookie cannot enrol a new device. */
  @Post('mfa/setup')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  startMfaSetup(@Req() req: AuthenticatedRequest, @Body() dto: MfaSetupDto) {
    return this.mfa.startSetup(req.auth.userId, dto.password);
  }

  @Post('mfa/enable')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  enableMfa(@Req() req: AuthenticatedRequest, @Body() dto: MfaCodeDto) {
    return this.mfa.enable(req.auth.userId, dto.code);
  }

  @Post('mfa/disable')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  disableMfa(@Req() req: AuthenticatedRequest, @Body() dto: MfaDisableDto) {
    return this.mfa.disable(req.auth.userId, { password: dto.password, code: dto.code });
  }

  @Post('mfa/recovery-codes')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  regenerateRecoveryCodes(@Req() req: AuthenticatedRequest, @Body() dto: RecoveryCodesDto) {
    return this.mfa.regenerateRecoveryCodes(req.auth.userId, dto.password);
  }
}
