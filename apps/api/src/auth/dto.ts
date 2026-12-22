import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { MIN_PASSWORD_LENGTH } from './password-policy';

const PASSWORD_MIN_MESSAGE = `password must be at least ${MIN_PASSWORD_LENGTH} characters.`;

export class RegisterDto {
  @IsString()
  @MaxLength(200)
  email: string;

  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH, { message: PASSWORD_MIN_MESSAGE })
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  displayName?: string;
}

export class LoginDto {
  /** Email or handle. Kept for the existing client contract. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  email?: string;

  /** Same as `email`; new clients send this name. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  identifier?: string;

  @IsString()
  @MinLength(1, { message: 'password is required.' })
  @MaxLength(128)
  password: string;
}

export class EmailOnlyDto {
  @IsString()
  @MaxLength(200)
  email: string;
}

export class TokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(128)
  token: string;
}

export class ResetPasswordDto extends TokenDto {
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH, { message: PASSWORD_MIN_MESSAGE })
  @MaxLength(128)
  password: string;
}

export class PasswordDto {
  @IsString()
  @MinLength(1, { message: 'password is required.' })
  @MaxLength(128)
  password: string;
}

/** Starting the TOTP enrolment asks for the password again. */
export class MfaSetupDto extends PasswordDto {}

/** Replacing recovery codes asks for the password again. */
export class RecoveryCodesDto extends PasswordDto {}

export class MfaCodeDto {
  @IsString()
  @MinLength(6)
  @MaxLength(20)
  code: string;
}

/** Turning the second factor off needs both proofs. */
export class MfaDisableDto extends PasswordDto {
  @IsString()
  @MinLength(6)
  @MaxLength(20)
  code: string;
}

/** Completes a password sign-in that answered `mfaRequired`. */
export class MfaLoginDto {
  @IsString()
  @MinLength(20)
  @MaxLength(128)
  challenge: string;

  @IsString()
  @MinLength(6)
  @MaxLength(20)
  code: string;
}

/** Asking for a new address: the password proves who is asking. */
export class EmailChangeDto {
  @IsString()
  @MaxLength(200)
  email: string;

  @IsString()
  @MinLength(1, { message: 'password is required.' })
  @MaxLength(128)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'currentPassword is required.' })
  @MaxLength(128)
  currentPassword: string;

  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH, { message: PASSWORD_MIN_MESSAGE })
  @MaxLength(128)
  newPassword: string;
}
