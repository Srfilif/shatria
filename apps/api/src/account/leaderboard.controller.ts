import { Controller, Get, Query } from '@nestjs/common';
import { AccountService } from './account.service';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly account: AccountService) {}

  @Get()
  leaderboard(@Query('category') category?: string) {
    return this.account.leaderboard(category);
  }
}
