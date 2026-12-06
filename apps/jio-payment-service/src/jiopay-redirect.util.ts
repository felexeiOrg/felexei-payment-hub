export type JiopayInitiateSaleResponse = {
  responseCode?: string | null;
  merchantId?: string | null;
  aggregatorID?: string | null;
  merchantTxnNo?: string | null;
  redirectURI?: string | null;
  showOTPCapturePage?: string | null;
  generateOTPURI?: string | null;
  verifyOTPURI?: string | null;
  authorizeURI?: string | null;
  tranCtx?: string | null;
  secureHash?: string | null;
};

export class JiopayRedirectError extends Error {
  constructor(
    public readonly responseCode: string,
    public readonly merchantTxnNo: string,
    detail: string,
  ) {
    super(
      `JioPay initiateSale ${detail} (responseCode=${responseCode}, merchantTxnNo=${merchantTxnNo})`,
    );
    this.name = 'JiopayRedirectError';
  }
}

/**
 * Overwrites `redirectURI` with `<redirectURI>?tranCtx=<tranCtx>`.
 * Idempotent if `tranCtx` is already on the URL. Does not add any other field.
 */
export function applyTranCtxToRedirectUri<T extends JiopayInitiateSaleResponse>(
  res: T,
): T {
  const responseCode = String(res.responseCode ?? '').trim() || 'unknown';
  const merchantTxnNo = String(res.merchantTxnNo ?? '').trim() || 'unknown';

  if (responseCode !== 'R1000') {
    throw new JiopayRedirectError(
      responseCode,
      merchantTxnNo,
      'cannot build customer redirect',
    );
  }

  const redirectURI =
    typeof res.redirectURI === 'string' ? res.redirectURI.trim() : '';
  const tranCtx = typeof res.tranCtx === 'string' ? res.tranCtx.trim() : '';
  if (!redirectURI || !tranCtx) {
    throw new JiopayRedirectError(
      responseCode,
      merchantTxnNo,
      'missing redirectURI or tranCtx',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(redirectURI);
  } catch {
    throw new JiopayRedirectError(
      responseCode,
      merchantTxnNo,
      'invalid redirectURI',
    );
  }

  if (parsed.searchParams.has('tranCtx')) {
    res.redirectURI = redirectURI;
    return res;
  }

  parsed.searchParams.set('tranCtx', tranCtx);
  res.redirectURI = parsed.toString();
  return res;
}
