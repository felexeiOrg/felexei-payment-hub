import { VendorKey, PaymentGenerateQrRequestDto } from '@felexei/lib-contracts';
import { VendorAdapter } from './adapter.interface';
import { buildCommonVendorGenerateQrRequest } from './vendor-request.utils';

export class JiopayAdapter implements VendorAdapter {
  buildGenerateQrRequest(request: PaymentGenerateQrRequestDto) {
    return {
      ...buildCommonVendorGenerateQrRequest(request),
      metadata: {
        channel: 'JIOPAY_QR',
      },
    };
  }

  normalizeGenerateQrResponse(response: Record<string, unknown>) {
    const respBody =
      (response as { respBody?: Record<string, unknown> } | undefined)?.respBody ??
      {};
    const txnId = String(
      (respBody as { merchantRefNo?: string })?.merchantRefNo ??
        response.transactionId ??
        response.payment_id ??
        '',
    );
    return {
      transactionId: txnId,
      vendorKey: VendorKey.JIOPAY,
      qrData: String(
        (respBody as { upiQR?: string; bharatQR?: string })?.upiQR ??
          (respBody as { bharatQR?: string })?.bharatQR ??
          response.qrData ??
          response.qr_string ??
          '',
      ),
      externalClientId: txnId,
      raw: response,
    };
  }
}
