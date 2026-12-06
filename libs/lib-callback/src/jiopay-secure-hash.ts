import { createHmac } from 'crypto';

export function hashJiopayFields(
  params: Record<string, unknown>,
  secretKey: string,
): string {
  const sortedEntries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => [key, String(value)] as [string, string])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const valueString = sortedEntries.map(([, value]) => value).join('');
  return createHmac('sha256', secretKey).update(valueString, 'utf8').digest('hex');
}

export function verifyJiopaySecureHash(
  payload: Record<string, unknown>,
  secretKey: string,
): boolean {
  const received = String(payload.secureHash ?? '').trim().toLowerCase();
  if (!received || !secretKey) {
    return false;
  }
  const fields = { ...payload };
  delete fields.secureHash;
  const expected = hashJiopayFields(fields, secretKey);
  return received === expected.toLowerCase();
}
