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
