import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const SCRYPT_LOG_N = 14;
const SCRYPT_OPTIONS: ScryptOptions = {
  N: 2 ** SCRYPT_LOG_N,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
};
const KEY_LENGTH = 64;
const HASH_VERSION = 'scrypt$v1';
const PARAMS = `ln=${SCRYPT_LOG_N},r=${SCRYPT_OPTIONS.r},p=${SCRYPT_OPTIONS.p}`;
const DUMMY_SALT = 'tim-missing-user-password-check';

// A small denylist of common 12+ character passwords / patterns that clear the
// length floor but are trivially guessable. This is a lightweight guard, not a
// substitute for a full strength estimator — a future hardening should add a
// breached-password (k-anonymity) lookup or a zxcvbn-style estimator. Compared
// case-insensitively against the trimmed password.
const COMMON_WEAK_PASSWORDS = new Set([
  'password1234',
  'password12345',
  'passwordpassword',
  'password123456',
  '123456789012',
  '1234567890123',
  '1234567890123456',
  'qwertyuiop12',
  'qwertyuiop123',
  'qwerty123456',
  'iloveyou1234',
  'letmein12345',
  'welcome123456',
  'changeme1234',
  'administrator',
  'admin1234567',
]);

export function passwordPolicyError(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`;
  }
  if (password.trim().length < PASSWORD_MIN_LENGTH) {
    return 'Password needs at least 12 non-space characters.';
  }
  // Reject extremely low-variety passwords (e.g. "aaaaaaaaaaaa", "ababab...").
  // A handful of distinct characters across 12+ positions is a near-trivial
  // brute-force target regardless of length.
  if (new Set(password).size < 5) {
    return 'Password is too repetitive. Use a wider mix of characters.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return 'That password is too common. Choose something harder to guess.';
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const policyError = passwordPolicyError(password);
  if (policyError) {
    throw new Error(policyError);
  }
  const salt = randomBytes(16).toString('base64url');
  const hash = await derive(password, salt);
  return `${HASH_VERSION}$${PARAMS}$${salt}$${hash.toString('base64url')}`;
}

export async function verifyPassword(
  password: string,
  encodedHash: string | null | undefined,
): Promise<boolean> {
  const parsed = parsePasswordHash(encodedHash);
  if (!parsed) return false;
  const actual = await derive(password, parsed.salt);
  if (actual.length !== parsed.hash.length) return false;
  return timingSafeEqual(actual, parsed.hash);
}

export async function burnPasswordHash(password: string): Promise<void> {
  await derive(password.slice(0, PASSWORD_MAX_LENGTH), DUMMY_SALT);
}

async function derive(password: string, salt: string): Promise<Buffer> {
  return scryptAsync(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
}

function parsePasswordHash(
  encodedHash: string | null | undefined,
): { salt: string; hash: Buffer } | null {
  if (!encodedHash) return null;
  const parts = encodedHash.split('$');
  if (parts.length !== 5) return null;
  const algorithm = parts[0]!;
  const version = parts[1]!;
  const params = parts[2]!;
  const salt = parts[3]!;
  const hashEncoded = parts[4]!;
  if (`${algorithm}$${version}` !== HASH_VERSION) return null;
  if (params !== PARAMS) return null;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(salt)) return null;
  try {
    const hash = Buffer.from(hashEncoded, 'base64url');
    if (hash.length !== KEY_LENGTH) return null;
    return { salt, hash };
  } catch {
    return null;
  }
}
