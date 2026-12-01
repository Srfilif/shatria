import { IsNumber, Max, Min, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(24)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  avatarId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  handle?: string;

  @IsOptional()
  @IsIn(['private', 'public'])
  profileVisibility?: 'private' | 'public';

  @IsOptional()
  @IsBoolean()
  leaderboardOptIn?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  bio?: string;
}

export class UpdateGameDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  accuracy?: number;
}
