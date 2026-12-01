import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ExerciseDto, GameDto, ImportProgressDto, LessonDto, TacticDto } from './dto';
import { ProgressService } from './progress.service';

@Controller('progress')
@UseGuards(SessionGuard)
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  @Get()
  snapshot(@Req() req: AuthenticatedRequest) {
    return this.progress.snapshot(req.auth.userId);
  }

  @Post('lesson')
  lesson(@Req() req: AuthenticatedRequest, @Body() dto: LessonDto) {
    return this.progress.completeLesson(req.auth.userId, dto);
  }

  @Post('exercise')
  exercise(@Req() req: AuthenticatedRequest, @Body() dto: ExerciseDto) {
    return this.progress.recordExercise(req.auth.userId, dto);
  }

  @Post('tactic')
  tactic(@Req() req: AuthenticatedRequest, @Body() dto: TacticDto) {
    return this.progress.recordTactic(req.auth.userId, dto);
  }

  @Post('game')
  game(@Req() req: AuthenticatedRequest, @Body() dto: GameDto) {
    return this.progress.recordGame(req.auth.userId, dto);
  }

  @Post('import')
  @HttpCode(200)
  importProgress(@Req() req: AuthenticatedRequest, @Body() dto: ImportProgressDto) {
    return this.progress.importProgress(req.auth.userId, dto);
  }
}
