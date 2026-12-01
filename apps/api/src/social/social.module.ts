import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RoomsModule } from '../rooms/rooms.module';
import { FriendsController } from './friends.controller';
import { FriendsService } from './friends.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  imports: [AuthModule, RoomsModule],
  controllers: [PublicController, FriendsController, NotificationsController],
  providers: [PublicService, FriendsService, NotificationsService],
})
export class SocialModule {}
