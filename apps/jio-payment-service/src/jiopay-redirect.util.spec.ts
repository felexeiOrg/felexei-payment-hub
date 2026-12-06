import {
  applyTranCtxToRedirectUri,
  JiopayRedirectError,
} from './jiopay-redirect.util';

const sample = {
  responseCode: 'R1000',
  merchantId: 'T_70002',
  aggregatorID: null as string | null,
  merchantTxnNo: 'Test4916110171',
  redirectURI: 'https://qa.jiopay.com/tsp/pg/api/v2/authRedirect',
  showOTPCapturePage: 'N',
  generateOTPURI: null as string | null,
  verifyOTPURI: null as string | null,
  authorizeURI: null as string | null,
  tranCtx: 'R02604615-4aeb-4fd2-a2b1-ec4de82baf51',
  secureHash: 'b30340decc3bbd5f9882813bad3405ee813d0ed7b53a136125685964a5e5cdc6',
};

describe('applyTranCtxToRedirectUri', () => {
  it('overwrites redirectURI with the Step 2 URL for the sample response', () => {
    const res = applyTranCtxToRedirectUri({ ...sample });
    expect(res.redirectURI).toBe(
      'https://qa.jiopay.com/tsp/pg/api/v2/authRedirect?tranCtx=R02604615-4aeb-4fd2-a2b1-ec4de82baf51',
    );
    expect(res.tranCtx).toBe('R02604615-4aeb-4fd2-a2b1-ec4de82baf51');
    expect(res).not.toHaveProperty('redirectUrl');
  });

  it('preserves an existing query string', () => {
    const res = applyTranCtxToRedirectUri({
      ...sample,
      redirectURI: 'https://qa.jiopay.com/tsp/pg/api/v2/authRedirect?a=1',
    });
    const parsed = new URL(res.redirectURI!);
    expect(parsed.searchParams.get('a')).toBe('1');
    expect(parsed.searchParams.get('tranCtx')).toBe(sample.tranCtx);
  });

  it('is idempotent when redirectURI already contains tranCtx', () => {
    const already =
      'https://qa.jiopay.com/tsp/pg/api/v2/authRedirect?tranCtx=R02604615-4aeb-4fd2-a2b1-ec4de82baf51';
    const res = applyTranCtxToRedirectUri({
      ...sample,
      redirectURI: already,
    });
    expect(res.redirectURI).toBe(already);
    expect(res.redirectURI?.match(/tranCtx=/g)).toHaveLength(1);
  });

  it('throws when responseCode is not R1000', () => {
    expect(() =>
      applyTranCtxToRedirectUri({
        ...sample,
        responseCode: 'R2000',
      }),
    ).toThrow(JiopayRedirectError);
    try {
      applyTranCtxToRedirectUri({ ...sample, responseCode: 'R2000' });
    } catch (error) {
      expect((error as Error).message).toContain('responseCode=R2000');
      expect((error as Error).message).toContain('merchantTxnNo=Test4916110171');
    }
  });

  it('throws when tranCtx is null or empty', () => {
    expect(() =>
      applyTranCtxToRedirectUri({ ...sample, tranCtx: null }),
    ).toThrow(JiopayRedirectError);
    expect(() =>
      applyTranCtxToRedirectUri({ ...sample, tranCtx: '  ' }),
    ).toThrow(JiopayRedirectError);
  });

  it('throws when redirectURI is null or empty', () => {
    expect(() =>
      applyTranCtxToRedirectUri({ ...sample, redirectURI: null }),
    ).toThrow(JiopayRedirectError);
    expect(() =>
      applyTranCtxToRedirectUri({ ...sample, redirectURI: '' }),
    ).toThrow(JiopayRedirectError);
  });

  it('does not add a redirectUrl key', () => {
    const res = applyTranCtxToRedirectUri({ ...sample });
    expect(Object.keys(res)).not.toContain('redirectUrl');
  });
});
