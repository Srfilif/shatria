import { Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { SessionGuard } from '../auth/session.guard';
import { RoomsService } from './rooms.service';

@Controller('rooms')
@UseGuards(SessionGuard)
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() body: { color?: string; baseSec?: number; incSec?: number; rated?: boolean }) {
    return this.rooms.create(req.auth.userId, body ?? {});
  }

  @Get('mine')
  mine(@Req() req: AuthenticatedRequest) {
    return this.rooms.mine(req.auth.userId);
  }

  @Get(':code')
  get(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.get(code, req.auth.userId);
  }

  /** Server-Sent Events: the room state on connect and after every change. */
  @Get(':code/events')
  async events(@Req() req: AuthenticatedRequest, @Param('code') code: string, @Res() res: Response) {
    await this.rooms.subscribe(code, req.auth.userId, res);
  }

  @Post(':code/join')
  @HttpCode(200)
  join(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.join(code, req.auth.userId);
  }

  @Post(':code/move')
  @HttpCode(200)
  move(@Req() req: AuthenticatedRequest, @Param('code') code: string, @Body() body: { uci?: string; ply?: number }) {
    const uci = typeof body?.uci === 'string' ? body.uci.trim().toLowerCase() : '';
    return this.rooms.move(code, req.auth.userId, uci, typeof body?.ply === 'number' ? body.ply : undefined);
  }

  @Post(':code/resign')
  @HttpCode(200)
  resign(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.resign(code, req.auth.userId);
  }

  @Post(':code/abort')
  @HttpCode(200)
  abort(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.abort(code, req.auth.userId);
  }

  @Post(':code/draw')
  @HttpCode(200)
  offerDraw(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.offerDraw(code, req.auth.userId);
  }

  @Post(':code/draw/accept')
  @HttpCode(200)
  acceptDraw(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.answerDraw(code, req.auth.userId, true);
  }

  @Post(':code/draw/decline')
  @HttpCode(200)
  declineDraw(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.rooms.answerDraw(code, req.auth.userId, false);
  }
}
