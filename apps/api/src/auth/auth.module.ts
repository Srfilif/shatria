import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { AuthController } from './auth.controller';
import { AuthRateLimitGuard } from './rate-limit.guard';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { PermissionsGuard } from './permissions.guard';
import { RbacService } from './rbac.service';
import { SessionGuard } from './session.guard';

@Module({
  imports: [MailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    MfaService,
    RbacService,
    SessionGuard,
    PermissionsGuard,
    AuthRateLimitGuard,
  ],
  exports: [AuthService, MfaService, RbacService, SessionGuard, PermissionsGuard],
})
export class AuthModule {}
