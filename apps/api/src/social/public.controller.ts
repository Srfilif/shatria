import { Controller, Get, Param } from '@nestjs/common';
import { PublicService } from './public.service';

@Controller('public')
export class PublicController {
  constructor(private readonly publicProfiles: PublicService) {}

  @Get('games/:token')
  game(@Param('token') token: string) {
    return this.publicProfiles.sharedGame(token);
  }

  @Get('profiles/:handle')
  profile(@Param('handle') handle: string) {
    return this.publicProfiles.profile(handle);
  }
}
