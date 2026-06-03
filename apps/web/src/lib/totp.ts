import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { authSecret } from './auth-secret';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_SECRET_BYTES = 20;
const TOTP_DIGITS = 6;
const TOTP_STEP_SECONDS = 30;
const ENCRYPTION_VERSION = 'v1';

export type TotpVerification = {
  counter: number;
};

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(TOTP_SECRET_BYTES));
}

export function formatTotpSecret(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
}

export function encryptTotpSecret(secret: string): string {
  const normalized = normalizeSecret(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', totpEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(normalized, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    ENCRYPTION_VERSION,
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.');
}

export function decryptTotpSecret(value: string): string | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const version = parts[0]!;
  const ivEncoded = parts[1]!;
  const tagEncoded = parts[2]!;
  const ciphertextEncoded = parts[3]!;
  if (version !== ENCRYPTION_VERSION) return null;
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      totpEncryptionKey(),
      Buffer.from(ivEncoded, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagEncoded, 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextEncoded, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    return normalizeSecret(plaintext);
  } catch {
    return null;
  }
}

export function totpCodeForCounter(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const msg = counterBuffer(counter);
  const digest = createHmac('sha1', key).update(msg).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  const code = binary % 10 ** TOTP_DIGITS;
  return code.toString().padStart(TOTP_DIGITS, '0');
}

export function verifyTotpCode(
  secret: string,
  code: string,
  options: {
    nowMs?: number;
    window?: number;
    minCounterExclusive?: number | null;
  } = {},
): TotpVerification | null {
  const normalizedCode = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalizedCode)) return null;

  const nowMs = options.nowMs ?? Date.now();
  const currentCounter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  const window = options.window ?? 1;
  const minCounterExclusive = options.minCounterExclusive ?? null;

  const deltas = [0];
  for (let i = 1; i <= window; i += 1) {
    deltas.push(-i, i);
  }

  for (const delta of deltas) {
    const counter = currentCounter + delta;
    if (counter < 0) continue;
    if (minCounterExclusive !== null && counter <= minCounterExclusive) {
      continue;
    }
    const expected = totpCodeForCounter(secret, counter);
    const a = Buffer.from(normalizedCode);
    const b = Buffer.from(expected);
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return { counter };
    }
  }
  return null;
}

export function buildOtpAuthUrl({
  email,
  secret,
  issuer = 'Sisul',
}: {
  email: string;
  secret: string;
  issuer?: string;
}): string {
  const normalizedSecret = normalizeSecret(secret);
  const label = `${issuer}:${email.trim().toLowerCase()}`;
  const params = new URLSearchParams({
    secret: normalizedSecret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

function totpEncryptionKey(): Buffer {
  return createHash('sha256')
    .update(authSecret())
    .update('tim:totp-secret:v1')
    .digest();
}

function normalizeSecret(secret: string): string {
  const normalized = secret.toUpperCase().replace(/[\s=]/g, '');
  if (!normalized || /[^A-Z2-7]/.test(normalized)) {
    throw new Error('Invalid TOTP secret');
  }
  return normalized;
}

function base32Encode(bytes: Buffer): string {
  let output = '';
  let value = 0;
  let bits = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32[(value << (5 - bits)) & 31]!;
  }
  return output;
}

function base32Decode(secret: string): Buffer {
  const normalized = normalizeSecret(secret);
  const bytes: number[] = [];
  let value = 0;
  let bits = 0;
  for (const char of normalized) {
    const idx = BASE32.indexOf(char);
    if (idx === -1) throw new Error('Invalid TOTP secret');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
      value &= (1 << bits) - 1;
    }
  }
  return Buffer.from(bytes);
}

function counterBuffer(counter: number): Buffer {
  const buf = Buffer.alloc(8);
  let value = BigInt(counter);
  for (let i = 7; i >= 0; i -= 1) {
    buf[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return buf;
}
