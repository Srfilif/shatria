import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { SessionGuard } from '../auth/session.guard';
import { FriendsService } from './friends.service';

@Controller('friends')
@UseGuards(SessionGuard)
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.friends.list(req.auth.userId);
  }

  @Get('search')
  search(@Req() req: AuthenticatedRequest, @Query('q') q?: string) {
    return this.friends.search(req.auth.userId, q ?? '');
  }

  @Get('leaderboard')
  leaderboard(@Req() req: AuthenticatedRequest, @Query('category') category?: string) {
    return this.friends.leaderboard(req.auth.userId, category);
  }

  @Post('requests')
  request(@Req() req: AuthenticatedRequest, @Body() body: { handle?: string }) {
    return this.friends.request(req.auth.userId, typeof body?.handle === 'string' ? body.handle : '');
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.friends.accept(req.auth.userId, id);
  }

  @Post(':id/challenge')
  challenge(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { color?: string; baseSec?: number; incSec?: number; rated?: boolean },
  ) {
    return this.friends.challenge(req.auth.userId, id, body ?? {});
  }

  @Post(':id/block')
  @HttpCode(200)
  block(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.friends.block(req.auth.userId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.friends.remove(req.auth.userId, id);
  }
}
