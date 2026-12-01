import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ShopItemDto } from './dto';
import { ShopService } from './shop.service';

@Controller('shop')
@UseGuards(SessionGuard)
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.shop.list(req.auth.userId);
  }

  @Post('purchase')
  purchase(@Req() req: AuthenticatedRequest, @Body() dto: ShopItemDto) {
    return this.shop.purchase(req.auth.userId, dto.itemId);
  }

  @Post('equip')
  @HttpCode(HttpStatus.OK)
  equip(@Req() req: AuthenticatedRequest, @Body() dto: ShopItemDto) {
    return this.shop.equip(req.auth.userId, dto.itemId);
  }
}
