import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const PREFIX = 'enc:v1:';

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY?.trim();
  if (!key) {
    throw new Error('ENCRYPTION_KEY is required to store vendor credentials');
  }
  return key;
}

/** Encrypt plaintext with AES-256-GCM. Returns `enc:v1:<ivHex>:<tagHex>:<cipherHex>`. */
export function encryptSecret(plaintext: string): string {
  if (!plaintext) {
    return plaintext;
  }
  if (plaintext.startsWith(PREFIX)) {
    return plaintext;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(getEncryptionKey()), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypt value produced by encryptSecret. Passes through legacy plaintext. */
export function decryptSecret(value: string | undefined | null): string | undefined {
  if (value == null || value === '') {
    return value ?? undefined;
  }
  if (!value.startsWith(PREFIX)) {
    return value;
  }
  const parts = value.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = createDecipheriv(
    'aes-256-gcm',
    deriveKey(getEncryptionKey()),
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
