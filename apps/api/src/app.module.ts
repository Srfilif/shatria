import { Module } from '@nestjs/common';
import { AccountModule } from './account/account.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { RoomsModule } from './rooms/rooms.module';
import { ProgressModule } from './progress/progress.module';
import { ShopModule } from './shop/shop.module';
import { SocialModule } from './social/social.module';

@Module({
  imports: [PrismaModule, AuthModule, AdminModule, AccountModule, ProgressModule, ShopModule, SocialModule, RoomsModule],
  controllers: [HealthController],
})
export class AppModule {}
