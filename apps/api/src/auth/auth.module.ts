import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthRateLimitGuard } from './rate-limit.guard';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, AuthRateLimitGuard],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
