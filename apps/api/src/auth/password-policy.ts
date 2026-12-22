import { ApiError } from '../common/api-error';

/**
 * NIST SP 800-63B: length is the rule, not character classes. No trimming and
 * no Unicode normalisation — the bytes the user typed are the password.
 */
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Small local blocklist of the most used passwords. It is not a breach
 * database: phase 9 can add a k-anonymity check against a breach API.
 */
const COMMON_PASSWORDS = new Set([
  '1234567890', '12345678910', '0123456789', '1111111111', '0000000000',
  'password', 'password1', 'password12', 'password123', 'password1234',
  'passw0rd', 'p@ssw0rd', 'p@ssword', 'contraseña', 'contrasena',
  'qwertyuiop', 'qwerty1234', 'qwertyuiop1', 'asdfghjkl', 'zxcvbnm123',
  'iloveyou', 'iloveyou1', 'admin1234', 'administrator', 'welcome123',
  'letmein123', 'monkey1234', 'dragon1234', 'football1', 'baseball1',
  'sunshine1', 'princess1', 'trustno1', 'abc123456', 'abcd1234',
  'a1b2c3d4e5', '1q2w3e4r5t', '1qaz2wsx3e', 'zaq12wsxcde', 'qazwsxedc1',
  'google1234', 'facebook12', 'instagram1', 'linkedin12', 'twitter123',
  'chess12345', 'chessmaster', 'ajedrez123', 'shatria123', 'shatria2026',
  'starwars12', 'superman12', 'batman1234', 'pokemon123', 'minecraft1',
  'computer12', 'internet12', 'whatever12', 'nothing123', 'secret1234',
  'changeme12', 'default123', 'temporary1', 'welcome2024', 'welcome2025',
  'welcome2026', 'summer2024', 'summer2025', 'winter2024', 'spring2025',
]);

function lower(value: string): string {
  return value.toLocaleLowerCase('en-US');
}

/**
 * Return the password unchanged when it passes, otherwise throw 400 with a
 * clear code. `email` is optional: it catches "password equals my address".
 */
export function assertPasswordPolicy(password: unknown, email?: string | null): string {
  if (typeof password !== 'string') {
    throw new ApiError(400, 'invalid_password', 'Password is required.');
  }

  const length = Array.from(password).length;
  if (length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      400,
      'invalid_password',
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }
  if (length > MAX_PASSWORD_LENGTH) {
    throw new ApiError(
      400,
      'invalid_password',
      `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`,
    );
  }

  const normalised = lower(password);
  if (COMMON_PASSWORDS.has(normalised)) {
    throw new ApiError(400, 'weak_password', 'That password is too common. Choose another.');
  }

  if (email) {
    const address = lower(email.trim());
    const localPart = address.split('@')[0];
    if (normalised === address || (localPart.length >= 3 && normalised === localPart)) {
      throw new ApiError(400, 'weak_password', 'The password cannot be your email address.');
    }
  }

  return password;
}
