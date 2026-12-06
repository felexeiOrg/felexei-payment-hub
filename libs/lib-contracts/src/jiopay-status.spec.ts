import { mapJiopayPaymentStatus } from './jiopay-status';

describe('mapJiopayPaymentStatus', () => {
  it('maps 0000 to SUCCESS', () => {
    expect(mapJiopayPaymentStatus('0000')).toBe('SUCCESS');
  });

  it('maps pending codes instead of FAILED', () => {
    expect(mapJiopayPaymentStatus('PENDING')).toBe('PENDING');
    expect(mapJiopayPaymentStatus('0001')).toBe('PENDING');
    expect(mapJiopayPaymentStatus('')).toBe('PENDING');
  });

  it('maps other codes to FAILED', () => {
    expect(mapJiopayPaymentStatus('1005')).toBe('FAILED');
    expect(mapJiopayPaymentStatus('E999')).toBe('FAILED');
  });
});
