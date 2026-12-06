export type JiopayPaymentStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

const SUCCESS_CODES = new Set(['0000', '00', 'SUCCESS']);
const PENDING_CODES = new Set([
  '',
  'PENDING',
  'INITIATED',
  'PENDING_CUSTOMER_AUTH',
  'PROCESSING',
  'INPROGRESS',
  'IN_PROGRESS',
  '0001',
  '0002',
  '1001',
]);

export function mapJiopayPaymentStatus(
  responseCode: string | undefined | null,
): JiopayPaymentStatus {
  const code = String(responseCode ?? '')
    .trim()
    .toUpperCase();
  if (SUCCESS_CODES.has(code)) {
    return 'SUCCESS';
  }
  if (PENDING_CODES.has(code)) {
    return 'PENDING';
  }
  return 'FAILED';
}
