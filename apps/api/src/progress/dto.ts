import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class LessonDto {
  @IsString()
  @MaxLength(80)
  lessonId: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99)
  levelId?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  score?: number;
}

export class ExerciseDto {
  @IsString()
  @MaxLength(120)
  exerciseKey: string;

  @IsOptional()
  @IsBoolean()
  correct?: boolean;
}

export class TacticDto {
  @IsString()
  @MaxLength(80)
  puzzleId: string;

  @IsOptional()
  @IsNumber()
  @Min(400)
  @Max(2800)
  rating?: number;

  @IsOptional()
  @IsBoolean()
  solved?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(3_600_000)
  timeMs?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  hintsUsed?: number;
}

export class GameDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  gameId?: string;

  @IsString()
  outcome: string;

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(600)
  moves?: number;

  @IsOptional()
  @IsString()
  playerColor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  opponent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  botId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  accuracy?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200_000)
  pgn?: string;
}

export class ImportProgressDto {
  @IsOptional()
  @IsArray()
  lessons?: unknown[];

  @IsOptional()
  @IsArray()
  exercises?: unknown[];
}
