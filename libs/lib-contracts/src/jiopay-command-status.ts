/** JioPay POST /command STATUS — request envelope (not initiateSale R1000 / callback 0000). */
export const JIOPAY_STATUS_REQUEST_OK = '000';

/** Transaction-level success on /command STATUS. */
export const JIOPAY_STATUS_TXN_SUC = 'SUC';
export const JIOPAY_STATUS_TXN_SUCCESS_CODE = '0000';

export type JiopayCommandPaymentStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

export type JiopayCommandStatusMapResult =
  | {
      requestOk: false;
      paymentStatus: null;
      unknownTxnStatus: false;
    }
  | {
      requestOk: true;
      paymentStatus: JiopayCommandPaymentStatus;
      unknownTxnStatus: boolean;
    };

const FAILED_TXN_STATUS = new Set([
  'FAI',
  'FAIL',
  'FAL',
  'FAILED',
  'FAILURE',
  'REJ',
  'REJECTED',
]);

const PENDING_TXN_STATUS = new Set([
  'PEN',
  'PND',
  'PENDING',
  'INP',
  'INPROGRESS',
  'IN_PROGRESS',
  'PROCESSING',
  'INITIATED',
  'AUTH',
]);

export function isJiopayStatusRequestOk(
  responseCode: string | number | undefined | null,
): boolean {
  return String(responseCode ?? '').trim() === JIOPAY_STATUS_REQUEST_OK;
}

export function mapJiopayCommandStatus(payload: {
  responseCode?: string | number | null;
  txnStatus?: string | null;
  txnResponseCode?: string | number | null;
}): JiopayCommandStatusMapResult {
  if (!isJiopayStatusRequestOk(payload.responseCode)) {
    return {
      requestOk: false,
      paymentStatus: null,
      unknownTxnStatus: false,
    };
  }

  const txnStatus = String(payload.txnStatus ?? '')
    .trim()
    .toUpperCase();
  const txnResponseCode = String(payload.txnResponseCode ?? '').trim();

  if (
    txnStatus === JIOPAY_STATUS_TXN_SUC ||
    txnResponseCode === JIOPAY_STATUS_TXN_SUCCESS_CODE
  ) {
    return {
      requestOk: true,
      paymentStatus: 'SUCCESS',
      unknownTxnStatus: false,
    };
  }

  if (FAILED_TXN_STATUS.has(txnStatus)) {
    return {
      requestOk: true,
      paymentStatus: 'FAILED',
      unknownTxnStatus: false,
    };
  }

  if (PENDING_TXN_STATUS.has(txnStatus) || !txnStatus) {
    return {
      requestOk: true,
      paymentStatus: 'PENDING',
      unknownTxnStatus: false,
    };
  }

  return {
    requestOk: true,
    paymentStatus: 'PENDING',
    unknownTxnStatus: true,
  };
}
