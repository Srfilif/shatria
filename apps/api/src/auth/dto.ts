import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @MaxLength(200)
  email: string;

  @IsString()
  @MinLength(8, { message: 'password must be at least 8 characters.' })
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  displayName?: string;
}

export class LoginDto {
  @IsString()
  @MaxLength(200)
  email: string;

  @IsString()
  @MinLength(1, { message: 'password is required.' })
  @MaxLength(128)
  password: string;
}
