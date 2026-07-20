import { createHmac, timingSafeEqual } from 'crypto';

export const CALLBACK_SIGNATURE_HEADER = 'x-felexei-signature';

export function signPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifySignature(
  payload: string,
  secret: string,
  signature: string,
): boolean {
  if (!signature) {
    return false;
  }
  const expected = signPayload(payload, secret);
  const expectedBuffer = Buffer.from(expected, 'hex');
  let actualBuffer: Buffer;
  try {
    actualBuffer = Buffer.from(signature, 'hex');
  } catch {
    return false;
  }
  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }
  return timingSafeEqual(expectedBuffer, actualBuffer);
}
