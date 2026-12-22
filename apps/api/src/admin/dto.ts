import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { MIN_PASSWORD_LENGTH } from '../auth/password-policy';

export class UpdateUserDto {
  @IsOptional()
  @IsIn(['learner', 'user', 'admin', 'super_admin'])
  role?: 'learner' | 'user' | 'admin' | 'super_admin';

  @IsOptional()
  @IsBoolean()
  disabled?: boolean;
}

export class SetPasswordDto {
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(128)
  password: string;
}
