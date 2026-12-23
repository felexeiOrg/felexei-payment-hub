import { mapJiopayCommandStatus } from './jiopay-command-status';

const successfulRaw = {
  txnRespDescription: 'Transaction successful',
  secureHash: '447e',
  amount: '10.00',
  txnAuthID: '634182300479',
  txnResponseCode: '0000',
  customerEmailID: 'test@example.com',
  paymentMode: 'UPI',
  respDescription: 'Request processed successfully',
  TransmissionDateTime: '20261207191303',
  oth_charge: false,
  paymentInstId: 'x@okaxis',
  customerMobileNo: '9999999999',
  responseCode: '000',
  transactionType: 'SALE',
  acqName: 'jiopay',
  txnStatus: 'SUC',
  paymentSubInstType: 'SAVINGS',
  merchantId: 'JP2IP0000000049',
  merchantTxnNo: '4000478789698',
  paymentDateTime: '20261207191345',
  txnID: '4000478789698',
};

describe('mapJiopayCommandStatus', () => {
  it('maps the production SUCCESS payload (responseCode 000 + txnStatus SUC + txnResponseCode 0000)', () => {
    expect(mapJiopayCommandStatus(successfulRaw)).toEqual({
      requestOk: true,
      paymentStatus: 'SUCCESS',
      unknownTxnStatus: false,
    });
  });

  it('maps FAI / FAIL txnStatus to FAILED when the request succeeded', () => {
    expect(
      mapJiopayCommandStatus({
        responseCode: '000',
        txnStatus: 'FAI',
        txnResponseCode: '1005',
      }),
    ).toEqual({
      requestOk: true,
      paymentStatus: 'FAILED',
      unknownTxnStatus: false,
    });
  });

  it('maps pending txnStatus to PENDING', () => {
    expect(
      mapJiopayCommandStatus({
        responseCode: '000',
        txnStatus: 'PENDING',
        txnResponseCode: '0001',
      }),
    ).toEqual({
      requestOk: true,
      paymentStatus: 'PENDING',
      unknownTxnStatus: false,
    });
  });

  it('treats responseCode other than 000 as request failure', () => {
    expect(
      mapJiopayCommandStatus({
        responseCode: '001',
        txnStatus: 'SUC',
        txnResponseCode: '0000',
      }),
    ).toEqual({
      requestOk: false,
      paymentStatus: null,
      unknownTxnStatus: false,
    });
  });

  it('maps unknown txnStatus to PENDING', () => {
    expect(
      mapJiopayCommandStatus({
        responseCode: '000',
        txnStatus: 'XYZ',
        txnResponseCode: '9999',
      }),
    ).toEqual({
      requestOk: true,
      paymentStatus: 'PENDING',
      unknownTxnStatus: true,
    });
  });
});
