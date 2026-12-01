import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { AccountService } from './account.service';
import { UpdateGameDto, UpdateProfileDto } from './dto';

@Controller('account')
@UseGuards(SessionGuard)
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('games')
  games(@Req() req: AuthenticatedRequest, @Query('limit') limit?: string) {
    return this.account.games(req.auth.userId, limit);
  }

  @Patch('games/:id')
  updateGame(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateGameDto) {
    return this.account.updateGame(req.auth.userId, id, dto);
  }

  @Delete('games/:id')
  @HttpCode(204)
  async deleteGame(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.account.deleteGame(req.auth.userId, id);
  }

  @Post('games/:id/share')
  shareGame(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.account.shareGame(req.auth.userId, id);
  }

  @Delete('games/:id/share')
  @HttpCode(204)
  async unshareGame(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.account.unshareGame(req.auth.userId, id);
  }

  @Get('ledger')
  ledger(@Req() req: AuthenticatedRequest, @Query('limit') limit?: string) {
    return this.account.ledger(req.auth.userId, limit);
  }

  @Patch('profile')
  updateProfile(@Req() req: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    return this.account.updateProfile(req.auth.userId, dto);
  }
}
