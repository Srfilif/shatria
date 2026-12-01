import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { LeaderboardController } from './leaderboard.controller';

@Module({
  imports: [AuthModule],
  controllers: [AccountController, LeaderboardController],
  providers: [AccountService],
})
export class AccountModule {}
