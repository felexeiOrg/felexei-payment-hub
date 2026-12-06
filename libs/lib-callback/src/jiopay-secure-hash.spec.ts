import { hashJiopayFields, verifyJiopaySecureHash } from './jiopay-secure-hash';

describe('jiopay-secure-hash', () => {
  const secret = 'test-secret';

  it('verifies a hash computed over all fields except secureHash', () => {
    const payload: Record<string, unknown> = {
      amount: '100.00',
      merchantId: 'JP1',
      responseCode: '0000',
    };
    payload.secureHash = hashJiopayFields(payload, secret);

    expect(verifyJiopaySecureHash(payload, secret)).toBe(true);
    expect(verifyJiopaySecureHash(payload, 'other')).toBe(false);
  });
});
